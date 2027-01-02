/**
 * Regression-safe provider router hook for Nocturne's `packages/ui`.
 *
 * Destination in your Nocturne fork: `packages/ui/src/hooks/useMusicProvider.ts`
 *
 * Rules followed:
 * - Spotify stays on Nocturne's existing `useSpotifyWebSocket` path untouched.
 * - No `as any`, no `@ts-ignore`, no empty catch blocks (per repo `AGENTS.md`).
 * - Remembers the last active provider via `provider.active.set` persisted by
 *   `nocturned` (with localStorage fallback when running against mock dev mode).
 */

import { useCallback, useEffect, useState } from "react";

export type ProviderId = "spotify" | "youtube_music";

export type ProviderAvailability =
  | "ready"
  | "disconnected"
  | "rate_limited"
  | "unavailable";

export interface ProviderCapabilities {
  transport: boolean;
  search: boolean;
  browse: boolean;
  playlists: boolean;
  queue: boolean;
  artwork: boolean;
}

export interface NormalizedTrack {
  id: string;
  title: string;
  artists: Array<{ id: string; name: string }>;
  album?: { id: string; title: string; artworkUrl?: string };
  durationMs: number;
  artworkUrl?: string;
  provider: ProviderId;
  externalUri?: string;
}

export interface NormalizedPlaybackState {
  provider: ProviderId;
  availability: ProviderAvailability;
  capabilities: ProviderCapabilities;
  isPlaying: boolean;
  positionMs: number;
  shuffle: boolean;
  repeat: "off" | "context" | "track";
  track?: NormalizedTrack;
  updatedAtMs: number;
}

export interface DaemonRpcTransport {
  request<TResponse>(
    method: string,
    params?: Record<string, unknown>
  ): Promise<TResponse>;
  subscribe(
    topic: string,
    handler: (payload: unknown) => void
  ): () => void;
}

const STORAGE_KEY = "nocturne.activeProvider";

const DEFAULT_SPOTIFY_CAPS: ProviderCapabilities = {
  transport: true,
  search: true,
  browse: true,
  playlists: true,
  queue: true,
  artwork: true,
};

const DEFAULT_YTM_STAGE_A_CAPS: ProviderCapabilities = {
  transport: true,
  search: false,
  browse: false,
  playlists: false,
  queue: false,
  artwork: true,
};

function isProviderId(value: unknown): value is ProviderId {
  return value === "spotify" || value === "youtube_music";
}

function readLocalFallback(): ProviderId {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return isProviderId(saved) ? saved : "spotify";
  } catch (err) {
    console.warn("Unable to read cached provider preference:", err);
    return "spotify";
  }
}

export function useMusicProvider(transport: DaemonRpcTransport | null) {
  const [activeProvider, setActiveProvider] = useState<ProviderId>(() =>
    readLocalFallback()
  );
  const [availability, setAvailability] =
    useState<ProviderAvailability>("ready");
  const [capabilities, setCapabilities] = useState<ProviderCapabilities>(() =>
    activeProvider === "spotify" ? DEFAULT_SPOTIFY_CAPS : DEFAULT_YTM_STAGE_A_CAPS
  );
  const [playback, setPlayback] = useState<NormalizedPlaybackState | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!transport) return;
    let cancelled = false;

    transport
      .request<{
        provider: ProviderId;
        availability: ProviderAvailability;
        capabilities: ProviderCapabilities;
      }>("provider.active.get")
      .then((res) => {
        if (cancelled) return;
        if (isProviderId(res.provider)) {
          setActiveProvider(res.provider);
          setAvailability(res.availability);
          setCapabilities(res.capabilities);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load active provider");
        }
      });

    const unsubscribe = transport.subscribe("provider.state.changed", (payload) => {
      if (typeof payload !== "object" || payload === null) return;
      const candidate = payload as Partial<NormalizedPlaybackState>;
      if (isProviderId(candidate.provider)) {
        setActiveProvider(candidate.provider);
        if (candidate.availability) setAvailability(candidate.availability);
        if (candidate.capabilities) setCapabilities(candidate.capabilities);
        if (typeof candidate.isPlaying === "boolean") {
          setPlayback(candidate as NormalizedPlaybackState);
        }
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [transport]);

  const switchProvider = useCallback(
    async (target: ProviderId) => {
      setError(null);
      try {
        window.localStorage.setItem(STORAGE_KEY, target);
      } catch (err) {
        console.warn("Unable to cache active provider locally:", err);
      }

      if (!transport) {
        setActiveProvider(target);
        setCapabilities(
          target === "spotify" ? DEFAULT_SPOTIFY_CAPS : DEFAULT_YTM_STAGE_A_CAPS
        );
        return;
      }

      const res = await transport.request<{
        provider: ProviderId;
        availability: ProviderAvailability;
        capabilities: ProviderCapabilities;
      }>("provider.active.set", { provider: target });

      setActiveProvider(res.provider);
      setAvailability(res.availability);
      setCapabilities(res.capabilities);
    },
    [transport]
  );

  const sendTransportCommand = useCallback(
    async (
      action:
        | "play"
        | "pause"
        | "toggle_play_pause"
        | "next"
        | "previous"
        | "seek"
        | "open_external_uri",
      extra?: { positionMs?: number; uri?: string }
    ) => {
      if (!transport) return;
      await transport.request("provider.playback.command", {
        action,
        ...extra,
      });
    },
    [transport]
  );

  return {
    activeProvider,
    isSpotifyLegacyPath: activeProvider === "spotify",
    availability,
    capabilities,
    playback,
    error,
    switchProvider,
    sendTransportCommand,
  };
}
