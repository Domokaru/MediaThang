package main

import (
	"bufio"
	"crypto/sha1"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"os/exec"
	"os/signal"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/godbus/dbus/v5"
	"github.com/godbus/dbus/v5/introspect"
)

const (
	// Dedicated MediaThang Bluetooth RFCOMM SPP UUID (avoids conflicts with stock Nocturne / Android Auto)
	mediathangSppUUID       = "7e57c0de-1337-4a8e-9c12-6d6564696174"
	mediathangRfcommChannel = uint16(22)
	profileObjectPath       = dbus.ObjectPath("/app/mediathang/spp")
	listenAddr              = "127.0.0.1:5055"
	wsGUID                  = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
	maxLineBytes            = 2 * 1024 * 1024 // 2 MiB to comfortably carry 300x300 JPEG base64 artwork
)

type wsClient struct {
	conn net.Conn
	br   *bufio.Reader
	mu   sync.Mutex
}

func (c *wsClient) sendText(payload []byte) error {
	c.mu.Lock()
	defer c.mu.Unlock()

	_ = c.conn.SetWriteDeadline(time.Now().Add(4 * time.Second))
	return writeWSFrame(c.conn, 0x1, payload)
}

func (c *wsClient) sendPing() error {
	c.mu.Lock()
	defer c.mu.Unlock()

	_ = c.conn.SetWriteDeadline(time.Now().Add(4 * time.Second))
	return writeWSFrame(c.conn, 0x9, []byte("mt"))
}

func (c *wsClient) sendPong(payload []byte) error {
	c.mu.Lock()
	defer c.mu.Unlock()

	_ = c.conn.SetWriteDeadline(time.Now().Add(4 * time.Second))
	return writeWSFrame(c.conn, 0xA, payload)
}

func (c *wsClient) close() {
	_ = c.conn.Close()
}

type BridgeHub struct {
	mu                sync.Mutex
	phoneWriteMu      sync.Mutex // Serializes concurrent WebSocket RPC writes onto the Bluetooth RFCOMM stream
	clients           map[*wsClient]struct{}
	phoneFile         *os.File
	phoneDevice       string
	rfcommChannel     uint16
	profileRegistered bool
	lastProfileErr    string
	lastMediaFrame    []byte
	lastLocationFrame []byte
	lastConfigFrame   []byte
}

func newBridgeHub() *BridgeHub {
	return &BridgeHub{
		clients: make(map[*wsClient]struct{}),
	}
}

func (h *BridgeHub) setProfileState(registered bool, ch uint16, errMsg string) {
	h.mu.Lock()
	h.profileRegistered = registered
	h.rfcommChannel = ch
	h.lastProfileErr = errMsg
	h.mu.Unlock()
}

func (h *BridgeHub) statusPayloadLocked() []byte {
	connected := h.phoneFile != nil
	msg := map[string]any{
		"event":             "bridge.status",
		"phoneConnected":    connected,
		"devicePath":        h.phoneDevice,
		"uuid":              mediathangSppUUID,
		"channel":           h.rfcommChannel,
		"profileRegistered": h.profileRegistered,
	}
	if h.lastProfileErr != "" {
		msg["profileError"] = h.lastProfileErr
	}
	b, _ := json.Marshal(msg)
	return b
}

func (h *BridgeHub) addClient(c *wsClient) {
	h.mu.Lock()
	h.clients[c] = struct{}{}
	statusMsg := h.statusPayloadLocked()
	lastMedia := append([]byte(nil), h.lastMediaFrame...)
	lastLoc := append([]byte(nil), h.lastLocationFrame...)
	lastCfg := append([]byte(nil), h.lastConfigFrame...)
	phoneConnected := h.phoneFile != nil
	h.mu.Unlock()

	_ = c.sendText(statusMsg)
	if phoneConnected && len(lastMedia) > 0 {
		_ = c.sendText(lastMedia)
	}
	if phoneConnected && len(lastLoc) > 0 {
		_ = c.sendText(lastLoc)
	}
	if phoneConnected && len(lastCfg) > 0 {
		_ = c.sendText(lastCfg)
	}
}

