import type {
  DeviceBridgeEvent,
  DeviceTransportStatus,
  TransportMode,
} from '../types/provider';

const TRANSPORT_MODE_KEY = 'mediathang_transport_mode';
const PERSISTED_FEED_CACHE_KEY = 'mediathang_feed_cache_v1';
const WS_ENDPOINTS = ['ws://127.0.0.1:5055/ws', 'ws://127.0.0.1:5000/ws'];
const DEFAULT_RPC_TIMEOUT_MS = 12000;
const HEAVY_RPC_TIMEOUT_MS = 18000;
const HTTP_TIMEOUT_MS = 8000;
const MAX_CACHE_ITEMS = 40;
const MAX_PERSISTED_CACHE_ITEMS = 12;
const MAX_PERSISTED_ENTRY_BYTES = 40_000;

interface PendingRpc {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  timer: number;
}

type StatusListener = (status: DeviceTransportStatus) => void;
type BridgeEventListener = (event: DeviceBridgeEvent) => void;

export function isDeviceBuild(): boolean {
  try {
    return import.meta.env.VITE_MEDIATHANG_DEVICE === '1';
  } catch {
    return false;
  }
}

function canOpenLocalWs(): boolean {
  if (typeof window === 'undefined' || typeof WebSocket === 'undefined') return false;
  // Avoid mixed-content errors when hosted over HTTPS in a remote browser preview,
  // unless running on localhost / 127.0.0.1 (real Car Thing Chromium kiosk or local dev).
  const proto = window.location.protocol;
  const host = window.location.hostname;
  if (proto === 'https:' && host !== '127.0.0.1' && host !== 'localhost') {
    return false;
  }
  return true;
}

