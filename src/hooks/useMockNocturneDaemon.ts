import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_THEME_TOKENS,
  getProviderCapabilities,
  PLAYLISTS,
  THEME_PRESETS,
  TRACKS,
} from '../data/catalog';
import { ALL_PROVIDERS, PROVIDER_META } from '../components/ProviderLogo';
import { deviceTransport, isDeviceBuild } from '../services/deviceTransport';
import { extractArtworkColors } from '../utils/extractArtworkColors';
import { useInfoFeeds } from './useInfoFeeds';
import { useWeatherFeed } from './useWeatherFeed';
import type {
  DaemonConnectionState,
  DaemonEventEntry,
  DeviceTransportStatus,
  DisplayOrientation,
  DisplaySettings,
  HomeAssistantConfig,
  KioskView,
  NormalizedPlaylist,
  NormalizedTrack,
  PomodoroBlock,
  PomodoroConfig,
  PresetActionOption,
  PresetBindings,
  PresetSlot,
  ProviderId,
  SearchInputMode,
  ThemePreset,
  ThemeTokens,
  TransportMode,
  YouTubeStage,
} from '../types/provider';

const STORAGE_KEYS = {
  provider: 'nocturne_yt_active_provider',
  ytmStage: 'nocturne_yt_stage',
  searchMode: 'nocturne_yt_search_mode',
  orientation: 'nocturne_yt_orientation',
  tokens: 'nocturne_yt_theme_tokens',
  pomodoro: 'nocturne_yt_pomodoro_config',
  display: 'nocturne_yt_display_settings',
  homeAssistant: 'nocturne_yt_home_assistant',
  presetBindings: 'nocturne_yt_preset_bindings',
};

export const PRESET_ACTION_OPTIONS: PresetActionOption[] = [
  { view: 'now_playing', label: 'Media Player', shortLabel: 'Media' },
  { view: 'clock', label: 'Dashboard Clock', shortLabel: 'Clock' },
  { view: 'weather', label: 'Weather Glance', shortLabel: 'Weather' },
  { view: 'settings', label: 'Device Menu', shortLabel: 'Menu' },
  { view: 'apps', label: 'Apps Launcher', shortLabel: 'Apps' },
  { view: 'browse', label: 'Browse Library', shortLabel: 'Browse' },
  { view: 'search', label: 'Search', shortLabel: 'Search' },
  { view: 'queue', label: 'Up Next Queue', shortLabel: 'Queue' },
  { view: 'vinyl', label: 'Vinyl Player', shortLabel: 'Vinyl' },
  { view: 'pomodoro', label: 'Pomodoro Timer', shortLabel: 'Timer' },
  { view: 'home_assistant', label: 'Home Assistant', shortLabel: 'Home' },
  { view: 'stocks', label: 'Stock Ticker', shortLabel: 'Stocks' },
  { view: 'flights', label: 'Flight Tracker', shortLabel: 'Flights' },
  { view: 'rss', label: 'News Feed', shortLabel: 'News' },
  { view: 'sports', label: 'Sports Scores', shortLabel: 'Sports' },
];

const DEFAULT_PRESET_BINDINGS: PresetBindings = {
  1: 'now_playing',
  2: 'clock',
  3: 'weather',
  4: 'settings',
};

const VALID_PRESET_VIEWS = new Set<KioskView>(PRESET_ACTION_OPTIONS.map((o) => o.view));

const DEFAULT_POMODORO_CONFIG: PomodoroConfig = {
  focusBlocks: 1,
  focusMinutes: 30,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  audioNotify: true,
};

const DEFAULT_DISPLAY_SETTINGS: DisplaySettings = {
  brightnessPercent: 92,
  nightDimMode: 'auto',
  idleScreensaverEnabled: true,
  idleTimeoutSec: 60,
  podcastSkipMode: 'auto',
  nowPlayingStyle: 'cover',
};

const DEFAULT_HOME_ASSISTANT_CONFIG: HomeAssistantConfig = {
  baseUrl: '',
  actions: [
    {
      id: 'ha-garage',
      label: 'Garage Door',
      subtitle: 'Main bay opener',
      icon: 'garage',
      webhookId: 'car_thing_toggle_garage',
      active: false,
      activeLabel: 'Open',
      inactiveLabel: 'Closed',
    },
    {
      id: 'ha-driveway',
      label: 'Driveway Lights',
      subtitle: 'Exterior floodlights',
      icon: 'lights',
      webhookId: 'car_thing_driveway_lights',
      active: false,
      activeLabel: 'On',
      inactiveLabel: 'Off',
    },
    {
      id: 'ha-porch-lock',
      label: 'Front Porch Lock',
      subtitle: 'Entry deadbolt',
      icon: 'lock',
      webhookId: 'car_thing_porch_lock',
      active: true,
      activeLabel: 'Locked',
      inactiveLabel: 'Unlocked',
    },
    {
      id: 'ha-arrive-home',
      label: 'Arrive Home Scene',
      subtitle: 'Lights + entry HVAC',
      icon: 'home',
      webhookId: 'car_thing_arrive_home',
      active: false,
      activeLabel: 'Active',
      inactiveLabel: 'Ready',
    },
  ],
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function buildPomodoroBlocks(cfg: PomodoroConfig): PomodoroBlock[] {
  return [
    {
      index: 0,
      type: 'focus',
      label: 'Focus',
      focusNumber: 1,
      durationSec: Math.max(1, cfg.focusMinutes) * 60,
    },
  ];
}

function playGentleBellChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.7);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.72);
  } catch {
    // Ignore autoplay restrictions when AudioContext cannot start
  }
}

function formatIdleTimeoutLabel(sec: number): string {
  if (sec >= 300) return '5 min';
  return `${sec}s`;
}

export function resolveProviderFromBridge(
  rawProvider?: string,
  packageName?: string
): ProviderId | null {
  if (rawProvider && ALL_PROVIDERS.includes(rawProvider as ProviderId)) {
    return rawProvider as ProviderId;
  }
  const pkg = (packageName ?? '').toLowerCase();
  if (!pkg) return null;
  if (pkg.includes('youtube.music')) return 'youtube_music';
  if (pkg.includes('youtube')) return 'youtube';
  if (pkg.includes('spotify')) return 'spotify';
  if (pkg.includes('pandora')) return 'pandora';
  if (pkg.includes('amazon.mp3') || pkg.includes('amazon.music')) return 'amazon_music';
  if (pkg.includes('tidal')) return 'tidal';
  if (pkg.includes('audible')) return 'audible';
  if (pkg.includes('soundcloud')) return 'soundcloud';
  return null;
}

