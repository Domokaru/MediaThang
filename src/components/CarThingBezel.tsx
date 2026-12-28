import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  CloudSun,
  Disc3,
  Heart,
  LayoutGrid,
  ListMusic,
  LocateFixed,
  Moon,
  Palette,
  Pause,
  Plane,
  Play,
  RefreshCw,
  Repeat,
  Repeat1,
  RotateCcw,
  RotateCw,
  Rss,
  Search,
  Settings,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Smartphone,
  Sun,
  TrendingUp,
  Trophy,
  Volume2,
  WifiOff,
  AlertTriangle,
  AppWindow,
  X,
} from 'lucide-react';
import mediathangIcon from '../assets/mediathang-icon.png';
import { formatDuration, getAccessiblePalette } from '../data/catalog';
import { PRESET_WEATHER_LOCATIONS } from '../hooks/useWeatherFeed';
import type { useMockNocturneDaemon } from '../hooks/useMockNocturneDaemon';
import type {
  IdleTimeoutSeconds,
  NightDimMode,
  PodcastSkipMode,
  PresetSlot,
  SearchInputMode,
  ThemeCategory,
  TransportMode,
} from '../types/provider';
import { DeskthingApplets } from './DeskthingApplets';
import { InfoSettingsSubpages } from './InfoSettingsSubpages';
import { ALL_PROVIDERS, PROVIDER_META, ProviderLogo } from './ProviderLogo';

type DaemonController = ReturnType<typeof useMockNocturneDaemon>;

interface CarThingBezelProps {
  daemon: DaemonController;
  deviceOnly?: boolean;
}

const DIAL_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ⌫␣'.split('');
const COMPACT_KEYS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M', 'SPACE', 'DEL'],
];
const IDLE_TIMEOUT_STOPS: IdleTimeoutSeconds[] = [30, 60, 300];

