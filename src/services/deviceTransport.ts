import type { DeviceTransportStatus, TransportMode } from '../types/provider';

const TRANSPORT_MODE_KEY = 'mediathang_transport_mode';
const DEFAULT_WS_URL = 'ws://127.0.0.1:5000/ws';
const RPC_TIMEOUT_MS = 4500;
const HTTP_TIMEOUT_MS = 7000;
const MAX_CACHE_ITEMS = 40;

interface PendingRpc {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  timer: number;
}

type StatusListener = (status: DeviceTransportStatus) => void;

function isDeviceBuild(): boolean {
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
  private reconnectTimer: number | null = null;
  private rpcSeq = 1;
  private pending = new Map<string, PendingRpc>();
  private listeners = new Set<StatusListener>();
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
      wsEndpoint: DEFAULT_WS_URL,
    };
  }

  public subscribe(listener: StatusListener): () => void {
    this.listeners.add(listener);
    listener(this.getStatus());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitStatus() {
    const snap = this.getStatus();
    for (const listener of this.listeners) {
      listener(snap);
    }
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

    try {
      const socket = new WebSocket(DEFAULT_WS_URL);
      this.ws = socket;

      socket.onopen = () => {
        this.wsConnected = true;
        this.emitStatus();
      };

      socket.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            id?: string;
            result?: unknown;
            error?: string;
          };
          if (msg.id && this.pending.has(msg.id)) {
            const entry = this.pending.get(msg.id)!;
            this.pending.delete(msg.id);
            window.clearTimeout(entry.timer);
            if (msg.error) {
              entry.reject(new Error(msg.error));
            } else {
              entry.resolve(msg.result);
            }
          }
        } catch {
          // Ignore non-RPC broadcast events from nocturned
        }
      };

      socket.onclose = () => {
        this.wsConnected = false;
        this.ws = null;
        this.rejectAllPending('nocturned WebSocket closed');
        this.emitStatus();
        if (this.mode === 'device_ws' || (this.mode === 'auto' && isDeviceBuild())) {
          this.reconnectTimer = window.setTimeout(() => this.connectWs(), 4000);
        }
      };

      socket.onerror = () => {
        // Closed handler performs cleanup and fallback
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
      return Promise.reject(new Error('nocturned 127.0.0.1:5000 WebSocket unavailable'));
    }
    const id = `mt-${Date.now()}-${this.rpcSeq++}`;
    return new Promise<T>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`RPC timeout (${method})`));
      }, RPC_TIMEOUT_MS);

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
  }

  /**
   * Unified request pipeline:
   * - On Car Thing hardware (or when nocturned 127.0.0.1:5000 WS is open), dispatches JSON-RPC
   *   over WebSocket -> nocturned -> Bluetooth SPP -> Android 14 MediaThang Companion.
   * - In Simulator / Auto mode when WS is absent, seamlessly uses local Express /api/* routes.
   * - If network fails, serves the last known good cached response for graceful car failover.
   */
  public async requestFeed<T>(
    rpcMethod: string,
    rpcParams: Record<string, unknown>,
    httpFallbackUrl: string
  ): Promise<{ data: T; via: 'device_ws' | 'simulator_http' | 'cache' }> {
    const cacheKey = `${rpcMethod}:${httpFallbackUrl}`;

    // 1. Try on-device nocturned WebSocket if connected or explicitly requested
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
      throw new Error('Waiting for MediaThang Android Companion via 127.0.0.1:5000');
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