export function useMockNocturneDaemon() {
  const deviceMode = isDeviceBuild();
  const [provider, setProviderState] = useState<ProviderId>(() => {
    const saved = readStorage<ProviderId>(STORAGE_KEYS.provider, 'youtube_music');
    return ALL_PROVIDERS.includes(saved) ? saved : 'youtube_music';
  });
  const [ytmStage, setYtmStageState] = useState<YouTubeStage>(() =>
    readStorage<YouTubeStage>(STORAGE_KEYS.ytmStage, 'stage_b')
  );
  const [searchMode, setSearchModeState] = useState<SearchInputMode>(() => {
    const saved = readStorage<SearchInputMode>(STORAGE_KEYS.searchMode, 'companion');
    return saved === 'keyboard' ? 'keyboard' : 'companion';
  });
  const [orientation, setOrientationState] = useState<DisplayOrientation>(() =>
    readStorage<DisplayOrientation>(STORAGE_KEYS.orientation, 'landscape')
  );
  const [themeTokens, setThemeTokensState] = useState<ThemeTokens>(() => {
    const migrationKey = 'mediathang_default_theme_v3';
    const thorMigrationKey = 'mediathang_thor_love_thunder_v1';
    try {
      let saved = readStorage<ThemeTokens>(STORAGE_KEYS.tokens, DEFAULT_THEME_TOKENS);
      if (!window.localStorage.getItem(migrationKey)) {
        window.localStorage.setItem(migrationKey, '1');
        if (!saved.themeId || saved.themeId === 'nocturne-adaptive' || saved.themeId === 'mediathang-signature') {
          window.localStorage.setItem(STORAGE_KEYS.tokens, JSON.stringify(DEFAULT_THEME_TOKENS));
          saved = DEFAULT_THEME_TOKENS;
        }
      }
      if (!window.localStorage.getItem(thorMigrationKey)) {
        window.localStorage.setItem(thorMigrationKey, '1');
        if (saved.themeId === 'thor-asgard') {
          const updatedThor = THEME_PRESETS.find((p) => p.id === 'thor-asgard')?.tokens;
          if (updatedThor) {
            window.localStorage.setItem(STORAGE_KEYS.tokens, JSON.stringify(updatedThor));
            return updatedThor;
          }
        }
      }
      return saved;
    } catch {
      return DEFAULT_THEME_TOKENS;
    }
  });
  const [pomodoroConfig, setPomodoroConfigState] = useState<PomodoroConfig>(() => {
    const saved = readStorage<PomodoroConfig>(STORAGE_KEYS.pomodoro, DEFAULT_POMODORO_CONFIG);
    const migKey = 'mediathang_pomo_30m_v1';
    try {
      if (!window.localStorage.getItem(migKey)) {
        window.localStorage.setItem(migKey, '1');
        if (saved.focusMinutes === 25) {
          const upgraded = { ...saved, focusBlocks: 1, focusMinutes: 30 };
          window.localStorage.setItem(STORAGE_KEYS.pomodoro, JSON.stringify(upgraded));
          return upgraded;
        }
      }
    } catch {
      // Ignore storage failures
    }
    return saved;
  });
  const [displaySettings, setDisplaySettingsState] = useState<DisplaySettings>(() => ({
    ...DEFAULT_DISPLAY_SETTINGS,
    ...readStorage<Partial<DisplaySettings>>(STORAGE_KEYS.display, {}),
  }));
  const [homeAssistant, setHomeAssistantState] = useState<HomeAssistantConfig>(() => {
    const saved = readStorage<HomeAssistantConfig | null>(STORAGE_KEYS.homeAssistant, null);
    if (!saved || !Array.isArray(saved.actions) || saved.actions.length === 0) {
      return DEFAULT_HOME_ASSISTANT_CONFIG;
    }
    return saved;
  });
  const [presetBindings, setPresetBindingsState] = useState<PresetBindings>(() => {
    const saved = readStorage<Partial<PresetBindings>>(STORAGE_KEYS.presetBindings, {});
    return {
      1: saved[1] && VALID_PRESET_VIEWS.has(saved[1]) ? saved[1] : DEFAULT_PRESET_BINDINGS[1],
      2: saved[2] && VALID_PRESET_VIEWS.has(saved[2]) ? saved[2] : DEFAULT_PRESET_BINDINGS[2],
      3: saved[3] && VALID_PRESET_VIEWS.has(saved[3]) ? saved[3] : DEFAULT_PRESET_BINDINGS[3],
      4: saved[4] && VALID_PRESET_VIEWS.has(saved[4]) ? saved[4] : DEFAULT_PRESET_BINDINGS[4],
    };
  });

  const [connectionState, setConnectionState] = useState<DaemonConnectionState>(() => {
    if (!deviceMode) return 'connected';
    return deviceTransport.getStatus().phoneConnected ? 'empty' : 'disconnected';
  });
  const [activeView, setActiveView] = useState<KioskView>('now_playing');
  const [liveTrack, setLiveTrack] = useState<NormalizedTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(() => !deviceMode);
  const [positionMs, setPositionMs] = useState<number>(() => (deviceMode ? 0 : 48000));
  const [volume, setVolume] = useState<number>(74);
  const [shuffle, setShuffle] = useState<boolean>(false);
  const [repeat, setRepeat] = useState<'off' | 'all' | 'one'>('off');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [dialIndex, setDialIndex] = useState<number>(0);
  const [flightCycleSignal, setFlightCycleSignal] = useState<{ seq: number; delta: number }>({
    seq: 0,
    delta: 0,
  });
  const [sportsExpandSignal, setSportsExpandSignal] = useState<number>(0);
  const [likedOverrides, setLikedOverrides] = useState<Record<string, boolean>>({});
  const [activeTrackByProvider, setActiveTrackByProvider] = useState<Record<ProviderId, string>>({
    youtube_music: 'ytm-1',
    youtube: 'yt-1',
    spotify: 'sp-1',
    pandora: 'pan-1',
    amazon_music: 'amz-1',
    tidal: 'tid-1',
    audible: 'aud-1',
    soundcloud: 'sc-1',
  });
  const [transportStatus, setTransportStatus] = useState<DeviceTransportStatus>(() =>
    deviceTransport.getStatus()
  );
  const [lastHandoffIntent, setLastHandoffIntent] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [pausedIdleSec, setPausedIdleSec] = useState<number>(0);
  const [idleScreensaverActive, setIdleScreensaverActive] = useState<boolean>(false);
  const [events, setEvents] = useState<DaemonEventEntry[]>([
    {
      id: 'init-1',
      timestamp: new Date().toLocaleTimeString([], { hour12: false }),
      source: 'ws:5000',
      message: 'MediaThang bridge ready (127.0.0.1:5055 · 8 Android 14 audio/video apps)',
    },
  ]);

  const providerRef = useRef<ProviderId>(provider);
  const artworkSeqRef = useRef<number>(0);
  useEffect(() => {
    providerRef.current = provider;
  }, [provider]);

  useEffect(() => deviceTransport.subscribe(setTransportStatus), []);

  // Pomodoro state (clean-room port inspired by grahamplace/pomodoro-thing v0.10.1)
  const pomodoroBlocks = useMemo(
    () => buildPomodoroBlocks(pomodoroConfig),
    [pomodoroConfig]
  );
  const [pomodoroBlockIndex, setPomodoroBlockIndex] = useState<number>(0);
  const [pomodoroRemainingSec, setPomodoroRemainingSec] = useState<number>(
    () => pomodoroConfig.focusMinutes * 60
  );
  const [pomodoroRunning, setPomodoroRunning] = useState<boolean>(false);

  const currentPomodoroBlock =
    pomodoroBlocks[pomodoroBlockIndex % Math.max(1, pomodoroBlocks.length)] ??
    pomodoroBlocks[0];

  const toastTimerRef = useRef<number | null>(null);

  const pushToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 2600);
  }, []);

  const logEvent = useCallback(
    (source: DaemonEventEntry['source'], message: string) => {
      const entry: DaemonEventEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toLocaleTimeString([], { hour12: false }),
        source,
        message,
      };
      setEvents((prev) => [entry, ...prev].slice(0, 14));
    },
    []
  );

  const logWeatherEvent = useCallback(
    (message: string) => {
      logEvent('android:rfcomm', message);
    },
    [logEvent]
  );

  const weather = useWeatherFeed(logWeatherEvent, pushToast);
  const infoFeeds = useInfoFeeds(weather.location, activeView, logWeatherEvent, pushToast);

  // Listen to live Bluetooth SPP <-> WebSocket bridge events (media.now_playing + bridge.status)
  useEffect(() => {
    return deviceTransport.subscribeEvents((evt) => {
      if (evt.event === 'bridge.status') {
        if (evt.phoneConnected) {
          if (deviceMode) {
            setConnectionState((prev) => (prev === 'disconnected' ? 'empty' : prev));
          }
          pushToast('Android Connected');
          logEvent('android:rfcomm', `Bluetooth SPP connected (${evt.devicePath ?? 'Android'})`);
        } else {
          if (deviceMode) {
            setLiveTrack(null);
            setIsPlaying(false);
            setPositionMs(0);
            setConnectionState('disconnected');
          }
          logEvent('android:rfcomm', 'Bluetooth SPP disconnected from Android');
        }
        return;
      }

      if (evt.event === 'media.now_playing') {
        const incomingProvider =
          resolveProviderFromBridge(evt.provider, evt.packageName) ?? providerRef.current;
        const meta = PROVIDER_META[incomingProvider];

        // Auto-switch the active Car Thing media provider whenever a new app plays on Android
        if (incomingProvider !== providerRef.current) {
          providerRef.current = incomingProvider;
          setProviderState(incomingProvider);
          setSearchQuery('');
          setDialIndex(0);
          pushToast(`Switched to ${meta.name}`);
          logEvent(
            'android:rfcomm',
            `Auto-switched media provider -> ${meta.name} (${evt.packageName ?? incomingProvider})`
          );
        }

        const durationMs = Math.max(0, Number(evt.durationMs) || 0);
        const rawPos = Math.max(0, Number(evt.positionMs) || 0);
        const clampedPos = durationMs > 0 ? Math.min(durationMs, rawPos) : rawPos;
        const title = evt.title?.trim() || 'Now Playing';
        const artist = evt.artist?.trim() || evt.appLabel?.trim() || meta.name;
        const album = evt.album?.trim() || evt.appLabel?.trim() || meta.name;

        const artworkDataUrl = evt.artJpegBase64
          ? `data:image/jpeg;base64,${evt.artJpegBase64}`
          : '';
        const nextTrackId = `live-${incomingProvider}-${title}-${artist}`;

        const nextTrackObj: NormalizedTrack = {
          id: nextTrackId,
          title,
          artist,
          album,
          durationMs,
          artworkUrl: artworkDataUrl,
          dominantColor: meta.brandAccent,
          secondaryColor: '#0B0F17',
          provider: incomingProvider,
          externalUri: '',
          isLongForm:
            incomingProvider === 'audible' ||
            meta.isLongFormDefault ||
            durationMs >= 15 * 60 * 1000,
        };

        setLiveTrack(nextTrackObj);

        // Dynamically extract album art colors so Auto Album Art adapts to real tracks
        const seq = ++artworkSeqRef.current;
        if (artworkDataUrl) {
          void extractArtworkColors(artworkDataUrl, meta.brandAccent, '#0B0F17').then((palette) => {
            if (artworkSeqRef.current !== seq) return;
            setLiveTrack((prev) => {
              if (!prev || prev.id !== nextTrackId) return prev;
              if (
                prev.dominantColor === palette.dominantColor &&
                prev.secondaryColor === palette.secondaryColor
              ) {
                return prev;
              }
              return {
                ...prev,
                dominantColor: palette.dominantColor,
                secondaryColor: palette.secondaryColor,
              };
            });
          });
        }

        setConnectionState('connected');
        setIsPlaying(Boolean(evt.isPlaying));
        setPositionMs(clampedPos);
        if (evt.isPlaying) {
          setPausedIdleSec(0);
          setIdleScreensaverActive(false);
        }
        if (typeof evt.volumePercent === 'number' && !Number.isNaN(evt.volumePercent)) {
          setVolume(Math.max(0, Math.min(100, Math.round(evt.volumePercent))));
        }
        logEvent(
          'android:rfcomm',
          `${meta.name} ${evt.isPlaying ? '▶' : '❚❚'} ${title} — ${artist}`
        );
      }
    });
  }, [deviceMode, pushToast, logEvent]);

  // Hardening: if user opens Now Playing or Vinyl view on Car Thing while phone is connected
  // with no track loaded yet, automatically ask the Android companion for a fresh MediaSession snapshot.
  useEffect(() => {
    if (
      deviceMode &&
      (activeView === 'now_playing' || activeView === 'vinyl') &&
      transportStatus.phoneConnected &&
      !liveTrack
    ) {
      deviceTransport.dispatchFireAndForget('media.request_snapshot', {});
    }
  }, [deviceMode, activeView, transportStatus.phoneConnected, liveTrack]);

  const setTransportMode = useCallback(
    (mode: TransportMode) => {
      deviceTransport.setMode(mode);
      const label =
        mode === 'device_ws'
          ? 'Device WS (127.0.0.1:5055)'
          : mode === 'simulator_http'
            ? 'Simulator HTTP'
            : 'Auto (WS -> HTTP)';
      pushToast(`Transport -> ${label}`);
      logEvent('ws:5000', `Feed transport mode -> ${label}`);
    },
    [pushToast, logEvent]
  );

  const applyThemePreset = useCallback(
    (preset: ThemePreset) => {
      setThemeTokensState({ ...preset.tokens });
      pushToast(`Theme -> ${preset.name}`);
      logEvent('provider', `Applied theme "${preset.name}" (${preset.inspiration})`);
    },
    [pushToast, logEvent]
  );

  const toggleBackdropMode = useCallback(() => {
    setThemeTokensState((prev) => {
      const nextMode = prev.backdropMode === 'theme_palette' ? 'album_art' : 'theme_palette';
      pushToast(
        nextMode === 'theme_palette'
          ? 'Backdrop -> Theme Colorway'
          : 'Backdrop -> Album Art Adaptive'
      );
      logEvent('provider', `Backdrop mode -> ${nextMode}`);
      return { ...prev, backdropMode: nextMode };
    });
  }, [pushToast, logEvent]);

  const updateDisplaySettings = useCallback(
    (patch: Partial<DisplaySettings>, announce?: string) => {
      setDisplaySettingsState((prev) => ({ ...prev, ...patch }));
      if (announce) {
        pushToast(announce);
        logEvent('provider', announce);
      }
    },
    [pushToast, logEvent]
  );

  const setHomeAssistantBaseUrl = useCallback(
    (baseUrl: string) => {
      const clean = baseUrl.trim().replace(/\/+$/, '');
      setHomeAssistantState((prev) => ({ ...prev, baseUrl: clean }));
      pushToast(clean ? 'Home Assistant URL saved' : 'Home Assistant set to Demo mode');
      logEvent(
        'android:rfcomm',
        clean
          ? `Home Assistant webhook endpoint configured (${clean})`
          : 'Home Assistant switched to offline demo mode'
      );
    },
    [pushToast, logEvent]
  );

  const triggerHomeAssistantAction = useCallback(
    (actionId: string) => {
      const action = homeAssistant.actions.find((a) => a.id === actionId);
      if (!action) return;
      const nextActive = !action.active;

      setHomeAssistantState((prev) => ({
        ...prev,
        actions: prev.actions.map((item) =>
          item.id === actionId ? { ...item, active: nextActive } : item
        ),
      }));

      const stateText = nextActive ? action.activeLabel : action.inactiveLabel;
      const baseUrl = homeAssistant.baseUrl.trim();
      const isValidUrl = /^https?:\/\/.+/.test(baseUrl);

      if (isValidUrl && action.webhookId.trim()) {
        const endpoint = `${baseUrl}/api/webhook/${encodeURIComponent(action.webhookId.trim())}`;
        const relayedViaDevice = deviceTransport.dispatchFireAndForget(
          'feeds.home_assistant.webhook',
          {
            url: endpoint,
            baseUrl,
            webhookId: action.webhookId.trim(),
            actionId,
            state: stateText,
          }
        );
        if (!relayedViaDevice) {
          void fetch(endpoint, {
            method: 'POST',
            mode: 'no-cors',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ source: 'mediathang_car_thing', actionId, state: stateText }),
          }).catch(() => {
            // Local LAN / CORS responses are handled on the Android 14 companion in car deployment
          });
        }
        pushToast(`${action.label} -> ${stateText} (Webhook sent)`);
        logEvent(
          'android:rfcomm',
          `${relayedViaDevice ? 'SPP Relay' : 'POST'} ${endpoint} (${action.label}: ${stateText})`
        );
      } else {
        pushToast(`${action.label} -> ${stateText}`);
        logEvent(
          'android:rfcomm',
          `Home Assistant action "${action.label}" -> ${stateText} (configure URL for live webhook)`
        );
      }
    },
    [homeAssistant, pushToast, logEvent]
  );

  // Persist user preferences to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.provider, JSON.stringify(provider));
      window.localStorage.setItem(STORAGE_KEYS.ytmStage, JSON.stringify(ytmStage));
      window.localStorage.setItem(STORAGE_KEYS.searchMode, JSON.stringify(searchMode));
      window.localStorage.setItem(STORAGE_KEYS.orientation, JSON.stringify(orientation));
      window.localStorage.setItem(STORAGE_KEYS.tokens, JSON.stringify(themeTokens));
      window.localStorage.setItem(STORAGE_KEYS.pomodoro, JSON.stringify(pomodoroConfig));
      window.localStorage.setItem(STORAGE_KEYS.display, JSON.stringify(displaySettings));
      window.localStorage.setItem(STORAGE_KEYS.homeAssistant, JSON.stringify(homeAssistant));
    } catch {
      // Ignore storage quota errors in restricted sandboxes
    }
  }, [
    provider,
    ytmStage,
    searchMode,
    orientation,
    themeTokens,
    pomodoroConfig,
    displaySettings,
    homeAssistant,
  ]);

  // Sync CSS custom properties globally for the Car Thing display
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--nocturne-bg', themeTokens.bg);
    root.style.setProperty('--nocturne-accent-spotify', themeTokens.accentSpotify);
    root.style.setProperty('--nocturne-accent-ytm', themeTokens.accentYtm);
    root.style.setProperty('--nocturne-radius', `${themeTokens.radiusPx}px`);
    root.style.setProperty('--nocturne-art-radius', `${themeTokens.artRadiusPx}px`);
    root.style.setProperty('--nocturne-scrim-opacity', `${themeTokens.scrimOpacity}`);
    root.style.setProperty('--nocturne-transition-ms', `${themeTokens.transitionMs}ms`);
    root.style.setProperty('--nocturne-title-scale', `${themeTokens.titleScale}`);
  }, [themeTokens]);

  const providerTracks = useMemo<NormalizedTrack[]>(
    () =>
      TRACKS.filter((t) => t.provider === provider).map((t) => ({
        ...t,
        liked: likedOverrides[t.id] ?? t.liked ?? false,
      })),
    [provider, likedOverrides]
  );

  const providerPlaylists = useMemo<NormalizedPlaylist[]>(
    () => PLAYLISTS.filter((p) => p.provider === provider),
    [provider]
  );

  const capabilities = useMemo(
    () => getProviderCapabilities(provider, ytmStage),
    [provider, ytmStage]
  );

  const currentTrack = useMemo<NormalizedTrack | null>(() => {
    if (connectionState === 'empty' || connectionState === 'disconnected') return null;
    if (liveTrack) {
      return {
        ...liveTrack,
        liked: likedOverrides[liveTrack.id] ?? false,
      };
    }
    // Real Car Thing hardware never displays fake catalog tracks when idle/disconnected
    if (deviceMode) return null;
    const id = activeTrackByProvider[provider];
    return providerTracks.find((t) => t.id === id) ?? providerTracks[0] ?? null;
  }, [activeTrackByProvider, provider, providerTracks, connectionState, liveTrack, likedOverrides, deviceMode]);

  // Auto Night-Dimming using Open-Meteo sunrise/sunset when available, or local evening fallback
  const isNightDimActive = useMemo(() => {
    if (displaySettings.nightDimMode === 'night') return true;
    if (displaySettings.nightDimMode === 'day') return false;
    if (typeof weather.snapshot?.isDaylight === 'boolean') {
      return !weather.snapshot.isDaylight;
    }
    const hour = new Date().getHours();
    return hour < 6 || hour >= 19;
  }, [displaySettings.nightDimMode, weather.snapshot?.isDaylight]);

  // Effective display dimming opacity (0 = full brightness, max 0.68 dim overlay so text stays readable)
  const effectiveBrightnessPercent = useMemo(() => {
    const manual = Math.max(25, Math.min(100, displaySettings.brightnessPercent));
    return isNightDimActive ? Math.max(22, Math.round(manual * 0.62)) : manual;
  }, [displaySettings.brightnessPercent, isNightDimActive]);

  // Podcast / Audiobook Quick-Skip Mode (-15s / +30s)
  const isPodcastSkipActive = useMemo(() => {
    if (displaySettings.podcastSkipMode === 'always') return true;
    if (displaySettings.podcastSkipMode === 'off') return false;
    return Boolean(
      currentTrack?.isLongForm ||
        (currentTrack && currentTrack.durationMs >= 15 * 60 * 1000) ||
        PROVIDER_META[provider].isLongFormDefault
    );
  }, [displaySettings.podcastSkipMode, currentTrack, provider]);

  const filteredSearchTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return providerTracks;
    return providerTracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.album.toLowerCase().includes(q)
    );
  }, [providerTracks, searchQuery]);

  const selectTrack = useCallback(
    (track: NormalizedTrack, origin: 'ui' | 'companion' | 'preset' = 'ui') => {
      const meta = PROVIDER_META[track.provider];
      if (track.externalUri) {
        deviceTransport.dispatchFireAndForget('provider.handoff', { uri: track.externalUri });
      }
      if (!deviceMode) {
        setActiveTrackByProvider((prev) => ({ ...prev, [track.provider]: track.id }));
        setPositionMs(0);
        setIsPlaying(true);
        setConnectionState('connected');
      }
      setIdleScreensaverActive(false);
      setActiveView('now_playing');

      if (track.provider === 'spotify') {
        setLastHandoffIntent(`spotify.player.play -> ${track.externalUri}`);
        logEvent('ws:5000', `Spotify playback command dispatched (${origin}): ${track.title}`);
      } else {
        const intentStr = `Intent(ACTION_VIEW, "${track.externalUri}") -> ${meta.androidPackage}`;
        setLastHandoffIntent(intentStr);
        logEvent(
          'android:rfcomm',
          `Handed off "${track.title}" to official ${meta.name} app (no stream extraction)`
        );
      }
    },
    [deviceMode, logEvent]
  );

  const nextTrack = useCallback(() => {
    const meta = PROVIDER_META[provider];
    const sent = deviceTransport.dispatchFireAndForget('media.control', { action: 'next' });
    setIdleScreensaverActive(false);
    if (liveTrack || deviceMode) {
      logEvent('android:rfcomm', `${meta.name} NEXT${sent ? ' (relayed to Android)' : ''}`);
      return;
    }
    if (!currentTrack || providerTracks.length === 0) return;
    const idx = providerTracks.findIndex((t) => t.id === currentTrack.id);
    const nextIdx = shuffle
      ? Math.floor(Math.random() * providerTracks.length)
      : (idx + 1) % providerTracks.length;
    const next = providerTracks[nextIdx];
    setActiveTrackByProvider((prev) => ({ ...prev, [provider]: next.id }));
    setPositionMs(0);
    setIsPlaying(true);
    logEvent(
      provider === 'spotify' ? 'ws:5000' : 'android:rfcomm',
      `${provider === 'spotify' ? 'Spotify' : `${meta.name} MediaSession`} NEXT -> ${next.title}`
    );
  }, [currentTrack, providerTracks, shuffle, provider, liveTrack, deviceMode, logEvent]);

  const previousTrack = useCallback(() => {
    const meta = PROVIDER_META[provider];
    const sent = deviceTransport.dispatchFireAndForget('media.control', { action: 'previous' });
    setIdleScreensaverActive(false);
    if (liveTrack || deviceMode) {
      logEvent('android:rfcomm', `${meta.name} PREV${sent ? ' (relayed to Android)' : ''}`);
      return;
    }
    if (!currentTrack || providerTracks.length === 0) return;
    if (positionMs > 4000) {
      setPositionMs(0);
      logEvent('ws:5000', `Restarted track: ${currentTrack.title}`);
      return;
    }
    const idx = providerTracks.findIndex((t) => t.id === currentTrack.id);
    const prevIdx = (idx - 1 + providerTracks.length) % providerTracks.length;
    const prevTrack = providerTracks[prevIdx];
    setActiveTrackByProvider((prev) => ({ ...prev, [provider]: prevTrack.id }));
    setPositionMs(0);
    setIsPlaying(true);
    logEvent(
      provider === 'spotify' ? 'ws:5000' : 'android:rfcomm',
      `${provider === 'spotify' ? 'Spotify' : `${meta.name} MediaSession`} PREV -> ${prevTrack.title}`
    );
  }, [currentTrack, positionMs, providerTracks, provider, liveTrack, deviceMode, logEvent]);

  const togglePlayPause = useCallback(() => {
    const meta = PROVIDER_META[provider];
    const sent = deviceTransport.dispatchFireAndForget('media.control', { action: 'toggle' });
    if (connectionState !== 'connected' && !sent) return;
    setIsPlaying((prev) => {
      const next = !prev;
      if (next) {
        setPausedIdleSec(0);
        setIdleScreensaverActive(false);
      }
      logEvent(
        provider === 'spotify' ? 'ws:5000' : 'android:rfcomm',
        `${provider === 'spotify' ? 'Spotify' : `${meta.name} MediaSession`} ${
          next ? 'PLAY' : 'PAUSE'
        }${sent ? ' (relayed)' : ''}`
      );
      return next;
    });
  }, [connectionState, provider, logEvent]);

  const seekTo = useCallback(
    (ms: number) => {
      if (!currentTrack) return;
      const clamped =
        currentTrack.durationMs > 0
          ? Math.max(0, Math.min(currentTrack.durationMs, ms))
          : Math.max(0, ms);
      setPositionMs(clamped);
      deviceTransport.dispatchFireAndForget('media.control', {
        action: 'seek_to',
        positionMs: clamped,
      });
    },
    [currentTrack]
  );

  const skipBySeconds = useCallback(
    (deltaSec: number) => {
      if (!currentTrack) return;
      deviceTransport.dispatchFireAndForget('media.control', {
        action: 'seek_delta',
        seekDeltaMs: deltaSec * 1000,
      });
      setPositionMs((prev) => {
        const next = prev + deltaSec * 1000;
        return currentTrack.durationMs > 0
          ? Math.max(0, Math.min(currentTrack.durationMs, next))
          : Math.max(0, next);
      });
      const label = deltaSec > 0 ? `+${deltaSec}s` : `${deltaSec}s`;
      pushToast(`Quick-Skip ${label}`);
      logEvent('android:rfcomm', `Podcast/Audiobook seek ${label} on "${currentTrack.title}"`);
    },
    [currentTrack, pushToast, logEvent]
  );

  const toggleLike = useCallback(() => {
    if (!currentTrack) return;
    setLikedOverrides((prev) => {
      const nextVal = !(prev[currentTrack.id] ?? currentTrack.liked ?? false);
      pushToast(nextVal ? 'Saved to Library' : 'Removed from Library');
      logEvent('provider', `${nextVal ? 'Liked' : 'Unliked'} "${currentTrack.title}"`);
      return { ...prev, [currentTrack.id]: nextVal };
    });
  }, [currentTrack, pushToast, logEvent]);

  const switchProvider = useCallback(
    (target?: ProviderId) => {
      const currentIdx = ALL_PROVIDERS.indexOf(provider);
      const next: ProviderId =
        target ?? ALL_PROVIDERS[(currentIdx + 1) % ALL_PROVIDERS.length];
      if (next === provider) return;
      const meta = PROVIDER_META[next];
      setProviderState(next);
      deviceTransport.dispatchFireAndForget('provider.launch', { provider: next });
      if (!deviceMode && !liveTrack) {
        setConnectionState('connected');
        setPositionMs(24000);
      }
      setSearchQuery('');
      setDialIndex(0);
      setIdleScreensaverActive(false);
      pushToast(`Active Provider -> ${meta.name}`);
      logEvent('provider', `Active provider switched to ${meta.name} (${meta.androidPackage})`);
    },
    [provider, deviceMode, liveTrack, pushToast, logEvent]
  );

  const setYtmStage = useCallback(
    (stage: YouTubeStage) => {
      setYtmStageState(stage);
      logEvent(
        'provider',
        `YouTube Music mode -> ${
          stage === 'stage_a'
            ? 'Basic Controls (Android MediaSession / AVRCP only)'
            : 'Full Companion (Companion Search + Official App Intent)'
        }`
      );
      pushToast(
        stage === 'stage_a'
          ? 'Basic Controls: Transport & Now Playing only'
          : 'Full Companion: Browse, Playlists & Search'
      );
    },
    [logEvent, pushToast]
  );

  const triggerScreensaverNow = useCallback(() => {
    setIsPlaying(false);
    setPausedIdleSec(displaySettings.idleTimeoutSec);
    setIdleScreensaverActive(true);
    setActiveView('clock');
    pushToast('Idle Screensaver -> Parked Clock');
    logEvent('provider', 'Idle Screensaver manually previewed (Parked Clock)');
  }, [displaySettings.idleTimeoutSec, pushToast, logEvent]);

  // Persist Preset 1-4 bindings
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.presetBindings, JSON.stringify(presetBindings));
    } catch {
      // Ignore storage quota errors
    }
  }, [presetBindings]);

  const setPresetBinding = useCallback(
    (slot: PresetSlot, view: KioskView) => {
      if (!VALID_PRESET_VIEWS.has(view)) return;
      setPresetBindingsState((prev) => ({ ...prev, [slot]: view }));
      const meta = PRESET_ACTION_OPTIONS.find((o) => o.view === view);
      pushToast(`Preset ${slot} -> ${meta?.label ?? view}`);
      logEvent('hardware', `Preset button ${slot} reassigned to ${meta?.label ?? view}`);
    },
    [logEvent, pushToast]
  );

  const resetPresetBindings = useCallback(() => {
    setPresetBindingsState(DEFAULT_PRESET_BINDINGS);
    pushToast('Preset buttons 1–4 reset to defaults');
    logEvent('hardware', 'Preset buttons 1–4 reset to default mapping');
  }, [logEvent, pushToast]);

  // Customizable Hardware Preset Buttons 1-4
  const triggerPreset = useCallback(
    (slot: PresetSlot) => {
      const targetView = presetBindings[slot] ?? DEFAULT_PRESET_BINDINGS[slot];
      const meta = PRESET_ACTION_OPTIONS.find((o) => o.view === targetView);
      const label = meta?.label ?? targetView;
      setIdleScreensaverActive(false);
      setActiveView(targetView);
      setDialIndex(0);
      pushToast(`Preset ${slot}: ${label}`);
      logEvent('hardware', `Preset button ${slot} -> ${label}`);
    },
    [presetBindings, logEvent, pushToast]
  );

  const selectPlaylist = useCallback(
    (playlist: NormalizedPlaylist) => {
      const firstTrack = providerTracks.find((t) => t.id === playlist.trackIds[0]);
      if (firstTrack) {
        selectTrack(firstTrack, 'ui');
        pushToast(`Playing ${playlist.title}`);
      }
    },
    [providerTracks, selectTrack, pushToast]
  );

  // Pomodoro controls
  const selectPomodoroBlock = useCallback(
    (index: number) => {
      const total = pomodoroBlocks.length;
      if (total === 0) return;
      const safeIdx = ((index % total) + total) % total;
      const nextBlock = pomodoroBlocks[safeIdx];
      setPomodoroBlockIndex(safeIdx);
      setPomodoroRemainingSec(nextBlock.durationSec);
      setPomodoroRunning(false);
      logEvent('provider', `Pomodoro -> ${nextBlock.label}`);
    },
    [pomodoroBlocks, logEvent]
  );

  const pomodoroTogglePlay = useCallback(() => {
    setPomodoroRunning((prev) => {
      const next = !prev;
      logEvent('provider', `Pomodoro ${next ? 'started' : 'paused'} (${currentPomodoroBlock.label})`);
      return next;
    });
  }, [currentPomodoroBlock.label, logEvent]);

  const pomodoroAdjustMinutes = useCallback(
    (deltaMinutes: number) => {
      setPomodoroRemainingSec((prev) => {
        const next = Math.max(60, Math.min(90 * 60, prev + deltaMinutes * 60));
        const sign = deltaMinutes > 0 ? `+${deltaMinutes}m` : `${deltaMinutes}m`;
        pushToast(`Pomodoro ${sign} (${Math.ceil(next / 60)}m left)`);
        return next;
      });
    },
    [pushToast]
  );

  const pomodoroResetBlock = useCallback(() => {
    setPomodoroRunning(false);
    setPomodoroRemainingSec(currentPomodoroBlock.durationSec);
    pushToast(`Reset ${currentPomodoroBlock.label}`);
  }, [currentPomodoroBlock, pushToast]);

  const updatePomodoroConfig = useCallback(
    (patch: Partial<PomodoroConfig>) => {
      setPomodoroConfigState((prev) => {
        const next: PomodoroConfig = { ...prev, ...patch };
        const rebuilt = buildPomodoroBlocks(next);
        const clampedIdx = Math.min(pomodoroBlockIndex, rebuilt.length - 1);
        setPomodoroBlockIndex(clampedIdx);
        setPomodoroRemainingSec(rebuilt[clampedIdx].durationSec);
        setPomodoroRunning(false);
        return next;
      });
    },
    [pomodoroBlockIndex]
  );

  const dialRotate = useCallback(
    (delta: number) => {
      logEvent('hardware', `Rotary dial ${delta > 0 ? 'CW (+1)' : 'CCW (-1)'}`);
      if (activeView === 'pomodoro') {
        pomodoroAdjustMinutes(delta > 0 ? 1 : -1);
      } else if (activeView === 'clock') {
        skipBySeconds(delta > 0 ? 30 : -15);
      } else if (activeView === 'flights') {
        setFlightCycleSignal((prev) => ({ seq: prev.seq + 1, delta: delta > 0 ? 1 : -1 }));
      } else if (activeView === 'rss') {
        infoFeeds.rss.stepHeadline(delta > 0 ? 1 : -1);
      } else if (activeView === 'now_playing' || activeView === 'vinyl') {
        deviceTransport.dispatchFireAndForget('media.volume', { delta: delta > 0 ? 1 : -1 });
        setVolume((v) => {
          const next = Math.max(0, Math.min(100, v + delta * 5));
          pushToast(`Volume ${next}%`);
          return next;
        });
      } else {
        setDialIndex((prev) => {
          const maxLen =
            activeView === 'browse'
              ? providerPlaylists.length
              : activeView === 'queue'
                ? providerTracks.length
                : activeView === 'search'
                  ? filteredSearchTracks.length
                  : activeView === 'sports'
                    ? infoFeeds.sports.games.length
                    : 4;
          if (maxLen <= 0) return 0;
          return (prev + delta + maxLen) % maxLen;
        });
      }
    },
    [
      activeView,
      pomodoroAdjustMinutes,
      skipBySeconds,
      infoFeeds.rss,
      infoFeeds.sports.games.length,
      providerPlaylists.length,
      providerTracks.length,
      filteredSearchTracks.length,
      logEvent,
      pushToast,
    ]
  );

  const dialPress = useCallback(() => {
    logEvent('hardware', `Dial press on view: ${activeView}`);
    if (idleScreensaverActive) {
      setIdleScreensaverActive(false);
      setActiveView('now_playing');
      return;
    }
    if (activeView === 'pomodoro') {
      pomodoroTogglePlay();
    } else if (activeView === 'clock') {
      togglePlayPause();
    } else if (activeView === 'rss') {
      infoFeeds.rss.togglePaused();
    } else if (activeView === 'sports') {
      setSportsExpandSignal((n) => n + 1);
    } else if (activeView === 'now_playing' || activeView === 'vinyl') {
      togglePlayPause();
    } else if (activeView === 'browse' && capabilities.playlists) {
      const target = providerPlaylists[dialIndex % Math.max(1, providerPlaylists.length)];
      if (target) selectPlaylist(target);
    } else if (activeView === 'queue' && capabilities.queue) {
      const target = providerTracks[dialIndex % Math.max(1, providerTracks.length)];
      if (target) selectTrack(target, 'ui');
    } else if (activeView === 'search' && capabilities.search) {
      const target =
        filteredSearchTracks[dialIndex % Math.max(1, filteredSearchTracks.length)];
      if (target) selectTrack(target, 'ui');
    }
  }, [
    activeView,
    idleScreensaverActive,
    pomodoroTogglePlay,
    infoFeeds.rss,
    togglePlayPause,
    capabilities,
    providerPlaylists,
    providerTracks,
    filteredSearchTracks,
    dialIndex,
    selectPlaylist,
    selectTrack,
    logEvent,
  ]);

  const toggleMenuPlayingApps = useCallback(() => {
    logEvent('hardware', 'Device Menu button pressed (Playing <-> Apps)');
    if (idleScreensaverActive) {
      setIdleScreensaverActive(false);
    }
    setDialIndex(0);
    setActiveView((prev) => (prev === 'now_playing' || prev === 'vinyl' ? 'apps' : 'now_playing'));
  }, [idleScreensaverActive, logEvent]);

  const rebootDevice = useCallback(() => {
    logEvent('hardware', 'Device Menu held > 8s -> Rebooting Car Thing');
    deviceTransport.dispatchFireAndForget('device.reboot', { reason: 'menu_long_press_8s' });
    pushToast('Rebooting Car Thing...');
  }, [logEvent, pushToast]);

  const backPress = useCallback(() => {
    logEvent('hardware', 'Back button pressed');
    if (idleScreensaverActive) {
      setIdleScreensaverActive(false);
      setActiveView('now_playing');
      setDialIndex(0);
      return;
    }
    if (
      activeView === 'vinyl' ||
      activeView === 'clock' ||
      activeView === 'weather' ||
      activeView === 'pomodoro' ||
      activeView === 'home_assistant' ||
      activeView === 'stocks' ||
      activeView === 'flights' ||
      activeView === 'rss' ||
      activeView === 'sports'
    ) {
      setActiveView('apps');
      setDialIndex(0);
    } else if (activeView !== 'now_playing') {
      setActiveView('now_playing');
      setDialIndex(0);
    } else {
      setActiveView('browse');
      setDialIndex(0);
    }
  }, [activeView, idleScreensaverActive, logEvent]);

  const retryConnection = useCallback(() => {
    deviceTransport.connectWs();
    const sent = deviceTransport.dispatchFireAndForget('media.request_snapshot', {});
    if (deviceMode) {
      pushToast(sent ? 'Requested live track from Android' : 'Reconnecting to Car Thing bridge...');
      logEvent('ws:5000', 'Requested fresh Bluetooth SPP snapshot from Android');
      return;
    }
    setConnectionState('loading');
    logEvent('ws:5000', 'Reconnecting to MediaThang bridge / phone companion...');
    window.setTimeout(() => {
      setConnectionState('connected');
      pushToast('Reconnected to Android 14');
      logEvent('ws:5000', 'Session restored cleanly');
    }, 650);
  }, [deviceMode, logEvent, pushToast]);

  // Playback progress ticker (1s interval when connected and playing)
  useEffect(() => {
    if (!isPlaying || connectionState !== 'connected' || !currentTrack) return;
    const interval = window.setInterval(() => {
      setPositionMs((prev) => {
        if (currentTrack.durationMs > 0 && prev + 1000 >= currentTrack.durationMs) {
          if (repeat === 'one') return 0;
          return currentTrack.durationMs;
        }
        return prev + 1000;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isPlaying, connectionState, currentTrack, repeat]);

  // Auto-advance mock catalog only in desktop simulator (real Android handles track changes natively)
  useEffect(() => {
    if (
      !deviceMode &&
      !liveTrack &&
      currentTrack &&
      currentTrack.durationMs > 0 &&
      isPlaying &&
      positionMs >= currentTrack.durationMs
    ) {
      nextTrack();
    }
  }, [deviceMode, liveTrack, positionMs, currentTrack, isPlaying, nextTrack]);

  // Idle Screensaver / Parked Clock Fallback countdown while paused
  useEffect(() => {
    if (
      !displaySettings.idleScreensaverEnabled ||
      isPlaying ||
      connectionState !== 'connected' ||
      activeView === 'clock' ||
      activeView === 'settings'
    ) {
      setPausedIdleSec(0);
      return;
    }

    const timer = window.setInterval(() => {
      setPausedIdleSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [
    displaySettings.idleScreensaverEnabled,
    isPlaying,
    connectionState,
    activeView,
  ]);

  useEffect(() => {
    if (
      !displaySettings.idleScreensaverEnabled ||
      isPlaying ||
      connectionState !== 'connected' ||
      activeView === 'clock' ||
      activeView === 'settings'
    ) {
      return;
    }
    if (pausedIdleSec >= displaySettings.idleTimeoutSec) {
      setIdleScreensaverActive(true);
      setActiveView('clock');
      pushToast(
        `Parked Clock fallback (${formatIdleTimeoutLabel(displaySettings.idleTimeoutSec)} paused)`
      );
      logEvent(
        'provider',
        `Idle screensaver activated after ${formatIdleTimeoutLabel(
          displaySettings.idleTimeoutSec
        )} paused`
      );
    }
  }, [
    pausedIdleSec,
    displaySettings.idleScreensaverEnabled,
    displaySettings.idleTimeoutSec,
    isPlaying,
    connectionState,
    activeView,
    pushToast,
    logEvent,
  ]);

  // Pomodoro countdown ticker (1s interval when running)
  useEffect(() => {
    if (!pomodoroRunning) return;
    const timer = window.setInterval(() => {
      setPomodoroRemainingSec((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [pomodoroRunning]);

  // Handle Focus timer completion
  useEffect(() => {
    if (!pomodoroRunning || pomodoroRemainingSec > 0) return;
    const focusBlock = pomodoroBlocks[0];
    if (pomodoroConfig.audioNotify) {
      playGentleBellChime();
    }
    pushToast('Focus session complete!');
    logEvent('android:rfcomm', 'Pomodoro focus session finished');
    setPomodoroBlockIndex(0);
    setPomodoroRemainingSec(focusBlock.durationSec);
    setPomodoroRunning(false);
  }, [
    pomodoroRunning,
    pomodoroRemainingSec,
    pomodoroBlockIndex,
    pomodoroBlocks,
    pomodoroConfig.audioNotify,
    pushToast,
    logEvent,
  ]);

  return {
    provider,
    switchProvider,
    ytmStage,
    setYtmStage,
    capabilities,
    connectionState,
    setConnectionState,
    activeView,
    setActiveView: (view: KioskView) => {
      if (view !== 'clock') setIdleScreensaverActive(false);
      setActiveView(view);
    },
    searchMode,
    setSearchMode: setSearchModeState,
    orientation,
    setOrientation: setOrientationState,
    themeTokens,
    setThemeTokens: setThemeTokensState,
    themePresets: THEME_PRESETS,
    applyThemePreset,
    toggleBackdropMode,
    resetThemeTokens: () => {
      setThemeTokensState(DEFAULT_THEME_TOKENS);
      pushToast('Theme reset to Album Art Adaptive');
    },
    displaySettings,
    updateDisplaySettings,
    isNightDimActive,
    effectiveBrightnessPercent,
    isPodcastSkipActive,
    pausedIdleSec,
    idleScreensaverActive,
    triggerScreensaverNow,
    homeAssistant,
    setHomeAssistantBaseUrl,
    triggerHomeAssistantAction,
    weather,
    infoFeeds,
    isPlaying,
    togglePlayPause,
    positionMs,
    seekTo,
    skipBySeconds,
    volume,
    setVolume,
    shuffle,
    setShuffle,
    repeat,
    cycleRepeat: () =>
      setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off')),
    pomodoroConfig,
    pomodoroBlocks,
    pomodoroBlockIndex,
    currentPomodoroBlock,
    pomodoroRemainingSec,
    pomodoroRunning,
    pomodoroTogglePlay,
    pomodoroPrevBlock: () => selectPomodoroBlock(pomodoroBlockIndex - 1),
    pomodoroNextBlock: () => selectPomodoroBlock(pomodoroBlockIndex + 1),
    selectPomodoroBlock,
    pomodoroAdjustMinutes,
    pomodoroResetBlock,
    updatePomodoroConfig,
    currentTrack,
    providerTracks,
    providerPlaylists,
    filteredSearchTracks,
    searchQuery,
    setSearchQuery,
    dialIndex,
    setDialIndex,
    flightCycleSignal,
    sportsExpandSignal,
    selectTrack,
    selectPlaylist,
    nextTrack,
    previousTrack,
    toggleLike,
    presetBindings,
    setPresetBinding,
    resetPresetBindings,
    presetActionOptions: PRESET_ACTION_OPTIONS,
    triggerPreset,
    dialRotate,
    dialPress,
    backPress,
    toggleMenuPlayingApps,
    rebootDevice,
    pushToast,
    retryConnection,
    lastHandoffIntent,
    toastMessage,
    events,
    transportStatus,
    setTransportMode,
    isLiveSession: Boolean(liveTrack),
    deviceMode,
  };
}
