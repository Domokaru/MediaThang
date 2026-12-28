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
  RefreshCw,
  RotateCcw,
  RotateCw,
  Rss,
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
  onOpenSettingsSubpage?: (sub: 'stocks_cfg' | 'flights_cfg' | 'rss_cfg' | 'sports_cfg') => void;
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
  onOpenSettingsSubpage,
}: DeskthingAppletsProps) {
  const [now, setNow] = useState<Date>(() => new Date());
  const [showPomoSettings, setShowPomoSettings] = useState<boolean>(false);
  const [showCityPicker, setShowCityPicker] = useState<boolean>(false);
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
        onOpenSettingsSubpage={onOpenSettingsSubpage}
      />
    );
  }

  if (daemon.activeView === 'apps') {
    const appsList: Array<{
      id: KioskView;
      title: string;
      icon: React.ComponentType<{ className?: string }>;
    }> = [
      { id: 'vinyl', title: 'Vinyl Player', icon: Disc3 },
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

    return (
      <div className="w-full h-full flex flex-col gap-2 overflow-hidden">
        <div className="flex items-center justify-between px-1 shrink-0">
          <h3 className="font-display text-sm font-bold tracking-[0.14em] uppercase">APPS</h3>
        </div>

        <div
          className={`flex-1 min-h-0 overflow-y-auto grid gap-2.5 content-start pr-0.5 ${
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
                className="min-h-[64px] px-3 py-2.5 rounded-2xl text-left flex items-center gap-3 transition-transform active:scale-[0.97] cursor-pointer"
                style={{
                  backgroundColor: palette.surfaceOverlay,
                  border: `1px solid ${palette.borderColor}`,
                }}
              >
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: activeAccent,
                    color: '#FFFFFF',
                  }}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <span className="font-display text-sm font-semibold truncate">{app.title}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (daemon.activeView === 'home_assistant') {
    return (
      <div className="w-full h-full flex flex-col justify-between gap-3 py-1 px-1">
        <div className="flex items-center justify-between gap-2 shrink-0">
          <h3 className="font-display text-base font-bold truncate flex items-center gap-2 min-w-0">
            <Home className="w-4 h-4 shrink-0" style={{ color: activeAccent }} />
            <span>Home Assistant</span>
          </h3>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowHaConfig((s) => !s)}
              aria-label="Configure Home Assistant webhook URL"
              className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center cursor-pointer"
              style={{
                backgroundColor: showHaConfig ? palette.foreground : palette.surfaceOverlay,
                color: showHaConfig
                  ? palette.isLightBackdrop
                    ? '#F8FAFC'
                    : '#0B0F17'
                  : palette.foreground,
              }}
            >
              <SlidersHorizontal className="w-4 h-4" />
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
            className="flex-1 rounded-2xl p-4 flex flex-col justify-center gap-3"
            style={{
              backgroundColor: palette.surfaceOverlay,
              border: `1px solid ${palette.borderColor}`,
            }}
          >
            <div className="text-xs font-display font-semibold">
              Home Assistant Base URL (Relayed by Android 14 Companion)
            </div>
            <p className="text-[11px] leading-relaxed" style={{ color: palette.mutedForeground }}>
              Uses unauthenticated Home Assistant Webhook IDs (e.g.{' '}
              <span className="font-mono-tabular">/api/webhook/car_thing_toggle_garage</span>) so no
              long-lived bearer token is ever stored on the Car Thing hardware.
            </p>
            <div className="flex items-center gap-2">
              <input
                type="url"
                value={haUrlDraft}
                onChange={(e) => setHaUrlDraft(e.target.value)}
                placeholder="https://home.example.com (leave empty for Demo)"
                className="flex-1 min-h-[44px] px-3 rounded-xl text-xs focus:outline-none"
                style={{
                  backgroundColor: 'rgba(0,0,0,0.28)',
                  color: palette.foreground,
                  border: `1px solid ${palette.borderColor}`,
                }}
              />
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
                style={{ backgroundColor: activeAccent, color: '#FFFFFF' }}
              >
                Save URL
              </button>
            </div>
          </form>
        ) : (
          <div className={`flex-1 grid gap-3 ${isPortrait ? 'grid-cols-1' : 'grid-cols-2'}`}>
            {daemon.homeAssistant.actions.map((action) => (
              <button
                key={action.id}
                type="button"
                onClick={() => daemon.triggerHomeAssistantAction(action.id)}
                className="min-h-[96px] p-4 rounded-2xl text-left flex items-center justify-between gap-3 transition-transform active:scale-[0.98] cursor-pointer"
                style={{
                  backgroundColor: action.active ? activeAccent : palette.surfaceOverlay,
                  color: action.active ? '#FFFFFF' : palette.foreground,
                  border: `1px solid ${action.active ? 'rgba(255,255,255,0.28)' : palette.borderColor}`,
                }}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: action.active ? 'rgba(0,0,0,0.24)' : 'rgba(0,0,0,0.22)',
                    }}
                  >
                    <HomeAssistantTileIcon
                      icon={action.icon}
                      active={action.active}
                      className="w-6 h-6"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="font-display text-base font-bold truncate">{action.label}</div>
                    <div
                      className="text-xs truncate mt-0.5"
                      style={{
                        color: action.active ? 'rgba(255,255,255,0.85)' : palette.mutedForeground,
                      }}
                    >
                      {action.subtitle}
                    </div>
                  </div>
                </div>
                <span className="font-mono-tabular text-xs font-semibold shrink-0 px-2.5 py-1 rounded-lg bg-black/25">
                  {action.active ? action.activeLabel : action.inactiveLabel}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (daemon.activeView === 'vinyl' && daemon.currentTrack) {
    return (
      <div className="w-full h-full flex items-center justify-center px-3">
        <div
          className={`flex items-center justify-center gap-7 max-w-[650px] ${
            isPortrait ? 'flex-col text-center' : 'flex-row text-center'
          }`}
        >
          <div className="relative w-[240px] h-[240px] shrink-0 flex items-center justify-center">
            <div
              className={`w-full h-full rounded-full shadow-2xl shadow-black/60 flex items-center justify-center border border-white/15 nocturne-vinyl-spin ${
                daemon.isPlaying ? '' : 'nocturne-vinyl-paused'
              }`}
              style={{
                background:
                  'repeating-radial-gradient(circle at center, #111318 0px, #111318 3px, #1c2029 4px, #111318 6px)',
              }}
            >
              <img
                src={daemon.currentTrack.artworkUrl}
                alt={daemon.currentTrack.album}
                referrerPolicy="no-referrer"
                className="w-[116px] h-[116px] rounded-full object-cover border-2 border-black/80"
              />
              <div className="absolute w-5 h-5 rounded-full bg-[#0B0E14] border border-white/25" />
            </div>
          </div>

          <div className="flex flex-col items-center justify-center gap-4 min-w-0 max-w-[360px]">
            <div className="min-w-0 w-full">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight leading-tight line-clamp-2">
                {daemon.currentTrack.title}
              </h2>
              <p className="text-base mt-1.5 truncate" style={{ color: palette.mutedForeground }}>
                {daemon.currentTrack.artist} · {daemon.currentTrack.album}
              </p>
            </div>

            <div className="flex items-center justify-center gap-3">
            {daemon.isPodcastSkipActive ? (
              <button
                type="button"
                onClick={() => daemon.skipBySeconds(-15)}
                aria-label="Rewind 15 seconds"
                className="min-w-[54px] min-h-[52px] px-2.5 rounded-full flex items-center justify-center gap-1 text-xs font-mono-tabular font-bold cursor-pointer"
                style={{ backgroundColor: palette.surfaceOverlay, color: palette.foreground }}
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span>15</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={daemon.previousTrack}
                aria-label="Previous track"
                className="min-w-[52px] min-h-[52px] rounded-full flex items-center justify-center cursor-pointer"
                style={{ backgroundColor: palette.surfaceOverlay, color: palette.foreground }}
              >
                <SkipBack className="w-6 h-6 fill-current" />
              </button>
            )}
            <button
              type="button"
              onClick={daemon.togglePlayPause}
              aria-label={daemon.isPlaying ? 'Pause' : 'Play'}
              className="min-w-[60px] min-h-[60px] rounded-full flex items-center justify-center cursor-pointer"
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
                className="min-w-[54px] min-h-[52px] px-2.5 rounded-full flex items-center justify-center gap-1 text-xs font-mono-tabular font-bold cursor-pointer"
                style={{ backgroundColor: palette.surfaceOverlay, color: palette.foreground }}
              >
                <span>30</span>
                <RotateCw className="w-4 h-4 shrink-0" />
              </button>
            ) : (
              <button
                type="button"
                onClick={daemon.nextTrack}
                aria-label="Next track"
                className="min-w-[52px] min-h-[52px] rounded-full flex items-center justify-center cursor-pointer"
                style={{ backgroundColor: palette.surfaceOverlay, color: palette.foreground }}
              >
                <SkipForward className="w-6 h-6 fill-current" />
              </button>
            )}
            </div>
          </div>
        </div>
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

    return (
      <div className="w-full h-full flex flex-col items-center justify-between py-3 px-2 text-center">
        <div className="h-4 text-xs font-mono-tabular" style={{ color: palette.mutedForeground }}>
          {daemon.idleScreensaverActive
            ? 'Parked Clock · Press dial or tap media bar to return'
            : ''}
        </div>

        <div className="flex flex-col items-center">
          <div
            className="font-mono-tabular font-bold tracking-tighter leading-[0.95] whitespace-nowrap"
            style={{ fontSize: isPortrait ? '78px' : '122px' }}
          >
            {timeStr}
          </div>
          <div className="font-display text-xl mt-2.5" style={{ color: palette.mutedForeground }}>
            {dateStr}
          </div>
        </div>

        {daemon.currentTrack && (
          <div
            className="w-full max-w-xl px-4 py-2.5 rounded-2xl flex items-center justify-between gap-3"
            style={{
              backgroundColor: palette.surfaceOverlay,
              border: `1px solid ${palette.borderColor}`,
            }}
          >
            <button
              type="button"
              onClick={() => daemon.setActiveView('now_playing')}
              className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
            >
              <img
                src={daemon.currentTrack.artworkUrl}
                alt={daemon.currentTrack.title}
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-lg object-cover shrink-0"
              />
              <div className="min-w-0">
                <div className="text-sm font-semibold truncate">{daemon.currentTrack.title}</div>
                <div className="text-xs truncate" style={{ color: palette.mutedForeground }}>
                  {daemon.currentTrack.artist}
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={daemon.togglePlayPause}
              aria-label={daemon.isPlaying ? 'Pause' : 'Play'}
              className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center shrink-0 cursor-pointer"
              style={{
                backgroundColor: palette.foreground,
                color: palette.isLightBackdrop ? '#F8FAFC' : '#0B0F17',
              }}
            >
              {daemon.isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
            </button>
          </div>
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
    const pointYs = hourly.map((h) => Number((56 - ((h.temp - minT) / span) * 28).toFixed(1)));
    const points = hourly
      .map((_, i) => {
        const x = (((i + 0.5) / count) * 600).toFixed(1);
        return `${x},${pointYs[i]}`;
      })
      .join(' ');

    const updatedClock = snap
      ? new Date(snap.fetchedAtIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : null;

    return (
      <div className="w-full h-full flex flex-col justify-between py-1 px-2 gap-2.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p
              className="text-xs font-mono-tabular truncate"
              style={{ color: palette.mutedForeground }}
            >
              {snap?.locationName ?? weather.location.name}
            </p>
            <div className="flex items-center gap-3 mt-0.5">
              <span className="font-mono-tabular text-4xl sm:text-5xl font-bold">
                {snap ? `${snap.currentTemp}${unitSymbol}` : weather.loading ? '--°' : 'N/A'}
              </span>
              <div className="flex items-center gap-2 min-w-0">
                {snap && (
                  <WeatherConditionIcon
                    code={snap.wmoCode}
                    className="w-6 h-6 shrink-0"
                  />
                )}
                <span
                  className="font-display text-base sm:text-lg truncate"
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
            className="text-right text-xs font-mono-tabular flex flex-col items-end gap-1 shrink-0"
            style={{ color: palette.mutedForeground }}
          >
            <span className="flex items-center justify-end gap-1.5">
              <Wind className="w-3.5 h-3.5" />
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

        {showCityPicker ? (
          <div
            className="rounded-2xl p-3.5 flex flex-col gap-2.5"
            style={{
              backgroundColor: palette.surfaceOverlay,
              border: `1px solid ${palette.borderColor}`,
            }}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-display font-semibold">Select Weather City (Open-Meteo)</span>
              <button
                type="button"
                onClick={() => {
                  weather.useBrowserGps();
                  setShowCityPicker(false);
                }}
                className="min-h-[34px] px-3 rounded-lg flex items-center gap-1.5 font-medium cursor-pointer"
                style={{ backgroundColor: activeAccent, color: '#FFFFFF' }}
              >
                <LocateFixed className="w-3.5 h-3.5" />
                <span>{weather.geoBusy ? 'Locating...' : 'Use GPS'}</span>
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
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
                    className="min-h-[42px] px-3 rounded-xl text-xs font-medium cursor-pointer truncate"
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
            className="rounded-2xl px-3 py-2.5 flex flex-col gap-2"
            style={{
              backgroundColor: palette.surfaceOverlay,
              border: `1px solid ${palette.borderColor}`,
            }}
          >
            {hourly.length >= 2 ? (
              <>
                {/* Column-locked sparkline + aligned temperature markers */}
                <div className="relative w-full h-[70px]">
                  <svg
                    viewBox="0 0 600 70"
                    preserveAspectRatio="none"
                    className="absolute inset-0 w-full h-full overflow-visible"
                    role="img"
                    aria-label="Live 6-hour Open-Meteo temperature forecast curve"
                  >
                    <polyline
                      fill="none"
                      stroke={activeAccent}
                      strokeWidth="2.8"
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
                            className="absolute left-1/2 -translate-x-1/2 text-xs font-mono-tabular font-semibold leading-none whitespace-nowrap"
                            style={{
                              top: `${Math.max(2, y - 22)}px`,
                              color: palette.foreground,
                            }}
                          >
                            {h.temp}°
                          </span>
                          <span
                            className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full"
                            style={{
                              top: `${y}px`,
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
                  className="grid pt-1.5 border-t"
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
                        className="text-xs font-mono-tabular font-semibold"
                        style={{ color: palette.foreground }}
                      >
                        {h.label}
                      </span>
                      <div
                        className="flex items-center justify-center gap-1 text-[11px] font-mono-tabular font-medium"
                        style={{ color: palette.foreground }}
                      >
                        {typeof h.wmoCode === 'number' ? (
                          <WeatherConditionIcon
                            code={h.wmoCode}
                            className="w-3.5 h-3.5 shrink-0"
                          />
                        ) : (
                          <Cloud className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span className="opacity-75">/</span>
                        <span>{h.precipProb}%</span>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="h-28 flex items-center justify-center text-xs font-mono-tabular">
                {weather.loading
                  ? 'Loading live 6-hour Open-Meteo curve...'
                  : weather.error ?? 'Tap Refresh to fetch Open-Meteo forecast'}
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowCityPicker((prev) => !prev)}
              className="min-h-[38px] px-3.5 rounded-xl font-medium cursor-pointer whitespace-nowrap"
              style={{ backgroundColor: palette.surfaceOverlay, color: palette.foreground }}
            >
              {showCityPicker ? 'Forecast' : 'City / GPS'}
            </button>
            <button
              type="button"
              onClick={weather.toggleUnit}
              className="min-h-[38px] px-3 rounded-xl font-mono-tabular font-semibold cursor-pointer whitespace-nowrap"
              style={{ backgroundColor: palette.surfaceOverlay, color: palette.foreground }}
            >
              {unitSymbol}
            </button>
            <button
              type="button"
              onClick={weather.refresh}
              aria-label="Refresh Open-Meteo forecast"
              className="min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center cursor-pointer"
              style={{ backgroundColor: palette.surfaceOverlay, color: palette.foreground }}
            >
              <RefreshCw className={`w-4 h-4 ${weather.loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {weather.error && (
            <span
              className="hidden sm:inline truncate text-[11px] font-mono-tabular"
              style={{ color: palette.mutedForeground }}
            >
              Cached · {weather.error}
            </span>
          )}
        </div>
      </div>
    );
  }

  /* APPLE-INSPIRED SIMPLE FOCUS TIMER (Large Rounded-Square Progress Frame + Clean Controls) */
  const block = daemon.currentPomodoroBlock;
  const ringAccent = '#FF9F0A';
  const remainingFraction =
    block.durationSec > 0
      ? Math.max(0, Math.min(1, daemon.pomodoroRemainingSec / block.durationSec))
      : 0;
  const squareDashOffset = 100 * (1 - remainingFraction);

  return (
    <div className="w-full h-full flex flex-col justify-center py-1 px-2 overflow-hidden">
      {showPomoSettings ? (
        /* Clean Single-Focus Duration Sheet */
        <div
          className="w-full max-w-lg mx-auto rounded-3xl p-5 flex flex-col gap-4"
          style={{
            backgroundColor: palette.surfaceOverlay,
            border: `1px solid ${palette.borderColor}`,
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-base font-bold">Focus Timer</span>
            <button
              type="button"
              onClick={() => setShowPomoSettings(false)}
              className="min-h-[38px] px-4 rounded-full text-xs font-semibold cursor-pointer"
              style={{ backgroundColor: ringAccent, color: '#0B0F17' }}
            >
              Done
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl bg-black/20">
            <span className="text-sm font-medium">Focus Length</span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  daemon.updatePomodoroConfig({
                    focusMinutes: Math.max(5, daemon.pomodoroConfig.focusMinutes - 5),
                  })
                }
                aria-label="Decrease Focus Length"
                className="w-10 h-10 rounded-full flex items-center justify-center bg-white/12 cursor-pointer transition-transform active:scale-95"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="font-mono-tabular text-xl font-semibold w-14 text-center">
                {daemon.pomodoroConfig.focusMinutes}m
              </span>
              <button
                type="button"
                onClick={() =>
                  daemon.updatePomodoroConfig({
                    focusMinutes: Math.min(90, daemon.pomodoroConfig.focusMinutes + 5),
                  })
                }
                aria-label="Increase Focus Length"
                className="w-10 h-10 rounded-full flex items-center justify-center bg-white/12 cursor-pointer transition-transform active:scale-95"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {[15, 30, 45, 60].map((mins) => {
              const selected = daemon.pomodoroConfig.focusMinutes === mins;
              return (
                <button
                  key={mins}
                  type="button"
                  onClick={() => daemon.updatePomodoroConfig({ focusMinutes: mins })}
                  className="min-h-[44px] rounded-2xl font-mono-tabular text-sm font-semibold cursor-pointer transition-transform active:scale-95"
                  style={{
                    backgroundColor: selected ? ringAccent : 'rgba(0,0,0,0.22)',
                    color: selected ? '#0B0F17' : palette.foreground,
                  }}
                >
                  {mins}m
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        /* Spacious Rounded-Square Progress Timer + Minimal Tactile Controls */
        <div
          className={`flex-1 min-h-0 w-full flex items-center justify-center gap-6 sm:gap-8 px-1 ${
            isPortrait ? 'flex-col' : 'flex-row'
          }`}
        >
          {/* Large Rounded-Square Progress Frame */}
          <div
            className={`relative shrink-0 flex items-center justify-center ${
              isPortrait ? 'w-[300px] h-[256px]' : 'w-[356px] h-[296px]'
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
              <div className="font-mono-tabular text-[74px] sm:text-[84px] font-light tracking-tight leading-none">
                {formatCountdown(daemon.pomodoroRemainingSec)}
              </div>
            </div>
          </div>

          {/* Minimal Tactile Controls */}
          <div className="flex flex-col items-center justify-center gap-5">
            {/* Primary Row: Reset + Large Start/Pause */}
            <div className="flex items-center gap-5">
              <button
                type="button"
                onClick={daemon.pomodoroResetBlock}
                aria-label="Reset timer"
                className="w-16 h-16 rounded-full flex items-center justify-center cursor-pointer transition-transform active:scale-95"
                style={{
                  backgroundColor: palette.surfaceOverlay,
                  color: palette.foreground,
                  border: `1px solid ${palette.borderColor}`,
                }}
              >
                <RotateCcw className="w-6 h-6" />
              </button>

              <button
                type="button"
                onClick={daemon.pomodoroTogglePlay}
                aria-label={daemon.pomodoroRunning ? 'Pause timer' : 'Start timer'}
                className="w-[88px] h-[88px] rounded-full flex items-center justify-center cursor-pointer transition-transform active:scale-95 shadow-lg"
                style={{
                  backgroundColor: daemon.pomodoroRunning
                    ? 'rgba(255, 159, 10, 0.22)'
                    : ringAccent,
                  color: daemon.pomodoroRunning ? ringAccent : '#0B0F17',
                  border: `2px solid ${ringAccent}`,
                }}
              >
                {daemon.pomodoroRunning ? (
                  <Pause className="w-9 h-9 fill-current" />
                ) : (
                  <Play className="w-9 h-9 fill-current ml-1" />
                )}
              </button>
            </div>

            {/* Secondary Row: -1m / +1m / Settings */}
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => daemon.pomodoroAdjustMinutes(-1)}
                className="h-12 px-5 rounded-full text-sm font-mono-tabular font-semibold cursor-pointer transition-transform active:scale-95"
                style={{ backgroundColor: palette.surfaceOverlay, color: palette.foreground }}
              >
                -1m
              </button>
              <button
                type="button"
                onClick={() => daemon.pomodoroAdjustMinutes(1)}
                className="h-12 px-5 rounded-full text-sm font-mono-tabular font-semibold cursor-pointer transition-transform active:scale-95"
                style={{ backgroundColor: palette.surfaceOverlay, color: palette.foreground }}
              >
                +1m
              </button>
              <button
                type="button"
                onClick={() => setShowPomoSettings(true)}
                aria-label="Focus timer settings"
                className="w-12 h-12 rounded-full flex items-center justify-center cursor-pointer transition-transform active:scale-95"
                style={{ backgroundColor: palette.surfaceOverlay, color: palette.foreground }}
              >
                <SlidersHorizontal className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