func (h *BridgeHub) removeClient(c *wsClient) {
	h.mu.Lock()
	delete(h.clients, c)
	h.mu.Unlock()
	c.close()
}

func (h *BridgeHub) broadcastToUI(line []byte) {
	s := string(line)
	h.mu.Lock()
	// Cache latest media.now_playing, location.update, and config.sync frames for instant UI reload sync
	if strings.Contains(s, `"media.now_playing"`) {
		h.lastMediaFrame = append([]byte(nil), line...)
	} else if strings.Contains(s, `"location.update"`) {
		h.lastLocationFrame = append([]byte(nil), line...)
	} else if strings.Contains(s, `"config.sync"`) {
		h.lastConfigFrame = append([]byte(nil), line...)
	}
	targets := make([]*wsClient, 0, len(h.clients))
	for c := range h.clients {
		targets = append(targets, c)
	}
	h.mu.Unlock()

	for _, c := range targets {
		if err := c.sendText(line); err != nil {
			h.removeClient(c)
		}
	}
}

func (h *BridgeHub) writeToPhone(line []byte) error {
	h.phoneWriteMu.Lock()
	defer h.phoneWriteMu.Unlock()

	h.mu.Lock()
	f := h.phoneFile
	h.mu.Unlock()

	if f == nil {
		return errors.New("android companion not connected over Bluetooth SPP")
	}

	out := make([]byte, len(line)+1)
	copy(out, line)
	out[len(line)] = '\n'
	_, err := f.Write(out)
	if err != nil {
		// Stale or half-open RFCOMM socket: detach immediately so UI transitions cleanly and allows instant reconnect
		go h.detachPhone(f)
	}
	return err
}

func (h *BridgeHub) attachPhone(devicePath string, f *os.File) {
	h.mu.Lock()
	if h.phoneFile != nil {
		_ = h.phoneFile.Close()
	}
	h.phoneFile = f
	h.phoneDevice = devicePath
	statusMsg := h.statusPayloadLocked()
	h.mu.Unlock()

	log.Printf("Phone connected via Bluetooth SPP: %s", devicePath)
	h.broadcastToUI(statusMsg)

	// Ask Android immediately for the active media session snapshot and saved companion settings
	_ = h.writeToPhone([]byte(`{"id":"bridge-init","method":"media.request_snapshot","params":{}}`))
	_ = h.writeToPhone([]byte(`{"id":"bridge-cfg","method":"config.get","params":{}}`))

	go h.readPhoneLoop(f, devicePath)
}

func (h *BridgeHub) detachPhone(expected *os.File) {
	h.mu.Lock()
	if expected != nil && h.phoneFile != expected {
		h.mu.Unlock()
		return
	}
	if h.phoneFile != nil {
		_ = h.phoneFile.Close()
		h.phoneFile = nil
	}
	h.phoneDevice = ""
	h.lastMediaFrame = nil
	statusMsg := h.statusPayloadLocked()
	h.mu.Unlock()

	log.Printf("Phone disconnected from Bluetooth SPP")
	h.broadcastToUI(statusMsg)
}

func (h *BridgeHub) readPhoneLoop(f *os.File, devicePath string) {
	defer h.detachPhone(f)

	reader := bufio.NewReaderSize(f, 64*1024)
	for {
		line, err := reader.ReadBytes('\n')
		if len(line) > 0 {
			trimmed := strings.TrimSpace(string(line))
			if len(trimmed) > 0 && len(trimmed) <= maxLineBytes {
				h.broadcastToUI([]byte(trimmed))
			}
		}
		if err != nil {
			if !errors.Is(err, io.EOF) {
				log.Printf("Bluetooth SPP read error (%s): %v", devicePath, err)
			}
			return
		}
	}
}

