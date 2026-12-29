import React, { useEffect, useState } from 'react';
import {
  CarFront,
  Clock,
  Cloud,
  CloudLightning,
  CloudRain,
  CloudSnow,
  Disc3,
  Home,
  Lightbulb,
  LocateFixed,
  Lock,
  LockOpen,
  Minus,
  Pause,
  Plane,
  Play,
  Plus,
  Radar,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Rss,
  Settings,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sun,
  Timer,
  TrendingUp,
  Trophy,
  Wind,
} from 'lucide-react';
import type { useMockNocturneDaemon } from '../hooks/useMockNocturneDaemon';
import { PRESET_WEATHER_LOCATIONS } from '../hooks/useWeatherFeed';
import type { AccessiblePalette, HomeAssistantAction, KioskView } from '../types/provider';
import { InfoApplets } from './InfoApplets';

interface DeskthingAppletsProps {
  daemon: ReturnType<typeof useMockNocturneDaemon>;
  palette: AccessiblePalette;
  activeAccent: string;
  isPortrait: boolean;
}

function WeatherConditionIcon({ code, className }: { code: number; className?: string }) {
  if (code === 0 || code === 1) return <Sun className={className} />;
  if (code >= 71 && code <= 86) return <CloudSnow className={className} />;
  if (code >= 95) return <CloudLightning className={className} />;
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return <CloudRain className={className} />;
  }
  return <Cloud className={className} />;
}

function HomeAssistantTileIcon({
  icon,
  active,
  className,
}: {
  icon: HomeAssistantAction['icon'];
  active: boolean;
  className?: string;
}) {
  if (icon === 'garage') return <CarFront className={className} />;
  if (icon === 'lights') return <Lightbulb className={className} />;
  if (icon === 'lock') {
    return active ? <Lock className={className} /> : <LockOpen className={className} />;
  }
  return <Home className={className} />;
}

