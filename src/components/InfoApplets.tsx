import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  MapPin,
  Newspaper,
  Pause,
  Plane,
  Play,
  Radar,
  RefreshCw,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { SPORTS_LEAGUE_OPTIONS } from '../hooks/useInfoFeeds';
import type { useMockNocturneDaemon } from '../hooks/useMockNocturneDaemon';
import type { AccessiblePalette, FlightViewTab } from '../types/provider';

interface InfoAppletsProps {
  daemon: ReturnType<typeof useMockNocturneDaemon>;
  palette: AccessiblePalette;
  activeAccent: string;
  isPortrait: boolean;
  onOpenSettingsSubpage?: (sub: 'stocks_cfg' | 'flights_cfg' | 'rss_cfg' | 'sports_cfg') => void;
}

function MiniSparkline({
  points,
  positive,
}: {
  points: number[];
  positive: boolean;
}) {
  if (points.length < 2) return null;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = Math.max(0.01, max - min);
  const coords = points
    .map((val, i) => {
      const x = (i / (points.length - 1)) * 78 + 2;
      const y = 24 - ((val - min) / span) * 20;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const stroke = positive ? '#4ADE80' : '#FB7185';
  return (
    <svg viewBox="0 0 82 28" className="w-20 h-7 shrink-0 overflow-visible" aria-hidden="true">
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords}
      />
    </svg>
  );
}

function formatCompass(deg: number | null): string {
  if (deg === null) return '--';
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return `${dirs[Math.round((((deg % 360) + 360) % 360) / 45) % 8]} ${deg}°`;
}

function formatRelativePubDate(raw: string): string {
  if (!raw) return 'Latest';
  const parsed = Date.parse(raw);
  if (Number.isNaN(parsed)) return raw.slice(0, 16);
  const diffMin = Math.max(1, Math.round((Date.now() - parsed) / 60000));
  if (diffMin < 60) return `${diffMin}m ago`;
  const hrs = Math.round(diffMin / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

const PLANE_MARKER_COLORS = ['#38BDF8', '#C054FF', '#34D399'] as const;

const ICAO_AIRLINES: Record<string, string> = {
  AAL: 'American Airlines',
  ACA: 'Air Canada',
  AFR: 'Air France',
  AMX: 'Aeroméxico',
  ANA: 'All Nippon Airways',
  ASA: 'Alaska Airlines',
  ASH: 'Mesa Airlines',
  ATN: 'Air Transport Intl',
  AUA: 'Austrian Airlines',
  AVA: 'Avianca',
  BAW: 'British Airways',
  BWA: 'Caribbean Airlines',
  CAL: 'China Airlines',
  CCA: 'Air China',
  CFG: 'Condor',
  CPA: 'Cathay Pacific',
  DAL: 'Delta Air Lines',
  DLH: 'Lufthansa',
  EDV: 'Endeavor Air',
  EIN: 'Aer Lingus',
  EJA: 'NetJets',
  ENY: 'Envoy Air',
  EVA: 'EVA Air',
  FDX: 'FedEx Express',
  FFT: 'Frontier Airlines',
  FIN: 'Finnair',
  FLG: 'Endeavor Air',
  GJS: 'GoJet Airlines',
  GTI: 'Atlas Air',
  HAL: 'Hawaiian Airlines',
  IBE: 'Iberia',
  ICE: 'Icelandair',
  JAL: 'Japan Airlines',
  JBU: 'JetBlue',
  JIA: 'PSA Airlines',
  JZA: 'Jazz Aviation',
  KAL: 'Korean Air',
  KLM: 'KLM Royal Dutch',
  LAN: 'LATAM Airlines',
  LXJ: 'Flexjet',
  NKS: 'Spirit Airlines',
  PDT: 'Piedmont Airlines',
  QFA: 'Qantas',
  QTR: 'Qatar Airways',
  QXE: 'Horizon Air',
  RPA: 'Republic Airways',
  RYR: 'Ryanair',
  SAS: 'Scandinavian Airlines',
  SCX: 'Sun Country',
  SIA: 'Singapore Airlines',
  SKW: 'SkyWest Airlines',
  SWA: 'Southwest Airlines',
  SWR: 'SWISS',
  THY: 'Turkish Airlines',
  TSC: 'Air Transat',
  UAL: 'United Airlines',
  UAE: 'Emirates',
  UPS: 'UPS Airlines',
  VIR: 'Virgin Atlantic',
  VOI: 'Volaris',
  WJA: 'WestJet',
  XOJ: 'XOJET',
};

const AIRCRAFT_MODELS: Record<string, string> = {
  A20N: 'Airbus A320neo',
  A21N: 'Airbus A321neo',
  A319: 'Airbus A319',
  A320: 'Airbus A320',
  A321: 'Airbus A321',
  A332: 'Airbus A330-200',
  A333: 'Airbus A330-300',
  A339: 'Airbus A330neo',
  A359: 'Airbus A350-900',
  A388: 'Airbus A380',
  B38M: 'Boeing 737 MAX 8',
  B39M: 'Boeing 737 MAX 9',
  B737: 'Boeing 737-700',
  B738: 'Boeing 737-800',
  B739: 'Boeing 737-900',
  B744: 'Boeing 747-400',
  B748: 'Boeing 747-8',
  B752: 'Boeing 757-200',
  B763: 'Boeing 767-300',
  B772: 'Boeing 777-200',
  B77L: 'Boeing 777F',
  B77W: 'Boeing 777-300ER',
  B788: 'Boeing 787-8',
  B789: 'Boeing 787-9',
  B78X: 'Boeing 787-10',
  BCS1: 'Airbus A220-100',
  BCS3: 'Airbus A220-300',
  C172: 'Cessna 172',
  C208: 'Cessna Caravan',
  CL60: 'Challenger 600',
  CRJ2: 'CRJ-200',
  CRJ7: 'CRJ-700',
  CRJ9: 'CRJ-900',
  DH8D: 'Dash 8 Q400',
  E170: 'Embraer E170',
  E75L: 'Embraer E175',
  E75S: 'Embraer E175',
  GLF5: 'Gulfstream G550',
  GLF6: 'Gulfstream G650',
  MD11: 'MD-11F',
  PC12: 'Pilatus PC-12',
  SR22: 'Cirrus SR22',
};

function lookupAirline(callsign: string): string | null {
  const clean = callsign.trim().toUpperCase();
  if (!clean) return null;
  const prefix = clean.slice(0, 3);
  if (/^[A-Z]{3}\d/.test(clean) && ICAO_AIRLINES[prefix]) {
    return ICAO_AIRLINES[prefix];
  }
  if (/^N[1-9][0-9A-Z]{1,4}$/.test(clean)) {
    return 'Private Aviation';
  }
  if (/^C-?[FG][A-Z]{3}$/.test(clean)) {
    return 'Private (Canada)';
  }
  return null;
}

function formatAircraftType(code: string): string {
  const clean = code.trim().toUpperCase();
  return AIRCRAFT_MODELS[clean] ?? (clean || 'Aircraft');
}

function formatShortAlt(altFt: number | null): string {
  if (altFt === null) return '';
  if (altFt >= 1000) return `${Math.round(altFt / 1000)}k`;
  return `${altFt}ft`;
}

function FlightRadarMap({
  aircraft,
  centerLat,
  centerLon,
  centerName,
  radiusNm,
  activeAccent,
  palette,
  onSelectPlane,
}: {
  aircraft: Array<{
    hex: string;
    callsign: string;
    lat: number | null;
    lon: number | null;
    headingDeg: number | null;
    distanceNm: number | null;
    altitudeFt: number | null;
  }>;
  centerLat: number;
  centerLon: number;
  centerName: string;
  radiusNm: number;
  activeAccent: string;
  palette: AccessiblePalette;
  onSelectPlane: (callsign: string) => void;
}) {
  const cx = 150;
  const cy = 114;
  const maxR = 94;
  const cosLat = Math.max(0.2, Math.cos((centerLat * Math.PI) / 180));

  const plotted = aircraft.slice(0, 3).map((ac, idx) => {
    let px = cx;
    let py = cy;
    if (ac.lat !== null && ac.lon !== null) {
      const dLatNm = (ac.lat - centerLat) * 60;
      const dLonNm = (ac.lon - centerLon) * 60 * cosLat;
      const dist = Math.hypot(dLonNm, dLatNm);
      const scale = dist > 0 ? Math.min(1, dist / Math.max(5, radiusNm)) * (maxR - 14) : 0;
      const angle = Math.atan2(dLonNm, dLatNm);
      px = cx + Math.sin(angle) * scale;
      py = cy - Math.cos(angle) * scale;
    } else {
      const fallbackAngle = (idx * 2.1 + 0.65) % (Math.PI * 2);
      const fallbackR = Math.min(
        maxR - 16,
        ((ac.distanceNm ?? 10 + idx * 5) / Math.max(5, radiusNm)) * (maxR - 14)
      );
      px = cx + Math.sin(fallbackAngle) * fallbackR;
      py = cy - Math.cos(fallbackAngle) * fallbackR;
    }
    const color = PLANE_MARKER_COLORS[idx % PLANE_MARKER_COLORS.length];
    return { ...ac, px, py, color };
  });

  const shortCity = centerName.split(',')[0].slice(0, 14);
  const midNm = Math.round(radiusNm * 0.5);

  return (
    <div
      className="relative w-full h-full rounded-2xl overflow-hidden flex items-center justify-center"
      style={{
        background: 'radial-gradient(circle at 50% 48%, #102036 0%, #091322 65%, #060C16 100%)',
        border: `1px solid ${palette.borderColor}`,
      }}
    >
      <svg
        viewBox="0 0 300 228"
        className="w-full h-full"
        role="img"
        aria-label={`Overhead flight radar map showing ${plotted.length} nearest aircraft around ${centerName}`}
      >
        <defs>
          <radialGradient id="radar-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={activeAccent} stopOpacity="0.16" />
            <stop offset="70%" stopColor="#38BDF8" stopOpacity="0.04" />
            <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="radar-sweep" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={activeAccent} stopOpacity="0.22" />
            <stop offset="100%" stopColor={activeAccent} stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Subtle range area glow + static sweep wedge */}
        <circle cx={cx} cy={cy} r={maxR} fill="url(#radar-glow)" />
        <path
          d={`M ${cx} ${cy} L ${cx} ${cy - maxR} A ${maxR} ${maxR} 0 0 1 ${cx + maxR * 0.78} ${cy - maxR * 0.62} Z`}
          fill="url(#radar-sweep)"
        />

        {/* Cardinal & 45-degree bearing lines */}
        <line x1={cx} y1={cy - maxR} x2={cx} y2={cy + maxR} stroke="rgba(148,163,184,0.18)" strokeWidth="1" />
        <line x1={cx - maxR} y1={cy} x2={cx + maxR} y2={cy} stroke="rgba(148,163,184,0.18)" strokeWidth="1" />
        <line
          x1={cx - maxR * 0.707}
          y1={cy - maxR * 0.707}
          x2={cx + maxR * 0.707}
          y2={cy + maxR * 0.707}
          stroke="rgba(148,163,184,0.09)"
          strokeWidth="1"
          strokeDasharray="3 4"
        />
        <line
          x1={cx + maxR * 0.707}
          y1={cy - maxR * 0.707}
          x2={cx - maxR * 0.707}
          y2={cy + maxR * 0.707}
          stroke="rgba(148,163,184,0.09)"
          strokeWidth="1"
          strokeDasharray="3 4"
        />

        {/* Concentric range rings */}
        <circle
          cx={cx}
          cy={cy}
          r={maxR}
          fill="none"
          stroke="rgba(148,163,184,0.34)"
          strokeWidth="1.2"
        />
        <circle
          cx={cx}
          cy={cy}
          r={maxR * 0.5}
          fill="none"
          stroke="rgba(148,163,184,0.22)"
          strokeDasharray="4 4"
          strokeWidth="1"
        />

        {/* Compass indicators */}
        <rect x={cx - 9} y={5} width="18" height="14" rx="4" fill="rgba(15,23,42,0.88)" />
        <text x={cx} y={15} textAnchor="middle" fill="#E2E8F0" fontSize="9.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
          N
        </text>
        <text x={cx} y={222} textAnchor="middle" fill="#94A3B8" fontSize="9" fontWeight="600" fontFamily="JetBrains Mono, monospace">
          S
        </text>
        <text x={cx + maxR + 12} y={cy + 3.5} textAnchor="middle" fill="#94A3B8" fontSize="9" fontWeight="600" fontFamily="JetBrains Mono, monospace">
          E
        </text>
        <text x={cx - maxR - 12} y={cy + 3.5} textAnchor="middle" fill="#94A3B8" fontSize="9" fontWeight="600" fontFamily="JetBrains Mono, monospace">
          W
        </text>

        {/* Clear distance ring labels */}
        <text
          x={cx + maxR * 0.5 + 4}
          y={cy - 4}
          fill="#94A3B8"
          fontSize="8.5"
          fontFamily="JetBrains Mono, monospace"
        >
          {midNm}nm
        </text>
        <text
          x={cx + maxR - 3}
          y={cy - 4}
          textAnchor="end"
          fill="#94A3B8"
          fontSize="8.5"
          fontFamily="JetBrains Mono, monospace"
        >
          {radiusNm}nm
        </text>

        {/* Center user beacon + city badge */}
        <circle cx={cx} cy={cy} r="9" fill={activeAccent} opacity="0.2" />
        <circle cx={cx} cy={cy} r="4" fill={activeAccent} stroke="#FFFFFF" strokeWidth="1.5" />
        <text
          x={cx}
          y={cy + 15}
          textAnchor="middle"
          fill="#CBD5E1"
          fontSize="8.5"
          fontWeight="600"
          fontFamily="DM Sans, sans-serif"
        >
          {shortCity}
        </text>

        {/* Nearest 3 aircraft with heading vectors, jet silhouettes & readable callsign pills */}
        {plotted.map((ac) => {
          const rot = ac.headingDeg ?? 0;
          const rad = (rot * Math.PI) / 180;
          const vecX = ac.px + Math.sin(rad) * 20;
          const vecY = ac.py - Math.cos(rad) * 20;
          const altTag = formatShortAlt(ac.altitudeFt);
          const badgeText = altTag ? `${ac.callsign} · ${altTag}` : ac.callsign;
          const pillW = Math.min(92, Math.max(46, badgeText.length * 5.2 + 10));
          const clampedX = Math.max(pillW / 2 + 4, Math.min(300 - pillW / 2 - 4, ac.px));
          const placeBelow = ac.py < 42;
          const pillY = placeBelow ? ac.py + 12 : ac.py - 25;

          return (
            <g
              key={ac.hex}
              onClick={() => onSelectPlane(ac.callsign)}
              className="cursor-pointer"
            >
              {/* Forward heading vector */}
              <line
                x1={ac.px}
                y1={ac.py}
                x2={vecX}
                y2={vecY}
                stroke={ac.color}
                strokeOpacity="0.65"
                strokeWidth="1.4"
                strokeDasharray="2.5 2.5"
              />
              {/* Soft marker halo */}
              <circle cx={ac.px} cy={ac.py} r="10" fill={ac.color} opacity="0.16" />
              {/* Realistic jet silhouette rotated to true heading */}
              <g transform={`translate(${ac.px.toFixed(1)}, ${ac.py.toFixed(1)}) rotate(${rot})`}>
                <path
                  d="M0,-8.5 L1.5,-2.5 L8,2 L8,4 L1.5,2 L1.2,6.2 L3.8,7.8 L3.8,9 L0,8 L-3.8,9 L-3.8,7.8 L-1.2,6.2 L-1.5,2 L-8,4 L-8,2 L-1.5,-2.5 Z"
                  fill={ac.color}
                  stroke="#07101E"
                  strokeWidth="0.9"
                  strokeLinejoin="round"
                />
              </g>
              {/* Readable callsign + altitude badge */}
              <rect
                x={clampedX - pillW / 2}
                y={pillY}
                width={pillW}
                height="15"
                rx="5"
                fill="rgba(7, 16, 30, 0.9)"
                stroke={ac.color}
                strokeOpacity="0.7"
                strokeWidth="0.9"
              />
              <text
                x={clampedX}
                y={pillY + 10.5}
                textAnchor="middle"
                fill="#F8FAFC"
                fontSize="8"
                fontWeight="700"
                fontFamily="JetBrains Mono, monospace"
              >
                {badgeText}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function InfoApplets({
  daemon,
  palette,
  activeAccent,
  isPortrait,
  onOpenSettingsSubpage,
}: InfoAppletsProps) {
  const { stocks, flights, rss, sports } = daemon.infoFeeds;
  const [flightTab, setFlightTab] = useState<FlightViewTab>(flights.config.defaultTab);
  const [callsignDraft, setCallsignDraft] = useState(flights.config.trackedCallsign);

  useEffect(() => {
    setFlightTab(flights.config.defaultTab);
  }, [flights.config.defaultTab]);

  useEffect(() => {
    setCallsignDraft(flights.config.trackedCallsign);
  }, [flights.config.trackedCallsign]);

  useEffect(() => {
    if (daemon.activeView === 'flights' && flightTab === 'track' && flights.config.trackedCallsign) {
      flights.lookupCallsign(flights.config.trackedCallsign);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [daemon.activeView, flightTab]);

  /* 1. ALPHA VANTAGE STOCK TICKER SCREEN */
  if (daemon.activeView === 'stocks') {
    if (!stocks.config.enabled) {
      return (
        <div className="w-full h-full flex flex-col items-center justify-center text-center gap-3 px-4">
          <TrendingUp className="w-10 h-10" style={{ color: activeAccent }} />
          <p className="font-display text-xl font-bold">Stock Ticker Mode is Off</p>
          <p className="text-xs max-w-sm" style={{ color: palette.mutedForeground }}>
            Enable Stock Ticker in Settings to track your watchlist.
          </p>
          <button
            type="button"
            onClick={() => onOpenSettingsSubpage?.('stocks_cfg')}
            className="min-h-[44px] px-5 rounded-xl text-xs font-semibold cursor-pointer"
            style={{ backgroundColor: activeAccent, color: '#FFFFFF' }}
          >
            Open Stock Settings
          </button>
        </div>
      );
    }

    return (
      <div className="w-full h-full flex flex-col justify-between gap-2.5 py-0.5 px-1 overflow-hidden">
        <div className="flex items-center justify-between gap-2 shrink-0">
          <h3 className="font-display text-base font-bold truncate flex items-center gap-2 min-w-0">
            <TrendingUp className="w-4 h-4 shrink-0" style={{ color: activeAccent }} />
            <span>Stock Ticker</span>
          </h3>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={stocks.refresh}
              aria-label="Refresh stock quotes"
              className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center cursor-pointer"
              style={{ backgroundColor: palette.surfaceOverlay, color: palette.foreground }}
            >
              <RefreshCw className={`w-4 h-4 ${stocks.loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => onOpenSettingsSubpage?.('stocks_cfg')}
              aria-label="Stock Ticker settings"
              className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center cursor-pointer"
              style={{ backgroundColor: palette.surfaceOverlay, color: palette.foreground }}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div
          className={`flex-1 min-h-0 overflow-y-auto grid gap-2.5 pr-1 ${
            isPortrait ? 'grid-cols-1' : 'grid-cols-2'
          }`}
        >
          {stocks.quotes.length === 0 ? (
            <div className="col-span-full flex items-center justify-center text-xs font-mono-tabular py-8">
              {stocks.loading ? 'Fetching Alpha Vantage watchlist...' : 'Tap Refresh to load quotes'}
            </div>
          ) : (
            stocks.quotes.map((q) => {
              const up = q.change >= 0;
              return (
                <div
                  key={q.symbol}
                  className="p-3.5 rounded-2xl flex items-center justify-between gap-3"
                  style={{
                    backgroundColor: palette.surfaceOverlay,
                    border: `1px solid ${palette.borderColor}`,
                  }}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-lg font-bold tracking-tight">
                        {q.symbol}
                      </span>
                      <span
                        className="text-xs font-mono-tabular font-semibold flex items-center gap-0.5"
                        style={{ color: up ? '#4ADE80' : '#FB7185' }}
                      >
                        {up ? (
                          <TrendingUp className="w-3.5 h-3.5" />
                        ) : (
                          <TrendingDown className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {up ? '+' : ''}
                          {q.changePercent.toFixed(2)}%
                        </span>
                      </span>
                    </div>
                    <div className="font-mono-tabular text-xl font-bold mt-0.5">
                      ${q.price.toFixed(2)}
                    </div>
                    <div
                      className="text-[11px] font-mono-tabular"
                      style={{ color: palette.mutedForeground }}
                    >
                      {up ? '+' : ''}
                      {q.change.toFixed(2)} · H ${q.high.toFixed(0)} / L ${q.low.toFixed(0)}
                    </div>
                  </div>
                  <MiniSparkline points={q.sparkline} positive={up} />
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  }

  /* 2. FLIGHT TRACKING SCREEN (ADSB.LOL OVERHEAD RADAR + CALLSIGN TRACKER) */
  if (daemon.activeView === 'flights') {
    if (!flights.config.enabled) {
      return (
        <div className="w-full h-full flex flex-col items-center justify-center text-center gap-3 px-4">
          <Plane className="w-10 h-10" style={{ color: activeAccent }} />
          <p className="font-display text-xl font-bold">Flight Tracker Mode is Off</p>
          <p className="text-xs max-w-sm" style={{ color: palette.mutedForeground }}>
            Enable Flight Tracking in Device Menu to view overhead aircraft or track a flight.
          </p>
          <button
            type="button"
            onClick={() => onOpenSettingsSubpage?.('flights_cfg')}
            className="min-h-[44px] px-5 rounded-xl text-xs font-semibold cursor-pointer"
            style={{ backgroundColor: activeAccent, color: '#FFFFFF' }}
          >
            Open Flight Settings
          </button>
        </div>
      );
    }

    return (
      <div className="w-full h-full flex flex-col justify-between gap-2.5 py-0.5 px-1 overflow-hidden">
        <div className="flex items-center justify-between gap-2 shrink-0 flex-wrap">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFlightTab('nearby')}
              className="min-h-[38px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: flightTab === 'nearby' ? activeAccent : palette.surfaceOverlay,
                color: flightTab === 'nearby' ? '#FFFFFF' : palette.foreground,
              }}
            >
              <Radar className="w-3.5 h-3.5" />
              <span>Overhead ({flights.nearby.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setFlightTab('track')}
              className="min-h-[38px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: flightTab === 'track' ? activeAccent : palette.surfaceOverlay,
                color: flightTab === 'track' ? '#FFFFFF' : palette.foreground,
              }}
            >
              <Plane className="w-3.5 h-3.5" />
              <span>Track Flight</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                flightTab === 'nearby' ? flights.refreshNearby() : flights.lookupCallsign(callsignDraft)
              }
              aria-label="Refresh flight radar"
              className="min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center cursor-pointer"
              style={{ backgroundColor: palette.surfaceOverlay, color: palette.foreground }}
            >
              <RefreshCw className={`w-4 h-4 ${flights.loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => onOpenSettingsSubpage?.('flights_cfg')}
              aria-label="Flight Tracker settings"
              className="min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center cursor-pointer"
              style={{ backgroundColor: palette.surfaceOverlay, color: palette.foreground }}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          </div>
        </div>

        {flightTab === 'nearby' ? (
          <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
            <div
              className={`flex-1 min-h-0 grid gap-2.5 overflow-hidden ${
                isPortrait ? 'grid-cols-1' : 'grid-cols-12'
              }`}
            >
              {/* Geospatial Radar Map of 3 Nearest Aircraft */}
              <div className={isPortrait ? 'h-[215px]' : 'col-span-6 h-full min-h-0 flex flex-col'}>
                <FlightRadarMap
                  aircraft={flights.nearby.slice(0, 3)}
                  centerLat={daemon.weather.location.latitude}
                  centerLon={daemon.weather.location.longitude}
                  centerName={daemon.weather.location.name}
                  radiusNm={flights.config.radiusNm}
                  activeAccent={activeAccent}
                  palette={palette}
                  onSelectPlane={(callsign) => {
                    flights.updateConfig({ trackedCallsign: callsign });
                    setCallsignDraft(callsign);
                    setFlightTab('track');
                    flights.lookupCallsign(callsign);
                  }}
                />
              </div>

              {/* Nearest 3 Aircraft Cards with Airline Details */}
              <div
                className={`${
                  isPortrait ? 'flex-1' : 'col-span-6'
                } min-h-0 flex flex-col justify-between gap-2 overflow-y-auto pr-0.5`}
              >
                {flights.nearby.length === 0 ? (
                  <div
                    className="flex-1 rounded-2xl flex items-center justify-center text-center px-3 text-xs font-mono-tabular"
                    style={{
                      backgroundColor: palette.surfaceOverlay,
                      border: `1px solid ${palette.borderColor}`,
                    }}
                  >
                    {flights.loading
                      ? 'Scanning nearby sky...'
                      : flights.error ?? `No airborne planes inside ${flights.config.radiusNm}nm`}
                  </div>
                ) : (
                  flights.nearby.slice(0, 3).map((ac, idx) => {
                    const airline = lookupAirline(ac.callsign);
                    const markerColor = PLANE_MARKER_COLORS[idx % PLANE_MARKER_COLORS.length];
                    return (
                      <button
                        key={ac.hex}
                        type="button"
                        onClick={() => {
                          flights.updateConfig({ trackedCallsign: ac.callsign });
                          setCallsignDraft(ac.callsign);
                          setFlightTab('track');
                          flights.lookupCallsign(ac.callsign);
                        }}
                        className="flex-1 min-h-[68px] px-3 py-2 rounded-xl text-left flex items-center justify-between gap-2 transition-transform active:scale-[0.98] cursor-pointer"
                        style={{
                          backgroundColor: palette.surfaceOverlay,
                          border: `1px solid ${palette.borderColor}`,
                        }}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: markerColor }}
                            />
                            <span className="font-mono-tabular text-sm font-bold shrink-0">
                              {ac.callsign}
                            </span>
                            {airline && (
                              <span
                                className="text-xs font-medium truncate"
                                style={{ color: palette.foreground }}
                              >
                                {airline}
                              </span>
                            )}
                          </div>
                          <div
                            className="text-[11px] font-mono-tabular mt-0.5 truncate"
                            style={{ color: palette.mutedForeground }}
                          >
                            {formatAircraftType(ac.aircraftType)} ·{' '}
                            {ac.altitudeFt !== null ? `${ac.altitudeFt.toLocaleString()} ft` : '-- ft'} ·{' '}
                            {ac.groundSpeedKt !== null ? `${ac.groundSpeedKt} kt` : '-- kt'}
                          </div>
                        </div>
                        <div className="text-right font-mono-tabular shrink-0">
                          <div className="text-xs font-semibold">
                            {ac.distanceNm !== null ? `${ac.distanceNm} nm` : '--'}
                          </div>
                          <div
                            className="text-[11px] flex items-center justify-end gap-1"
                            style={{ color: palette.mutedForeground }}
                          >
                            <Compass className="w-3 h-3" />
                            <span>{formatCompass(ac.headingDeg)}</span>
                          </div>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col justify-between gap-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const clean = callsignDraft.trim().toUpperCase();
                if (!clean) return;
                flights.updateConfig({ trackedCallsign: clean });
                flights.lookupCallsign(clean);
              }}
              className="flex items-center gap-2 shrink-0"
            >
              <input
                type="text"
                value={callsignDraft}
                onChange={(e) => setCallsignDraft(e.target.value.toUpperCase())}
                placeholder="ICAO Callsign (e.g. DAL402, UAL128)"
                className="flex-1 min-h-[40px] px-3 rounded-xl text-xs font-mono-tabular uppercase focus:outline-none"
                style={{
                  backgroundColor: palette.surfaceOverlay,
                  color: palette.foreground,
                  border: `1px solid ${palette.borderColor}`,
                }}
              />
              <button
                type="submit"
                className="min-h-[40px] px-4 rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
                style={{ backgroundColor: activeAccent, color: '#FFFFFF' }}
              >
                Track Live
              </button>
            </form>

            {flights.tracked ? (
              <div
                className="flex-1 rounded-2xl p-4 flex flex-col justify-between gap-3"
                style={{
                  backgroundColor: palette.surfaceOverlay,
                  border: `1px solid ${palette.borderColor}`,
                }}
              >
                <div className="flex items-center justify-between">
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2.5 flex-wrap">
                      <span className="font-mono-tabular text-2xl font-bold">
                        {flights.tracked.callsign}
                      </span>
                      {lookupAirline(flights.tracked.callsign) && (
                        <span className="font-display text-sm font-semibold" style={{ color: activeAccent }}>
                          {lookupAirline(flights.tracked.callsign)}
                        </span>
                      )}
                    </div>
                    <div className="text-xs mt-0.5" style={{ color: palette.mutedForeground }}>
                      {formatAircraftType(flights.tracked.aircraftType)} · Reg {flights.tracked.registration} · HEX{' '}
                      {flights.tracked.hex}
                    </div>
                  </div>
                  <span
                    className="px-3 py-1 rounded-lg text-xs font-semibold"
                    style={{
                      backgroundColor: flights.tracked.onGround ? '#475569' : activeAccent,
                      color: '#FFFFFF',
                    }}
                  >
                    {flights.tracked.onGround ? 'On Ground' : 'Airborne'}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 font-mono-tabular">
                  <div className="p-2.5 rounded-xl bg-black/20">
                    <div className="text-[10px]" style={{ color: palette.mutedForeground }}>
                      ALTITUDE
                    </div>
                    <div className="text-base font-bold mt-0.5">
                      {flights.tracked.altitudeFt !== null
                        ? `${flights.tracked.altitudeFt.toLocaleString()} ft`
                        : '--'}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-black/20">
                    <div className="text-[10px]" style={{ color: palette.mutedForeground }}>
                      SPEED
                    </div>
                    <div className="text-base font-bold mt-0.5">
                      {flights.tracked.groundSpeedKt !== null
                        ? `${flights.tracked.groundSpeedKt} kt`
                        : '--'}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-black/20">
                    <div className="text-[10px]" style={{ color: palette.mutedForeground }}>
                      HEADING
                    </div>
                    <div className="text-base font-bold mt-0.5">
                      {formatCompass(flights.tracked.headingDeg)}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div
                className="flex-1 rounded-2xl p-4 flex flex-col items-center justify-center text-center gap-1.5"
                style={{
                  backgroundColor: palette.surfaceOverlay,
                  border: `1px solid ${palette.borderColor}`,
                }}
              >
                <Plane className="w-7 h-7 opacity-70" />
                <p className="text-sm font-display font-semibold">
                  {flights.loading
                    ? `Searching ADSB.lol for ${callsignDraft}...`
                    : `${callsignDraft || 'Flight'} is not currently transmitting airborne ADS-B`}
                </p>
                <p className="text-xs" style={{ color: palette.mutedForeground }}>
                  Tip: Tap any live aircraft in the Overhead tab to track it immediately.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  /* 3. LIVE SPORTS SCOREBOARD SCREEN (KEYLESS ESPN PUBLIC API) */
  if (daemon.activeView === 'sports') {
    if (!sports.config.enabled) {
      return (
        <div className="w-full h-full flex flex-col items-center justify-center text-center gap-3 px-4">
          <Trophy className="w-10 h-10" style={{ color: activeAccent }} />
          <p className="font-display text-xl font-bold">Sports Scores Mode is Off</p>
          <p className="text-xs max-w-sm" style={{ color: palette.mutedForeground }}>
            Enable Sports Scores in Device Menu to track live NFL, NBA, MLB, NHL, MLS &amp; EPL games.
          </p>
          <button
            type="button"
            onClick={() => onOpenSettingsSubpage?.('sports_cfg')}
            className="min-h-[44px] px-5 rounded-xl text-xs font-semibold cursor-pointer"
            style={{ backgroundColor: activeAccent, color: '#FFFFFF' }}
          >
            Open Sports Settings
          </button>
        </div>
      );
    }

    const favUpper = sports.config.favoriteTeam.trim().toUpperCase();

    return (
      <div className="w-full h-full flex flex-col justify-between gap-2 py-0.5 px-1 overflow-hidden">
        <div className="flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5 min-w-0">
            {SPORTS_LEAGUE_OPTIONS.map((lg) => {
              const selected = sports.config.league === lg.id;
              return (
                <button
                  key={lg.id}
                  type="button"
                  onClick={() => sports.updateConfig({ league: lg.id })}
                  className="min-h-[34px] px-2.5 rounded-lg text-xs font-mono-tabular font-bold cursor-pointer whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: selected ? activeAccent : palette.surfaceOverlay,
                    color: selected ? '#FFFFFF' : palette.foreground,
                  }}
                >
                  {lg.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={sports.refresh}
              aria-label="Refresh sports scores"
              className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center cursor-pointer"
              style={{ backgroundColor: palette.surfaceOverlay, color: palette.foreground }}
            >
              <RefreshCw className={`w-4 h-4 ${sports.loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => onOpenSettingsSubpage?.('sports_cfg')}
              aria-label="Sports settings"
              className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center cursor-pointer"
              style={{ backgroundColor: palette.surfaceOverlay, color: palette.foreground }}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div
          className={`flex-1 min-h-0 overflow-y-auto grid gap-2 pr-0.5 content-start ${
            isPortrait ? 'grid-cols-1' : 'grid-cols-2'
          }`}
        >
          {sports.games.length === 0 ? (
            <div
              className="col-span-full rounded-2xl p-6 flex flex-col items-center justify-center text-center gap-1.5"
              style={{
                backgroundColor: palette.surfaceOverlay,
                border: `1px solid ${palette.borderColor}`,
              }}
            >
              <Trophy className="w-6 h-6 opacity-70" />
              <p className="text-xs font-mono-tabular">
                {sports.loading
                  ? `Loading ${sports.leagueName} scoreboard...`
                  : sports.error ?? `No ${sports.leagueName} games scheduled today`}
              </p>
            </div>
          ) : (
            sports.games.map((g) => {
              const isLive = g.state === 'in';
              const isFav =
                Boolean(favUpper) &&
                (g.home.abbr === favUpper ||
                  g.away.abbr === favUpper ||
                  g.home.name.toUpperCase().includes(favUpper) ||
                  g.away.name.toUpperCase().includes(favUpper));

              return (
                <div
                  key={g.id}
                  className="p-3 rounded-2xl flex flex-col gap-2"
                  style={{
                    backgroundColor: palette.surfaceOverlay,
                    border: isFav ? `2px solid ${activeAccent}` : `1px solid ${palette.borderColor}`,
                  }}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular">
                    <span
                      className="flex items-center gap-1.5 font-semibold truncate"
                      style={{ color: isLive ? '#4ADE80' : palette.mutedForeground }}
                    >
                      {isLive && <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />}
                      <span className="truncate">{g.statusText}</span>
                    </span>
                    {g.broadcast && (
                      <span className="shrink-0 opacity-75">{g.broadcast}</span>
                    )}
                  </div>

                  <div className="flex flex-col gap-1">
                    {[g.away, g.home].map((team, idx) => (
                      <div
                        key={`${g.id}-${idx}`}
                        className="flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono-tabular text-sm font-bold w-11 shrink-0">
                            {team.abbr}
                          </span>
                          <span
                            className="text-xs truncate"
                            style={{ color: palette.mutedForeground }}
                          >
                            {team.name}
                          </span>
                        </div>
                        <span
                          className={`font-mono-tabular text-lg font-bold shrink-0 ${
                            g.state === 'post' && !team.winner ? 'opacity-55' : ''
                          }`}
                        >
                          {g.state === 'pre' ? team.record || '—' : team.score}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  }

  /* 4. RSS & HYPERLOCAL NEWS HEADLINE SCROLL FEED SCREEN */
  if (!rss.config.enabled) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center text-center gap-3 px-4">
        <Newspaper className="w-10 h-10" style={{ color: activeAccent }} />
        <p className="font-display text-xl font-bold">News Feed Mode is Off</p>
        <p className="text-xs max-w-sm" style={{ color: palette.mutedForeground }}>
          Enable News Headlines in Device Menu to view RSS or Hyperlocal city headlines.
        </p>
        <button
          type="button"
          onClick={() => onOpenSettingsSubpage?.('rss_cfg')}
          className="min-h-[44px] px-5 rounded-xl text-xs font-semibold cursor-pointer"
          style={{ backgroundColor: activeAccent, color: '#FFFFFF' }}
        >
          Open News Settings
        </button>
      </div>
    );
  }

  const currentItem = rss.headlines[rss.currentIndex] ?? null;

  return (
    <div className="w-full h-full flex flex-col justify-between gap-2.5 py-0.5 px-1 overflow-hidden">
      <div className="flex items-center justify-between gap-2 shrink-0">
        <h3 className="font-display text-base font-bold truncate flex items-center gap-2 min-w-0">
          {rss.config.localMode ? (
            <MapPin className="w-4 h-4 shrink-0" style={{ color: activeAccent }} />
          ) : (
            <Newspaper className="w-4 h-4 shrink-0" style={{ color: activeAccent }} />
          )}
          <span>{rss.sourceName}</span>
        </h3>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={rss.toggleLocalMode}
            title="Toggle between Hyperlocal City News (Google News Geo) and RSS Feed"
            className="min-h-[38px] px-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: rss.config.localMode ? activeAccent : palette.surfaceOverlay,
              color: rss.config.localMode ? '#FFFFFF' : palette.foreground,
            }}
          >
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            <span>{rss.config.localMode ? daemon.weather.location.name : 'Local'}</span>
          </button>
          <button
            type="button"
            onClick={rss.refresh}
            aria-label="Refresh news feed"
            className="min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center cursor-pointer"
            style={{ backgroundColor: palette.surfaceOverlay, color: palette.foreground }}
          >
            <RefreshCw className={`w-4 h-4 ${rss.loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => onOpenSettingsSubpage?.('rss_cfg')}
            aria-label="News settings"
            className="min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center cursor-pointer"
            style={{ backgroundColor: palette.surfaceOverlay, color: palette.foreground }}
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Stepped Glare-Safe Headline + Story Summary Card */}
      <div
        className="flex-1 min-h-0 rounded-2xl p-4 sm:p-5 flex flex-col justify-center gap-2 overflow-hidden"
        style={{
          backgroundColor: palette.surfaceOverlay,
          border: `1px solid ${palette.borderColor}`,
        }}
      >
        {currentItem ? (
          <>
            <div
              className="text-xs font-mono-tabular flex items-center justify-between gap-2 shrink-0"
              style={{ color: palette.mutedForeground }}
            >
              <span className="truncate font-semibold" style={{ color: activeAccent }}>
                {currentItem.source}
              </span>
              <span className="shrink-0">{formatRelativePubDate(currentItem.publishedAt)}</span>
            </div>
            <h2
              className={`font-display font-bold leading-snug ${
                currentItem.summary
                  ? 'text-xl sm:text-[23px] line-clamp-2'
                  : 'text-2xl sm:text-[26px] line-clamp-4'
              }`}
            >
              {currentItem.title}
            </h2>
            {currentItem.summary && (
              <p
                className="text-sm leading-relaxed line-clamp-3"
                style={{ color: palette.mutedForeground }}
              >
                {currentItem.summary}
              </p>
            )}
          </>
        ) : (
          <div className="text-center text-xs font-mono-tabular">
            {rss.loading
              ? 'Loading headlines via RSS proxy...'
              : rss.error ?? 'No headlines available — choose another feed in settings.'}
          </div>
        )}
      </div>

      {/* Large Car-Safe Controls + Phone Read-Aloud */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => rss.stepHeadline(-1)}
            aria-label="Previous headline"
            className="min-w-[46px] min-h-[44px] rounded-xl flex items-center justify-center cursor-pointer"
            style={{ backgroundColor: palette.surfaceOverlay, color: palette.foreground }}
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={rss.togglePaused}
            aria-label={rss.paused ? 'Resume headline scroll' : 'Pause headline scroll'}
            className="min-w-[46px] min-h-[44px] rounded-xl flex items-center justify-center cursor-pointer"
            style={{
              backgroundColor: palette.foreground,
              color: palette.isLightBackdrop ? '#F8FAFC' : '#0B0F17',
            }}
          >
            {rss.paused ? <Play className="w-4 h-4 fill-current" /> : <Pause className="w-4 h-4 fill-current" />}
          </button>
          <button
            type="button"
            onClick={() => rss.stepHeadline(1)}
            aria-label="Next headline"
            className="min-w-[46px] min-h-[44px] rounded-xl flex items-center justify-center cursor-pointer"
            style={{ backgroundColor: palette.surfaceOverlay, color: palette.foreground }}
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {rss.config.readAloudEnabled && (
          <button
            type="button"
            onClick={rss.speakCurrentHeadline}
            className="min-h-[44px] px-4 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: rss.isSpeaking ? activeAccent : palette.surfaceOverlay,
              color: rss.isSpeaking ? '#FFFFFF' : palette.foreground,
            }}
          >
            {rss.isSpeaking ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            <span>{rss.isSpeaking ? 'Stop Audio' : 'Read Aloud (Phone)'}</span>
          </button>
        )}
      </div>
    </div>
  );
}