func triggerDeviceReboot() {
	log.Printf("Executing Car Thing system reboot (requested by UI Menu long-press)")
	syscall.Sync()
	for _, cmdArgs := range [][]string{
		{"systemctl", "reboot"},
		{"/sbin/reboot"},
		{"reboot"},
	} {
		cmd := exec.Command(cmdArgs[0], cmdArgs[1:]...)
		if err := cmd.Run(); err == nil {
			return
		} else {
			log.Printf("Reboot command %v failed: %v", cmdArgs, err)
		}
	}
	if err := syscall.Reboot(syscall.LINUX_REBOOT_CMD_RESTART); err != nil {
		log.Printf("syscall.Reboot failed: %v", err)
	}
}

func (h *BridgeHub) handleUIMessage(c *wsClient, payload []byte) {
	trimmed := strings.TrimSpace(string(payload))
	if trimmed == "" {
		return
	}

	var envelope struct {
		ID     string `json:"id"`
		Method string `json:"method"`
	}
	if json.Unmarshal([]byte(trimmed), &envelope) == nil && envelope.Method == "device.reboot" {
		if envelope.ID != "" {
			resp, _ := json.Marshal(map[string]any{
				"id":     envelope.ID,
				"result": map[string]any{"rebooting": true},
			})
			_ = c.sendText(resp)
		}
		go func() {
			time.Sleep(250 * time.Millisecond)
			triggerDeviceReboot()
		}()
		return
	}

	if err := h.writeToPhone([]byte(trimmed)); err != nil {
		// If this was a JSON-RPC request with an id, reply immediately with a clean error
		if envelope.ID != "" {
			resp, _ := json.Marshal(map[string]any{
				"id":    envelope.ID,
				"error": "Waiting for MediaThang Android app over Bluetooth",
			})
			_ = c.sendText(resp)
		}
	}
}

// BlueZ org.bluez.Profile1 D-Bus server implementation
type bluezProfile struct {
	hub        *BridgeHub
	releasedCh chan struct{}
}

func (p *bluezProfile) Release() *dbus.Error {
	log.Printf("BlueZ released MediaThang SPP profile")
	p.hub.detachPhone(nil)
	select {
	case p.releasedCh <- struct{}{}:
	default:
	}
	return nil
}

func (p *bluezProfile) Cancel() *dbus.Error {
	log.Printf("BlueZ cancelled MediaThang SPP profile")
	return nil
}

func (p *bluezProfile) NewConnection(device dbus.ObjectPath, fd dbus.UnixFD, props map[string]dbus.Variant) *dbus.Error {
	// Set a kernel-level send timeout so a stalled RFCOMM link cannot block phoneWriteMu indefinitely
	tv := syscall.Timeval{Sec: 5, Usec: 0}
	if err := syscall.SetsockoptTimeval(int(fd), syscall.SOL_SOCKET, syscall.SO_SNDTIMEO, &tv); err != nil {
		log.Printf("Warning: could not set SO_SNDTIMEO on RFCOMM socket: %v", err)
	}
	f := os.NewFile(uintptr(fd), "mediathang-rfcomm")
	if f == nil {
		return dbus.MakeFailedError(errors.New("invalid rfcomm file descriptor"))
	}
	p.hub.attachPhone(string(device), f)
	return nil
}

func (p *bluezProfile) RequestDisconnection(device dbus.ObjectPath) *dbus.Error {
	log.Printf("BlueZ requested disconnection for %s", device)
	p.hub.detachPhone(nil)
	return nil
}

const profileIntrospectXML = `
<node>
  <interface name="org.bluez.Profile1">
    <method name="Release" />
    <method name="Cancel" />
    <method name="NewConnection">
      <arg name="device" type="o" direction="in" />
      <arg name="fd" type="h" direction="in" />
      <arg name="fd_properties" type="a{sv}" direction="in" />
    </method>
    <method name="RequestDisconnection">
      <arg name="device" type="o" direction="in" />
    </method>
  </interface>` + introspect.IntrospectDataString + `
</node>`

func getBusNameOwner(conn *dbus.Conn, name string) (string, error) {
	var owner string
	call := conn.BusObject().Call("org.freedesktop.DBus.GetNameOwner", 0, name)
	if call.Err != nil {
		return "", call.Err
	}
	if err := call.Store(&owner); err != nil {
		return "", err
	}
	return owner, nil
}