function AlbumArtFrame({
  src,
  alt,
  dominantColor,
  sizeClass,
  radiusPx,
}: {
  src: string;
  alt: string;
  dominantColor: string;
  sizeClass: string;
  radiusPx: number;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed) {
    return (
      <div
        className={`${sizeClass} flex flex-col items-center justify-center border border-white/15 text-center p-4`}
        style={{
          borderRadius: `${radiusPx}px`,
          background: `linear-gradient(145deg, ${dominantColor}, #0B0F17)`,
        }}
      >
        <Disc3 className="w-10 h-10 text-white/75 mb-2" />
        <span className="text-xs text-white/80 line-clamp-2">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeClass} object-cover shadow-2xl shadow-black/40 select-none`}
      style={{ borderRadius: `${radiusPx}px` }}
    />
  );
}

export function CarThingBezel({ daemon, deviceOnly = false }: CarThingBezelProps) {
  const holdTimerRef = useRef<number | null>(null);
  const [providerDrawerOpen, setProviderDrawerOpen] = useState(false);
  const [menuSubpage, setMenuSubpage] = useState<
    | 'main'
    | 'providers'
    | 'presets_cfg'
    | 'themes'
    | 'weather'
    | 'display'
    | 'stocks_cfg'
    | 'flights_cfg'
    | 'rss_cfg'
    | 'sports_cfg'
  >('main');
  const [selectedPresetSlot, setSelectedPresetSlot] = useState<PresetSlot>(1);
  const [themeCategory, setThemeCategory] = useState<'All' | ThemeCategory>('All');
  const [cityInput, setCityInput] = useState('');

  useEffect(() => {
    if (daemon.activeView !== 'settings') {
      setMenuSubpage('main');
    }
  }, [daemon.activeView]);

  const activeMeta = PROVIDER_META[daemon.provider];

  const activeAccent =
    daemon.provider === 'youtube_music'
      ? daemon.themeTokens.accentYtm
      : daemon.provider === 'spotify'
        ? daemon.themeTokens.accentSpotify
        : activeMeta.brandAccent;

  const useThemePalette =
    daemon.themeTokens.backdropMode === 'theme_palette' &&
    Boolean(daemon.themeTokens.backdropPrimary);

  const dominantHex = useThemePalette
    ? (daemon.themeTokens.backdropPrimary ?? '#122242')
    : (daemon.currentTrack?.dominantColor ?? '#122242');
  const secondaryHex = useThemePalette
    ? (daemon.themeTokens.backdropSecondary ?? daemon.themeTokens.bg)
    : (daemon.currentTrack?.secondaryColor ?? '#0A0C10');

  const palette = useMemo(
    () => getAccessiblePalette(dominantHex, daemon.themeTokens.scrimOpacity),
    [dominantHex, daemon.themeTokens.scrimOpacity]
  );

  // Preserve Car Thing hardware keyboard bindings when not typing in an input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        daemon.dialRotate(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        daemon.dialRotate(-1);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        daemon.dialPress();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        if (providerDrawerOpen) {
          setProviderDrawerOpen(false);
        } else {
          daemon.backPress();
        }
      } else if (e.key === ' ') {
        e.preventDefault();
        daemon.togglePlayPause();
      } else if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') {
        setProviderDrawerOpen(false);
        daemon.triggerPreset(Number(e.key) as 1 | 2 | 3 | 4);
      } else if (e.key.toLowerCase() === 'p') {
        daemon.switchProvider();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [daemon, providerDrawerOpen]);

  const startProviderHold = () => {
    holdTimerRef.current = window.setTimeout(() => {
      holdTimerRef.current = null;
      setProviderDrawerOpen(false);
      daemon.switchProvider();
    }, 450);
  };

  const endProviderHold = () => {
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const progressPct =
    daemon.currentTrack && daemon.currentTrack.durationMs > 0
      ? Math.min(100, (daemon.positionMs / daemon.currentTrack.durationMs) * 100)
      : 0;

  const isPortrait = daemon.orientation === 'portrait';

  const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!daemon.currentTrack) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    daemon.seekTo(Math.round(ratio * daemon.currentTrack.durationMs));
  };

  const providerLabel = activeMeta.name;
  const dimOverlayOpacity = Math.max(
    0,
    Math.min(0.72, (100 - daemon.effectiveBrightnessPercent) / 100)
  );
  const idleStopIndex = Math.max(
    0,
    IDLE_TIMEOUT_STOPS.indexOf(daemon.displaySettings.idleTimeoutSec)
  );

  return (
    <div className={deviceOnly ? 'w-screen h-screen overflow-hidden' : 'flex flex-col items-center w-full'}>
      {/* Top Hardware Rail (Simulator only — hidden on real Car Thing kiosk build) */}
      {!deviceOnly && (
        <div
          className={`flex items-center justify-between px-5 mb-2 gap-2 ${
            isPortrait ? 'w-full max-w-[540px]' : 'w-full max-w-[920px]'
          }`}
        >
          <div className="flex items-center gap-2 overflow-x-auto">
            {([1, 2, 3, 4] as const).map((slot) => {
              const targetView = daemon.presetBindings[slot];
              const opt = daemon.presetActionOptions.find((o) => o.view === targetView);
              const shortLabel = opt?.shortLabel ?? targetView;
              const fullLabel = opt?.label ?? targetView;
              const active = daemon.activeView === targetView;
              return (
                <button
                  key={slot}
                  type="button"
                  onClick={() => {
                    setProviderDrawerOpen(false);
                    daemon.triggerPreset(slot);
                  }}
                  title={`Hardware Preset ${slot}: ${fullLabel} (Key ${slot})`}
                  className={`h-7 px-3.5 rounded-t-md border border-b-0 text-xs font-mono-tabular transition-colors cursor-pointer whitespace-nowrap shrink-0 active:translate-y-[1px] ${
                    active
                      ? 'bg-[#283246] border-slate-400 text-white'
                      : 'bg-[#1B202B] hover:bg-[#272F3F] border-[#2F3748] text-slate-300'
                  }`}
                >
                  {slot} · {shortLabel}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => {
              setProviderDrawerOpen(false);
              daemon.setActiveView(daemon.activeView === 'settings' ? 'now_playing' : 'settings');
            }}
            title="Hardware Menu / Settings Button"
            className="h-7 px-3.5 rounded-t-md bg-[#1B202B] hover:bg-[#272F3F] active:translate-y-[1px] border border-b-0 border-[#2F3748] text-xs text-slate-300 flex items-center gap-1.5 transition-transform cursor-pointer whitespace-nowrap shrink-0"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Device Menu</span>
          </button>
        </div>
      )}

      {/* Physical Car Thing Matte Bezel (bypassed in deviceOnly kiosk build) */}
      <div
        className={
          deviceOnly
            ? 'w-full h-full'
            : `relative bg-[#14171F] border border-[#2B3242] shadow-2xl shadow-black/70 p-4 sm:p-5 flex ${
                isPortrait
                  ? 'flex-col items-center gap-5 rounded-[28px] w-full max-w-[540px]'
                  : 'flex-col xl:flex-row items-center gap-5 rounded-[28px] w-full max-w-[940px]'
              }`
        }
      >
        {/* Display Viewport: 800x480 Landscape or 480x800 Portrait */}
        <div className={deviceOnly ? 'w-full h-full' : 'w-full overflow-x-auto flex justify-center'}>
          <div
            onWheel={(e) => {
              if (Math.abs(e.deltaY) > 10) {
                daemon.dialRotate(e.deltaY > 0 ? 1 : -1);
              }
            }}
            className={
              deviceOnly
                ? 'relative overflow-hidden select-none w-full h-full'
                : 'relative overflow-hidden shrink-0 select-none border border-white/10'
            }
            style={{
              width: deviceOnly ? '100%' : isPortrait ? '420px' : '740px',
              height: deviceOnly ? '100%' : isPortrait ? '640px' : '444px',
              borderRadius: deviceOnly ? '0px' : `${daemon.themeTokens.radiusPx}px`,
              backgroundColor: daemon.themeTokens.bg,
              backgroundImage:
                daemon.connectionState === 'connected' && daemon.currentTrack
                  ? `radial-gradient(circle at 22% 28%, ${dominantHex} 0%, ${secondaryHex} 52%, ${daemon.themeTokens.bg} 100%)`
                  : undefined,
              color: palette.foreground,
              transition: `background-color ${daemon.themeTokens.transitionMs}ms ease`,
            }}
          >
            {/* Measured Scrim Layer (No backdrop-filter blur -> meets aarch64 GPU budget) */}
            {daemon.connectionState === 'connected' && daemon.currentTrack && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background: palette.isLightBackdrop
                    ? `linear-gradient(180deg, rgba(255,255,255,0.18) 0%, rgba(255,255,255,0.42) 100%)`
                    : `linear-gradient(180deg, rgba(8,10,15,${(
                        daemon.themeTokens.scrimOpacity * 0.45
                      ).toFixed(2)}) 0%, rgba(8,10,15,${daemon.themeTokens.scrimOpacity.toFixed(
                        2
                      )}) 100%)`,
                }}
              />
            )}

            {/* Nickelodeon Green Slime Drip Effect (Static GPU-Safe Inline SVG, Zero Blur) */}
            {daemon.themeTokens.specialEffect === 'slime' && (
              <svg
                aria-hidden="true"
                viewBox="0 0 740 72"
                preserveAspectRatio="none"
                className="pointer-events-none absolute top-0 inset-x-0 w-full h-[54px] z-20"
              >
                <defs>
                  <linearGradient id="nickSlimeGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#8BFF3B" />
                    <stop offset="65%" stopColor="#52E81C" />
                    <stop offset="100%" stopColor="#2FB80B" />
                  </linearGradient>
                </defs>
                <path
                  d="M0,0 L740,0 L740,18 C726,18 724,44 712,44 C700,44 698,16 680,16 C664,16 660,56 646,56 C632,56 628,18 606,18 C584,18 578,34 562,34 C546,34 542,14 518,14 C498,14 494,64 478,64 C462,64 458,18 432,18 C408,18 402,38 386,38 C370,38 366,14 338,14 C318,14 314,52 298,52 C282,52 278,16 250,16 C228,16 222,30 206,30 C190,30 186,14 162,14 C142,14 138,60 122,60 C106,60 102,18 78,18 C58,18 54,42 40,42 C26,42 22,18 0,18 Z"
                  fill="url(#nickSlimeGrad)"
                  opacity="0.95"
                />
                <ellipse cx="122" cy="48" rx="4" ry="7" fill="#C9FF8E" opacity="0.7" />
                <ellipse cx="298" cy="41" rx="3.5" ry="6" fill="#C9FF8E" opacity="0.7" />
                <ellipse cx="478" cy="51" rx="4.5" ry="7.5" fill="#C9FF8E" opacity="0.7" />
                <ellipse cx="646" cy="45" rx="4" ry="6.5" fill="#C9FF8E" opacity="0.7" />
                <circle cx="478" cy="68" r="3" fill="#65F527" />
                <circle cx="122" cy="66" r="2.5" fill="#65F527" />
              </svg>
            )}

            {/* Kiosk Interior Layout */}
            <div className="relative z-10 flex flex-col h-full justify-between p-5">
              {/* Clean Kiosk Top Bar: Unboxed Music Provider Logo Switcher + Primary View Switch */}
              <div className="flex items-center justify-between gap-4 shrink-0">
                <button
                  type="button"
                  onClick={() => setProviderDrawerOpen((open) => !open)}
                  onMouseDown={startProviderHold}
                  onMouseUp={endProviderHold}
                  onMouseLeave={endProviderHold}
                  title={`Active provider: ${providerLabel} — Tap to choose app, hold or press P to cycle`}
                  aria-label={`Active music provider: ${providerLabel}. Tap to switch provider.`}
                  className="min-w-[44px] min-h-[44px] p-1 bg-transparent border-0 flex items-center justify-center transition-transform hover:scale-105 active:scale-95 cursor-pointer shrink-0 focus:outline-none"
                >
                  <ProviderLogo provider={daemon.provider} size={32} />
                </button>

                <nav className="flex items-center gap-1.5" aria-label="Car Thing sections">
                  {(
                    [
                      { id: 'now_playing', label: 'Playing', icon: Disc3 },
                      { id: 'browse', label: 'Browse', icon: LayoutGrid },
                      { id: 'search', label: 'Search', icon: Search },
                      { id: 'queue', label: 'Queue', icon: ListMusic },
                      { id: 'apps', label: 'Apps', icon: AppWindow },
                    ] as const
                  ).map((item) => {
                    const Icon = item.icon;
                    const isAppletChild =
                      item.id === 'apps' &&
                      (daemon.activeView === 'apps' ||
                        daemon.activeView === 'vinyl' ||
                        daemon.activeView === 'clock' ||
                        daemon.activeView === 'weather' ||
                        daemon.activeView === 'pomodoro' ||
                        daemon.activeView === 'home_assistant' ||
                        daemon.activeView === 'stocks' ||
                        daemon.activeView === 'flights' ||
                        daemon.activeView === 'rss' ||
                        daemon.activeView === 'sports');
                    const active = daemon.activeView === item.id || isAppletChild;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setProviderDrawerOpen(false);
                          daemon.setActiveView(item.id);
                          daemon.setDialIndex(0);
                        }}
                        className="min-h-[44px] px-3 rounded-lg flex items-center gap-1.5 text-xs font-medium transition-opacity cursor-pointer whitespace-nowrap shrink-0"
                        style={{
                          backgroundColor: active ? palette.foreground : 'transparent',
                          color: active
                            ? palette.isLightBackdrop
                              ? '#F8FAFC'
                              : '#0B0F17'
                            : palette.foreground,
                          opacity: active ? 1 : 0.82,
                        }}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        {!isPortrait && <span>{item.label}</span>}
                      </button>
                    );
                  })}
                </nav>
              </div>

              {/* Main Kiosk Content Area */}
              <div className="flex-1 min-h-0 flex items-center justify-center my-2">
                {daemon.connectionState === 'loading' ? (
                  <div className="flex flex-col items-center justify-center text-center gap-4 w-full max-w-md">
                    <div className="w-12 h-12 rounded-full border-2 border-white/25 border-t-white animate-spin" />
                    <div>
                      <p className="font-display text-xl font-semibold text-white">
                        Syncing with Android 14
                      </p>
                      <p className="text-sm text-slate-300 mt-1">
                        Waiting for {providerLabel} session state over 127.0.0.1:5000
                      </p>
                    </div>
                  </div>
                ) : daemon.connectionState === 'disconnected' ? (
                  <div className="flex flex-col items-center justify-center text-center gap-4 max-w-md px-4">
                    <WifiOff className="w-11 h-11 text-amber-400" />
                    <div>
                      <p className="font-display text-2xl font-bold text-white">
                        Phone Disconnected
                      </p>
                      <p className="text-sm text-slate-300 mt-1.5">
                        Bluetooth RFCOMM link to your Android 14 phone was interrupted. Audio stays
                        on your phone.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={daemon.retryConnection}
                      className="min-h-[48px] px-6 rounded-xl bg-white text-slate-950 font-semibold text-sm flex items-center gap-2 hover:bg-slate-200 cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>Reconnect Phone</span>
                    </button>
                  </div>
                ) : daemon.connectionState === 'provider_unavailable' ? (
                  <div className="flex flex-col items-center justify-center text-center gap-4 max-w-md px-4">
                    <AlertTriangle className="w-11 h-11 text-rose-400" />
                    <div>
                      <p className="font-display text-2xl font-bold text-white">
                        {providerLabel} Unavailable
                      </p>
                      <p className="text-sm text-slate-300 mt-1.5">
                        {daemon.provider === 'youtube_music'
                          ? 'Catalog adapter rate-limited or session expired. Basic Controls or Spotify remain available.'
                          : 'Spotify companion session did not respond before timeout.'}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={daemon.retryConnection}
                        className="min-h-[48px] px-5 rounded-xl bg-white/15 border border-white/20 text-white font-medium text-sm flex items-center gap-2 hover:bg-white/25 cursor-pointer"
                      >
                        <RefreshCw className="w-4 h-4" />
                        <span>Retry</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          daemon.switchProvider(
                            daemon.provider === 'youtube_music' ? 'spotify' : 'youtube_music'
                          )
                        }
                        className="min-h-[48px] px-5 rounded-xl bg-white text-slate-950 font-semibold text-sm cursor-pointer"
                      >
                        Switch to {daemon.provider === 'youtube_music' ? 'Spotify' : 'YouTube Music'}
                      </button>
                    </div>
                  </div>
                ) : daemon.connectionState === 'empty' || !daemon.currentTrack ? (
                  <div className="flex flex-col items-center justify-center text-center gap-4 max-w-md px-4">
                    <Disc3 className="w-11 h-11 text-slate-400" />
                    <div>
                      <p className="font-display text-2xl font-bold text-white">Nothing Playing</p>
                      <p className="text-sm text-slate-300 mt-1">
                        Start playback in {providerLabel} on your Android phone or choose a preset.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (daemon.providerTracks[0]) {
                          daemon.selectTrack(daemon.providerTracks[0], 'ui');
                        }
                      }}
                      className="min-h-[48px] px-6 rounded-xl bg-white text-slate-950 font-semibold text-sm cursor-pointer"
                    >
                      Resume First Track
                    </button>
                  </div>
                ) : daemon.activeView === 'now_playing' ? (
                  /* NOW PLAYING HERO SCREEN */
                  <div
                    key={daemon.currentTrack.id}
                    className={`nocturne-track-enter w-full h-full flex ${
                      isPortrait
                        ? 'flex-col items-center justify-center gap-5 text-center px-2'
                        : 'flex-row items-center gap-7 px-2'
                    }`}
                  >
                    <AlbumArtFrame
                      src={daemon.currentTrack.artworkUrl}
                      alt={`${daemon.currentTrack.album} by ${daemon.currentTrack.artist}`}
                      dominantColor={daemon.currentTrack.dominantColor}
                      sizeClass={isPortrait ? 'w-56 h-56 shrink-0' : 'w-[244px] h-[244px] shrink-0'}
                      radiusPx={daemon.themeTokens.artRadiusPx}
                    />

                    <div
                      className={`flex flex-col justify-between min-w-0 flex-1 ${
                        isPortrait ? 'w-full items-center' : 'h-[244px] py-1'
                      }`}
                    >
                      <div className={isPortrait ? 'w-full text-center' : 'text-left'}>
                        <h2
                          className="font-display font-bold tracking-tight leading-[1.12] line-clamp-2"
                          style={{
                            fontSize: `${Math.round(30 * daemon.themeTokens.titleScale)}px`,
                            color: palette.foreground,
                          }}
                        >
                          {daemon.currentTrack.title}
                        </h2>
                        <p
                          className="mt-2 text-lg font-medium truncate"
                          style={{ color: palette.mutedForeground }}
                        >
                          {daemon.currentTrack.artist}
                        </p>
                        <p
                          className="mt-0.5 text-sm truncate"
                          style={{ color: palette.mutedForeground, opacity: 0.85 }}
                        >
                          {daemon.currentTrack.album} · {activeMeta.transportHint}
                          {daemon.isPodcastSkipActive ? ' · Quick-Skip ±15s/30s' : ''}
                        </p>
                      </div>

                      {/* Thin Progress Bar + Tabular Timestamps */}
                      <div className="w-full my-3">
                        <div
                          onClick={handleProgressClick}
                          role="slider"
                          aria-label="Track progress"
                          aria-valuemin={0}
                          aria-valuemax={daemon.currentTrack.durationMs}
                          aria-valuenow={daemon.positionMs}
                          tabIndex={0}
                          className="w-full h-4 flex items-center cursor-pointer group"
                        >
                          <div
                            className="w-full h-1.5 rounded-full overflow-hidden"
                            style={{ backgroundColor: palette.surfaceOverlay }}
                          >
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${progressPct}%`,
                                backgroundColor: activeAccent,
                                transition: 'width 200ms linear',
                              }}
                            />
                          </div>
                        </div>
                        <div
                          className="flex items-center justify-between text-xs font-mono-tabular mt-0.5"
                          style={{ color: palette.mutedForeground }}
                        >
                          <span>{formatDuration(daemon.positionMs)}</span>
                          <span>
                            -{formatDuration(daemon.currentTrack.durationMs - daemon.positionMs)}
                          </span>
                        </div>
                      </div>

                      {/* Large Automotive Touch Targets (>= 48x48px) */}
                      <div className="flex items-center justify-between gap-2 w-full">
                        {daemon.isPodcastSkipActive ? (
                          <button
                            type="button"
                            onClick={daemon.previousTrack}
                            aria-label="Previous chapter or episode"
                            title="Previous chapter / episode"
                            className="min-w-[48px] min-h-[48px] rounded-full flex items-center justify-center transition-opacity cursor-pointer"
                            style={{
                              color: palette.mutedForeground,
                              backgroundColor: 'transparent',
                            }}
                          >
                            <SkipBack className="w-5 h-5" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => daemon.setShuffle(!daemon.shuffle)}
                            aria-label="Toggle shuffle"
                            className="min-w-[48px] min-h-[48px] rounded-full flex items-center justify-center transition-opacity cursor-pointer"
                            style={{
                              color: daemon.shuffle ? activeAccent : palette.mutedForeground,
                              backgroundColor: daemon.shuffle
                                ? palette.surfaceOverlay
                                : 'transparent',
                            }}
                          >
                            <Shuffle className="w-5 h-5" />
                          </button>
                        )}

                        {daemon.isPodcastSkipActive ? (
                          <button
                            type="button"
                            onClick={() => daemon.skipBySeconds(-15)}
                            aria-label="Rewind 15 seconds"
                            title="Rewind 15 seconds"
                            className="min-w-[58px] min-h-[52px] px-2.5 rounded-full flex items-center justify-center gap-1 text-xs font-mono-tabular font-bold transition-transform active:scale-95 cursor-pointer"
                            style={{
                              color: palette.foreground,
                              backgroundColor: palette.surfaceOverlay,
                            }}
                          >
                            <RotateCcw className="w-4 h-4 shrink-0" />
                            <span>15</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={daemon.previousTrack}
                            aria-label="Previous track"
                            className="min-w-[52px] min-h-[52px] rounded-full flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
                            style={{
                              color: palette.foreground,
                              backgroundColor: palette.surfaceOverlay,
                            }}
                          >
                            <SkipBack className="w-6 h-6 fill-current" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={daemon.togglePlayPause}
                          aria-label={daemon.isPlaying ? 'Pause' : 'Play'}
                          className="min-w-[60px] min-h-[60px] rounded-full flex items-center justify-center shadow-lg transition-transform active:scale-95 cursor-pointer"
                          style={{
                            backgroundColor: palette.foreground,
                            color: palette.isLightBackdrop ? '#F8FAFC' : '#0B0F17',
                          }}
                        >
                          {daemon.isPlaying ? (
                            <Pause className="w-7 h-7 fill-current" />
                          ) : (
                            <Play className="w-7 h-7 fill-current ml-0.5" />
                          )}
                        </button>

                        {daemon.isPodcastSkipActive ? (
                          <button
                            type="button"
                            onClick={() => daemon.skipBySeconds(30)}
                            aria-label="Skip forward 30 seconds"
                            title="Skip forward 30 seconds"
                            className="min-w-[58px] min-h-[52px] px-2.5 rounded-full flex items-center justify-center gap-1 text-xs font-mono-tabular font-bold transition-transform active:scale-95 cursor-pointer"
                            style={{
                              color: palette.foreground,
                              backgroundColor: palette.surfaceOverlay,
                            }}
                          >
                            <span>30</span>
                            <RotateCw className="w-4 h-4 shrink-0" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={daemon.nextTrack}
                            aria-label="Next track"
                            className="min-w-[52px] min-h-[52px] rounded-full flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
                            style={{
                              color: palette.foreground,
                              backgroundColor: palette.surfaceOverlay,
                            }}
                          >
                            <SkipForward className="w-6 h-6 fill-current" />
                          </button>
                        )}

                        {daemon.isPodcastSkipActive ? (
                          <button
                            type="button"
                            onClick={daemon.nextTrack}
                            aria-label="Next chapter or episode"
                            title="Next chapter / episode"
                            className="min-w-[48px] min-h-[48px] rounded-full flex items-center justify-center transition-opacity cursor-pointer"
                            style={{
                              color: palette.mutedForeground,
                              backgroundColor: 'transparent',
                            }}
                          >
                            <SkipForward className="w-5 h-5" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={daemon.toggleLike}
                            aria-label="Save track"
                            className="min-w-[48px] min-h-[48px] rounded-full flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
                            style={{
                              color: daemon.currentTrack.liked
                                ? activeAccent
                                : palette.mutedForeground,
                              backgroundColor: daemon.currentTrack.liked
                                ? palette.surfaceOverlay
                                : 'transparent',
                            }}
                          >
                            <Heart
                              className={`w-5 h-5 ${daemon.currentTrack.liked ? 'fill-current' : ''}`}
                            />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ) : daemon.activeView === 'browse' ? (
                  /* ART-GRID BROWSE & PLAYLISTS */
                  !daemon.capabilities.playlists ? (
                    <div className="flex flex-col items-center text-center max-w-md gap-4 px-4">
                      <Smartphone className="w-10 h-10" style={{ color: activeAccent }} />
                      <div>
                        <h3 className="font-display text-xl font-bold">
                          Basic Controls: Transport &amp; Now Playing Only
                        </h3>
                        <p className="text-sm mt-1.5" style={{ color: palette.mutedForeground }}>
                          Basic Controls reads metadata over standard Android 14 Bluetooth
                          MediaSession with zero unofficial API calls. Enable Full Companion to
                          preview Android companion playlists, or switch to Spotify.
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => daemon.setYtmStage('stage_b')}
                          className="min-h-[48px] px-5 rounded-xl font-semibold text-sm cursor-pointer"
                          style={{
                            backgroundColor: palette.foreground,
                            color: palette.isLightBackdrop ? '#F8FAFC' : '#0B0F17',
                          }}
                        >
                          Enable Full Companion
                        </button>
                        <button
                          type="button"
                          onClick={() => daemon.switchProvider('spotify')}
                          className="min-h-[48px] px-5 rounded-xl font-medium text-sm cursor-pointer"
                          style={{
                            backgroundColor: palette.surfaceOverlay,
                            color: palette.foreground,
                          }}
                        >
                          Switch to Spotify
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="w-full h-full flex flex-col justify-center">
                      <div
                        className={`grid gap-4 ${
                          isPortrait ? 'grid-cols-2' : 'grid-cols-4'
                        }`}
                      >
                        {daemon.providerPlaylists.map((pl, idx) => {
                          const focused = idx === daemon.dialIndex % daemon.providerPlaylists.length;
                          return (
                            <button
                              key={pl.id}
                              type="button"
                              onClick={() => daemon.selectPlaylist(pl)}
                              className="group text-left flex flex-col gap-2 p-2 rounded-xl transition-transform active:scale-[0.98] cursor-pointer"
                              style={{
                                backgroundColor: focused
                                  ? palette.surfaceOverlay
                                  : 'rgba(0,0,0,0.14)',
                                outline: focused ? `2px solid ${activeAccent}` : 'none',
                              }}
                            >
                              <div className="aspect-square w-full overflow-hidden">
                                <AlbumArtFrame
                                  src={pl.artworkUrl}
                                  alt={pl.title}
                                  dominantColor={pl.dominantColor}
                                  sizeClass="w-full h-full"
                                  radiusPx={Math.max(8, daemon.themeTokens.artRadiusPx - 4)}
                                />
                              </div>
                              <div className="min-w-0 px-0.5">
                                <p className="font-display text-sm font-semibold truncate">
                                  {pl.title}
                                </p>
                                <p
                                  className="text-xs truncate"
                                  style={{ color: palette.mutedForeground }}
                                >
                                  Playlist · {pl.trackIds.length} tracks
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )
                ) : daemon.activeView === 'search' ? (
                  /* 3-MODE AUTOMOTIVE SEARCH */
                  !daemon.capabilities.search ? (
                    <div className="flex flex-col items-center text-center max-w-md gap-4 px-4">
                      <Search className="w-10 h-10" style={{ color: activeAccent }} />
                      <div>
                        <h3 className="font-display text-xl font-bold">
                          Search Requires Full Companion Mode
                        </h3>
                        <p className="text-sm mt-1.5" style={{ color: palette.mutedForeground }}>
                          In Basic Controls, search directly on your Android 14 phone and use
                          MediaThang for glanceable Now Playing and skip/pause controls.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => daemon.setYtmStage('stage_b')}
                        className="min-h-[48px] px-5 rounded-xl font-semibold text-sm cursor-pointer"
                        style={{
                          backgroundColor: palette.foreground,
                          color: palette.isLightBackdrop ? '#F8FAFC' : '#0B0F17',
                        }}
                      >
                        Enable Full Companion
                      </button>
                    </div>
                  ) : (
                    <div className="w-full h-full flex flex-col gap-3 overflow-hidden">
                      {/* Search Input Mode Selector */}
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5">
                          {(
                            [
                              { id: 'companion', label: 'Phone Companion' },
                              { id: 'dial', label: 'Dial Picker' },
                              { id: 'keyboard', label: 'Touch Keys' },
                            ] as Array<{ id: SearchInputMode; label: string }>
                          ).map((mode) => (
                            <button
                              key={mode.id}
                              type="button"
                              onClick={() => daemon.setSearchMode(mode.id)}
                              className="min-h-[36px] px-3 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
                              style={{
                                backgroundColor:
                                  daemon.searchMode === mode.id
                                    ? palette.foreground
                                    : palette.surfaceOverlay,
                                color:
                                  daemon.searchMode === mode.id
                                    ? palette.isLightBackdrop
                                      ? '#F8FAFC'
                                      : '#0B0F17'
                                    : palette.foreground,
                              }}
                            >
                              {mode.label}
                            </button>
                          ))}
                        </div>

                        <div className="flex items-center gap-2 text-xs font-mono-tabular">
                          <span style={{ color: palette.mutedForeground }}>
                            Query: {daemon.searchQuery ? `"${daemon.searchQuery}"` : 'All tracks'}
                          </span>
                          {daemon.searchQuery && (
                            <button
                              type="button"
                              onClick={() => daemon.setSearchQuery('')}
                              className="underline cursor-pointer"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Mode-Specific Input Bar */}
                      {daemon.searchMode === 'companion' && (
                        <div
                          className="px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-3 text-xs"
                          style={{
                            backgroundColor: palette.surfaceOverlay,
                            border: `1px solid ${palette.borderColor}`,
                          }}
                        >
                          <span className="flex items-center gap-2">
                            <Smartphone className="w-4 h-4 shrink-0" />
                            <span>
                              Recommended: Type in the Android 14 Companion panel on the right —
                              results stream live below.
                            </span>
                          </span>
                        </div>
                      )}

                      {daemon.searchMode === 'dial' && (
                        <div className="flex items-center gap-1 overflow-x-auto py-1">
                          {DIAL_ALPHABET.map((ch, idx) => {
                            const focused = idx === daemon.dialIndex % DIAL_ALPHABET.length;
                            return (
                              <button
                                key={ch}
                                type="button"
                                onClick={() => {
                                  daemon.setDialIndex(idx);
                                  if (ch === '⌫') {
                                    daemon.setSearchQuery((q) => q.slice(0, -1));
                                  } else if (ch === '␣') {
                                    daemon.setSearchQuery((q) => q + ' ');
                                  } else {
                                    daemon.setSearchQuery((q) => q + ch.toLowerCase());
                                  }
                                }}
                                className="min-w-[34px] h-[36px] rounded-md text-xs font-mono-tabular font-semibold shrink-0 cursor-pointer"
                                style={{
                                  backgroundColor: focused ? activeAccent : palette.surfaceOverlay,
                                  color: focused ? '#FFFFFF' : palette.foreground,
                                }}
                              >
                                {ch}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {daemon.searchMode === 'keyboard' && (
                        <div className="flex flex-col gap-1">
                          {COMPACT_KEYS.map((row, rIdx) => (
                            <div key={rIdx} className="flex items-center justify-center gap-1">
                              {row.map((key) => (
                                <button
                                  key={key}
                                  type="button"
                                  onClick={() => {
                                    if (key === 'DEL') {
                                      daemon.setSearchQuery((q) => q.slice(0, -1));
                                    } else if (key === 'SPACE') {
                                      daemon.setSearchQuery((q) => q + ' ');
                                    } else {
                                      daemon.setSearchQuery((q) => q + key.toLowerCase());
                                    }
                                  }}
                                  className="h-[34px] px-2.5 min-w-[32px] rounded-md text-xs font-medium cursor-pointer"
                                  style={{
                                    backgroundColor: palette.surfaceOverlay,
                                    color: palette.foreground,
                                  }}
                                >
                                  {key}
                                </button>
                              ))}
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Art-Tile Search Results */}
                      <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-2.5 pr-1">
                        {daemon.filteredSearchTracks.length === 0 ? (
                          <div className="col-span-full flex items-center justify-center text-sm opacity-80 py-6">
                            No {providerLabel} matches for &ldquo;{daemon.searchQuery}&rdquo;
                          </div>
                        ) : (
                          daemon.filteredSearchTracks.map((track) => (
                            <button
                              key={track.id}
                              type="button"
                              onClick={() => daemon.selectTrack(track, 'ui')}
                              className="flex items-center gap-2.5 p-2 rounded-xl text-left transition-transform active:scale-[0.98] cursor-pointer min-h-[56px]"
                              style={{
                                backgroundColor: palette.surfaceOverlay,
                                border:
                                  daemon.currentTrack?.id === track.id
                                    ? `1px solid ${activeAccent}`
                                    : `1px solid transparent`,
                              }}
                            >
                              <AlbumArtFrame
                                src={track.artworkUrl}
                                alt={track.title}
                                dominantColor={track.dominantColor}
                                sizeClass="w-11 h-11 shrink-0"
                                radiusPx={8}
                              />
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-semibold truncate">{track.title}</p>
                                <p
                                  className="text-[11px] truncate"
                                  style={{ color: palette.mutedForeground }}
                                >
                                  {track.artist}
                                </p>
                              </div>
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  )
                ) : daemon.activeView === 'queue' ? (
                  /* QUEUE VIEW */
                  <div className="w-full h-full flex flex-col gap-2 overflow-y-auto pr-1">
                    {daemon.providerTracks.map((track, idx) => {
                      const active = daemon.currentTrack?.id === track.id;
                      const focused = idx === daemon.dialIndex % daemon.providerTracks.length;
                      return (
                        <button
                          key={track.id}
                          type="button"
                          onClick={() => daemon.selectTrack(track, 'ui')}
                          className="w-full min-h-[54px] px-3 py-2 rounded-xl flex items-center justify-between gap-3 text-left cursor-pointer"
                          style={{
                            backgroundColor: active
                              ? palette.surfaceOverlay
                              : 'rgba(0,0,0,0.14)',
                            outline: focused ? `2px solid ${activeAccent}` : 'none',
                          }}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <AlbumArtFrame
                              src={track.artworkUrl}
                              alt={track.title}
                              dominantColor={track.dominantColor}
                              sizeClass="w-10 h-10 shrink-0"
                              radiusPx={6}
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold truncate">{track.title}</p>
                              <p
                                className="text-xs truncate"
                                style={{ color: palette.mutedForeground }}
                              >
                                {track.artist} · {track.album}
                              </p>
                            </div>
                          </div>
                          <span
                            className="text-xs font-mono-tabular shrink-0"
                            style={{ color: palette.mutedForeground }}
                          >
                            {active ? 'Now' : formatDuration(track.durationMs)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : daemon.activeView === 'apps' ||
                  daemon.activeView === 'vinyl' ||
                  daemon.activeView === 'clock' ||
                  daemon.activeView === 'weather' ||
                  daemon.activeView === 'pomodoro' ||
                  daemon.activeView === 'home_assistant' ||
                  daemon.activeView === 'stocks' ||
                  daemon.activeView === 'flights' ||
                  daemon.activeView === 'rss' ||
                  daemon.activeView === 'sports' ? (
                  <DeskthingApplets
                    daemon={daemon}
                    palette={palette}
                    activeAccent={activeAccent}
                    isPortrait={isPortrait}
                    onOpenSettingsSubpage={(sub) => {
                      daemon.setActiveView('settings');
                      setMenuSubpage(sub);
                    }}
                  />
                ) : (
                  /* DEVICE MENU (PRESET 4) WITH PROVIDERS, DISPLAY/SCREENSAVER, THEMES & WEATHER SUBMENUS */
                  menuSubpage === 'providers' ? (
                    <div className="w-full h-full flex flex-col gap-2.5 overflow-hidden">
                      <div className="flex items-center justify-between gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setMenuSubpage('main')}
                          className="min-h-[38px] px-3 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                          style={{
                            backgroundColor: palette.surfaceOverlay,
                            color: palette.foreground,
                          }}
                        >
                          <ChevronLeft className="w-4 h-4" />
                          <span>Menu</span>
                        </button>
                        <div className="text-xs font-display font-semibold">
                          Media Provider
                        </div>
                        <span
                          className="text-[11px] font-mono-tabular"
                          style={{ color: palette.mutedForeground }}
                        >
                          Android 14 Bridge
                        </span>
                      </div>

                      <div
                        className={`flex-1 min-h-0 overflow-y-auto grid gap-2 pr-1 ${
                          isPortrait ? 'grid-cols-1' : 'grid-cols-2'
                        }`}
                      >
                        {ALL_PROVIDERS.map((pid) => {
                          const meta = PROVIDER_META[pid];
                          const selected = daemon.provider === pid;
                          return (
                            <button
                              key={pid}
                              type="button"
                              onClick={() => daemon.switchProvider(pid)}
                              className="min-h-[60px] p-2.5 rounded-xl text-left flex items-center gap-3 transition-transform active:scale-[0.98] cursor-pointer"
                              style={{
                                backgroundColor: palette.surfaceOverlay,
                                border: selected
                                  ? `2px solid ${meta.brandAccent}`
                                  : `1px solid ${palette.borderColor}`,
                              }}
                            >
                              <ProviderLogo provider={pid} size={32} className="shrink-0" />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-1.5">
                                  <span className="font-display text-sm font-semibold truncate">
                                    {meta.name}
                                  </span>
                                  {selected && (
                                    <Check
                                      className="w-4 h-4 shrink-0"
                                      style={{ color: meta.brandAccent }}
                                    />
                                  )}
                                </div>
                                <p
                                  className="text-[11px] truncate"
                                  style={{ color: palette.mutedForeground }}
                                >
                                  {meta.transportHint}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : menuSubpage === 'display' ? (
                    <div className="w-full h-full flex flex-col gap-2.5 overflow-y-auto pr-1 max-w-xl mx-auto">
                      <div className="flex items-center justify-between gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setMenuSubpage('main')}
                          className="min-h-[38px] px-3 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                          style={{
                            backgroundColor: palette.surfaceOverlay,
                            color: palette.foreground,
                          }}
                        >
                          <ChevronLeft className="w-4 h-4" />
                          <span>Menu</span>
                        </button>
                        <div className="text-xs font-display font-semibold">
                          Display &amp; Screensaver
                        </div>
                        <button
                          type="button"
                          onClick={daemon.triggerScreensaverNow}
                          className="min-h-[38px] px-3 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap"
                          style={{
                            backgroundColor: palette.surfaceOverlay,
                            color: palette.foreground,
                          }}
                        >
                          Test Clock
                        </button>
                      </div>

                      {/* Auto Night-Dimming & Ambient Brightness */}
                      <div
                        className="rounded-xl p-3 flex flex-col gap-2.5"
                        style={{
                          backgroundColor: palette.surfaceOverlay,
                          border: `1px solid ${palette.borderColor}`,
                        }}
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div>
                            <div className="text-xs font-display font-semibold flex items-center gap-1.5">
                              {daemon.isNightDimActive ? (
                                <Moon className="w-3.5 h-3.5" />
                              ) : (
                                <Sun className="w-3.5 h-3.5" />
                              )}
                              <span>Auto Night-Dimming &amp; Brightness</span>
                            </div>
                            <div
                              className="text-[11px]"
                              style={{ color: palette.mutedForeground }}
                            >
                              {daemon.isNightDimActive
                                ? `Night dim active · Effective ${daemon.effectiveBrightnessPercent}%`
                                : `Daylight brightness · Effective ${daemon.effectiveBrightnessPercent}%`}
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            {(
                              [
                                { id: 'auto', label: 'Auto' },
                                { id: 'day', label: 'Day' },
                                { id: 'night', label: 'Night' },
                              ] as Array<{ id: NightDimMode; label: string }>
                            ).map((m) => (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() =>
                                  daemon.updateDisplaySettings(
                                    { nightDimMode: m.id },
                                    `Night-Dim -> ${m.label}`
                                  )
                                }
                                className="min-h-[34px] px-2.5 rounded-lg text-xs font-semibold cursor-pointer"
                                style={{
                                  backgroundColor:
                                    daemon.displaySettings.nightDimMode === m.id
                                      ? activeAccent
                                      : 'rgba(0,0,0,0.22)',
                                  color:
                                    daemon.displaySettings.nightDimMode === m.id
                                      ? '#FFFFFF'
                                      : palette.foreground,
                                }}
                              >
                                {m.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <span
                            className="text-[11px] font-mono-tabular w-16 shrink-0"
                            style={{ color: palette.mutedForeground }}
                          >
                            Level {daemon.displaySettings.brightnessPercent}%
                          </span>
                          <input
                            type="range"
                            min={25}
                            max={100}
                            step={5}
                            aria-label="Screen brightness percentage"
                            value={daemon.displaySettings.brightnessPercent}
                            onChange={(e) =>
                              daemon.updateDisplaySettings({
                                brightnessPercent: Number(e.target.value),
                              })
                            }
                            className="flex-1 accent-white cursor-pointer"
                          />
                        </div>
                      </div>

                      {/* Idle Screensaver / Parked Clock Fallback */}
                      <div
                        className="rounded-xl p-3 flex flex-col gap-2.5"
                        style={{
                          backgroundColor: palette.surfaceOverlay,
                          border: `1px solid ${palette.borderColor}`,
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-display font-semibold">
                              Idle Screensaver / Parked Clock
                            </div>
                            <div
                              className="text-[11px]"
                              style={{ color: palette.mutedForeground }}
                            >
                              Switch to Dashboard Clock after paused playback timeout
                            </div>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={daemon.displaySettings.idleScreensaverEnabled}
                            onClick={() => {
                              const next = !daemon.displaySettings.idleScreensaverEnabled;
                              daemon.updateDisplaySettings(
                                { idleScreensaverEnabled: next },
                                `Idle Screensaver ${next ? 'On' : 'Off'}`
                              );
                            }}
                            className="min-h-[36px] px-3.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
                            style={{
                              backgroundColor: daemon.displaySettings.idleScreensaverEnabled
                                ? activeAccent
                                : 'rgba(0,0,0,0.25)',
                              color: daemon.displaySettings.idleScreensaverEnabled
                                ? '#FFFFFF'
                                : palette.foreground,
                            }}
                          >
                            {daemon.displaySettings.idleScreensaverEnabled ? 'On' : 'Off'}
                          </button>
                        </div>

                        <div
                          className={`flex flex-col gap-1 transition-opacity ${
                            daemon.displaySettings.idleScreensaverEnabled
                              ? 'opacity-100'
                              : 'opacity-45 pointer-events-none'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[11px] font-mono-tabular">
                            <span style={{ color: palette.mutedForeground }}>
                              Paused Delay Slider
                            </span>
                            <span>
                              {daemon.displaySettings.idleTimeoutSec === 300
                                ? '5 minutes'
                                : `${daemon.displaySettings.idleTimeoutSec} seconds`}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={2}
                            step={1}
                            disabled={!daemon.displaySettings.idleScreensaverEnabled}
                            aria-label="Idle screensaver paused timeout"
                            value={idleStopIndex}
                            onChange={(e) => {
                              const stop = IDLE_TIMEOUT_STOPS[Number(e.target.value)] ?? 60;
                              daemon.updateDisplaySettings(
                                { idleTimeoutSec: stop },
                                `Parked Clock delay -> ${stop === 300 ? '5 min' : `${stop}s`}`
                              );
                            }}
                            className="w-full accent-white cursor-pointer"
                          />
                          <div
                            className="flex items-center justify-between text-[10px] font-mono-tabular"
                            style={{ color: palette.mutedForeground }}
                          >
                            <span>30 seconds</span>
                            <span>60 seconds</span>
                            <span>5 minutes</span>
                          </div>
                        </div>
                      </div>

                      {/* Podcast / Audiobook Quick-Skip Mode */}
                      <div
                        className="rounded-xl p-3 flex items-center justify-between gap-2 flex-wrap"
                        style={{
                          backgroundColor: palette.surfaceOverlay,
                          border: `1px solid ${palette.borderColor}`,
                        }}
                      >
                        <div>
                          <div className="text-xs font-display font-semibold">
                            Podcast / Audiobook Quick-Skip (-15s / +30s)
                          </div>
                          <div className="text-[11px]" style={{ color: palette.mutedForeground }}>
                            Auto activates for Audible &amp; tracks over 15 min
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          {(
                            [
                              { id: 'auto', label: 'Auto' },
                              { id: 'always', label: 'Always' },
                              { id: 'off', label: 'Off' },
                            ] as Array<{ id: PodcastSkipMode; label: string }>
                          ).map((mode) => (
                            <button
                              key={mode.id}
                              type="button"
                              onClick={() =>
                                daemon.updateDisplaySettings(
                                  { podcastSkipMode: mode.id },
                                  `Quick-Skip -> ${mode.label}`
                                )
                              }
                              className="min-h-[34px] px-2.5 rounded-lg text-xs font-semibold cursor-pointer"
                              style={{
                                backgroundColor:
                                  daemon.displaySettings.podcastSkipMode === mode.id
                                    ? activeAccent
                                    : 'rgba(0,0,0,0.22)',
                                color:
                                  daemon.displaySettings.podcastSkipMode === mode.id
                                    ? '#FFFFFF'
                                    : palette.foreground,
                              }}
                            >
                              {mode.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* On-Device Feed Transport (127.0.0.1:5000 WS -> Android SPP vs Simulator HTTP) */}
                      <div
                        className="rounded-xl p-3 flex items-center justify-between gap-2 flex-wrap"
                        style={{
                          backgroundColor: palette.surfaceOverlay,
                          border: `1px solid ${palette.borderColor}`,
                        }}
                      >
                        <div>
                          <div className="text-xs font-display font-semibold">
                            On-Device Feed Transport
                          </div>
                          <div className="text-[11px]" style={{ color: palette.mutedForeground }}>
                            {daemon.transportStatus.wsConnected
                              ? 'Connected to nocturned (127.0.0.1:5000 -> Bluetooth SPP)'
                              : 'Auto failover: WS 127.0.0.1:5000 on device, HTTP in simulator'}
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          {(
                            [
                              { id: 'auto', label: 'Auto' },
                              { id: 'device_ws', label: 'WS :5000' },
                              { id: 'simulator_http', label: 'Sim HTTP' },
                            ] as Array<{ id: TransportMode; label: string }>
                          ).map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => daemon.setTransportMode(m.id)}
                              className="min-h-[34px] px-2.5 rounded-lg text-xs font-semibold cursor-pointer"
                              style={{
                                backgroundColor:
                                  daemon.transportStatus.mode === m.id
                                    ? activeAccent
                                    : 'rgba(0,0,0,0.22)',
                                color:
                                  daemon.transportStatus.mode === m.id
                                    ? '#FFFFFF'
                                    : palette.foreground,
                              }}
                            >
                              {m.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : menuSubpage === 'themes' ? (
                    <div className="w-full h-full flex flex-col gap-2 overflow-hidden">
                      <div className="flex items-center justify-between gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setMenuSubpage('main')}
                          className="min-h-[34px] px-2.5 rounded-lg text-xs font-medium flex items-center gap-1 cursor-pointer shrink-0"
                          style={{
                            backgroundColor: palette.surfaceOverlay,
                            color: palette.foreground,
                          }}
                        >
                          <ChevronLeft className="w-4 h-4" />
                          <span>Menu</span>
                        </button>

                        {/* Inline Theme Category Filters */}
                        <div className="flex-1 min-w-0 flex items-center justify-center gap-1 overflow-x-auto">
                          {(
                            [
                              'All',
                              'Movies & TV',
                              'Holidays',
                              'Sports',
                              'Parks & Travel',
                            ] as const
                          ).map((cat) => {
                            const selectedCat = themeCategory === cat;
                            return (
                              <button
                                key={cat}
                                type="button"
                                onClick={() => setThemeCategory(cat)}
                                className="min-h-[30px] px-2 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                                style={{
                                  backgroundColor: selectedCat ? activeAccent : palette.surfaceOverlay,
                                  color: selectedCat ? '#FFFFFF' : palette.foreground,
                                }}
                              >
                                {cat}
                              </button>
                            );
                          })}
                        </div>

                        <button
                          type="button"
                          onClick={daemon.toggleBackdropMode}
                          className="min-h-[34px] px-2.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
                          style={{
                            backgroundColor: palette.surfaceOverlay,
                            color: palette.foreground,
                          }}
                        >
                          {useThemePalette ? 'Backdrop: Theme' : 'Backdrop: Art'}
                        </button>
                      </div>

                      <div
                        className={`flex-1 min-h-0 overflow-y-auto grid gap-2 pr-1 ${
                          isPortrait ? 'grid-cols-1' : 'grid-cols-2'
                        }`}
                      >
                        {daemon.themePresets
                          .filter(
                            (preset) =>
                              themeCategory === 'All' || preset.category === themeCategory
                          )
                          .map((preset) => {
                            const isSelected =
                              (daemon.themeTokens.themeId ?? 'mediathang-signature') === preset.id;
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() => daemon.applyThemePreset(preset)}
                                className="min-h-[54px] px-2.5 py-2 rounded-xl text-left flex items-center gap-3 transition-transform active:scale-[0.98] cursor-pointer"
                                style={{
                                  backgroundColor: palette.surfaceOverlay,
                                  border: isSelected
                                    ? `2px solid ${activeAccent}`
                                    : `1px solid ${palette.borderColor}`,
                                }}
                              >
                                {/* Swatch Preview */}
                                <div
                                  className="w-10 h-10 rounded-lg shrink-0 flex items-end justify-end p-1 border border-white/15 relative overflow-hidden"
                                  style={{
                                    background: `linear-gradient(135deg, ${
                                      preset.tokens.backdropPrimary ?? preset.tokens.bg
                                    } 0%, ${preset.tokens.bg} 100%)`,
                                  }}
                                >
                                  {preset.tokens.specialEffect === 'slime' && (
                                    <span
                                      className="absolute top-0 inset-x-0 h-2.5 rounded-b-md"
                                      style={{ backgroundColor: '#65F527' }}
                                    />
                                  )}
                                  <span className="flex items-center gap-0.5 relative z-10">
                                    <span
                                      className="w-2 h-2 rounded-full"
                                      style={{ backgroundColor: preset.tokens.accentYtm }}
                                    />
                                    <span
                                      className="w-2 h-2 rounded-full"
                                      style={{ backgroundColor: preset.tokens.accentSpotify }}
                                    />
                                  </span>
                                </div>

                                <div className="min-w-0 flex-1 flex items-center justify-between gap-1.5">
                                  <span className="font-display text-sm font-semibold truncate">
                                    {preset.name}
                                  </span>
                                  {isSelected && (
                                    <Check
                                      className="w-4 h-4 shrink-0"
                                      style={{ color: activeAccent }}
                                    />
                                  )}
                                </div>
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  ) : menuSubpage === 'weather' ? (
                    <div className="w-full h-full flex flex-col justify-between gap-3 max-w-xl mx-auto">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setMenuSubpage('main')}
                          className="min-h-[38px] px-3 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                          style={{
                            backgroundColor: palette.surfaceOverlay,
                            color: palette.foreground,
                          }}
                        >
                          <ChevronLeft className="w-4 h-4" />
                          <span>Menu</span>
                        </button>
                        <div className="text-xs font-display font-semibold">
                          Open-Meteo Weather Settings
                        </div>
                        <button
                          type="button"
                          onClick={daemon.weather.toggleUnit}
                          className="min-h-[38px] px-3 rounded-lg text-xs font-mono-tabular font-semibold cursor-pointer"
                          style={{
                            backgroundColor: palette.surfaceOverlay,
                            color: palette.foreground,
                          }}
                        >
                          {daemon.weather.unit === 'fahrenheit' ? '°F / mph' : '°C / km/h'}
                        </button>
                      </div>

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void daemon.weather.searchCity(cityInput).then((ok) => {
                            if (ok) setCityInput('');
                          });
                        }}
                        className="flex items-center gap-2"
                      >
                        <input
                          type="text"
                          value={cityInput}
                          onChange={(e) => setCityInput(e.target.value)}
                          placeholder="Search any city (e.g. Portland, London)..."
                          className="flex-1 min-h-[42px] px-3 rounded-xl text-xs focus:outline-none"
                          style={{
                            backgroundColor: palette.surfaceOverlay,
                            color: palette.foreground,
                            border: `1px solid ${palette.borderColor}`,
                          }}
                        />
                        <button
                          type="submit"
                          className="min-h-[42px] px-4 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
                          style={{ backgroundColor: activeAccent, color: '#FFFFFF' }}
                        >
                          {daemon.weather.geoBusy ? '...' : 'Set City'}
                        </button>
                        <button
                          type="button"
                          onClick={daemon.weather.useBrowserGps}
                          aria-label="Use GPS location"
                          className="min-w-[42px] min-h-[42px] rounded-xl flex items-center justify-center cursor-pointer"
                          style={{
                            backgroundColor: palette.surfaceOverlay,
                            color: palette.foreground,
                          }}
                        >
                          <LocateFixed className="w-4 h-4" />
                        </button>
                      </form>

                      <div className="grid grid-cols-3 gap-2">
                        {PRESET_WEATHER_LOCATIONS.map((loc) => {
                          const selected = loc.name === daemon.weather.location.name;
                          return (
                            <button
                              key={loc.name}
                              type="button"
                              onClick={() => daemon.weather.selectLocation(loc)}
                              className="min-h-[42px] px-2.5 rounded-xl text-xs font-medium cursor-pointer truncate"
                              style={{
                                backgroundColor: selected
                                  ? palette.foreground
                                  : palette.surfaceOverlay,
                                color: selected
                                  ? palette.isLightBackdrop
                                    ? '#F8FAFC'
                                    : '#0B0F17'
                                  : palette.foreground,
                              }}
                            >
                              {loc.name}, {loc.region}
                            </button>
                          );
                        })}
                      </div>

                      <div
                        className="flex items-center justify-between text-[11px] font-mono-tabular"
                        style={{ color: palette.mutedForeground }}
                      >
                        <span>
                          Active: {daemon.weather.snapshot?.locationName ?? daemon.weather.location.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => daemon.setActiveView('weather')}
                          className="underline cursor-pointer"
                        >
                          Open Weather Glance
                        </button>
                      </div>
                    </div>
                  ) : menuSubpage === 'presets_cfg' ? (
                    <div className="w-full h-full flex flex-col gap-2.5 overflow-hidden max-w-xl mx-auto">
                      <div className="flex items-center justify-between gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setMenuSubpage('main')}
                          className="min-h-[36px] px-3 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                          style={{
                            backgroundColor: palette.surfaceOverlay,
                            color: palette.foreground,
                          }}
                        >
                          <ChevronLeft className="w-4 h-4" />
                          <span>Menu</span>
                        </button>
                        <div className="text-xs font-display font-semibold">
                          Preset Buttons
                        </div>
                        <button
                          type="button"
                          onClick={daemon.resetPresetBindings}
                          className="min-h-[36px] px-3 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap"
                          style={{
                            backgroundColor: palette.surfaceOverlay,
                            color: palette.foreground,
                          }}
                        >
                          Reset
                        </button>
                      </div>

                      {/* 4 Physical Preset Slot Selector Tabs */}
                      <div className="grid grid-cols-4 gap-1.5 shrink-0">
                        {([1, 2, 3, 4] as const).map((slot) => {
                          const assignedView = daemon.presetBindings[slot];
                          const opt = daemon.presetActionOptions.find(
                            (o) => o.view === assignedView
                          );
                          const isSelectedSlot = selectedPresetSlot === slot;
                          return (
                            <button
                              key={slot}
                              type="button"
                              onClick={() => setSelectedPresetSlot(slot)}
                              className="min-h-[48px] px-2 py-1.5 rounded-xl text-left flex flex-col justify-center cursor-pointer transition-colors"
                              style={{
                                backgroundColor: isSelectedSlot
                                  ? activeAccent
                                  : palette.surfaceOverlay,
                                color: isSelectedSlot ? '#FFFFFF' : palette.foreground,
                                border: isSelectedSlot
                                  ? '1px solid rgba(255,255,255,0.35)'
                                  : `1px solid ${palette.borderColor}`,
                              }}
                            >
                              <span className="text-[10px] font-mono-tabular opacity-80">
                                Button {slot}
                              </span>
                              <span className="text-xs font-display font-bold truncate">
                                {opt?.shortLabel ?? assignedView}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Assignable Destination Grid */}
                      <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-2 pr-1">
                        {daemon.presetActionOptions.map((opt) => {
                          const activeForSlot =
                            daemon.presetBindings[selectedPresetSlot] === opt.view;
                          return (
                            <button
                              key={opt.view}
                              type="button"
                              onClick={() => daemon.setPresetBinding(selectedPresetSlot, opt.view)}
                              className="min-h-[44px] px-3 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 cursor-pointer transition-transform active:scale-[0.98]"
                              style={{
                                backgroundColor: activeForSlot
                                  ? activeAccent
                                  : palette.surfaceOverlay,
                                color: activeForSlot ? '#FFFFFF' : palette.foreground,
                                border: `1px solid ${
                                  activeForSlot ? 'rgba(255,255,255,0.35)' : palette.borderColor
                                }`,
                              }}
                            >
                              <span className="truncate">{opt.label}</span>
                              {activeForSlot && <Check className="w-3.5 h-3.5 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : menuSubpage === 'stocks_cfg' ||
                    menuSubpage === 'flights_cfg' ||
                    menuSubpage === 'rss_cfg' ||
                    menuSubpage === 'sports_cfg' ? (
                    <InfoSettingsSubpages
                      subpage={menuSubpage}
                      daemon={daemon}
                      palette={palette}
                      activeAccent={activeAccent}
                      onBack={() => setMenuSubpage('main')}
                      onJumpWeather={() => setMenuSubpage('weather')}
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col justify-start gap-1.5 max-w-xl mx-auto overflow-y-auto pr-1 py-1">
                      <div
                        className="flex items-center justify-between pb-2 border-b shrink-0"
                        style={{ borderColor: palette.borderColor }}
                      >
                        <div className="flex items-center gap-2.5">
                          <img
                            src={mediathangIcon}
                            alt="Settings"
                            className="w-7 h-7 rounded-lg object-cover shrink-0"
                          />
                          <span className="font-display font-bold text-sm tracking-tight">
                            Settings
                          </span>
                        </div>
                      </div>

                      <div
                        className="flex items-center justify-between py-2 border-b shrink-0"
                        style={{ borderColor: palette.borderColor }}
                      >
                        <p className="font-display font-semibold text-sm">
                          Media Provider
                        </p>
                        <button
                          type="button"
                          onClick={() => setMenuSubpage('providers')}
                          className="min-h-[40px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                          style={{
                            backgroundColor: palette.surfaceOverlay,
                            color: palette.foreground,
                          }}
                        >
                          <ProviderLogo provider={daemon.provider} size={20} />
                          <span>{activeMeta.shortName}</span>
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>

                      <div
                        className="flex items-center justify-between py-2 border-b shrink-0"
                        style={{ borderColor: palette.borderColor }}
                      >
                        <p className="font-display font-semibold text-sm">
                          Preset Buttons
                        </p>
                        <button
                          type="button"
                          onClick={() => setMenuSubpage('presets_cfg')}
                          className="min-h-[40px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                          style={{
                            backgroundColor: palette.surfaceOverlay,
                            color: palette.foreground,
                          }}
                        >
                          <span>Assign</span>
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>

                      <div
                        className="flex items-center justify-between py-2 border-b shrink-0"
                        style={{ borderColor: palette.borderColor }}
                      >
                        <p className="font-display font-semibold text-sm">
                          Display &amp; Screensaver
                        </p>
                        <button
                          type="button"
                          onClick={() => setMenuSubpage('display')}
                          className="min-h-[40px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                          style={{
                            backgroundColor: palette.surfaceOverlay,
                            color: palette.foreground,
                          }}
                        >
                          <SlidersHorizontal className="w-4 h-4" />
                          <span>Display</span>
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>

                      <div
                        className="flex items-center justify-between py-2 border-b shrink-0"
                        style={{ borderColor: palette.borderColor }}
                      >
                        <p className="font-display font-semibold text-sm">Themes</p>
                        <button
                          type="button"
                          onClick={() => setMenuSubpage('themes')}
                          className="min-h-[40px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                          style={{
                            backgroundColor: palette.surfaceOverlay,
                            color: palette.foreground,
                          }}
                        >
                          <Palette className="w-4 h-4" />
                          <span>Themes</span>
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>

                      <div
                        className="flex items-center justify-between py-2 border-b shrink-0"
                        style={{ borderColor: palette.borderColor }}
                      >
                        <p className="font-display font-semibold text-sm">
                          Weather Feed
                        </p>
                        <button
                          type="button"
                          onClick={() => setMenuSubpage('weather')}
                          className="min-h-[40px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                          style={{
                            backgroundColor: palette.surfaceOverlay,
                            color: palette.foreground,
                          }}
                        >
                          <CloudSun className="w-4 h-4" />
                          <span>Location</span>
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Stock Ticker (Alpha Vantage): On/Off Slider + Sub-Settings Button */}
                      <div
                        className="flex items-center justify-between gap-2 py-2 border-b shrink-0"
                        style={{ borderColor: palette.borderColor }}
                      >
                        <p className="font-display font-semibold text-sm flex items-center gap-1.5 min-w-0">
                          <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">Stock Ticker</span>
                        </p>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={daemon.infoFeeds.stocks.config.enabled}
                            aria-label="Toggle Stock Ticker mode"
                            onClick={() =>
                              daemon.infoFeeds.stocks.updateConfig({
                                enabled: !daemon.infoFeeds.stocks.config.enabled,
                              })
                            }
                            className="w-12 h-7 rounded-full p-1 transition-colors flex items-center cursor-pointer shrink-0"
                            style={{
                              backgroundColor: daemon.infoFeeds.stocks.config.enabled
                                ? activeAccent
                                : 'rgba(255,255,255,0.2)',
                            }}
                          >
                            <span
                              className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                                daemon.infoFeeds.stocks.config.enabled
                                  ? 'translate-x-5'
                                  : 'translate-x-0'
                              }`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => setMenuSubpage('stocks_cfg')}
                            className="min-h-[38px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            style={{
                              backgroundColor: palette.surfaceOverlay,
                              color: palette.foreground,
                            }}
                          >
                            <span>Configure</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Flight Tracking (ADSB.lol): On/Off Slider + Sub-Settings Button */}
                      <div
                        className="flex items-center justify-between gap-2 py-2 border-b shrink-0"
                        style={{ borderColor: palette.borderColor }}
                      >
                        <p className="font-display font-semibold text-sm flex items-center gap-1.5 min-w-0">
                          <Plane className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">Flight Tracking</span>
                        </p>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={daemon.infoFeeds.flights.config.enabled}
                            aria-label="Toggle Flight Tracking mode"
                            onClick={() =>
                              daemon.infoFeeds.flights.updateConfig({
                                enabled: !daemon.infoFeeds.flights.config.enabled,
                              })
                            }
                            className="w-12 h-7 rounded-full p-1 transition-colors flex items-center cursor-pointer shrink-0"
                            style={{
                              backgroundColor: daemon.infoFeeds.flights.config.enabled
                                ? activeAccent
                                : 'rgba(255,255,255,0.2)',
                            }}
                          >
                            <span
                              className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                                daemon.infoFeeds.flights.config.enabled
                                  ? 'translate-x-5'
                                  : 'translate-x-0'
                              }`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => setMenuSubpage('flights_cfg')}
                            className="min-h-[38px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            style={{
                              backgroundColor: palette.surfaceOverlay,
                              color: palette.foreground,
                            }}
                          >
                            <span>Configure</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* RSS & Hyperlocal News Feed: On/Off Slider + Sub-Settings Button */}
                      <div
                        className="flex items-center justify-between gap-2 py-2 border-b shrink-0"
                        style={{ borderColor: palette.borderColor }}
                      >
                        <p className="font-display font-semibold text-sm flex items-center gap-1.5 min-w-0">
                          <Rss className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">News &amp; Hyperlocal Feed</span>
                        </p>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={daemon.infoFeeds.rss.config.enabled}
                            aria-label="Toggle News Feed mode"
                            onClick={() =>
                              daemon.infoFeeds.rss.updateConfig({
                                enabled: !daemon.infoFeeds.rss.config.enabled,
                              })
                            }
                            className="w-12 h-7 rounded-full p-1 transition-colors flex items-center cursor-pointer shrink-0"
                            style={{
                              backgroundColor: daemon.infoFeeds.rss.config.enabled
                                ? activeAccent
                                : 'rgba(255,255,255,0.2)',
                            }}
                          >
                            <span
                              className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                                daemon.infoFeeds.rss.config.enabled
                                  ? 'translate-x-5'
                                  : 'translate-x-0'
                              }`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => setMenuSubpage('rss_cfg')}
                            className="min-h-[38px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            style={{
                              backgroundColor: palette.surfaceOverlay,
                              color: palette.foreground,
                            }}
                          >
                            <span>Configure</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Live Sports Scores (ESPN): On/Off Slider + Sub-Settings Button */}
                      <div
                        className="flex items-center justify-between gap-2 py-2 border-b shrink-0"
                        style={{ borderColor: palette.borderColor }}
                      >
                        <p className="font-display font-semibold text-sm flex items-center gap-1.5 min-w-0">
                          <Trophy className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">Sports Scores</span>
                        </p>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={daemon.infoFeeds.sports.config.enabled}
                            aria-label="Toggle Sports Scores mode"
                            onClick={() =>
                              daemon.infoFeeds.sports.updateConfig({
                                enabled: !daemon.infoFeeds.sports.config.enabled,
                              })
                            }
                            className="w-12 h-7 rounded-full p-1 transition-colors flex items-center cursor-pointer shrink-0"
                            style={{
                              backgroundColor: daemon.infoFeeds.sports.config.enabled
                                ? activeAccent
                                : 'rgba(255,255,255,0.2)',
                            }}
                          >
                            <span
                              className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                                daemon.infoFeeds.sports.config.enabled
                                  ? 'translate-x-5'
                                  : 'translate-x-0'
                              }`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => setMenuSubpage('sports_cfg')}
                            className="min-h-[38px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            style={{
                              backgroundColor: palette.surfaceOverlay,
                              color: palette.foreground,
                            }}
                          >
                            <span>Configure</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between py-2 gap-3 shrink-0">
                        <p className="font-display font-semibold text-sm">Playback &amp; Repeat</p>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              daemon.setYtmStage(
                                daemon.ytmStage === 'stage_a' ? 'stage_b' : 'stage_a'
                              )
                            }
                            className="min-h-[38px] px-3 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
                            style={{
                              backgroundColor: palette.surfaceOverlay,
                              color: palette.foreground,
                            }}
                          >
                            {daemon.ytmStage === 'stage_a' ? 'Basic Controls' : 'Full Companion'}
                          </button>
                          <button
                            type="button"
                            onClick={daemon.cycleRepeat}
                            className="min-h-[38px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                            style={{
                              backgroundColor: palette.surfaceOverlay,
                              color: palette.foreground,
                            }}
                          >
                            {daemon.repeat === 'one' ? (
                              <Repeat1 className="w-4 h-4" />
                            ) : (
                              <Repeat className="w-4 h-4" />
                            )}
                            <span className="capitalize">{daemon.repeat}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                )}
              </div>

              {/* Quiet Kiosk Bottom Status Line */}
              <div
                className="flex items-center justify-between text-[11px] font-mono-tabular shrink-0 pt-1"
                style={{ color: palette.mutedForeground }}
              >
                <span className="flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>{daemon.volume}%</span>
                  <span>·</span>
                  {daemon.isNightDimActive ? (
                    <Moon className="w-3 h-3" />
                  ) : (
                    <Sun className="w-3 h-3" />
                  )}
                  <span>{daemon.effectiveBrightnessPercent}%</span>
                </span>
              </div>
            </div>

            {/* Instant 7-App Music Provider Logo Switcher Overlay (Zero backdrop-filter blur) */}
            {providerDrawerOpen && (
              <div
                className="absolute inset-x-4 top-[72px] z-30 rounded-2xl p-3.5 shadow-2xl border border-white/15"
                style={{ backgroundColor: 'rgba(11, 14, 20, 0.96)', color: '#F8FAFC' }}
              >
                <div className="flex items-center justify-between mb-2.5">
                  <span className="font-display text-xs font-semibold tracking-wide text-slate-200">
                    Select Media Provider
                  </span>
                  <button
                    type="button"
                    onClick={() => setProviderDrawerOpen(false)}
                    aria-label="Close provider switcher"
                    className="w-8 h-8 rounded-lg flex items-center justify-center bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div
                  className={`grid gap-2 ${
                    isPortrait ? 'grid-cols-2' : 'grid-cols-4'
                  }`}
                >
                  {ALL_PROVIDERS.map((pid) => {
                    const meta = PROVIDER_META[pid];
                    const selected = daemon.provider === pid;
                    return (
                      <button
                        key={pid}
                        type="button"
                        onClick={() => {
                          daemon.switchProvider(pid);
                          setProviderDrawerOpen(false);
                        }}
                        className="min-h-[54px] px-2.5 py-2 rounded-xl flex items-center gap-2.5 text-left transition-transform active:scale-95 cursor-pointer"
                        style={{
                          backgroundColor: selected
                            ? 'rgba(255,255,255,0.16)'
                            : 'rgba(255,255,255,0.06)',
                          border: selected
                            ? `1.5px solid ${meta.brandAccent}`
                            : '1px solid rgba(255,255,255,0.1)',
                        }}
                      >
                        <ProviderLogo provider={pid} size={28} className="shrink-0" />
                        <span className="text-xs font-semibold truncate text-white">
                          {meta.shortName}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Subtle Action Toast Overlay */}
            {daemon.toastMessage && (
              <div className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-lg bg-black/85 text-white text-xs font-medium border border-white/15 shadow-lg">
                {daemon.toastMessage}
              </div>
            )}

            {/* GPU-Safe Auto Night-Dimming & Ambient Brightness Layer (pure opacity, zero blur) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-40"
              style={{
                backgroundColor: '#000000',
                opacity: dimOverlayOpacity,
                transition: 'opacity 220ms ease',
              }}
            />
          </div>
        </div>

        {/* Physical Rotary Dial + Back Button Deck (Simulator only) */}
        {!deviceOnly && (
          <div
            className={`flex ${
              isPortrait
                ? 'flex-row items-center justify-center gap-8 w-full pt-1'
                : 'flex-row xl:flex-col items-center justify-center gap-5 shrink-0 px-1'
            }`}
          >
            {/* Rotary Dial */}
            <div className="flex flex-col items-center gap-2">
              <div className="relative w-28 h-28 rounded-full bg-gradient-to-b from-[#232936] to-[#12161E] border border-[#343D4F] shadow-inner flex items-center justify-center">
                <button
                  type="button"
                  onClick={daemon.dialPress}
                  title="Press Rotary Dial (Enter)"
                  className="w-16 h-16 rounded-full bg-[#181D27] hover:bg-[#222938] active:scale-95 border border-[#384257] text-[11px] font-medium text-slate-200 flex items-center justify-center transition-transform cursor-pointer"
                >
                  Press
                </button>
                <button
                  type="button"
                  onClick={() => daemon.dialRotate(-1)}
                  title="Rotate Dial Counter-Clockwise (Left Arrow)"
                  aria-label="Rotate dial left"
                  className="absolute left-0.5 top-1/2 -translate-y-1/2 w-7 h-10 flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => daemon.dialRotate(1)}
                  title="Rotate Dial Clockwise (Right Arrow)"
                  aria-label="Rotate dial right"
                  className="absolute right-0.5 top-1/2 -translate-y-1/2 w-7 h-10 flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <span className="text-[11px] text-slate-400">Rotary Dial</span>
            </div>

            {/* Physical Back Button */}
            <div className="flex flex-col items-center gap-1.5">
              <button
                type="button"
                onClick={daemon.backPress}
                title="Hardware Back Button (Escape)"
                className="w-14 h-14 rounded-full bg-[#1C212D] hover:bg-[#262E3F] active:scale-95 border border-[#333C4F] text-slate-200 flex items-center justify-center transition-transform cursor-pointer"
              >
                <RotateCcw className="w-5 h-5" />
              </button>
              <span className="text-[11px] text-slate-400">Back</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
