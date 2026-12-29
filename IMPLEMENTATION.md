# MediaThang — Architecture, Hardware & Release Guide

This document describes MediaThang's end-to-end architecture, on-device Go Bluetooth SPP bridge (`mediathang-bridge`), Android 14+ companion app, omnibus CI/CD build & cleanup workflow, and troubleshooting guide.

---

## 1. System Architecture

The Spotify Car Thing (`superbird`, Amlogic S905D2, 512 MB RAM, 4 GB eMMC) has **no Wi-Fi** and **no Node.js runtime**. MediaThang uses a split transport pipeline so the same React + TypeScript codebase runs both in the desktop simulator and directly on Car Thing hardware:

```text
┌──────────────────────────────┐        ┌──────────────────────────────────────┐        ┌─────────────────────────────────────────┐
│  Car Thing (800×480 Kiosk)   │        │   mediathang-bridge (Go ARM64)       │        │   MediaThang Android 14+ Companion      │
│  Chromium + dist-device/     │◄──WS──►│   ws://127.0.0.1:5055/ws             │◄──BT──►│   BluetoothSppService (Material 3 UI)   │
│  (~760 KB, zero GPU blur)    │        │   BlueZ D-Bus Profile1 (RFCOMM SPP)  │  SPP   │   UUID: 7e57c0de-1337-4a8e-9c12-...     │
│  + localStorage cache        │        │   auto-caches last media/cfg/loc     │        │   MediaSessionRelay + InfoFeedsRelay    │
└──────────────────────────────┘        └──────────────────────────────────────┘        └─────────────────────────────────────────┘
                                                                                                             │
                                                                                                             ▼ (Phone 5G / LTE)
                                                                                            Open-Meteo · RainViewer · ESRI Dark Map
                                                                                            ADSB.lol · ESPN · RSS/Geo · Alpha Vantage
```

### Transport Modes
- **On Car Thing (`dist-device/`, built with `VITE_MEDIATHANG_DEVICE=1`)**:
  - `src/services/deviceTransport.ts` connects to `ws://127.0.0.1:5055/ws` (with automatic failover to `ws://127.0.0.1:5000/ws`) and speaks newline-delimited JSON-RPC over Bluetooth SPP (`7e57c0de-1337-4a8e-9c12-6d6564696174`).
  - **17 Bidirectional RPCs**: `media.request_snapshot`, `media.control`, `media.volume`, `provider.launch`, `provider.handoff`, `config.get`, `feeds.weather`, `feeds.weather.radar`, `feeds.geocode`, `feeds.location`, `feeds.stocks`, `feeds.flights.nearby`, `feeds.flights.callsign`, `feeds.flights.map`, `feeds.rss`, `feeds.sports`, and `feeds.home_assistant.webhook`.
  - **5 Push Events from Phone**: `bridge.status`, `media.now_playing`, `location.update`, `config.sync`, and `feeds.stocks_key_updated`.
  - **Offline & Radio Failover**:
    - Heavy tile/quote requests (`feeds.stocks`, `feeds.weather.radar`, `feeds.flights.map`) use an extended 18s timeout; standard RPCs use 12s.
    - Non-image feed snapshots persist in `localStorage` (`mediathang_feed_cache_v1`) so temporary tunnel dead zones or Chromium reloads keep displaying the latest data cleanly.
    - Both the Go bridge (`writeToPhone`) and Android service (`sendLine`) immediately tear down stale/half-open RFCOMM sockets on write error to unblock rapid exponential-backoff reconnection.
    - Pressing Play on the Car Thing before any Android media session is active falls back to `AudioManager.dispatchMediaKeyEvent(KEYCODE_MEDIA_PLAY)` to wake the last-played media app.
- **In Desktop Simulator (`npm run dev`)**:
  - `server.ts` mounts Vite middleware alongside SSRF-hardened `/api/*` proxy routes (`/api/stocks`, `/api/flights/nearby`, `/api/flights/callsign`, `/api/flights/map`, `/api/rss`, `/api/sports`, `/api/weather/radar`) with bounded TTL caches and upstream timeouts.