func registerBluezProfileLoop(hub *BridgeHub) {
	// Wait briefly after startup so nocturned initializes hci0 while :5055/ws is already live
	time.Sleep(2 * time.Second)
	for {
		conn, ch, bluezOwner, releasedCh, err := registerBluezProfileOnce(hub)
		if err != nil {
			hub.setProfileState(false, 0, err.Error())
			log.Printf("BlueZ profile registration retry in 3s: %v", err)
			time.Sleep(3 * time.Second)
			continue
		}
		hub.setProfileState(true, ch, "")

		// Monitor unique BlueZ D-Bus owner + Profile1.Release so bluetoothd restarts always re-register
		ticker := time.NewTicker(10 * time.Second)
		bluezObj := conn.Object(bluezOwner, dbus.ObjectPath("/org/bluez"))
	monitorLoop:
		for {
			select {
			case <-releasedCh:
				log.Printf("BlueZ released profile; re-registering...")
				break monitorLoop
			case <-ticker.C:
				currentOwner, ownerErr := getBusNameOwner(conn, "org.bluez")
				if ownerErr != nil || currentOwner != bluezOwner {
					log.Printf("BlueZ daemon restarted or unavailable (was %s, now %s, err=%v); re-registering profile...", bluezOwner, currentOwner, ownerErr)
					break monitorLoop
				}
				if call := bluezObj.Call("org.freedesktop.DBus.Peer.Ping", 0); call.Err != nil {
					log.Printf("BlueZ D-Bus health check failed (%v); re-registering profile...", call.Err)
					break monitorLoop
				}
			}
		}
		ticker.Stop()
		hub.setProfileState(false, 0, "BlueZ D-Bus reconnecting")
		_ = conn.Close()
		time.Sleep(2 * time.Second)
	}
}

func buildSdpRecordXML(uuid string, channel uint16) string {
	// Advertise ONLY our dedicated 128-bit UUID in ServiceClassIDList (0x0001) so generic 0x1101
	// clients never collide with nocturned's standard SPP service; 0x1101 remains in 0x0009 profile descriptor.
	return fmt.Sprintf(`<?xml version="1.0" encoding="UTF-8" ?>
<record>
  <attribute id="0x0001">
    <sequence>
      <uuid value="%s" />
    </sequence>
  </attribute>
  <attribute id="0x0004">
    <sequence>
      <sequence><uuid value="0x0100" /></sequence>
      <sequence><uuid value="0x0003" /><uint8 value="0x%02x" /></sequence>
    </sequence>
  </attribute>
  <attribute id="0x0005">
    <sequence><uuid value="0x1002" /></sequence>
  </attribute>
  <attribute id="0x0009">
    <sequence>
      <sequence><uuid value="0x1101" /><uint16 value="0x0100" /></sequence>
    </sequence>
  </attribute>
  <attribute id="0x0100">
    <text value="MediaThang Bridge" />
  </attribute>
</record>`, uuid, channel)
}