class MediaThangDeviceTransport {
  private mode: TransportMode = 'auto';
  private ws: WebSocket | null = null;
  private wsConnected = false;
  private phoneConnected = false;
  private peerDevice: string | undefined;
  private endpointIndex = 0;
  private activeEndpoint = WS_ENDPOINTS[0];
  private reconnectTimer: number | null = null;
  private rpcSeq = 1;
  private pending = new Map<string, PendingRpc>();
  private statusListeners = new Set<StatusListener>();
  private eventListeners = new Set<BridgeEventListener>();
  private staleCache = new Map<string, unknown>();

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const saved = window.localStorage.getItem(TRANSPORT_MODE_KEY) as TransportMode | null;
        if (saved === 'auto' || saved === 'device_ws' || saved === 'simulator_http') {
          this.mode = saved;
        } else if (isDeviceBuild()) {
          this.mode = 'device_ws';
        }
      } catch {
        // Ignore storage errors
      }
      try {
        const rawCache = window.localStorage.getItem(PERSISTED_FEED_CACHE_KEY);
        if (rawCache) {
          const parsed = JSON.parse(rawCache) as Array<[string, unknown]>;
          if (Array.isArray(parsed)) {
            for (const item of parsed) {
              if (Array.isArray(item) && typeof item[0] === 'string' && item.length === 2) {
                this.staleCache.set(item[0], item[1]);
              }
            }
          }
        }
      } catch {
        // Ignore corrupt or unavailable cache
      }
      if (this.mode === 'device_ws' || (this.mode === 'auto' && isDeviceBuild())) {
        this.connectWs();
      }
    }
  }

  public getStatus(): DeviceTransportStatus {
    return {
      mode: this.mode,
      activeLink: this.wsConnected ? 'device_ws' : 'simulator_http',
      wsConnected: this.wsConnected,
      phoneConnected: this.phoneConnected,
      peerDevice: this.peerDevice,
      wsEndpoint: this.activeEndpoint,
    };
  }

  public subscribe(listener: StatusListener): () => void {
    this.statusListeners.add(listener);
    listener(this.getStatus());
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  public subscribeEvents(listener: BridgeEventListener): () => void {
    this.eventListeners.add(listener);
    return () => {
      this.eventListeners.delete(listener);
    };
  }

  private emitStatus() {
    const snap = this.getStatus();
    for (const listener of this.statusListeners) {
      listener(snap);
    }
  }

  private emitBridgeEvent(event: DeviceBridgeEvent) {
    for (const listener of this.eventListeners) {
      listener(event);
    }
  }

  /**
   * Used by simulator tests or preview controls to inject a live bridge event
   * through the exact same pipeline as real Bluetooth SPP frames.
   */
  public simulateBridgeEvent(event: DeviceBridgeEvent) {
    this.handleInboundBridgeEvent(event);
  }

  private handleInboundBridgeEvent(event: DeviceBridgeEvent) {
    if (event.event === 'bridge.status') {
      this.phoneConnected = Boolean(event.phoneConnected);
      this.peerDevice = event.devicePath || undefined;
      this.emitStatus();
    } else if (event.event === 'media.now_playing') {
      if (!this.phoneConnected) {
        this.phoneConnected = true;
        this.emitStatus();
      }
    }
    this.emitBridgeEvent(event);
  }

  public setMode(next: TransportMode) {
    this.mode = next;
    try {
      window.localStorage.setItem(TRANSPORT_MODE_KEY, next);
    } catch {
      // Ignore storage failures
    }
    if (next === 'simulator_http') {
      this.disconnectWs();
    } else if (next === 'device_ws' || (next === 'auto' && isDeviceBuild())) {
      this.connectWs();
    }
    this.emitStatus();
  }

  public connectWs() {
    if (!canOpenLocalWs()) return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    const endpoint = WS_ENDPOINTS[this.endpointIndex % WS_ENDPOINTS.length];
    this.activeEndpoint = endpoint;

    try {
      const socket = new WebSocket(endpoint);
      this.ws = socket;

      socket.onopen = () => {
        this.wsConnected = true;
        this.emitStatus();
        // Pull the current active media snapshot and companion settings immediately on connect
        this.dispatchFireAndForget('media.request_snapshot', {});
        this.dispatchFireAndForget('config.get', {});
      };

      socket.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            id?: string;
            result?: unknown;
            error?: string;
            event?: string;
          };

          // 1. JSON-RPC response matching a pending request
          if (msg.id && this.pending.has(msg.id)) {
            const entry = this.pending.get(msg.id)!;
            this.pending.delete(msg.id);
            window.clearTimeout(entry.timer);
            if (msg.error) {
              entry.reject(new Error(msg.error));
            } else {
              entry.resolve(msg.result);
            }
            return;
          }

          // 2. Push broadcast events from mediathang-bridge / Android Companion
          if (
            msg.event === 'media.now_playing' ||
            msg.event === 'bridge.status' ||
            msg.event === 'feeds.stocks_key_updated' ||
            msg.event === 'location.update' ||
            msg.event === 'config.sync'
          ) {
            this.handleInboundBridgeEvent(msg as DeviceBridgeEvent);
          }
        } catch {
          // Ignore non-JSON frames
        }
      };

      socket.onclose = () => {
        const wasConnected = this.wsConnected;
        this.wsConnected = false;
        if (wasConnected) {
          this.phoneConnected = false;
        }
        this.ws = null;
        this.rejectAllPending('MediaThang local bridge WebSocket closed');
        this.emitStatus();

        // Rotate endpoint on failed connect so :5055 falls back to :5000 if needed
        if (!wasConnected) {
          this.endpointIndex = (this.endpointIndex + 1) % WS_ENDPOINTS.length;
        }

        if (this.mode === 'device_ws' || (this.mode === 'auto' && isDeviceBuild())) {
          const retryMs = wasConnected ? 2500 : 1800;
          this.reconnectTimer = window.setTimeout(() => this.connectWs(), retryMs);
        }
      };

      socket.onerror = () => {
        // onclose handles cleanup, endpoint rotation, and retry
      };
    } catch {
      this.wsConnected = false;
      this.emitStatus();
    }
  }

  public disconnectWs() {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore close errors
      }
      this.ws = null;
    }
    this.wsConnected = false;
    this.phoneConnected = false;
    this.peerDevice = undefined;
    this.rejectAllPending('Switched to simulator HTTP mode');
    this.emitStatus();
  }

  private rejectAllPending(reason: string) {
    for (const [, entry] of this.pending) {
      window.clearTimeout(entry.timer);
      entry.reject(new Error(reason));
    }
    this.pending.clear();
  }

  private callWsRpc<T>(method: string, params: Record<string, unknown>): Promise<T> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error(`Car Thing bridge (${this.activeEndpoint}) unavailable`));
    }
    const id = `mt-${Date.now()}-${this.rpcSeq++}`;
    const timeoutMs =
      method === 'feeds.stocks' ||
      method === 'feeds.weather.radar' ||
      method === 'feeds.flights.map'
        ? HEAVY_RPC_TIMEOUT_MS
        : DEFAULT_RPC_TIMEOUT_MS;
    return new Promise<T>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`RPC timeout (${method})`));
      }, timeoutMs);

      this.pending.set(id, {
        resolve: (val) => resolve(val as T),
        reject,
        timer,
      });

      try {
        this.ws!.send(JSON.stringify({ id, method, params }));
      } catch (err) {
        this.pending.delete(id);
        window.clearTimeout(timer);
        reject(err instanceof Error ? err : new Error('WebSocket send failed'));
      }
    });
  }

  private saveCache(key: string, value: unknown) {
    if (this.staleCache.size >= MAX_CACHE_ITEMS) {
      const oldest = this.staleCache.keys().next().value;
      if (oldest !== undefined) this.staleCache.delete(oldest);
    }
    this.staleCache.set(key, value);

    // Persist compact JSON feed payloads across Car Thing Chromium reloads (skip heavy base64 images)
    if (typeof window !== 'undefined' && !key.startsWith('feeds.weather.radar:') && !key.startsWith('feeds.flights.map:')) {
      try {
        const serialized = JSON.stringify(value);
        if (serialized.length <= MAX_PERSISTED_ENTRY_BYTES) {
          const entries: Array<[string, unknown]> = [];
          for (const [k, v] of this.staleCache.entries()) {
            if (k.startsWith('feeds.weather.radar:') || k.startsWith('feeds.flights.map:')) continue;
            const s = JSON.stringify(v);
            if (s.length <= MAX_PERSISTED_ENTRY_BYTES) {
              entries.push([k, v]);
            }
          }
          window.localStorage.setItem(
            PERSISTED_FEED_CACHE_KEY,
            JSON.stringify(entries.slice(-MAX_PERSISTED_CACHE_ITEMS))
          );
        }
      } catch {
        // Ignore storage quota errors
      }
    }
  }

  /**
   * Unified request pipeline:
   * - On Car Thing hardware (or when local bridge WS is open), dispatches JSON-RPC
   *   over WebSocket -> mediathang-bridge (127.0.0.1:5055) -> Bluetooth SPP -> Android 14 Companion.
   * - In Simulator / Auto mode when WS is absent, seamlessly uses local Express /api/* routes.
   * - If network fails, serves the last known good cached response for graceful car failover.
   */
  public async requestFeed<T>(
    rpcMethod: string,
    rpcParams: Record<string, unknown>,
    httpFallbackUrl: string
  ): Promise<{ data: T; via: 'device_ws' | 'simulator_http' | 'cache' }> {
    const cacheKey = `${rpcMethod}:${httpFallbackUrl}`;

    // 1. Try on-device bridge WebSocket if connected
    if (this.mode !== 'simulator_http' && this.wsConnected) {
      try {
        const result = await this.callWsRpc<T>(rpcMethod, rpcParams);
        this.saveCache(cacheKey, result);
        return { data: result, via: 'device_ws' };
      } catch (wsErr) {
        if (this.mode === 'device_ws') {
          const cached = this.staleCache.get(cacheKey) as T | undefined;
          if (cached) return { data: cached, via: 'cache' };
          throw wsErr;
        }
      }
    }

    // 2. If strictly locked to device_ws and WS isn't connected, fail gracefully to cache or clear error
    if (this.mode === 'device_ws') {
      this.connectWs();
      const cached = this.staleCache.get(cacheKey) as T | undefined;
      if (cached) return { data: cached, via: 'cache' };
      throw new Error('Waiting for MediaThang Android app over Bluetooth');
    }

    // 3. Simulator / Auto HTTP fallback with AbortController timeout
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), HTTP_TIMEOUT_MS);
    try {
      const res = await fetch(httpFallbackUrl, { signal: controller.signal });
      const json = (await res.json()) as T & { error?: string };
      if (!res.ok) {
        throw new Error(json?.error ?? `HTTP ${res.status}`);
      }
      this.saveCache(cacheKey, json);
      return { data: json, via: 'simulator_http' };
    } catch (err) {
      const cached = this.staleCache.get(cacheKey) as T | undefined;
      if (cached) {
        return { data: cached, via: 'cache' };
      }
      throw err instanceof Error ? err : new Error('Network request failed');
    } finally {
      window.clearTimeout(timer);
    }
  }

  public requestDeviceRpc<T>(
    method: string,
    params: Record<string, unknown> = {}
  ): Promise<T> {
    return this.callWsRpc<T>(method, params);
  }

  public dispatchFireAndForget(method: string, params: Record<string, unknown>): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    try {
      this.ws.send(JSON.stringify({ id: `mt-evt-${this.rpcSeq++}`, method, params }));
      return true;
    } catch {
      return false;
    }
  }
}

export const deviceTransport = new MediaThangDeviceTransport();