function formatCountdown(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export function DeskthingApplets({
  daemon,
  palette,
  activeAccent,
  isPortrait,
}: DeskthingAppletsProps) {
  const [now, setNow] = useState<Date>(() => new Date());
  const [showPomoSettings, setShowPomoSettings] = useState<boolean>(false);
  const [showCityPicker, setShowCityPicker] = useState<boolean>(false);
  const [showRadarView, setShowRadarView] = useState<boolean>(false);
  const [radarFrameIdx, setRadarFrameIdx] = useState<number>(0);
  const [radarLooping, setRadarLooping] = useState<boolean>(false);
  const [showHaConfig, setShowHaConfig] = useState<boolean>(false);
  const [haUrlDraft, setHaUrlDraft] = useState<string>(() => daemon.homeAssistant.baseUrl);

  useEffect(() => {
    setHaUrlDraft(daemon.homeAssistant.baseUrl);
  }, [daemon.homeAssistant.baseUrl]);

  useEffect(() => {
    if (daemon.activeView !== 'clock') return;
    const t = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(t);
  }, [daemon.activeView]);

  const radarFramesCount = daemon.weather.radarSnapshot?.frames?.length ?? 0;
  useEffect(() => {
    if (radarFramesCount > 0) {
      setRadarFrameIdx(radarFramesCount - 1);
    }
  }, [radarFramesCount, daemon.weather.radarSnapshot?.timestampIso]);

  useEffect(() => {
    if (!showRadarView || !radarLooping || radarFramesCount <= 1) return;
    const timer = window.setInterval(() => {
      setRadarFrameIdx((prev) => (prev + 1) % radarFramesCount);
    }, 900);
    return () => window.clearInterval(timer);
  }, [showRadarView, radarLooping, radarFramesCount]);

  if (
    daemon.activeView === 'stocks' ||
    daemon.activeView === 'flights' ||
    daemon.activeView === 'rss' ||
    daemon.activeView === 'sports'
  ) {
    return (
      <InfoApplets
        daemon={daemon}
        palette={palette}
        activeAccent={activeAccent}
        isPortrait={isPortrait}
      />
    );
  }

  if (daemon.activeView === 'apps') {
    const appsList: Array<{
      id: KioskView;
      title: string;
      icon: React.ComponentType<{ className?: string }>;
    }> = [
      { id: 'clock', title: 'Dashboard Clock', icon: Clock },
      { id: 'weather', title: 'Weather Glance', icon: CloudRain },
      { id: 'pomodoro', title: 'Pomodoro Timer', icon: Timer },
      { id: 'home_assistant', title: 'Home Assistant', icon: Home },
    ];

    if (daemon.infoFeeds.stocks.config.enabled) {
      appsList.push({ id: 'stocks', title: 'Stock Ticker', icon: TrendingUp });
    }

    if (daemon.infoFeeds.flights.config.enabled) {
      appsList.push({ id: 'flights', title: 'Flight Tracker', icon: Plane });
    }

    if (daemon.infoFeeds.rss.config.enabled) {
      appsList.push({ id: 'rss', title: 'News Feed', icon: Rss });
    }

    if (daemon.infoFeeds.sports.config.enabled) {
      appsList.push({ id: 'sports', title: 'Sports Scores', icon: Trophy });
    }

    appsList.push({ id: 'settings', title: 'Menu', icon: Settings });

    return (
      <div className="w-full h-full flex flex-col gap-2 overflow-hidden">
        <div className="flex items-center justify-between px-1 shrink-0">
          <h3 className="font-display text-sm font-bold tracking-[0.14em] uppercase">APPS</h3>
        </div>

        <div
          className={`flex-1 min-h-0 overflow-y-auto grid gap-3 auto-rows-fr pr-0.5 ${
            isPortrait ? 'grid-cols-2' : 'grid-cols-3'
          }`}
        >
          {appsList.map((app) => {
            const Icon = app.icon;
            return (
              <button
                key={app.id}
                type="button"
                onClick={() => daemon.setActiveView(app.id)}
                className="min-h-[82px] px-4 py-3 rounded-2xl text-left flex items-center gap-3.5 transition-transform active:scale-[0.97] cursor-pointer"
                style={{
                  backgroundColor: palette.surfaceOverlay,
                  border: `1px solid ${palette.borderColor}`,
                }}
              >
                <div
                  className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: activeAccent,
                    color: '#FFFFFF',
                  }}
                >
                  <Icon className="w-6 h-6" />
                </div>
                <span className="font-display text-base font-bold leading-tight whitespace-normal break-words min-w-0 flex-1">
                  {app.title}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (daemon.activeView === 'home_assistant') {
    return (
      <div className="w-full h-full flex flex-col justify-between gap-2.5 px-0.5">
        <div className="flex items-center justify-between gap-2 shrink-0">
          <h3 className="font-display text-lg font-bold truncate flex items-center gap-2 min-w-0">
            <Home className="w-5 h-5 shrink-0" style={{ color: activeAccent }} />
            <span>Home Assistant</span>
          </h3>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowHaConfig((s) => !s)}
              aria-label="Configure Home Assistant webhook URL"
              className="min-w-[46px] min-h-[46px] rounded-xl flex items-center justify-center cursor-pointer"
              style={{
                backgroundColor: showHaConfig ? palette.foreground : palette.surfaceOverlay,
                color: showHaConfig
                  ? palette.isLightBackdrop
                    ? '#F8FAFC'
                    : '#0B0F17'
                  : palette.foreground,
              }}
            >
              <SlidersHorizontal className="w-5 h-5" />
            </button>
          </div>
        </div>

        {showHaConfig ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              daemon.setHomeAssistantBaseUrl(haUrlDraft);
              setShowHaConfig(false);
            }}
            className="flex-1 rounded-2xl p-5 flex flex-col justify-center gap-3.5"
            style={{
              backgroundColor: palette.surfaceOverlay,
              border: `1px solid ${palette.borderColor}`,
            }}
          >
            <div className="text-sm font-display font-semibold">
              Home Assistant Base URL (Relayed by Android 14 Companion)
            </div>
            <p className="text-xs leading-relaxed" style={{ color: palette.mutedForeground }}>
              Uses unauthenticated Home Assistant Webhook IDs (e.g.{' '}
              <span className="font-mono-tabular">/api/webhook/car_thing_toggle_garage</span>) so no
              long-lived bearer token is ever stored on the Car Thing hardware.
            </p>
            <div className="flex items-center gap-2.5">
              <input
                type="url"
                value={haUrlDraft}
                onChange={(e) => setHaUrlDraft(e.target.value)}
                placeholder="https://home.example.com (leave empty for Demo)"
                className="flex-1 min-h-[48px] px-4 rounded-xl text-sm focus:outline-none"
                style={{
                  backgroundColor: 'rgba(0,0,0,0.28)',
                  color: palette.foreground,
                  border: `1px solid ${palette.borderColor}`,
                }}
              />
              <button
                type="submit"
                className="min-h-[48px] px-5 rounded-xl text-sm font-semibold cursor-pointer whitespace-nowrap"
                style={{ backgroundColor: activeAccent, color: '#FFFFFF' }}
              >
                Save URL
              </button>
            </div>
          </form>
        ) : (
          <div className={`flex-1 min-h-0 grid gap-3 auto-rows-fr ${isPortrait ? 'grid-cols-1' : 'grid-cols-2'}`}>
            {daemon.homeAssistant.actions.map((action) => (
              <button
                key={action.id}
                type="button"
                onClick={() => daemon.triggerHomeAssistantAction(action.id)}
                className="min-h-[108px] p-5 rounded-2xl text-left flex items-center justify-between gap-3.5 transition-transform active:scale-[0.98] cursor-pointer"
                style={{
                  backgroundColor: action.active ? activeAccent : palette.surfaceOverlay,
                  color: action.active ? '#FFFFFF' : palette.foreground,
                  border: `1px solid ${action.active ? 'rgba(255,255,255,0.28)' : palette.borderColor}`,
                }}
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div
                    className="w-14 h-14 rounded-2xl flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: action.active ? 'rgba(0,0,0,0.24)' : 'rgba(0,0,0,0.22)',
                    }}
                  >
                    <HomeAssistantTileIcon
                      icon={action.icon}
                      active={action.active}
                      className="w-7 h-7"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="font-display text-lg font-bold truncate">{action.label}</div>
                    <div
                      className="text-sm truncate mt-0.5"
                      style={{
                        color: action.active ? 'rgba(255,255,255,0.85)' : palette.mutedForeground,
                      }}
                    >
                      {action.subtitle}
                    </div>
                  </div>
                </div>
                <span className="font-mono-tabular text-sm font-semibold shrink-0 px-3 py-1.5 rounded-xl bg-black/25">
                  {action.active ? action.activeLabel : action.inactiveLabel}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (daemon.activeView === 'clock') {
    const timeStr = now.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
    const dateStr = now.toLocaleDateString([], {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    });
    const trackProgressPct =
      daemon.currentTrack && daemon.currentTrack.durationMs > 0
        ? Math.min(100, (daemon.positionMs / daemon.currentTrack.durationMs) * 100)
        : 0;

    return (
      <div className="w-full h-full flex flex-col items-center justify-between gap-2 pt-0.5 pb-0.5 px-1 text-center overflow-hidden">
        {/* Date Above Enlarged Time (+15%) */}
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center">
          <div
            className="font-display text-xl sm:text-2xl font-semibold tracking-tight leading-snug"
            style={{ color: palette.mutedForeground }}
          >
            {dateStr}
          </div>
          <div
            className="font-mono-tabular font-bold tracking-tighter leading-[0.9] whitespace-nowrap mt-1"
            style={{ fontSize: isPortrait ? '97px' : '143px' }}
          >
            {timeStr}
          </div>
        </div>

        {/* Compact Media Display (-10% height to frame enlarged clock cleanly) */}
        {daemon.currentTrack ? (
          <div
            className="w-full shrink-0 min-h-[112px] px-4 py-2.5 rounded-2xl flex flex-col justify-between gap-2"
            style={{
              backgroundColor: palette.surfaceOverlay,
              border: `1px solid ${palette.borderColor}`,
            }}
          >
            <div className="flex items-center justify-between gap-3.5 min-h-0">
              <button
                type="button"
                onClick={() => daemon.setActiveView('now_playing')}
                className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
              >
                {daemon.currentTrack.artworkUrl ? (
                  <img
                    src={daemon.currentTrack.artworkUrl}
                    alt={daemon.currentTrack.title}
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-xl object-cover shrink-0 shadow-md"
                  />
                ) : (
                  <div
                    className="w-16 h-16 rounded-xl shrink-0 flex items-center justify-center"
                    style={{
                      background: `linear-gradient(135deg, ${daemon.currentTrack.dominantColor}, #0B0F17)`,
                    }}
                  >
                    <Disc3 className="w-7 h-7 text-white/85" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="font-display text-lg sm:text-xl font-bold leading-tight line-clamp-2">
                    {daemon.currentTrack.title}
                  </div>
                  <div
                    className="text-sm sm:text-base font-medium truncate mt-0.5"
                    style={{ color: palette.mutedForeground }}
                  >
                    {daemon.currentTrack.artist}
                    {daemon.currentTrack.album ? ` · ${daemon.currentTrack.album}` : ''}
                  </div>
                </div>
              </button>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => daemon.skipBySeconds(-15)}
                  aria-label="Rewind 15 seconds"
                  className="min-w-[54px] min-h-[52px] px-2.5 rounded-full flex items-center justify-center gap-1 text-sm font-mono-tabular font-bold cursor-pointer transition-transform active:scale-95"
                  style={{
                    backgroundColor: 'rgba(0,0,0,0.28)',
                    color: palette.foreground,
                    border: `1px solid ${palette.borderColor}`,
                  }}
                >
                  <RotateCcw className="w-4 h-4 shrink-0" />
                  <span>15</span>
                </button>
                <button
                  type="button"
                  onClick={daemon.togglePlayPause}
                  aria-label={daemon.isPlaying ? 'Pause' : 'Play'}
                  className="min-w-[60px] min-h-[60px] rounded-full flex items-center justify-center shrink-0 cursor-pointer shadow-lg transition-transform active:scale-95"
                  style={{
                    backgroundColor: palette.foreground,
                    color: palette.isLightBackdrop ? '#F8FAFC' : '#0B0F17',
                  }}
                >
                  {daemon.isPlaying ? (
                    <Pause className="w-6 h-6 fill-current" />
                  ) : (
                    <Play className="w-6 h-6 fill-current ml-0.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => daemon.skipBySeconds(30)}
                  aria-label="Skip forward 30 seconds"
                  className="min-w-[54px] min-h-[52px] px-2.5 rounded-full flex items-center justify-center gap-1 text-sm font-mono-tabular font-bold cursor-pointer transition-transform active:scale-95"
                  style={{
                    backgroundColor: 'rgba(0,0,0,0.28)',
                    color: palette.foreground,
                    border: `1px solid ${palette.borderColor}`,
                  }}
                >
                  <span>30</span>
                  <RotateCw className="w-4 h-4 shrink-0" />
                </button>
              </div>
            </div>

            {/* Subtle live track progress strip */}
            <div className="w-full h-1.5 rounded-full overflow-hidden bg-black/25 shrink-0">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${trackProgressPct}%`,
                  backgroundColor: activeAccent,
                  transition: 'width 250ms linear',
                }}
              />
            </div>
          </div>
        ) : (
          <div className="flex-1" />
        )}
      </div>
    );
  }

  if (daemon.activeView === 'weather') {
    const { weather } = daemon;
    const snap = weather.snapshot;
    const unitSymbol = weather.unit === 'fahrenheit' ? '°F' : '°C';
    const hourly = snap?.hourly ?? [];
    const temps = hourly.map((h) => h.temp);
    const minT = temps.length > 0 ? Math.min(...temps) - 2 : 50;
    const maxT = temps.length > 0 ? Math.max(...temps) + 2 : 70;
    const span = Math.max(4, maxT - minT);

    const count = Math.max(1, hourly.length);
    const pointYs = hourly.map((h) => Number((74 - ((h.temp - minT) / span) * 38).toFixed(1)));
    const points = hourly
      .map((_, i) => {
        const x = (((i + 0.5) / count) * 600).toFixed(1);
        return `${x},${pointYs[i]}`;
      })
      .join(' ');

    const updatedClock = snap
      ? new Date(snap.fetchedAtIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : null;

    const activeRadarFrame =
      weather.radarSnapshot?.frames && weather.radarSnapshot.frames.length > 0
        ? weather.radarSnapshot.frames[
            Math.min(radarFrameIdx, weather.radarSnapshot.frames.length - 1)
          ]
        : null;
    const activeRadarTiles = activeRadarFrame?.tiles ?? weather.radarSnapshot?.tiles ?? [];
    const activeRadarTimestamp =
      activeRadarFrame?.timestampIso ?? weather.radarSnapshot?.timestampIso ?? null;
    const radarImageSrc = weather.radarSnapshot?.imageBase64
      ? weather.radarSnapshot.imageBase64.startsWith('data:')
        ? weather.radarSnapshot.imageBase64
        : `data:image/jpeg;base64,${weather.radarSnapshot.imageBase64}`
      : null;

    return (
      <div className="w-full h-full flex flex-col justify-between px-1 gap-2">
        {/* Hide top weather stats completely when Radar is open so radar fills up to the top menu buttons */}
        {!showRadarView && (
          <div className="flex items-start justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <p
                className="text-sm font-mono-tabular truncate"
                style={{ color: palette.mutedForeground }}
              >
                {snap?.locationName ?? weather.location.name}
              </p>
              <div className="flex items-center gap-3.5 mt-0.5">
                <span className="font-mono-tabular text-5xl sm:text-6xl font-bold leading-none">
                  {snap ? `${snap.currentTemp}${unitSymbol}` : weather.loading ? '--°' : 'N/A'}
                </span>
                <div className="flex items-center gap-2.5 min-w-0">
                  {snap && (
                    <WeatherConditionIcon
                      code={snap.wmoCode}
                      className="w-8 h-8 shrink-0"
                    />
                  )}
                  <span
                    className="font-display text-lg sm:text-xl font-medium truncate"
                    style={{ color: palette.mutedForeground }}
                  >
                    {snap
                      ? snap.conditionLabel
                      : weather.loading
                        ? 'Fetching Open-Meteo...'
                        : 'Offline'}
                  </span>
                </div>
              </div>
            </div>

            <div
              className="text-right text-sm font-mono-tabular flex flex-col items-end gap-1 shrink-0"
              style={{ color: palette.mutedForeground }}
            >
              <span className="flex items-center justify-end gap-1.5">
                <Wind className="w-4 h-4" />
                <span>
                  {snap ? `${snap.windSpeed} ${snap.windUnit} ${snap.windCompass}` : '--'}
                </span>
              </span>
              <span>
                Precip {snap ? `${snap.precipProbNow}%` : '--'}
                {updatedClock ? ` · ${updatedClock}` : ''}
              </span>
            </div>
          </div>
        )}

        {showRadarView ? (
          <div
            className="flex-1 min-h-0 rounded-2xl overflow-hidden relative flex flex-col"
            style={{
              backgroundColor: '#0A101A',
              border: `1px solid ${palette.borderColor}`,
            }}
          >
            {radarImageSrc ? (
              <img
                src={radarImageSrc}
                alt={`Live RainViewer radar for ${weather.location.name}`}
                className="w-full h-full object-cover select-none"
              />
            ) : activeRadarTiles.length > 0 ? (
              <div className="relative w-full h-full overflow-hidden bg-[#0A101A]">
                <div
                  className="w-full h-full grid"
                  style={{
                    gridTemplateColumns: `repeat(${weather.radarSnapshot?.cols ?? 3}, minmax(0, 1fr))`,
                    gridTemplateRows: `repeat(${weather.radarSnapshot?.rows ?? 2}, minmax(0, 1fr))`,
                  }}
                >
                  {activeRadarTiles.map((tile) => (
                    <div key={`${tile.x}-${tile.y}`} className="relative w-full h-full overflow-hidden">
                      <img
                        src={tile.baseUrl}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                      {tile.labelUrl && (
                        <img
                          src={tile.labelUrl}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="absolute inset-0 w-full h-full object-cover opacity-85"
                        />
                      )}
                      <img
                        src={tile.radarUrl}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 w-full h-full object-cover opacity-85"
                      />
                    </div>
                  ))}
                </div>
                {typeof weather.radarSnapshot?.pinXPercent === 'number' &&
                  typeof weather.radarSnapshot?.pinYPercent === 'number' && (
                    <div
                      className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none flex items-center justify-center"
                      style={{
                        left: `${weather.radarSnapshot.pinXPercent}%`,
                        top: `${weather.radarSnapshot.pinYPercent}%`,
                      }}
                    >
                      <span
                        className="w-7 h-7 rounded-full opacity-35"
                        style={{ backgroundColor: activeAccent }}
                      />
                      <span
                        className="absolute w-3.5 h-3.5 rounded-full border-2 border-white shadow"
                        style={{ backgroundColor: activeAccent }}
                      />
                    </div>
                  )}
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center gap-2 px-4 text-center text-sm font-mono-tabular">
                <Radar
                  className={`w-7 h-7 ${weather.radarLoading ? 'animate-spin' : ''}`}
                  style={{ color: activeAccent }}
                />
                <span>
                  {weather.radarLoading
                    ? 'Pulling RainViewer local radar...'
                    : weather.radarError ?? 'Tap Refresh to load local rain radar'}
                </span>
              </div>
            )}

            {/* Compact RainViewer Corner Controls & Legend */}
            <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="px-2.5 py-1 rounded-lg text-xs font-mono-tabular font-semibold bg-black/75 text-white border border-white/15">
                  {weather.radarLoading
                    ? 'Updating...'
                    : `${weather.radarSnapshot?.locationName ?? weather.location.name} · ${
                        activeRadarTimestamp
                          ? new Date(activeRadarTimestamp).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : 'RainViewer'
                      }`}
                </span>
                {radarFramesCount > 1 && !radarImageSrc && (
                  <button
                    type="button"
                    onClick={() => setRadarLooping((v) => !v)}
                    className="px-2.5 py-1 rounded-lg text-xs font-mono-tabular font-semibold bg-black/75 text-white border border-white/20 flex items-center gap-1 cursor-pointer"
                  >
                    {radarLooping ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    <span>{radarLooping ? 'Pause' : 'Loop'}</span>
                  </button>
                )}
              </div>
              <span className="px-2.5 py-1 rounded-lg text-[11px] font-mono-tabular bg-black/75 text-white/90 border border-white/15 flex items-center gap-1.5 pointer-events-none">
                <span className="w-2 h-2 rounded-full bg-sky-400" />
                <span>Light</span>
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span className="w-2 h-2 rounded-full bg-amber-400" />
                <span className="w-2 h-2 rounded-full bg-rose-500" />
                <span>Heavy</span>
              </span>
            </div>
          </div>
        ) : showCityPicker ? (
          <div
            className="flex-1 min-h-0 rounded-2xl p-4 flex flex-col gap-3"
            style={{
              backgroundColor: palette.surfaceOverlay,
              border: `1px solid ${palette.borderColor}`,
            }}
          >
            <div className="flex items-center justify-between text-sm shrink-0">
              <span className="font-display font-semibold">Select Weather City (Open-Meteo)</span>
              <button
                type="button"
                onClick={() => {
                  weather.useBrowserGps();
                  setShowCityPicker(false);
                }}
                className="min-h-[40px] px-3.5 rounded-xl flex items-center gap-1.5 font-semibold cursor-pointer"
                style={{ backgroundColor: activeAccent, color: '#FFFFFF' }}
              >
                <LocateFixed className="w-4 h-4" />
                <span>{weather.geoBusy ? 'Locating...' : 'Use GPS'}</span>
              </button>
            </div>
            <div className="flex-1 grid grid-cols-3 gap-2.5">
              {PRESET_WEATHER_LOCATIONS.map((loc) => {
                const selected = loc.name === weather.location.name;
                return (
                  <button
                    key={loc.name}
                    type="button"
                    onClick={() => {
                      weather.selectLocation(loc);
                      setShowCityPicker(false);
                    }}
                    className="min-h-[48px] px-3 rounded-xl text-sm font-semibold cursor-pointer truncate"
                    style={{
                      backgroundColor: selected ? palette.foreground : 'rgba(0,0,0,0.22)',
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
          </div>
        ) : (
          <div
            className="flex-1 min-h-0 rounded-2xl px-4 py-3 flex flex-col justify-between gap-2.5"
            style={{
              backgroundColor: palette.surfaceOverlay,
              border: `1px solid ${palette.borderColor}`,
            }}
          >
            {hourly.length >= 2 ? (
              <>
                {/* Column-locked sparkline + aligned temperature markers */}
                <div className="relative w-full flex-1 min-h-[104px]">
                  <svg
                    viewBox="0 0 600 100"
                    preserveAspectRatio="none"
                    className="absolute inset-0 w-full h-full overflow-visible"
                    role="img"
                    aria-label="Live 6-hour Open-Meteo temperature forecast curve"
                  >
                    <polyline
                      fill="none"
                      stroke={activeAccent}
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      vectorEffect="non-scaling-stroke"
                      points={points}
                    />
                  </svg>

                  <div
                    className="absolute inset-0 grid pointer-events-none"
                    style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
                  >
                    {hourly.map((h, i) => {
                      const y = pointYs[i];
                      return (
                        <div key={`pt-${h.label}-${i}`} className="relative h-full">
                          <span
                            className="absolute left-1/2 -translate-x-1/2 text-sm font-mono-tabular font-bold leading-none whitespace-nowrap"
                            style={{
                              top: `${Math.max(4, y - 24)}%`,
                              color: palette.foreground,
                            }}
                          >
                            {h.temp}°
                          </span>
                          <span
                            className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-3 rounded-full"
                            style={{
                              top: `${y}%`,
                              backgroundColor: palette.foreground,
                            }}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Actual local hour + weather icon / precip % (uniform white/foreground color) */}
                <div
                  className="grid pt-2 border-t shrink-0"
                  style={{
                    gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))`,
                    borderColor: palette.borderColor,
                  }}
                >
                  {hourly.map((h, i) => (
                    <div
                      key={`col-${h.label}-${i}`}
                      className="flex flex-col items-center justify-center text-center leading-tight gap-1"
                    >
                      <span
                        className="text-sm font-mono-tabular font-bold"
                        style={{ color: palette.foreground }}
                      >
                        {h.label}
                      </span>
                      <div
                        className="flex items-center justify-center gap-1 text-xs font-mono-tabular font-medium"
                        style={{ color: palette.foreground }}
                      >
                        {typeof h.wmoCode === 'number' ? (
                          <WeatherConditionIcon
                            code={h.wmoCode}
                            className="w-4 h-4 shrink-0"
                          />
                        ) : (
                          <Cloud className="w-4 h-4 shrink-0" />
                        )}
                        <span className="opacity-75">/</span>
                        <span>{h.precipProb}%</span>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-sm font-mono-tabular">
                {weather.loading
                  ? 'Loading live 6-hour Open-Meteo curve...'
                  : weather.error ?? 'Tap Refresh to fetch Open-Meteo forecast'}
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 text-sm shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setShowRadarView(false);
                setShowCityPicker((prev) => !prev);
              }}
              className="min-h-[44px] px-4 rounded-xl font-semibold cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: showCityPicker ? activeAccent : palette.surfaceOverlay,
                color: showCityPicker ? '#FFFFFF' : palette.foreground,
              }}
            >
              {showCityPicker ? 'Forecast' : 'City / GPS'}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowCityPicker(false);
                if (!showRadarView) {
                  setShowRadarView(true);
                  void weather.fetchRadar();
                } else {
                  setShowRadarView(false);
                }
              }}
              aria-label={showRadarView ? 'Back to forecast' : 'Open local rain radar'}
              title="Local Rain Radar (pulled from phone)"
              className="min-w-[48px] min-h-[44px] px-3.5 rounded-xl flex items-center justify-center gap-1.5 font-semibold cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: showRadarView ? activeAccent : palette.surfaceOverlay,
                color: showRadarView ? '#FFFFFF' : palette.foreground,
              }}
            >
              <Radar className="w-5 h-5 shrink-0" />
              <span>{showRadarView ? 'Forecast' : 'Radar'}</span>
            </button>
            <button
              type="button"
              onClick={weather.toggleUnit}
              className="min-h-[44px] px-4 rounded-xl font-mono-tabular font-semibold cursor-pointer whitespace-nowrap"
              style={{ backgroundColor: palette.surfaceOverlay, color: palette.foreground }}
            >
              {unitSymbol}
            </button>
            <button
              type="button"
              onClick={() => {
                if (showRadarView) {
                  void weather.fetchRadar();
                } else {
                  weather.refresh();
                }
              }}
              aria-label={showRadarView ? 'Refresh local rain radar' : 'Refresh Open-Meteo forecast'}
              className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center cursor-pointer"
              style={{ backgroundColor: palette.surfaceOverlay, color: palette.foreground }}
            >
              <RefreshCw
                className={`w-4 h-4 ${(showRadarView ? weather.radarLoading : weather.loading) ? 'animate-spin' : ''}`}
              />
            </button>
          </div>

          {(showRadarView ? weather.radarError : weather.error) && (
            <span
              className="hidden sm:inline truncate text-xs font-mono-tabular"
              style={{ color: palette.mutedForeground }}
            >
              {showRadarView ? weather.radarError : `Cached · ${weather.error}`}
            </span>
          )}
        </div>
      </div>
    );
  }

  /* THEME-ADAPTIVE FOCUS TIMER (Large Rounded-Square Progress Frame + Oversized Car-Safe Controls) */
  const block = daemon.currentPomodoroBlock;
  const ringAccent = activeAccent;
  const remainingFraction =
    block.durationSec > 0
      ? Math.max(0, Math.min(1, daemon.pomodoroRemainingSec / block.durationSec))
      : 0;
  const squareDashOffset = 100 * (1 - remainingFraction);

  return (
    <div className="w-full h-full flex flex-col justify-center px-1 overflow-hidden">
      {showPomoSettings ? (
        /* Clean Single-Focus Duration Sheet (Absorbs Active Theme Accent) */
        <div
          className="w-full rounded-3xl p-6 flex flex-col gap-5"
          style={{
            backgroundColor: palette.surfaceOverlay,
            border: `1px solid ${palette.borderColor}`,
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-lg font-bold">Focus Timer</span>
            <button
              type="button"
              onClick={() => setShowPomoSettings(false)}
              className="min-h-[48px] px-6 rounded-full text-sm font-semibold cursor-pointer"
              style={{ backgroundColor: ringAccent, color: '#FFFFFF' }}
            >
              Done
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 px-5 py-4 rounded-2xl bg-black/20">
            <span className="text-base font-medium">Focus Length</span>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() =>
                  daemon.updatePomodoroConfig({
                    focusMinutes: Math.max(5, daemon.pomodoroConfig.focusMinutes - 5),
                  })
                }
                aria-label="Decrease Focus Length by 5 minutes"
                className="w-14 h-14 rounded-full flex items-center justify-center bg-white/12 cursor-pointer transition-transform active:scale-95"
              >
                <Minus className="w-6 h-6" />
              </button>
              <span className="font-mono-tabular text-2xl font-semibold w-16 text-center">
                {daemon.pomodoroConfig.focusMinutes}m
              </span>
              <button
                type="button"
                onClick={() =>
                  daemon.updatePomodoroConfig({
                    focusMinutes: Math.min(90, daemon.pomodoroConfig.focusMinutes + 5),
                  })
                }
                aria-label="Increase Focus Length by 5 minutes"
                className="w-14 h-14 rounded-full flex items-center justify-center bg-white/12 cursor-pointer transition-transform active:scale-95"
              >
                <Plus className="w-6 h-6" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-3">
            {[15, 30, 45, 60].map((mins) => {
              const selected = daemon.pomodoroConfig.focusMinutes === mins;
              return (
                <button
                  key={mins}
                  type="button"
                  onClick={() => daemon.updatePomodoroConfig({ focusMinutes: mins })}
                  className="min-h-[56px] rounded-2xl font-mono-tabular text-base font-semibold cursor-pointer transition-transform active:scale-95"
                  style={{
                    backgroundColor: selected ? ringAccent : 'rgba(0,0,0,0.22)',
                    color: selected ? '#FFFFFF' : palette.foreground,
                  }}
                >
                  {mins}m
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        /* Spacious Rounded-Square Progress Timer + Oversized Tactile Right Controls */
        <div
          className={`flex-1 min-h-0 w-full flex items-center justify-between gap-5 px-1 ${
            isPortrait ? 'flex-col justify-center' : 'flex-row'
          }`}
        >
          {/* Large Rounded-Square Progress Frame */}
          <div
            className={`relative shrink-0 flex items-center justify-center ${
              isPortrait ? 'w-[356px] h-[280px]' : 'w-[388px] h-[326px]'
            }`}
          >
            <svg
              viewBox="0 0 320 270"
              className="w-full h-full"
              aria-hidden="true"
            >
              <rect
                x="10"
                y="10"
                width="300"
                height="250"
                rx="46"
                ry="46"
                fill={palette.surfaceOverlay}
                stroke={palette.borderColor}
                strokeWidth="10"
              />
              <rect
                x="10"
                y="10"
                width="300"
                height="250"
                rx="46"
                ry="46"
                fill="none"
                stroke={ringAccent}
                strokeWidth="10"
                strokeLinecap="round"
                pathLength={100}
                strokeDasharray="100"
                strokeDashoffset={squareDashOffset}
                style={{ transition: 'stroke-dashoffset 220ms ease' }}
              />
            </svg>

            <div className="absolute inset-0 flex items-center justify-center text-center px-5">
              <div className="font-mono-tabular text-[86px] sm:text-[98px] font-light tracking-tight leading-none">
                {formatCountdown(daemon.pomodoroRemainingSec)}
              </div>
            </div>
          </div>

          {/* Oversized Tactile Controls on Right (Theme-Synced, Easy to Press) */}
          <div className="flex-1 min-w-0 h-full max-h-[326px] flex flex-col justify-between gap-3 py-1">
            {/* Primary Row: Large Start/Pause on left + Stacked +5m / -5m on right */}
            <div className="flex-1 grid grid-cols-5 gap-3 min-h-[144px]">
              <button
                type="button"
                onClick={daemon.pomodoroTogglePlay}
                aria-label={daemon.pomodoroRunning ? 'Pause timer' : 'Start timer'}
                className="col-span-3 h-full rounded-3xl flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-transform active:scale-95 shadow-lg"
                style={{
                  backgroundColor: daemon.pomodoroRunning ? palette.surfaceOverlay : ringAccent,
                  color: daemon.pomodoroRunning ? palette.foreground : '#FFFFFF',
                  border: `2px solid ${ringAccent}`,
                }}
              >
                {daemon.pomodoroRunning ? (
                  <Pause className="w-11 h-11 fill-current" style={{ color: ringAccent }} />
                ) : (
                  <Play className="w-11 h-11 fill-current ml-1" />
                )}
                <span className="text-sm font-display font-bold uppercase tracking-wider">
                  {daemon.pomodoroRunning ? 'Pause' : 'Start'}
                </span>
              </button>

              <div className="col-span-2 h-full flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => daemon.pomodoroAdjustMinutes(5)}
                  aria-label="Add 5 minutes"
                  className="flex-1 rounded-2xl text-xl font-mono-tabular font-bold flex items-center justify-center cursor-pointer transition-transform active:scale-95"
                  style={{
                    backgroundColor: palette.surfaceOverlay,
                    color: palette.foreground,
                    border: `1px solid ${palette.borderColor}`,
                  }}
                >
                  +5m
                </button>
                <button
                  type="button"
                  onClick={() => daemon.pomodoroAdjustMinutes(-5)}
                  aria-label="Subtract 5 minutes"
                  className="flex-1 rounded-2xl text-xl font-mono-tabular font-bold flex items-center justify-center cursor-pointer transition-transform active:scale-95"
                  style={{
                    backgroundColor: palette.surfaceOverlay,
                    color: palette.foreground,
                    border: `1px solid ${palette.borderColor}`,
                  }}
                >
                  -5m
                </button>
              </div>
            </div>

            {/* Secondary Row: Reset next to Settings */}
            <div className="grid grid-cols-2 gap-3 shrink-0">
              <button
                type="button"
                onClick={daemon.pomodoroResetBlock}
                aria-label="Reset timer"
                className="h-[72px] rounded-2xl flex items-center justify-center gap-2 cursor-pointer transition-transform active:scale-95"
                style={{
                  backgroundColor: palette.surfaceOverlay,
                  color: palette.foreground,
                  border: `1px solid ${palette.borderColor}`,
                }}
              >
                <RotateCcw className="w-6 h-6" />
                <span className="text-sm font-display font-semibold uppercase tracking-wider">
                  Reset
                </span>
              </button>
              <button
                type="button"
                onClick={() => setShowPomoSettings(true)}
                aria-label="Focus timer settings"
                className="h-[72px] rounded-2xl flex items-center justify-center gap-2 cursor-pointer transition-transform active:scale-95"
                style={{
                  backgroundColor: palette.surfaceOverlay,
                  color: palette.foreground,
                  border: `1px solid ${palette.borderColor}`,
                }}
              >
                <SlidersHorizontal className="w-6 h-6" />
                <span className="text-sm font-display font-semibold uppercase tracking-wider">
                  Settings
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