func registerBluezProfileOnce(hub *BridgeHub) (*dbus.Conn, uint16, string, chan struct{}, error) {
	conn, err := dbus.ConnectSystemBus()
	if err != nil {
		return nil, 0, "", nil, fmt.Errorf("system dbus connect: %w", err)
	}

	bluezOwner, err := getBusNameOwner(conn, "org.bluez")
	if err != nil || bluezOwner == "" {
		_ = conn.Close()
		return nil, 0, "", nil, fmt.Errorf("resolve org.bluez owner: %w", err)
	}

	releasedCh := make(chan struct{}, 1)
	profile := &bluezProfile{hub: hub, releasedCh: releasedCh}
	if err := conn.Export(profile, profileObjectPath, "org.bluez.Profile1"); err != nil {
		_ = conn.Close()
		return nil, 0, "", nil, fmt.Errorf("export Profile1: %w", err)
	}
	if err := conn.Export(introspect.Introspectable(profileIntrospectXML), profileObjectPath, "org.freedesktop.DBus.Introspectable"); err != nil {
		_ = conn.Close()
		return nil, 0, "", nil, fmt.Errorf("export Introspectable: %w", err)
	}

	obj := conn.Object("org.bluez", dbus.ObjectPath("/org/bluez"))
	// Explicit RFCOMM Channel + SDP ServiceRecord XML is required by BlueZ for custom 128-bit UUIDs
	// so BlueZ opens an RFCOMM listening socket and publishes a discoverable SDP record for Android.
	candidateChannels := []uint16{mediathangRfcommChannel, 23, 24, 19}
	var lastErr error
	for _, ch := range candidateChannels {
		for _, withSdpXML := range []bool{true, false} {
			opts := map[string]dbus.Variant{
				"Name":                  dbus.MakeVariant("MediaThang Bridge"),
				"Role":                  dbus.MakeVariant("server"),
				"Channel":               dbus.MakeVariant(ch),
				"RequireAuthentication": dbus.MakeVariant(false),
				"RequireAuthorization":  dbus.MakeVariant(false),
				"AutoConnect":           dbus.MakeVariant(false),
			}
			if withSdpXML {
				opts["ServiceRecord"] = dbus.MakeVariant(buildSdpRecordXML(mediathangSppUUID, ch))
			}
			call := obj.Call("org.bluez.ProfileManager1.RegisterProfile", 0, profileObjectPath, mediathangSppUUID, opts)
			if call.Err == nil {
				log.Printf("Registered BlueZ SPP profile UUID=%s channel=%d sdpXML=%v owner=%s at %s (unixFDs=%v)", mediathangSppUUID, ch, withSdpXML, bluezOwner, profileObjectPath, conn.SupportsUnixFDs())
				return conn, ch, bluezOwner, releasedCh, nil
			}
			lastErr = call.Err
			log.Printf("RegisterProfile(%s, channel=%d, sdpXML=%v) failed: %v", mediathangSppUUID, ch, withSdpXML, call.Err)
		}
	}

	_ = conn.Close()
	return nil, 0, "", nil, fmt.Errorf("RegisterProfile(%s): %w", mediathangSppUUID, lastErr)
}

// Minimal RFC 6455 WebSocket implementation (stdlib-only, supports fragmented & large base64 frames)
func writeWSFrame(w io.Writer, opcode byte, payload []byte) error {
	var header [10]byte
	header[0] = 0x80 | (opcode & 0x0F)
	n := len(payload)
	var headerLen int
	switch {
	case n < 126:
		header[1] = byte(n)
		headerLen = 2
	case n <= 65535:
		header[1] = 126
		binary.BigEndian.PutUint16(header[2:4], uint16(n))
		headerLen = 4
	default:
		header[1] = 127
		binary.BigEndian.PutUint64(header[2:10], uint64(n))
		headerLen = 10
	}
	if _, err := w.Write(header[:headerLen]); err != nil {
		return err
	}
	if n > 0 {
		if _, err := w.Write(payload); err != nil {
			return err
		}
	}
	return nil
}

func readWSFrame(r *bufio.Reader) (bool, byte, []byte, error) {
	var b0b1 [2]byte
	if _, err := io.ReadFull(r, b0b1[:]); err != nil {
		return false, 0, nil, err
	}
	fin := (b0b1[0] & 0x80) != 0
	opcode := b0b1[0] & 0x0F
	masked := (b0b1[1] & 0x80) != 0
	length := uint64(b0b1[1] & 0x7F)

	switch length {
	case 126:
		var ext [2]byte
		if _, err := io.ReadFull(r, ext[:]); err != nil {
			return false, 0, nil, err
		}
		length = uint64(binary.BigEndian.Uint16(ext[:]))
	case 127:
		var ext [8]byte
		if _, err := io.ReadFull(r, ext[:]); err != nil {
			return false, 0, nil, err
		}
		length = binary.BigEndian.Uint64(ext[:])
	}

	if length > maxLineBytes {
		return false, 0, nil, errors.New("websocket frame too large")
	}

	var maskKey [4]byte
	if masked {
		if _, err := io.ReadFull(r, maskKey[:]); err != nil {
			return false, 0, nil, err
		}
	}

	payload := make([]byte, length)
	if length > 0 {
		if _, err := io.ReadFull(r, payload); err != nil {
			return false, 0, nil, err
		}
		if masked {
			for i := range payload {
				payload[i] ^= maskKey[i%4]
			}
		}
	}
	return fin, opcode, payload, nil
}

