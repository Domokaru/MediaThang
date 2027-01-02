import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  CloudSun,
  Disc3,
  Heart,
  Home,
  LayoutGrid,
  ListMusic,
  LocateFixed,
  Moon,
  Newspaper,
  Palette,
  Pause,
  Plane,
  Play,
  RefreshCw,
  Repeat,
  Repeat1,
  RotateCcw,
  RotateCw,
  Search,
  Settings,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Smartphone,
  Sun,
  Timer,
  TrendingUp,
  Trophy,
  Volume2,
  WifiOff,
  AlertTriangle,
  AppWindow,
  X,
} from 'lucide-react';
import { formatDuration, getAccessiblePalette } from '../data/catalog';
import { PRESET_WEATHER_LOCATIONS } from '../hooks/useWeatherFeed';
import type { useMockNocturneDaemon } from '../hooks/useMockNocturneDaemon';
import type {
  IdleTimeoutSeconds,
  KioskView,
  NightDimMode,
  NowPlayingStyle,
  PodcastSkipMode,
  PresetSlot,
  SearchInputMode,
  ThemeCategory,
  TransportMode,
} from '../types/provider';
import { DeskthingApplets } from './DeskthingApplets';
import { ALL_PROVIDERS, PROVIDER_META, ProviderLogo } from './ProviderLogo';

type DaemonController = ReturnType<typeof useMockNocturneDaemon>;

interface CarThingBezelProps {
  daemon: DaemonController;
  deviceOnly?: boolean;
}

const COMPACT_KEYS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M', 'SPACE', 'DEL'],
];
const IDLE_TIMEOUT_STOPS: IdleTimeoutSeconds[] = [30, 60, 300];
const MENU_REBOOT_HOLD_MS = 8000;