---

## 2. Repository Structure

| Path | Purpose |
| --- | --- |
| `src/` | Shared React + TypeScript UI (desktop simulator + slim Car Thing entrypoint `src/device-main.tsx`) |
| `device.html` & `vite.device.config.ts` | Slim Car Thing hardware kiosk build config (`npm run build:device` → `dist-device/index.html`) |
| `device-bridge/` | Static ARM64 Go daemon (`mediathang-bridge`) bridging local WebSocket `:5055` ↔ BlueZ D-Bus RFCOMM SPP |
| `android-companion/` | Complete Gradle / Kotlin Material 3 Android 14+ companion app (`app.mediathang.companion`) |
| `server.ts` | Local Express feed & tile proxy (desktop simulator only — never deployed to Car Thing) |
| `scripts/` | Standalone Terbium OS image packager (`build-standalone-os-image.sh`), USB UI updaters, and GitHub push helpers |
| `fork-patches/` | Reference upstream Nocturne patches |
| `.github/workflows/build-mediathang.yml` | Single omnibus CI/CD pipeline: builds UI + OS + APK, publishes Releases on tags, and auto-prunes old runs/artifacts |

---

## 3. Standalone Car Thing OS Image Pipeline

`scripts/build-standalone-os-image.sh` builds a ready-to-flash Terbium image without touching the signed bootloader or mainline Linux rootfs:

1. Compiles the slim kiosk UI (`npm run build:device` → `dist-device/`).
2. Cross-compiles `device-bridge/` into a static ARM64 binary (`GOOS=linux GOARCH=arm64 CGO_ENABLED=0`).
3. Downloads the official open-source `usenocturne/nocturne` base release (`meta.json`, `superbird-boot.bin`, `superbird.wic`, `bandaid.ext4`).
4. Mounts the `bandaid.ext4` overlay partition, installs `dist-device/` to `/nocturne/webapps/ui` (backing up stock UI to `/nocturne/webapps/ui.stock`), installs `mediathang-bridge` + its startup hook, rebuilds `bandaid.ext4` to its exact byte size, and verifies integrity with `e2fsck -fn`.
5. Packages `mediathang-carthing-os.zip` ready for single-file flashing at **[terbium.app](https://terbium.app/)**.

### Fast 5-Second UI-Only USB Update
For an already-flashed Car Thing connected over USB (`root@nocturne.local`):
- **Windows**: Double-click `install-mediathang-windows.bat`, or run:
  ```powershell
  .\scripts\install-mediathang-windows.ps1 -UiPath "$env:USERPROFILE\Downloads\mediathang-carthing-ui.zip"
  .\scripts\install-mediathang-windows.ps1 -RollbackUi
  ```
- **macOS / Linux**:
  ```bash
  chmod +x ./install-mediathang-mac-linux.sh
  ./install-mediathang-mac-linux.sh
  ./install-mediathang-mac-linux.sh --rollback
  ```

---

## 4. Building the Android 14+ Companion APK

### Automated Build (Recommended)
Every push to `main` or version tag (`v*`) compiles `MediaThang.apk` automatically in `.github/workflows/build-mediathang.yml` using JDK 17 + Gradle 8.7.

### Local Gradle Build
Requires **JDK 17** and **Android SDK Platform 34** (`ANDROID_HOME` configured):
```bash
cd android-companion
gradle assembleDebug --no-daemon
# Output: android-companion/app/build/outputs/apk/debug/app-debug.apk
```

### Android Permissions & Settings Managed in App
- **Bluetooth (`BLUETOOTH_CONNECT`, `BLUETOOTH_SCAN`)**: Connects to the Car Thing's custom SPP UUID `7e57c0de-1337-4a8e-9c12-6d6564696174` inside a `connectedDevice` foreground service (`BluetoothSppService.kt`) and auto-connects on `ACTION_ACL_CONNECTED` when the car starts.
- **Notification Access (`BIND_NOTIFICATION_LISTENER_SERVICE`)**: Allows `MediaSessionRelay.kt` to monitor all active Android `MediaController` sessions simultaneously, auto-switch the Car Thing when another app starts playing, resolve album art (3-tier fallback), and send Play/Pause/Skip/Seek/Volume controls.
- **Companion Settings Sync (`config.sync`)**: Stocks watchlist & private Alpha Vantage API key (stored only in app-private `SharedPreferences`), Flight Tracker callsign & scan radius, News RSS preset / custom URL / `10s / 15s / 30s` auto-advance, and Sports league / favorite team / refresh interval are edited in the phone app and pushed straight to the Car Thing.

---

## 5. Omnibus GitHub Actions & Publishing a Release

MediaThang uses a **single omnibus workflow** (`.github/workflows/build-mediathang.yml`) for CI, Releases, and automatic repository cleanup:

1. Ensure **Settings → Actions → General → Workflow permissions** is set to **Read and write permissions**.
2. **Normal commits to `main`**:
   - Typechecks (`npm run lint`), builds the simulator (`npm run build`), builds `dist-device/`, builds the ARM64 Go bridge & standalone Terbium OS image, and compiles `MediaThang.apk`.
   - Uploads `mediathang-carthing-ui`, `mediathang-carthing-os`, and `MediaThang-APK`.
   - Automatically runs **`cleanup-old-runs`** to delete all obsolete completed workflow runs and stale artifacts across the repository (preserving only the current run — or the latest prior green run if the current build failed).
3. **Cutting a GitHub Release**:
   ```bash
   git tag -a v1.0.0 -m "MediaThang v1.0.0"
   git push origin v1.0.0
   ```
   *(Or open **Actions → MediaThang Build & Release → Run workflow** and fill in `release_tag`, e.g. `v1.0.0`.)*
   The same workflow automatically packages `mediathang-carthing-os.zip`, `MediaThang.apk`, `mediathang-carthing-ui.zip`, and `SHA256SUMS.txt` and publishes/updates the GitHub Release.

---

## 6. Troubleshooting

| Symptom | Cause & Fix |
| --- | --- |
| Android shows *"App was denied access"* for Notification Access | Standard Android 13–15 **Restricted Settings** lock on sideloaded APKs. Close the dialog → open **App Info** for MediaThang (or tap **Open App Info** inside MediaThang) → tap **`⋮` (top right) → Allow restricted settings** (or toggle it directly on Android 15) → confirm PIN/biometrics → re-enable **MediaThang** in Notification Access. *(Installing via `adb install MediaThang.apk` skips this lock.)* |
| Car Thing shows waiting/disconnected after pairing | Open MediaThang on Android, verify Notification Access is ON, and tap your paired Car Thing once under **Connect**. After the first connection, MediaThang remembers its MAC address and auto-connects on Bluetooth ACL. |
| Audio plays through Car Thing instead of car stereo | On Android: **Settings → Bluetooth → Car Thing gear icon → toggle Media audio OFF**. MediaThang uses SPP data only, keeping A2DP audio on your car stereo. |
| Stocks screen stays in Preview Mode | Open **MediaThang** on Android → **Stocks** card → enter your free Alpha Vantage API key → tap **Save & Sync**. |
| Weather Radar or Flight Map takes a moment on weak LTE | Both composite tile fetches allow up to 18 seconds over Bluetooth SPP and automatically fall back cleanly if cellular drops. |
| Need to recover a soft-bricked Car Thing | Unplug USB, hold **Preset 1 + Preset 4**, plug into PC (`1b8e:c003`), and re-flash `mediathang-carthing-os.zip` via **[terbium.app](https://terbium.app/)**. |