func handleWSUpgrade(hub *BridgeHub, w http.ResponseWriter, r *http.Request) {
	key := r.Header.Get("Sec-WebSocket-Key")
	if key == "" {
		http.Error(w, "missing Sec-WebSocket-Key", http.StatusBadRequest)
		return
	}

	hj, ok := w.(http.Hijacker)
	if !ok {
		http.Error(w, "hijacking unsupported", http.StatusInternalServerError)
		return
	}

	conn, rw, err := hj.Hijack()
	if err != nil {
		return
	}

	sum := sha1.Sum([]byte(strings.TrimSpace(key) + wsGUID))
	accept := base64.StdEncoding.EncodeToString(sum[:])

	resp := "HTTP/1.1 101 Switching Protocols\r\n" +
		"Upgrade: websocket\r\n" +
		"Connection: Upgrade\r\n" +
		"Sec-WebSocket-Accept: " + accept + "\r\n\r\n"
	if _, err := conn.Write([]byte(resp)); err != nil {
		_ = conn.Close()
		return
	}

	client := &wsClient{conn: conn, br: rw.Reader}
	hub.addClient(client)
	done := make(chan struct{})
	defer func() {
		close(done)
		hub.removeClient(client)
	}()

	// Keepalive Ping every 30s to prevent half-open localhost sockets
	go func() {
		ticker := time.NewTicker(30 * time.Second)
		defer ticker.Stop()
		for {
			select {
			case <-done:
				return
			case <-ticker.C:
				if err := client.sendPing(); err != nil {
					client.close()
					return
				}
			}
		}
	}()

	var fragBuf []byte
	for {
		fin, opcode, payload, err := readWSFrame(client.br)
		if err != nil {
			return
		}
		switch opcode {
		case 0x1: // Text frame (start of message)
			if fin {
				hub.handleUIMessage(client, payload)
			} else {
				fragBuf = append(fragBuf[:0], payload...)
			}
		case 0x0: // Continuation frame
			if len(fragBuf)+len(payload) <= maxLineBytes {
				fragBuf = append(fragBuf, payload...)
				if fin {
					hub.handleUIMessage(client, fragBuf)
					fragBuf = fragBuf[:0]
				}
			} else {
				fragBuf = fragBuf[:0]
			}
		case 0x8: // Close
			return
		case 0x9: // Ping
			_ = client.sendPong(payload)
		}
	}
}

func main() {
	log.SetFlags(log.LstdFlags | log.Lmicroseconds)

	// Single-instance guard: if port 5055 is already bound by an active mediathang-bridge, exit cleanly
	ln, err := net.Listen("tcp", listenAddr)
	if err != nil {
		log.Printf("mediathang-bridge already running on %s (%v); exiting cleanly", listenAddr, err)
		os.Exit(0)
	}

	hub := newBridgeHub()
	go registerBluezProfileLoop(hub)

	mux := http.NewServeMux()
	mux.HandleFunc("/ws", func(w http.ResponseWriter, r *http.Request) {
		handleWSUpgrade(hub, w, r)
	})
	mux.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Access-Control-Allow-Origin", "*")
		hub.mu.Lock()
		b := hub.statusPayloadLocked()
		hub.mu.Unlock()
		_, _ = w.Write(b)
	})

	srv := &http.Server{Handler: mux}

	// Graceful shutdown on SIGTERM/SIGINT so systemd restarts release port 5055 cleanly
	sigCh := make(chan os.Signal, 2)
	signal.Notify(sigCh, syscall.SIGINT, syscall.SIGTERM)
	go func() {
		<-sigCh
		hub.detachPhone(nil)
		_ = srv.Close()
		os.Exit(0)
	}()

	log.Printf("MediaThang Car Thing bridge listening on ws://%s/ws (BT SPP UUID %s)", listenAddr, mediathangSppUUID)
	if err := srv.Serve(ln); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Fatalf("HTTP server exited: %v", err)
	}
}