function isDeviceMenuKey(e: KeyboardEvent): boolean {
  return (
    e.key === 'm' ||
    e.key === 'M' ||
    e.code === 'KeyM' ||
    e.key === 'ContextMenu' ||
    e.key === 'Menu' ||
    e.key === '5'
  );
}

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

  if (!src || failed) {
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

function VinylTurntableStage({
  artworkUrl,
  album,
  dominantColor,
  accentColor,
  isPlaying,
  isPortrait,
  onToggleStyle,
}: {
  artworkUrl: string;
  album: string;
  dominantColor: string;
  accentColor: string;
  isPlaying: boolean;
  isPortrait: boolean;
  onToggleStyle: () => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [artworkUrl]);

  const outerSize = isPortrait ? 'w-[274px] h-[274px]' : 'w-[292px] h-[292px]';
  const labelSize = isPortrait ? 'w-[120px] h-[120px]' : 'w-[130px] h-[130px]';

  return (
    <button
      type="button"
      onClick={onToggleStyle}
      title="Tap turntable to switch back to Cover Art view"
      aria-label="Spinning vinyl turntable. Tap to switch to Cover Art view."
      className={`relative shrink-0 flex items-center justify-center cursor-pointer focus:outline-none group ${
        isPortrait ? 'my-1' : 'ml-6 sm:ml-8 mr-1'
      }`}
    >
      {/* Luminous Backlit Stage Halo so the Dark Vinyl Dramatically Pops off Any Background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-5 rounded-full"
        style={{
          background: `radial-gradient(circle at 50% 50%, ${accentColor}70 0%, ${dominantColor}55 44%, rgba(255,255,255,0.14) 58%, transparent 74%)`,
        }}
      />

      {/* Machined Brushed-Aluminum Platter Rim with High-Contrast Strobe Edge */}
      <div
        className={`relative ${outerSize} rounded-full p-[6px] flex items-center justify-center transition-transform group-active:scale-[0.98]`}
        style={{
          background:
            'conic-gradient(from 35deg, #CBD5E1 0deg, #475569 52deg, #F8FAFC 115deg, #334155 180deg, #E2E8F0 240deg, #475569 300deg, #CBD5E1 360deg)',
          boxShadow: `0 18px 34px rgba(0, 0, 0, 0.85), 0 0 0 2px rgba(255, 255, 255, 0.24), 0 0 28px ${accentColor}66`,
        }}
      >
        {/* Subtle Platter Strobe Ring */}
        <div
          className="w-full h-full rounded-full p-[3px] flex items-center justify-center"
          style={{
            backgroundColor: '#0B0E14',
            border: '1.5px dashed rgba(226, 232, 240, 0.42)',
          }}
        >
          {/* Spinning Deep-Black Microgroove Vinyl Disc + Specular Light Streaks */}
          <div
            className={`relative w-full h-full rounded-full flex items-center justify-center overflow-hidden nocturne-vinyl-spin ${
              isPlaying ? '' : 'nocturne-vinyl-paused'
            }`}
            style={{
              backgroundImage: [
                'conic-gradient(from 20deg, rgba(255,255,255,0.22) 0deg, transparent 34deg, transparent 142deg, rgba(255,255,255,0.26) 178deg, transparent 216deg, transparent 328deg, rgba(255,255,255,0.22) 360deg)',
                'repeating-radial-gradient(circle at center, #080A0F 0px, #080A0F 2.5px, #1D2432 3.5px, #0A0D14 5.5px)',
              ].join(', '),
              boxShadow: 'inset 0 0 18px rgba(0,0,0,0.85)',
            }}
          >
            {/* Outer Glossy Rim Highlight */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-1.5 rounded-full"
              style={{ border: '1px solid rgba(255, 255, 255, 0.16)' }}
            />

            {/* Center Album Art Label Framed with Glowing Accent Ring */}
            {artworkUrl && !imgFailed ? (
              <img
                src={artworkUrl}
                alt={album}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className={`${labelSize} rounded-full object-cover select-none`}
                style={{
                  border: `3px solid ${accentColor}`,
                  boxShadow: `0 0 0 4px #090C12, 0 0 18px ${accentColor}66`,
                }}
              />
            ) : (
              <div
                className={`${labelSize} rounded-full flex items-center justify-center`}
                style={{
                  background: `radial-gradient(circle, ${dominantColor}, #0B0F17)`,
                  border: `3px solid ${accentColor}`,
                  boxShadow: `0 0 0 4px #090C12, 0 0 18px ${accentColor}66`,
                }}
              >
                <Disc3 className="w-10 h-10 text-white/85" />
              </div>
            )}

            {/* Machined Chrome Center Spindle */}
            <div
              className="absolute w-7 h-7 rounded-full flex items-center justify-center"
              style={{
                background: 'radial-gradient(circle at 35% 35%, #F8FAFC, #64748B 65%, #1E293B 100%)',
                border: '2px solid #090C12',
                boxShadow: '0 2px 6px rgba(0,0,0,0.75)',
              }}
            >
              <div className="w-2.5 h-2.5 rounded-full bg-[#090C12]" />
            </div>
          </div>
        </div>

        {/* Pivoting Metallic Tonearm Overlay (Engages Record When Playing) */}
        <svg
          aria-hidden="true"
          viewBox="0 0 110 175"
          className="pointer-events-none absolute -top-2 -right-5 w-[92px] h-[146px] overflow-visible"
          style={{
            transformOrigin: '80px 26px',
            transform: isPlaying ? 'rotate(18deg)' : 'rotate(-4deg)',
            transition: 'transform 450ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {/* Gimbal Mount Base */}
          <circle cx="80" cy="26" r="18" fill="#1E293B" stroke="#CBD5E1" strokeWidth="2.5" />
          <circle cx="80" cy="26" r="8" fill="#E2E8F0" stroke="#0F172A" strokeWidth="2" />
          {/* Counterweight */}
          <rect x="74" y="2" width="12" height="12" rx="3" fill="#94A3B8" stroke="#0F172A" strokeWidth="1.5" />
          {/* S-Curved Metallic Tonearm Tube */}
          <path
            d="M80,26 L75,92 C74,112 66,124 48,136"
            fill="none"
            stroke="#E2E8F0"
            strokeWidth="5.5"
            strokeLinecap="round"
          />
          <path
            d="M80,26 L75,92 C74,112 66,124 48,136"
            fill="none"
            stroke="#64748B"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          {/* Headshell & Glowing Active Stylus LED */}
          <g transform="translate(46, 137) rotate(32)">
            <rect x="-8" y="-5" width="18" height="24" rx="4" fill="#0F172A" stroke="#CBD5E1" strokeWidth="1.8" />
            <circle cx="1" cy="12" r="3" fill={isPlaying ? accentColor : '#64748B'} />
          </g>
        </svg>
      </div>
    </button>
  );
}

export function CarThingBezel({ daemon, deviceOnly = false }: CarThingBezelProps) {
  const holdTimerRef = useRef<number | null>(null);
  const menuHoldActiveRef = useRef<boolean>(false);
  const menuHoldTimerRef = useRef<number | null>(null);
  const menuHoldTickRef = useRef<number | null>(null);
  const menuLongPressFiredRef = useRef<boolean>(false);
  const menuHoldStartRef = useRef<number>(0);
  const searchCarouselRef = useRef<HTMLDivElement | null>(null);
  const [providerDrawerOpen, setProviderDrawerOpen] = useState(false);
  const [menuSubpage, setMenuSubpage] = useState<
    'main' | 'providers' | 'presets_cfg' | 'themes' | 'weather' | 'display'
  >('main');
  const [selectedPresetSlot, setSelectedPresetSlot] = useState<PresetSlot>(1);
  const [themeCategory, setThemeCategory] = useState<'All' | ThemeCategory>('All');

  useEffect(() => {
    if (daemon.activeView !== 'settings') {
      setMenuSubpage('main');
    }
  }, [daemon.activeView]);

  // Keep focused Search result card centered in the carousel when turning the rotary dial
  useEffect(() => {
    if (daemon.activeView !== 'search' || daemon.filteredSearchTracks.length === 0) return;
    const focusedIdx = daemon.dialIndex % daemon.filteredSearchTracks.length;
    const el = searchCarouselRef.current?.querySelector<HTMLElement>(
      `[data-search-idx="${focusedIdx}"]`
    );
    el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [daemon.activeView, daemon.dialIndex, daemon.filteredSearchTracks.length]);

  useEffect(() => {
    if (daemon.activeView === 'search') {
      daemon.setDialIndex(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [daemon.searchQuery]);

  const activeMeta = PROVIDER_META[daemon.provider];

  const activeAccent = daemon.themeTokens.accentYtm;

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

  const clearMenuHoldTimers = () => {
    if (menuHoldTimerRef.current !== null) {
      window.clearTimeout(menuHoldTimerRef.current);
      menuHoldTimerRef.current = null;
    }
    if (menuHoldTickRef.current !== null) {
      window.clearInterval(menuHoldTickRef.current);
      menuHoldTickRef.current = null;
    }
  };

  const startMenuButtonHold = () => {
    if (menuHoldActiveRef.current) return;
    menuHoldActiveRef.current = true;
    menuLongPressFiredRef.current = false;
    menuHoldStartRef.current = Date.now();
    clearMenuHoldTimers();

    menuHoldTickRef.current = window.setInterval(() => {
      if (!menuHoldActiveRef.current || menuLongPressFiredRef.current) return;
      const elapsed = Date.now() - menuHoldStartRef.current;
      const remaining = Math.ceil((MENU_REBOOT_HOLD_MS - elapsed) / 1000);
      if (remaining > 0 && remaining <= 7) {
        daemon.pushToast(`Hold Menu to reboot... ${remaining}s`);
      }
    }, 1000);

    menuHoldTimerRef.current = window.setTimeout(() => {
      menuLongPressFiredRef.current = true;
      menuHoldActiveRef.current = false;
      clearMenuHoldTimers();
      setProviderDrawerOpen(false);
      daemon.rebootDevice();
    }, MENU_REBOOT_HOLD_MS);
  };

  const endMenuButtonHold = (triggerShortPress: boolean) => {
    if (!menuHoldActiveRef.current) return;
    const wasLongPress = menuLongPressFiredRef.current;
    menuHoldActiveRef.current = false;
    clearMenuHoldTimers();
    if (triggerShortPress && !wasLongPress) {
      setProviderDrawerOpen(false);
      daemon.toggleMenuPlayingApps();
    }
  };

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
      if (isDeviceMenuKey(e)) {
        e.preventDefault();
        if (!e.repeat) {
          startMenuButtonHold();
        }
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

    const onKeyUp = (e: KeyboardEvent) => {
      if (isDeviceMenuKey(e)) {
        e.preventDefault();
        endMenuButtonHold(true);
      }
    };

    const onBlur = () => {
      endMenuButtonHold(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      clearMenuHoldTimers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
  const isMediaDependentView =
    daemon.activeView === 'now_playing' ||
    daemon.activeView === 'vinyl' ||
    daemon.activeView === 'browse' ||
    daemon.activeView === 'search' ||
    daemon.activeView === 'queue';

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
            onPointerDown={(e) => {
              e.preventDefault();
              startMenuButtonHold();
            }}
            onPointerUp={() => endMenuButtonHold(true)}
            onPointerLeave={() => endMenuButtonHold(false)}
            onPointerCancel={() => endMenuButtonHold(false)}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
                e.preventDefault();
                startMenuButtonHold();
              }
            }}
            onKeyUp={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                endMenuButtonHold(true);
              }
            }}
            title="Hardware Device Menu Button (M) — Tap: Toggle Playing / Apps · Hold >8s: Reboot"
            className="h-7 px-3.5 rounded-t-md bg-[#1B202B] hover:bg-[#272F3F] active:translate-y-[1px] border border-b-0 border-[#2F3748] text-xs text-slate-300 flex items-center gap-1.5 transition-transform cursor-pointer whitespace-nowrap shrink-0 select-none"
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
                useThemePalette || (daemon.connectionState === 'connected' && daemon.currentTrack)
                  ? `radial-gradient(circle at 22% 28%, ${dominantHex} 0%, ${secondaryHex} 52%, ${daemon.themeTokens.bg} 100%)`
                  : undefined,
              color: palette.foreground,
              transition: `background-color ${daemon.themeTokens.transitionMs}ms ease`,
            }}
          >
            {/* Measured Scrim Layer (No backdrop-filter blur -> meets aarch64 GPU budget) */}
            {(useThemePalette || (daemon.connectionState === 'connected' && daemon.currentTrack)) && (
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
            <div className="relative z-10 flex flex-col h-full justify-between px-3 py-2.5">
              {/* Clean Kiosk Top Bar: Unboxed Music Provider Logo Switcher + Full-Width Expanded Nav */}
              <div className="flex items-center gap-2.5 shrink-0 w-full">
                <button
                  type="button"
                  onClick={() => setProviderDrawerOpen((open) => !open)}
                  onMouseDown={startProviderHold}
                  onMouseUp={endProviderHold}
                  onMouseLeave={endProviderHold}
                  title={`Active provider: ${providerLabel} — Tap to choose app, hold or press P to cycle`}
                  aria-label={`Active music provider: ${providerLabel}. Tap to switch provider.`}
                  className="min-w-[54px] min-h-[56px] p-1 bg-transparent border-0 flex items-center justify-center transition-transform hover:scale-105 active:scale-95 cursor-pointer shrink-0 focus:outline-none"
                >
                  <ProviderLogo provider={daemon.provider} size={40} />
                </button>

                <nav className="flex-1 min-w-0 grid grid-cols-5 gap-2" aria-label="Car Thing sections">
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
                    const isPlayingTabActive =
                      item.id === 'now_playing' &&
                      (daemon.activeView === 'now_playing' || daemon.activeView === 'vinyl');
                    const isAppletChild =
                      item.id === 'apps' &&
                      (daemon.activeView === 'apps' ||
                        daemon.activeView === 'clock' ||
                        daemon.activeView === 'weather' ||
                        daemon.activeView === 'pomodoro' ||
                        daemon.activeView === 'home_assistant' ||
                        daemon.activeView === 'stocks' ||
                        daemon.activeView === 'flights' ||
                        daemon.activeView === 'rss' ||
                        daemon.activeView === 'sports');
                    const active = isPlayingTabActive || daemon.activeView === item.id || isAppletChild;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setProviderDrawerOpen(false);
                          if (item.id === 'now_playing' && (daemon.activeView === 'now_playing' || daemon.activeView === 'vinyl')) {
                            const nextStyle: NowPlayingStyle =
                              daemon.activeView === 'vinyl' || daemon.displaySettings.nowPlayingStyle === 'vinyl'
                                ? 'cover'
                                : 'vinyl';
                            daemon.updateDisplaySettings({ nowPlayingStyle: nextStyle });
                            daemon.setActiveView('now_playing');
                          } else {
                            daemon.setActiveView(item.id);
                          }
                          daemon.setDialIndex(0);
                        }}
                        className="w-full min-h-[56px] px-1.5 rounded-xl flex items-center justify-center gap-1.5 text-[20px] sm:text-[21px] font-display font-bold tracking-tight transition-transform active:scale-[0.98] cursor-pointer whitespace-nowrap"
                        style={{
                          backgroundColor: active ? palette.foreground : palette.surfaceOverlay,
                          color: active
                            ? palette.isLightBackdrop
                              ? '#F8FAFC'
                              : '#0B0F17'
                            : palette.foreground,
                          border: active
                            ? '1px solid transparent'
                            : `1px solid ${palette.borderColor}`,
                          opacity: active ? 1 : 0.9,
                        }}
                      >
                        <Icon className="w-7 h-7 shrink-0" />
                        {!isPortrait && <span>{item.label}</span>}
                      </button>
                    );
                  })}
                </nav>
              </div>

              {/* Main Kiosk Content Area */}
              <div className="flex-1 min-h-0 overflow-hidden flex items-center justify-center mt-2 mb-1">
                {isMediaDependentView && daemon.connectionState === 'loading' ? (
                  <div className="flex flex-col items-center justify-center text-center gap-4 w-full max-w-md">
                    <div className="w-12 h-12 rounded-full border-2 border-white/25 border-t-white animate-spin" />
                    <div>
                      <p className="font-display text-xl font-semibold text-white">
                        Syncing with Android
                      </p>
                      <p className="text-sm text-slate-300 mt-1">
                        Waiting for {providerLabel} session state over MediaThang Bridge
                      </p>
                    </div>
                  </div>
                ) : isMediaDependentView && daemon.connectionState === 'disconnected' ? (
                  <div className="flex flex-col items-center justify-center text-center gap-4 max-w-lg px-4">
                    <WifiOff className="w-11 h-11 text-amber-400" />
                    <div>
                      <p className="font-display text-2xl font-bold text-white">
                        {deviceOnly ? 'Connect MediaThang on Android' : 'Phone Disconnected'}
                      </p>
                      <p className="text-sm text-slate-300 mt-1.5">
                        {deviceOnly
                          ? 'Open the MediaThang app on your Android phone and tap your Car Thing to sync live music, artwork, and dashboard feeds.'
                          : 'Bluetooth SPP link to your Android phone was interrupted. Audio stays on your phone.'}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={daemon.retryConnection}
                        className="min-h-[48px] px-6 rounded-xl bg-white text-slate-950 font-semibold text-sm flex items-center gap-2 hover:bg-slate-200 cursor-pointer"
                      >
                        <RefreshCw className="w-4 h-4" />
                        <span>Reconnect Phone</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => daemon.setActiveView('apps')}
                        className="min-h-[48px] px-5 rounded-xl bg-white/15 border border-white/20 text-white font-semibold text-sm cursor-pointer"
                      >
                        Open Apps
                      </button>
                    </div>
                  </div>
                ) : isMediaDependentView && daemon.connectionState === 'provider_unavailable' ? (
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
                ) : isMediaDependentView && (daemon.connectionState === 'empty' || !daemon.currentTrack) ? (
                  <div className="flex flex-col items-center justify-center text-center gap-4 max-w-lg px-4">
                    <Disc3 className="w-11 h-11 text-cyan-300" />
                    <div>
                      <p className="font-display text-2xl font-bold text-white">
                        {deviceOnly ? 'Connected · Ready for Audio' : 'Nothing Playing'}
                      </p>
                      <p className="text-sm text-slate-300 mt-1">
                        {deviceOnly
                          ? 'Start playing Spotify, YouTube Music, Audible, or any media app on your phone — MediaThang will auto-switch to it.'
                          : `Start playback in ${providerLabel} on your Android phone or choose a preset.`}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          if (deviceOnly) {
                            daemon.togglePlayPause();
                          } else if (daemon.providerTracks[0]) {
                            daemon.selectTrack(daemon.providerTracks[0], 'ui');
                          }
                        }}
                        className="min-h-[48px] px-6 rounded-xl bg-white text-slate-950 font-semibold text-sm cursor-pointer"
                      >
                        {deviceOnly ? 'Play / Resume on Phone' : 'Resume First Track'}
                      </button>
                      {deviceOnly && (
                        <button
                          type="button"
                          onClick={daemon.retryConnection}
                          className="min-h-[48px] px-5 rounded-xl bg-white/15 border border-white/20 text-white font-semibold text-sm cursor-pointer"
                        >
                          Sync Now
                        </button>
                      )}
                    </div>
                  </div>
                ) : (daemon.activeView === 'now_playing' || daemon.activeView === 'vinyl') &&
                  daemon.currentTrack ? (
                  /* NOW PLAYING MEDIA PLAYER (Supports Cover Art + Alternate Spinning Vinyl Mode) */
                  (() => {
                    const isVinylMode =
                      daemon.activeView === 'vinyl' ||
                      daemon.displaySettings.nowPlayingStyle === 'vinyl';
                    const toggleNowPlayingStyle = () => {
                      const nextStyle: NowPlayingStyle = isVinylMode ? 'cover' : 'vinyl';
                      daemon.updateDisplaySettings(
                        { nowPlayingStyle: nextStyle },
                        nextStyle === 'vinyl' ? 'Vinyl Turntable view' : 'Cover Art view'
                      );
                      if (daemon.activeView === 'vinyl') {
                        daemon.setActiveView('now_playing');
                      }
                    };
                    return (
                  <div
                    key={daemon.currentTrack.id}
                    className={`nocturne-track-enter w-full h-full flex ${
                      isPortrait
                        ? 'flex-col items-center justify-center gap-5 text-center px-1'
                        : isVinylMode
                          ? 'flex-row items-center gap-7 px-1'
                          : 'flex-row items-center gap-6 px-1'
                    }`}
                  >
                    {isVinylMode ? (
                      <VinylTurntableStage
                        artworkUrl={daemon.currentTrack.artworkUrl}
                        album={daemon.currentTrack.album}
                        dominantColor={daemon.currentTrack.dominantColor}
                        accentColor={activeAccent}
                        isPlaying={daemon.isPlaying}
                        isPortrait={isPortrait}
                        onToggleStyle={toggleNowPlayingStyle}
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={toggleNowPlayingStyle}
                        title="Tap artwork to switch to Vinyl Turntable view"
                        aria-label="Album artwork. Tap to switch to Vinyl Turntable view."
                        className="shrink-0 cursor-pointer focus:outline-none transition-transform active:scale-[0.98]"
                      >
                        <AlbumArtFrame
                          src={daemon.currentTrack.artworkUrl}
                          alt={`${daemon.currentTrack.album} by ${daemon.currentTrack.artist}`}
                          dominantColor={daemon.currentTrack.dominantColor}
                          sizeClass={isPortrait ? 'w-[300px] h-[300px]' : 'w-[308px] h-[308px]'}
                          radiusPx={daemon.themeTokens.artRadiusPx}
                        />
                      </button>
                    )}

                    <div
                      className={`flex flex-col justify-between min-w-0 flex-1 ${
                        isPortrait ? 'w-full items-center gap-4' : 'h-[308px] py-1'
                      }`}
                    >
                      <div className={`flex items-start gap-2 ${isPortrait ? 'w-full justify-center' : 'justify-between'}`}>
                        <div className={`min-w-0 flex-1 ${isPortrait ? 'text-center' : 'text-left'}`}>
                          <h2
                            className="font-display font-bold tracking-tight leading-[1.08] line-clamp-2"
                            style={{
                              fontSize: `${Math.round(34 * daemon.themeTokens.titleScale)}px`,
                              color: palette.foreground,
                            }}
                          >
                            {daemon.currentTrack.title}
                          </h2>
                          <p
                            className="mt-2 text-2xl font-medium truncate"
                            style={{ color: palette.mutedForeground }}
                          >
                            {daemon.currentTrack.artist}
                          </p>
                          <p
                            className="mt-1 text-base truncate"
                            style={{ color: palette.mutedForeground, opacity: 0.85 }}
                          >
                            {daemon.currentTrack.album} · {activeMeta.transportHint}
                            {daemon.isPodcastSkipActive ? ' · Quick-Skip ±15s/30s' : ''}
                          </p>
                        </div>
                      </div>

                      {/* Progress Bar + Tabular Timestamps */}
                      <div className="w-full my-2">
                        <div
                          onClick={handleProgressClick}
                          role="slider"
                          aria-label="Track progress"
                          aria-valuemin={0}
                          aria-valuemax={daemon.currentTrack.durationMs}
                          aria-valuenow={daemon.positionMs}
                          tabIndex={0}
                          className="w-full h-6 flex items-center cursor-pointer group"
                        >
                          <div
                            className="w-full h-2.5 rounded-full overflow-hidden"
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
                          className="flex items-center justify-between text-sm font-mono-tabular mt-0.5"
                          style={{ color: palette.mutedForeground }}
                        >
                          <span>{formatDuration(daemon.positionMs)}</span>
                          <span>
                            {daemon.currentTrack.durationMs > 0
                              ? `-${formatDuration(
                                  Math.max(0, daemon.currentTrack.durationMs - daemon.positionMs)
                                )}`
                              : 'LIVE'}
                          </span>
                        </div>
                      </div>

                      {/* Large Automotive Touch Targets */}
                      <div className="flex items-center justify-between gap-2 w-full">
                        {daemon.isPodcastSkipActive ? (
                          <button
                            type="button"
                            onClick={daemon.previousTrack}
                            aria-label="Previous chapter or episode"
                            title="Previous chapter / episode"
                            className="min-w-[54px] min-h-[54px] rounded-full flex items-center justify-center transition-opacity cursor-pointer"
                            style={{
                              color: palette.mutedForeground,
                              backgroundColor: 'transparent',
                            }}
                          >
                            <SkipBack className="w-6 h-6" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => daemon.setShuffle(!daemon.shuffle)}
                            aria-label="Toggle shuffle"
                            className="min-w-[54px] min-h-[54px] rounded-full flex items-center justify-center transition-opacity cursor-pointer"
                            style={{
                              color: daemon.shuffle ? activeAccent : palette.mutedForeground,
                              backgroundColor: daemon.shuffle
                                ? palette.surfaceOverlay
                                : 'transparent',
                            }}
                          >
                            <Shuffle className="w-6 h-6" />
                          </button>
                        )}

                        {daemon.isPodcastSkipActive ? (
                          <button
                            type="button"
                            onClick={() => daemon.skipBySeconds(-15)}
                            aria-label="Rewind 15 seconds"
                            title="Rewind 15 seconds"
                            className="min-w-[70px] min-h-[62px] px-3 rounded-full flex items-center justify-center gap-1 text-sm font-mono-tabular font-bold transition-transform active:scale-95 cursor-pointer"
                            style={{
                              color: palette.foreground,
                              backgroundColor: palette.surfaceOverlay,
                            }}
                          >
                            <RotateCcw className="w-5 h-5 shrink-0" />
                            <span>15</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={daemon.previousTrack}
                            aria-label="Previous track"
                            className="min-w-[62px] min-h-[62px] rounded-full flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
                            style={{
                              color: palette.foreground,
                              backgroundColor: palette.surfaceOverlay,
                            }}
                          >
                            <SkipBack className="w-7 h-7 fill-current" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={daemon.togglePlayPause}
                          aria-label={daemon.isPlaying ? 'Pause' : 'Play'}
                          className="min-w-[74px] min-h-[74px] rounded-full flex items-center justify-center shadow-lg transition-transform active:scale-95 cursor-pointer"
                          style={{
                            backgroundColor: palette.foreground,
                            color: palette.isLightBackdrop ? '#F8FAFC' : '#0B0F17',
                          }}
                        >
                          {daemon.isPlaying ? (
                            <Pause className="w-9 h-9 fill-current" />
                          ) : (
                            <Play className="w-9 h-9 fill-current ml-0.5" />
                          )}
                        </button>

                        {daemon.isPodcastSkipActive ? (
                          <button
                            type="button"
                            onClick={() => daemon.skipBySeconds(30)}
                            aria-label="Skip forward 30 seconds"
                            title="Skip forward 30 seconds"
                            className="min-w-[70px] min-h-[62px] px-3 rounded-full flex items-center justify-center gap-1 text-sm font-mono-tabular font-bold transition-transform active:scale-95 cursor-pointer"
                            style={{
                              color: palette.foreground,
                              backgroundColor: palette.surfaceOverlay,
                            }}
                          >
                            <span>30</span>
                            <RotateCw className="w-5 h-5 shrink-0" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={daemon.nextTrack}
                            aria-label="Next track"
                            className="min-w-[62px] min-h-[62px] rounded-full flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
                            style={{
                              color: palette.foreground,
                              backgroundColor: palette.surfaceOverlay,
                            }}
                          >
                            <SkipForward className="w-7 h-7 fill-current" />
                          </button>
                        )}

                        {daemon.isPodcastSkipActive ? (
                          <button
                            type="button"
                            onClick={daemon.nextTrack}
                            aria-label="Next chapter or episode"
                            title="Next chapter / episode"
                            className="min-w-[54px] min-h-[54px] rounded-full flex items-center justify-center transition-opacity cursor-pointer"
                            style={{
                              color: palette.mutedForeground,
                              backgroundColor: 'transparent',
                            }}
                          >
                            <SkipForward className="w-6 h-6" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={daemon.toggleLike}
                            aria-label="Save track"
                            className="min-w-[54px] min-h-[54px] rounded-full flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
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
                              className={`w-6 h-6 ${daemon.currentTrack.liked ? 'fill-current' : ''}`}
                            />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                    );
                  })()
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
                        className={`grid gap-3 w-full ${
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
                              className="group text-left flex flex-col gap-2.5 p-2.5 rounded-2xl transition-transform active:scale-[0.98] cursor-pointer"
                              style={{
                                backgroundColor: focused
                                  ? palette.surfaceOverlay
                                  : 'rgba(0,0,0,0.16)',
                                outline: focused ? `2px solid ${activeAccent}` : 'none',
                              }}
                            >
                              <div className="aspect-square w-full overflow-hidden">
                                <AlbumArtFrame
                                  src={pl.artworkUrl}
                                  alt={pl.title}
                                  dominantColor={pl.dominantColor}
                                  sizeClass="w-full h-full"
                                  radiusPx={Math.max(8, daemon.themeTokens.artRadiusPx - 2)}
                                />
                              </div>
                              <div className="min-w-0 px-0.5">
                                <p className="font-display text-base font-bold truncate">
                                  {pl.title}
                                </p>
                                <p
                                  className="text-xs truncate mt-0.5"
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
                    <div className="w-full h-full flex flex-col gap-2.5 overflow-hidden">
                      {/* Search Input Mode Selector */}
                      <div className="flex items-center justify-between gap-2.5 shrink-0">
                        <div className="flex items-center gap-2 flex-1 min-w-0">
                          {(
                            [
                              { id: 'companion', label: 'Phone Companion' },
                              { id: 'keyboard', label: 'Touch Keys' },
                            ] as Array<{ id: SearchInputMode; label: string }>
                          ).map((mode) => (
                            <button
                              key={mode.id}
                              type="button"
                              onClick={() => daemon.setSearchMode(mode.id)}
                              className="min-h-[42px] px-3.5 rounded-xl text-sm font-semibold cursor-pointer whitespace-nowrap shrink-0"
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

                        <div className="flex items-center gap-2 text-sm font-mono-tabular shrink-0">
                          <span style={{ color: palette.mutedForeground }}>
                            {daemon.searchQuery ? `"${daemon.searchQuery}"` : 'All tracks'}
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
                          className="px-4 py-2.5 rounded-xl flex items-center justify-between gap-3 text-sm shrink-0"
                          style={{
                            backgroundColor: palette.surfaceOverlay,
                            border: `1px solid ${palette.borderColor}`,
                          }}
                        >
                          <span className="flex items-center gap-2.5">
                            <Smartphone className="w-4 h-4 shrink-0" />
                            <span>
                              Type in the Android 14 Companion panel — turn dial to browse, press to play.
                            </span>
                          </span>
                        </div>
                      )}

                      {/* Horizontal Snap-Scrolling Search Results Carousel (Rotary Dial Driven) */}
                      <div
                        ref={searchCarouselRef}
                        className="flex-1 min-h-0 overflow-x-auto overflow-y-hidden flex items-stretch gap-3 pb-1 snap-x snap-mandatory"
                      >
                        {daemon.filteredSearchTracks.length === 0 ? (
                          <div className="w-full flex items-center justify-center text-base opacity-80 py-8">
                            No {providerLabel} matches for &ldquo;{daemon.searchQuery}&rdquo;
                          </div>
                        ) : (
                          daemon.filteredSearchTracks.map((track, idx) => {
                            const focused =
                              idx === daemon.dialIndex % daemon.filteredSearchTracks.length;
                            const isCurrent = daemon.currentTrack?.id === track.id;
                            const compactForKeyboard = daemon.searchMode === 'keyboard';
                            return (
                              <button
                                key={track.id}
                                data-search-idx={idx}
                                type="button"
                                onClick={() => {
                                  daemon.setDialIndex(idx);
                                  daemon.selectTrack(track, 'ui');
                                }}
                                className={`shrink-0 snap-start rounded-2xl text-left transition-transform active:scale-[0.98] cursor-pointer ${
                                  compactForKeyboard
                                    ? 'w-[258px] h-full flex items-center gap-3 p-3'
                                    : 'w-[210px] sm:w-[224px] h-full flex flex-col justify-between gap-2.5 p-3'
                                }`}
                                style={{
                                  backgroundColor: focused
                                    ? palette.surfaceOverlay
                                    : 'rgba(0,0,0,0.2)',
                                  border: focused
                                    ? `2.5px solid ${activeAccent}`
                                    : isCurrent
                                      ? `1.5px solid ${palette.foreground}`
                                      : `1px solid ${palette.borderColor}`,
                                }}
                              >
                                <AlbumArtFrame
                                  src={track.artworkUrl}
                                  alt={track.title}
                                  dominantColor={track.dominantColor}
                                  sizeClass={
                                    compactForKeyboard
                                      ? 'w-[74px] h-[74px] shrink-0'
                                      : 'w-full flex-1 min-h-[112px] max-h-[144px]'
                                  }
                                  radiusPx={10}
                                />
                                <div className="min-w-0 w-full">
                                  <p
                                    className={`font-display font-bold truncate ${
                                      compactForKeyboard ? 'text-base' : 'text-base sm:text-lg'
                                    }`}
                                  >
                                    {track.title}
                                  </p>
                                  <p
                                    className="text-xs sm:text-sm truncate mt-0.5"
                                    style={{ color: palette.mutedForeground }}
                                  >
                                    {track.artist}
                                  </p>
                                </div>
                              </button>
                            );
                          })
                        )}
                      </div>

                      {/* Bottom-Aligned Touch Keyboard */}
                      {daemon.searchMode === 'keyboard' && (
                        <div className="flex flex-col gap-1.5 shrink-0 mt-auto pt-1">
                          {COMPACT_KEYS.map((row, rIdx) => (
                            <div key={rIdx} className="flex items-center justify-center gap-1.5 w-full">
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
                                  className="flex-1 h-[38px] px-2 min-w-[34px] max-w-[74px] rounded-lg text-sm font-semibold cursor-pointer"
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
                    </div>
                  )
                ) : daemon.activeView === 'queue' ? (
                  /* QUEUE VIEW */
                  <div className="w-full h-full min-h-0 flex flex-col gap-2.5 overflow-y-auto py-0.5 pr-1">
                    {daemon.providerTracks.map((track, idx) => {
                      const active = daemon.currentTrack?.id === track.id;
                      const focused = idx === daemon.dialIndex % daemon.providerTracks.length;
                      return (
                        <button
                          key={track.id}
                          type="button"
                          onClick={() => daemon.selectTrack(track, 'ui')}
                          className="w-full min-h-[66px] shrink-0 px-4 py-2.5 rounded-2xl flex items-center justify-between gap-3.5 text-left cursor-pointer"
                          style={{
                            backgroundColor: active
                              ? palette.surfaceOverlay
                              : 'rgba(0,0,0,0.16)',
                            border: focused
                              ? `2px solid ${activeAccent}`
                              : `1px solid ${palette.borderColor}`,
                          }}
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            <AlbumArtFrame
                              src={track.artworkUrl}
                              alt={track.title}
                              dominantColor={track.dominantColor}
                              sizeClass="w-12 h-12 shrink-0"
                              radiusPx={8}
                            />
                            <div className="min-w-0">
                              <p className="text-base font-semibold truncate">{track.title}</p>
                              <p
                                className="text-sm truncate"
                                style={{ color: palette.mutedForeground }}
                              >
                                {track.artist} · {track.album}
                              </p>
                            </div>
                          </div>
                          <span
                            className="text-sm font-mono-tabular shrink-0"
                            style={{ color: palette.mutedForeground }}
                          >
                            {active ? 'Now' : formatDuration(track.durationMs)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : daemon.activeView === 'apps' ||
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
                  />
                ) : (
                  /* DEVICE MENU (PRESET 4) WITH PROVIDERS, DISPLAY/SCREENSAVER, THEMES & WEATHER SUBMENUS */
                  menuSubpage === 'providers' ? (
                    <div className="w-full h-full flex flex-col gap-2.5 overflow-hidden">
                      <div className="flex items-center justify-between gap-2 shrink-0">
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setMenuSubpage('main')}
                            className="min-h-[44px] px-3.5 rounded-xl text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
                            style={{
                              backgroundColor: palette.surfaceOverlay,
                              color: palette.foreground,
                            }}
                          >
                            <ChevronLeft className="w-4 h-4" />
                            <span>Menu</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              daemon.setYtmStage(
                                daemon.ytmStage === 'stage_a' ? 'stage_b' : 'stage_a'
                              )
                            }
                            className="min-h-[44px] px-3.5 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
                            style={{
                              backgroundColor: palette.surfaceOverlay,
                              color: palette.foreground,
                            }}
                          >
                            {daemon.ytmStage === 'stage_a' ? 'Basic' : 'Companion'}
                          </button>
                          <button
                            type="button"
                            onClick={daemon.cycleRepeat}
                            className="min-h-[44px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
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
                        <div className="text-base font-display font-bold truncate pr-2 text-right">
                          Media Provider &amp; Playback
                        </div>
                      </div>

                      <div
                        className={`flex-1 min-h-0 overflow-y-auto grid gap-2.5 pr-1 auto-rows-fr ${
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
                              className="min-h-[70px] p-3.5 rounded-2xl text-left flex items-center gap-3.5 transition-transform active:scale-[0.98] cursor-pointer"
                              style={{
                                backgroundColor: palette.surfaceOverlay,
                                border: selected
                                  ? `2px solid ${activeAccent}`
                                  : `1px solid ${palette.borderColor}`,
                              }}
                            >
                              <ProviderLogo provider={pid} size={38} className="shrink-0" />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-1.5">
                                  <span className="font-display text-base font-bold truncate">
                                    {meta.name}
                                  </span>
                                  {selected && (
                                    <Check
                                      className="w-5 h-5 shrink-0"
                                      style={{ color: activeAccent }}
                                    />
                                  )}
                                </div>
                                <p
                                  className="text-xs truncate mt-0.5"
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
                    <div className="w-full h-full flex flex-col gap-2.5 overflow-y-auto pr-1">
                      <div className="flex items-center justify-between gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setMenuSubpage('main')}
                          className="min-h-[44px] px-3.5 rounded-xl text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
                          style={{
                            backgroundColor: palette.surfaceOverlay,
                            color: palette.foreground,
                          }}
                        >
                          <ChevronLeft className="w-4 h-4" />
                          <span>Menu</span>
                        </button>
                        <div className="text-base font-display font-bold">
                          Display &amp; Screensaver
                        </div>
                        <div className="w-[72px] shrink-0" />
                      </div>

                      {/* Auto Night-Dimming & Ambient Brightness */}
                      <div
                        className="rounded-2xl p-3.5 flex flex-col gap-3"
                        style={{
                          backgroundColor: palette.surfaceOverlay,
                          border: `1px solid ${palette.borderColor}`,
                        }}
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="text-sm font-display font-semibold flex items-center gap-1.5">
                            {daemon.isNightDimActive ? (
                              <Moon className="w-4 h-4" />
                            ) : (
                              <Sun className="w-4 h-4" />
                            )}
                            <span>Auto Night-Dimming &amp; Brightness</span>
                          </div>
                          <div className="flex items-center gap-1.5">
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
                                className="min-h-[40px] px-3.5 rounded-xl text-sm font-semibold cursor-pointer"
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
                            className="text-xs font-mono-tabular w-20 shrink-0"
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
                        className="rounded-2xl p-3.5 flex flex-col gap-3"
                        style={{
                          backgroundColor: palette.surfaceOverlay,
                          border: `1px solid ${palette.borderColor}`,
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-sm font-display font-semibold">
                            Idle Screensaver / Parked Clock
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
                            className="min-h-[40px] px-4 rounded-xl text-sm font-semibold cursor-pointer whitespace-nowrap"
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
                          <div className="flex items-center justify-between text-xs font-mono-tabular">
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
                            className="flex items-center justify-between text-[11px] font-mono-tabular"
                            style={{ color: palette.mutedForeground }}
                          >
                            <span>30 seconds</span>
                            <span>60 seconds</span>
                            <span>5 minutes</span>
                          </div>
                        </div>
                      </div>

                      {/* Now Playing Media Style (Cover Art vs Spinning Vinyl Turntable) */}
                      <div
                        className="rounded-2xl p-3.5 flex items-center justify-between gap-2 flex-wrap"
                        style={{
                          backgroundColor: palette.surfaceOverlay,
                          border: `1px solid ${palette.borderColor}`,
                        }}
                      >
                        <div className="text-sm font-display font-semibold">
                          Media Player Style
                        </div>
                        <div className="flex items-center gap-1.5">
                          {(
                            [
                              { id: 'cover', label: 'Cover Art' },
                              { id: 'vinyl', label: 'Vinyl' },
                            ] as Array<{ id: NowPlayingStyle; label: string }>
                          ).map((mode) => (
                            <button
                              key={mode.id}
                              type="button"
                              onClick={() =>
                                daemon.updateDisplaySettings(
                                  { nowPlayingStyle: mode.id },
                                  `Media Player -> ${mode.label}`
                                )
                              }
                              className="min-h-[40px] px-3.5 rounded-xl text-sm font-semibold cursor-pointer"
                              style={{
                                backgroundColor:
                                  daemon.displaySettings.nowPlayingStyle === mode.id
                                    ? activeAccent
                                    : 'rgba(0,0,0,0.22)',
                                color:
                                  daemon.displaySettings.nowPlayingStyle === mode.id
                                    ? '#FFFFFF'
                                    : palette.foreground,
                              }}
                            >
                              {mode.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Podcast / Audiobook Quick-Skip Mode */}
                      <div
                        className="rounded-2xl p-3.5 flex items-center justify-between gap-2 flex-wrap"
                        style={{
                          backgroundColor: palette.surfaceOverlay,
                          border: `1px solid ${palette.borderColor}`,
                        }}
                      >
                        <div className="text-sm font-display font-semibold">
                          Podcast / Audiobook Quick-Skip (-15s / +30s)
                        </div>
                        <div className="flex items-center gap-1.5">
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
                              className="min-h-[40px] px-3.5 rounded-xl text-sm font-semibold cursor-pointer"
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

                      {/* On-Device Feed Transport (127.0.0.1:5055 WS -> Android SPP vs Simulator HTTP) */}
                      <div
                        className="rounded-2xl p-3.5 flex items-center justify-between gap-2 flex-wrap"
                        style={{
                          backgroundColor: palette.surfaceOverlay,
                          border: `1px solid ${palette.borderColor}`,
                        }}
                      >
                        <div className="text-sm font-display font-semibold">
                          On-Device Feed Transport
                        </div>
                        <div className="flex items-center gap-1.5">
                          {(
                            [
                              { id: 'auto', label: 'Auto' },
                              { id: 'device_ws', label: 'WS :5055' },
                              { id: 'simulator_http', label: 'Sim HTTP' },
                            ] as Array<{ id: TransportMode; label: string }>
                          ).map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => daemon.setTransportMode(m.id)}
                              className="min-h-[40px] px-3.5 rounded-xl text-sm font-semibold cursor-pointer"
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
                    <div className="w-full h-full flex flex-col gap-2.5 overflow-hidden">
                      <div className="flex items-center justify-between gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setMenuSubpage('main')}
                          className="min-h-[42px] px-3 rounded-xl text-sm font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                          style={{
                            backgroundColor: palette.surfaceOverlay,
                            color: palette.foreground,
                          }}
                        >
                          <ChevronLeft className="w-4 h-4" />
                          <span>Menu</span>
                        </button>

                        {/* Inline Theme Category Filters */}
                        <div className="flex-1 min-w-0 flex items-center justify-center gap-1.5 overflow-x-auto">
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
                                className="min-h-[40px] px-3 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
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
                          className="min-h-[42px] px-3 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                          style={{
                            backgroundColor: palette.surfaceOverlay,
                            color: palette.foreground,
                          }}
                        >
                          {useThemePalette ? 'Backdrop: Theme' : 'Backdrop: Art'}
                        </button>
                      </div>

                      <div
                        className={`flex-1 min-h-0 overflow-y-auto grid gap-2.5 pr-1 content-start ${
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
                                className="min-h-[66px] px-3.5 py-2.5 rounded-2xl text-left flex items-center gap-3.5 transition-transform active:scale-[0.98] cursor-pointer"
                                style={{
                                  backgroundColor: palette.surfaceOverlay,
                                  border: isSelected
                                    ? `2px solid ${activeAccent}`
                                    : `1px solid ${palette.borderColor}`,
                                }}
                              >
                                {/* Swatch Preview */}
                                <div
                                  className="w-12 h-12 rounded-xl shrink-0 flex items-end justify-end p-1 border border-white/15 relative overflow-hidden"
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
                                      className="w-2.5 h-2.5 rounded-full"
                                      style={{ backgroundColor: preset.tokens.accentYtm }}
                                    />
                                    <span
                                      className="w-2.5 h-2.5 rounded-full"
                                      style={{ backgroundColor: preset.tokens.accentSpotify }}
                                    />
                                  </span>
                                </div>

                                <div className="min-w-0 flex-1 flex items-center justify-between gap-2">
                                  <span className="font-display text-base font-bold truncate">
                                    {preset.name}
                                  </span>
                                  {isSelected && (
                                    <Check
                                      className="w-5 h-5 shrink-0"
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
                    <div className="w-full h-full flex flex-col justify-between gap-3">
                      <div className="flex items-center justify-between gap-2 shrink-0">
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setMenuSubpage('main')}
                            className="min-h-[44px] px-3.5 rounded-xl text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
                            style={{
                              backgroundColor: palette.surfaceOverlay,
                              color: palette.foreground,
                            }}
                          >
                            <ChevronLeft className="w-4 h-4" />
                            <span>Menu</span>
                          </button>
                          <button
                            type="button"
                            onClick={daemon.weather.toggleUnit}
                            className="min-h-[44px] px-3.5 rounded-xl text-sm font-mono-tabular font-semibold cursor-pointer whitespace-nowrap"
                            style={{
                              backgroundColor: palette.surfaceOverlay,
                              color: palette.foreground,
                            }}
                          >
                            {daemon.weather.unit === 'fahrenheit' ? '°F / mph' : '°C / km/h'}
                          </button>
                        </div>
                        <div className="text-base font-display font-bold truncate pr-2 text-right">
                          Weather Settings
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2.5 shrink-0">
                        <button
                          type="button"
                          onClick={daemon.weather.useBrowserGps}
                          aria-label="Sync GPS location"
                          className="min-h-[48px] px-4 rounded-xl text-base sm:text-lg font-display font-bold flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                          style={{ backgroundColor: activeAccent, color: '#FFFFFF' }}
                        >
                          <LocateFixed className="w-5 h-5 shrink-0" />
                          <span>{daemon.weather.geoBusy ? 'Locating...' : 'GPS'}</span>
                        </button>
                        <div
                          className="flex-1 min-h-[48px] px-4 rounded-xl text-base sm:text-lg font-display font-bold flex items-center gap-2.5 truncate"
                          style={{
                            backgroundColor: palette.surfaceOverlay,
                            color: palette.foreground,
                            border: `1px solid ${palette.borderColor}`,
                          }}
                        >
                          <Smartphone className="w-5 h-5 shrink-0" style={{ color: activeAccent }} />
                          <span className="truncate">SEARCH CUSTOM CITIES IN APP</span>
                        </div>
                      </div>

                      <div
                        className={`flex-1 min-h-0 grid gap-2.5 ${
                          isPortrait ? 'grid-cols-1' : 'grid-cols-2'
                        }`}
                      >
                        {PRESET_WEATHER_LOCATIONS.map((loc) => {
                          const selected = loc.name === daemon.weather.location.name;
                          return (
                            <button
                              key={loc.name}
                              type="button"
                              onClick={() => daemon.weather.selectLocation(loc)}
                              className="min-h-[58px] px-3 rounded-2xl text-[38px] sm:text-[42px] leading-none font-display font-extrabold tracking-tight cursor-pointer truncate flex items-center justify-center transition-transform active:scale-[0.98]"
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
                        className="flex items-center justify-between text-xs font-mono-tabular shrink-0"
                        style={{ color: palette.mutedForeground }}
                      >
                        <span>
                          Active: {daemon.weather.snapshot?.locationName ?? daemon.weather.location.name}
                        </span>
                      </div>
                    </div>
                  ) : menuSubpage === 'presets_cfg' ? (
                    <div className="w-full h-full flex flex-col gap-3 overflow-hidden">
                      <div className="flex items-center justify-between gap-2 shrink-0">
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setMenuSubpage('main')}
                            className="min-h-[44px] px-3.5 rounded-xl text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
                            style={{
                              backgroundColor: palette.surfaceOverlay,
                              color: palette.foreground,
                            }}
                          >
                            <ChevronLeft className="w-4 h-4" />
                            <span>Menu</span>
                          </button>
                          <button
                            type="button"
                            onClick={daemon.resetPresetBindings}
                            className="min-h-[44px] px-3.5 rounded-xl text-sm font-semibold cursor-pointer whitespace-nowrap"
                            style={{
                              backgroundColor: palette.surfaceOverlay,
                              color: palette.foreground,
                            }}
                          >
                            Reset
                          </button>
                        </div>
                        <div className="text-base font-display font-bold truncate pr-2 text-right">
                          Preset Buttons
                        </div>
                      </div>

                      {/* 4 Physical Preset Slot Selector Tabs */}
                      <div className="grid grid-cols-4 gap-2 shrink-0">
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
                              className="min-h-[52px] px-3 py-2 rounded-xl flex items-center justify-center text-center cursor-pointer transition-colors"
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
                              <span className="text-base sm:text-lg font-display font-bold truncate whitespace-nowrap">
                                {slot} - {opt?.shortLabel ?? assignedView}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Horizontal Carousel of Large Selectable Screen Cards */}
                      <div className="flex-1 min-h-0 flex items-stretch gap-3 overflow-x-auto snap-x snap-mandatory pb-1.5 pt-0.5 pr-2">
                        {daemon.presetActionOptions.map((opt) => {
                          const activeForSlot =
                            daemon.presetBindings[selectedPresetSlot] === opt.view;
                          const iconMap: Record<KioskView, React.ComponentType<{ className?: string }>> = {
                            now_playing: Play,
                            clock: Clock,
                            weather: CloudSun,
                            settings: Settings,
                            apps: AppWindow,
                            browse: LayoutGrid,
                            search: Search,
                            queue: ListMusic,
                            vinyl: Disc3,
                            pomodoro: Timer,
                            home_assistant: Home,
                            stocks: TrendingUp,
                            flights: Plane,
                            rss: Newspaper,
                            sports: Trophy,
                          };
                          const OptionIcon = iconMap[opt.view] ?? AppWindow;
                          return (
                            <button
                              key={opt.view}
                              type="button"
                              onClick={() => daemon.setPresetBinding(selectedPresetSlot, opt.view)}
                              className="min-w-[196px] w-[196px] shrink-0 snap-start rounded-2xl p-5 flex flex-col justify-between text-left cursor-pointer transition-transform active:scale-[0.97]"
                              style={{
                                backgroundColor: activeForSlot
                                  ? activeAccent
                                  : palette.surfaceOverlay,
                                color: activeForSlot ? '#FFFFFF' : palette.foreground,
                                border: activeForSlot
                                  ? '2px solid rgba(255,255,255,0.45)'
                                  : `1px solid ${palette.borderColor}`,
                              }}
                            >
                              <div className="flex items-center justify-between gap-2 w-full">
                                <div
                                  className="w-14 h-14 rounded-2xl flex items-center justify-center shrink-0"
                                  style={{
                                    backgroundColor: activeForSlot
                                      ? 'rgba(255,255,255,0.22)'
                                      : 'rgba(255,255,255,0.08)',
                                    color: activeForSlot ? '#FFFFFF' : activeAccent,
                                  }}
                                >
                                  <OptionIcon className="w-7 h-7" />
                                </div>
                                {activeForSlot && (
                                  <div className="w-8 h-8 rounded-full bg-white/25 flex items-center justify-center shrink-0">
                                    <Check className="w-5 h-5 text-white" />
                                  </div>
                                )}
                              </div>
                              <div className="flex flex-col gap-0.5 min-w-0">
                                <span className="font-display text-xl font-bold leading-snug line-clamp-2">
                                  {opt.label}
                                </span>
                                <span
                                  className="text-xs font-mono-tabular"
                                  style={{
                                    color: activeForSlot
                                      ? 'rgba(255,255,255,0.85)'
                                      : palette.mutedForeground,
                                  }}
                                >
                                  {activeForSlot ? `Assigned to Button ${selectedPresetSlot}` : 'Tap to assign'}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    /* BIG-BUTTON MENU SCREEN (Headerless Full-Height Grid; Expanded into Top Void) */
                    <div className="w-full h-full flex flex-col overflow-hidden">
                      <div
                        className={`flex-1 min-h-0 grid gap-3.5 auto-rows-fr ${
                          isPortrait ? 'grid-cols-2' : 'grid-cols-3'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setMenuSubpage('providers')}
                          className="p-5 rounded-2xl text-left flex flex-col justify-between gap-2 transition-transform active:scale-[0.97] cursor-pointer"
                          style={{
                            backgroundColor: palette.surfaceOverlay,
                            border: `1px solid ${palette.borderColor}`,
                          }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <ProviderLogo provider={daemon.provider} size={48} className="shrink-0" />
                            <ChevronRight className="w-6 h-6 opacity-65 shrink-0" />
                          </div>
                          <div className="font-display text-xl sm:text-2xl font-bold truncate">
                            Media Provider
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => setMenuSubpage('presets_cfg')}
                          className="p-5 rounded-2xl text-left flex flex-col justify-between gap-2 transition-transform active:scale-[0.97] cursor-pointer"
                          style={{
                            backgroundColor: palette.surfaceOverlay,
                            border: `1px solid ${palette.borderColor}`,
                          }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div
                              className="w-14 h-14 rounded-2xl flex items-center justify-center shrink-0"
                              style={{ backgroundColor: activeAccent, color: '#FFFFFF' }}
                            >
                              <LayoutGrid className="w-7 h-7" />
                            </div>
                            <ChevronRight className="w-6 h-6 opacity-65 shrink-0" />
                          </div>
                          <div className="font-display text-xl sm:text-2xl font-bold truncate">
                            Preset Buttons
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => setMenuSubpage('display')}
                          className="p-5 rounded-2xl text-left flex flex-col justify-between gap-2 transition-transform active:scale-[0.97] cursor-pointer"
                          style={{
                            backgroundColor: palette.surfaceOverlay,
                            border: `1px solid ${palette.borderColor}`,
                          }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div
                              className="w-14 h-14 rounded-2xl flex items-center justify-center shrink-0"
                              style={{ backgroundColor: activeAccent, color: '#FFFFFF' }}
                            >
                              <SlidersHorizontal className="w-7 h-7" />
                            </div>
                            <ChevronRight className="w-6 h-6 opacity-65 shrink-0" />
                          </div>
                          <div className="font-display text-xl sm:text-2xl font-bold truncate">
                            Display
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => setMenuSubpage('themes')}
                          className="p-5 rounded-2xl text-left flex flex-col justify-between gap-2 transition-transform active:scale-[0.97] cursor-pointer"
                          style={{
                            backgroundColor: palette.surfaceOverlay,
                            border: `1px solid ${palette.borderColor}`,
                          }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div
                              className="w-14 h-14 rounded-2xl flex items-center justify-center shrink-0"
                              style={{ backgroundColor: activeAccent, color: '#FFFFFF' }}
                            >
                              <Palette className="w-7 h-7" />
                            </div>
                            <ChevronRight className="w-6 h-6 opacity-65 shrink-0" />
                          </div>
                          <div className="font-display text-xl sm:text-2xl font-bold truncate">
                            Themes
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => setMenuSubpage('weather')}
                          className="p-5 rounded-2xl text-left flex flex-col justify-between gap-2 transition-transform active:scale-[0.97] cursor-pointer"
                          style={{
                            backgroundColor: palette.surfaceOverlay,
                            border: `1px solid ${palette.borderColor}`,
                          }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div
                              className="w-14 h-14 rounded-2xl flex items-center justify-center shrink-0"
                              style={{ backgroundColor: activeAccent, color: '#FFFFFF' }}
                            >
                              <CloudSun className="w-7 h-7" />
                            </div>
                            <ChevronRight className="w-6 h-6 opacity-65 shrink-0" />
                          </div>
                          <div className="font-display text-xl sm:text-2xl font-bold truncate">
                            Weather
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => daemon.setActiveView('home_assistant')}
                          className="p-5 rounded-2xl text-left flex flex-col justify-between gap-2 transition-transform active:scale-[0.97] cursor-pointer"
                          style={{
                            backgroundColor: palette.surfaceOverlay,
                            border: `1px solid ${palette.borderColor}`,
                          }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div
                              className="w-14 h-14 rounded-2xl flex items-center justify-center shrink-0"
                              style={{ backgroundColor: activeAccent, color: '#FFFFFF' }}
                            >
                              <Home className="w-7 h-7" />
                            </div>
                            <ChevronRight className="w-6 h-6 opacity-65 shrink-0" />
                          </div>
                          <div className="font-display text-xl sm:text-2xl font-bold truncate">
                            Home Assistant
                          </div>
                        </button>
                      </div>
                    </div>
                  )
                )}
              </div>

              {/* Quiet Kiosk Bottom Status Line */}
              <div
                className="flex items-center justify-between text-[11px] font-mono-tabular shrink-0 pt-0.5"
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
                className="absolute inset-x-3 top-[74px] z-30 rounded-2xl p-4 shadow-2xl border border-white/15"
                style={{ backgroundColor: 'rgba(11, 14, 20, 0.96)', color: '#F8FAFC' }}
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="font-display text-sm font-semibold tracking-wide text-slate-200">
                    Select Media Provider
                  </span>
                  <button
                    type="button"
                    onClick={() => setProviderDrawerOpen(false)}
                    aria-label="Close provider switcher"
                    className="w-9 h-9 rounded-lg flex items-center justify-center bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div
                  className={`grid gap-2.5 ${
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
                        className="min-h-[62px] px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-left transition-transform active:scale-95 cursor-pointer"
                        style={{
                          backgroundColor: selected
                            ? 'rgba(255,255,255,0.16)'
                            : 'rgba(255,255,255,0.06)',
                          border: selected
                            ? `1.5px solid ${activeAccent}`
                            : '1px solid rgba(255,255,255,0.1)',
                        }}
                      >
                        <ProviderLogo provider={pid} size={32} className="shrink-0" />
                        <span className="text-sm font-semibold truncate text-white">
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
              <div className="pointer-events-none absolute top-[72px] left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-lg bg-black/85 text-white text-xs font-medium border border-white/15 shadow-lg">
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
