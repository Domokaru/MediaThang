import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Image,
  MapPin,
  Maximize2,
  Newspaper,
  Pause,
  Plane,
  Play,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  Trophy,
  Users,
} from 'lucide-react';
import { SPORTS_LEAGUE_OPTIONS } from '../hooks/useInfoFeeds';
import type { useMockNocturneDaemon } from '../hooks/useMockNocturneDaemon';
import type { AccessiblePalette, FlightAircraft } from '../types/provider';

interface InfoAppletsProps {
  daemon: ReturnType<typeof useMockNocturneDaemon>;
  palette: AccessiblePalette;
  activeAccent: string;
  isPortrait: boolean;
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
    <svg viewBox="0 0 82 28" className="w-28 h-10 shrink-0 overflow-visible" aria-hidden="true">
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords}
      />
    </svg>
  );
}

function formatCompassParts(deg: number | null): { dir: string; degText: string } {
  if (deg === null) return { dir: '--', degText: '' };
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const norm = ((deg % 360) + 360) % 360;
  return {
    dir: dirs[Math.round(norm / 45) % 8],
    degText: `${Math.round(norm)}`,
  };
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

interface AirlineVisualProfile {
  name: string;
  shortName: string;
  iata: string;
  badgeBg: string;
  badgeText: string;
  bellyColor: string;
  tailPrimary: string;
  tailAccent: string;
  stripeColor: string;
}

const AIRLINE_PROFILES: Record<string, AirlineVisualProfile> = {
  DAL: {
    name: 'Delta Air Lines',
    shortName: 'Delta',
    iata: 'DL',
    badgeBg: '#0E2444',
    badgeText: '#FFFFFF',
    bellyColor: '#102A52',
    tailPrimary: '#0E2444',
    tailAccent: '#D91B3A',
    stripeColor: '#D91B3A',
  },
  UAL: {
    name: 'United Airlines',
    shortName: 'United',
    iata: 'UA',
    badgeBg: '#0A2558',
    badgeText: '#FFFFFF',
    bellyColor: '#CBD5E1',
    tailPrimary: '#0B3C8C',
    tailAccent: '#38BDF8',
    stripeColor: '#0B3C8C',
  },
  AAL: {
    name: 'American Airlines',
    shortName: 'American',
    iata: 'AA',
    badgeBg: '#1E293B',
    badgeText: '#FFFFFF',
    bellyColor: '#94A3B8',
    tailPrimary: '#1D4ED8',
    tailAccent: '#DC2626',
    stripeColor: '#DC2626',
  },
  ASA: {
    name: 'Alaska Airlines',
    shortName: 'Alaska',
    iata: 'AS',
    badgeBg: '#01426A',
    badgeText: '#FFFFFF',
    bellyColor: '#01426A',
    tailPrimary: '#01426A',
    tailAccent: '#22C55E',
    stripeColor: '#14B8A6',
  },
  SWA: {
    name: 'Southwest Airlines',
    shortName: 'Southwest',
    iata: 'WN',
    badgeBg: '#1E3A8A',
    badgeText: '#FFFFFF',
    bellyColor: '#1D4ED8',
    tailPrimary: '#1D4ED8',
    tailAccent: '#EF4444',
    stripeColor: '#F59E0B',
  },
  JBU: {
    name: 'JetBlue Airways',
    shortName: 'JetBlue',
    iata: 'B6',
    badgeBg: '#003876',
    badgeText: '#FFFFFF',
    bellyColor: '#003876',
    tailPrimary: '#003876',
    tailAccent: '#38BDF8',
    stripeColor: '#38BDF8',
  },
  BAW: {
    name: 'British Airways',
    shortName: 'British',
    iata: 'BA',
    badgeBg: '#0B2351',
    badgeText: '#FFFFFF',
    bellyColor: '#0B2351',
    tailPrimary: '#0B2351',
    tailAccent: '#E11D48',
    stripeColor: '#E11D48',
  },
  DLH: {
    name: 'Lufthansa',
    shortName: 'Lufthansa',
    iata: 'LH',
    badgeBg: '#05164D',
    badgeText: '#FFFFFF',
    bellyColor: '#05164D',
    tailPrimary: '#05164D',
    tailAccent: '#FACC15',
    stripeColor: '#FACC15',
  },
  AFR: {
    name: 'Air France',
    shortName: 'Air France',
    iata: 'AF',
    badgeBg: '#002157',
    badgeText: '#FFFFFF',
    bellyColor: '#CBD5E1',
    tailPrimary: '#002157',
    tailAccent: '#EF4444',
    stripeColor: '#EF4444',
  },
  KLM: {
    name: 'KLM Royal Dutch',
    shortName: 'KLM',
    iata: 'KL',
    badgeBg: '#0077B6',
    badgeText: '#FFFFFF',
    bellyColor: '#CBD5E1',
    tailPrimary: '#00A1DE',
    tailAccent: '#0369A1',
    stripeColor: '#00A1DE',
  },
  ACA: {
    name: 'Air Canada',
    shortName: 'Air Canada',
    iata: 'AC',
    badgeBg: '#111827',
    badgeText: '#FFFFFF',
    bellyColor: '#111827',
    tailPrimary: '#111827',
    tailAccent: '#EF4444',
    stripeColor: '#EF4444',
  },
  FDX: {
    name: 'FedEx Express',
    shortName: 'FedEx',
    iata: 'FX',
    badgeBg: '#4D148C',
    badgeText: '#FFFFFF',
    bellyColor: '#4D148C',
    tailPrimary: '#4D148C',
    tailAccent: '#FF6600',
    stripeColor: '#FF6600',
  },
  UPS: {
    name: 'UPS Airlines',
    shortName: 'UPS',
    iata: '5X',
    badgeBg: '#351C15',
    badgeText: '#FFB500',
    bellyColor: '#351C15',
    tailPrimary: '#351C15',
    tailAccent: '#FFB500',
    stripeColor: '#FFB500',
  },
  SKW: {
    name: 'SkyWest Airlines',
    shortName: 'SkyWest',
    iata: 'OO',
    badgeBg: '#0F2B46',
    badgeText: '#FFFFFF',
    bellyColor: '#0F2B46',
    tailPrimary: '#0F2B46',
    tailAccent: '#38BDF8',
    stripeColor: '#38BDF8',
  },
  RPA: {
    name: 'Republic Airways',
    shortName: 'Republic',
    iata: 'YX',
    badgeBg: '#0C2C4A',
    badgeText: '#FFFFFF',
    bellyColor: '#0C2C4A',
    tailPrimary: '#0C2C4A',
    tailAccent: '#38BDF8',
    stripeColor: '#38BDF8',
  },
  QXE: {
    name: 'Horizon Air',
    shortName: 'Horizon',
    iata: 'QX',
    badgeBg: '#01426A',
    badgeText: '#FFFFFF',
    bellyColor: '#01426A',
    tailPrimary: '#01426A',
    tailAccent: '#22C55E',
    stripeColor: '#14B8A6',
  },
  ENY: {
    name: 'Envoy Air',
    shortName: 'Envoy',
    iata: 'MQ',
    badgeBg: '#1E293B',
    badgeText: '#FFFFFF',
    bellyColor: '#94A3B8',
    tailPrimary: '#1D4ED8',
    tailAccent: '#DC2626',
    stripeColor: '#DC2626',
  },
  FFT: {
    name: 'Frontier Airlines',
    shortName: 'Frontier',
    iata: 'F9',
    badgeBg: '#064E3B',
    badgeText: '#FFFFFF',
    bellyColor: '#065F46',
    tailPrimary: '#10B981',
    tailAccent: '#064E3B',
    stripeColor: '#10B981',
  },
  NKS: {
    name: 'Spirit Airlines',
    shortName: 'Spirit',
    iata: 'NK',
    badgeBg: '#FACC15',
    badgeText: '#111827',
    bellyColor: '#FACC15',
    tailPrimary: '#FACC15',
    tailAccent: '#111827',
    stripeColor: '#111827',
  },
  HAL: {
    name: 'Hawaiian Airlines',
    shortName: 'Hawaiian',
    iata: 'HA',
    badgeBg: '#4C1D95',
    badgeText: '#FFFFFF',
    bellyColor: '#4C1D95',
    tailPrimary: '#7C3AED',
    tailAccent: '#EC4899',
    stripeColor: '#EC4899',
  },
  UAE: {
    name: 'Emirates',
    shortName: 'Emirates',
    iata: 'EK',
    badgeBg: '#991B1B',
    badgeText: '#FFFFFF',
    bellyColor: '#CBD5E1',
    tailPrimary: '#DC2626',
    tailAccent: '#16A34A',
    stripeColor: '#F59E0B',
  },
};

type AirframeClass =
  | 'jumbo_747'
  | 'a380'
  | 'widebody'
  | 'narrowbody'
  | 'regional_ttail'
  | 'bizjet'
  | 'trijet'
  | 'turboprop'
  | 'single_prop'
  | 'helicopter';

interface AircraftSpecInfo {
  model: string;
  seats?: number;
  airframe: AirframeClass;
}

const AIRCRAFT_SPEC_LOOKUP: Record<string, AircraftSpecInfo> = {
  A20N: { model: 'Airbus A320neo', seats: 180, airframe: 'narrowbody' },
  A21N: { model: 'Airbus A321neo', seats: 196, airframe: 'narrowbody' },
  A318: { model: 'Airbus A318', seats: 117, airframe: 'narrowbody' },
  A319: { model: 'Airbus A319', seats: 132, airframe: 'narrowbody' },
  A320: { model: 'Airbus A320', seats: 158, airframe: 'narrowbody' },
  A321: { model: 'Airbus A321', seats: 191, airframe: 'narrowbody' },
  A332: { model: 'Airbus A330-200', seats: 247, airframe: 'widebody' },
  A333: { model: 'Airbus A330-300', seats: 282, airframe: 'widebody' },
  A339: { model: 'Airbus A330-900neo', seats: 281, airframe: 'widebody' },
  A343: { model: 'Airbus A340-300', seats: 277, airframe: 'widebody' },
  A346: { model: 'Airbus A340-600', seats: 320, airframe: 'widebody' },
  A359: { model: 'Airbus A350-900', seats: 306, airframe: 'widebody' },
  A35K: { model: 'Airbus A350-1000', seats: 350, airframe: 'widebody' },
  A388: { model: 'Airbus A380-800', seats: 489, airframe: 'a380' },
  AT45: { model: 'ATR 42-500', seats: 48, airframe: 'turboprop' },
  AT72: { model: 'ATR 72', seats: 70, airframe: 'turboprop' },
  AT76: { model: 'ATR 72-600', seats: 72, airframe: 'turboprop' },
  B190: { model: 'Beechcraft 1900', seats: 19, airframe: 'turboprop' },
  B38M: { model: 'Boeing 737 MAX 8', seats: 166, airframe: 'narrowbody' },
  B39M: { model: 'Boeing 737 MAX 9', seats: 179, airframe: 'narrowbody' },
  B712: { model: 'Boeing 717-200', seats: 110, airframe: 'regional_ttail' },
  B737: { model: 'Boeing 737-700', seats: 143, airframe: 'narrowbody' },
  B738: { model: 'Boeing 737-800', seats: 160, airframe: 'narrowbody' },
  B739: { model: 'Boeing 737-900', seats: 180, airframe: 'narrowbody' },
  B744: { model: 'Boeing 747-400', seats: 416, airframe: 'jumbo_747' },
  B748: { model: 'Boeing 747-8', seats: 364, airframe: 'jumbo_747' },
  B752: { model: 'Boeing 757-200', seats: 199, airframe: 'narrowbody' },
  B753: { model: 'Boeing 757-300', seats: 234, airframe: 'narrowbody' },
  B763: { model: 'Boeing 767-300', seats: 216, airframe: 'widebody' },
  B764: { model: 'Boeing 767-400', seats: 243, airframe: 'widebody' },
  B772: { model: 'Boeing 777-200', seats: 276, airframe: 'widebody' },
  B77L: { model: 'Boeing 777F', airframe: 'widebody' },
  B77W: { model: 'Boeing 777-300ER', seats: 350, airframe: 'widebody' },
  B788: { model: 'Boeing 787-8', seats: 242, airframe: 'widebody' },
  B789: { model: 'Boeing 787-9', seats: 290, airframe: 'widebody' },
  B78X: { model: 'Boeing 787-10', seats: 318, airframe: 'widebody' },
  BCS1: { model: 'Airbus A220-100', seats: 109, airframe: 'narrowbody' },
  BCS3: { model: 'Airbus A220-300', seats: 130, airframe: 'narrowbody' },
  BE20: { model: 'Beechcraft King Air 200', seats: 9, airframe: 'turboprop' },
  BE35: { model: 'Beechcraft Bonanza', seats: 4, airframe: 'single_prop' },
  BE36: { model: 'Beechcraft Bonanza', seats: 6, airframe: 'single_prop' },
  B06: { model: 'Bell 206 JetRanger', seats: 5, airframe: 'helicopter' },
  B407: { model: 'Bell 407', seats: 7, airframe: 'helicopter' },
  B429: { model: 'Bell 429', seats: 8, airframe: 'helicopter' },
  C172: { model: 'Cessna 172 Skyhawk', seats: 4, airframe: 'single_prop' },
  C182: { model: 'Cessna 182 Skylane', seats: 4, airframe: 'single_prop' },
  C208: { model: 'Cessna 208 Caravan', seats: 9, airframe: 'single_prop' },
  C25A: { model: 'Cessna Citation CJ2', seats: 7, airframe: 'bizjet' },
  C56X: { model: 'Cessna Citation Excel', seats: 9, airframe: 'bizjet' },
  C680: { model: 'Cessna Citation Sovereign', seats: 12, airframe: 'bizjet' },
  CL30: { model: 'Challenger 300', seats: 9, airframe: 'bizjet' },
  CL35: { model: 'Challenger 350', seats: 10, airframe: 'bizjet' },
  CL60: { model: 'Challenger 600', seats: 12, airframe: 'bizjet' },
  CRJ2: { model: 'CRJ-200', seats: 50, airframe: 'regional_ttail' },
  CRJ7: { model: 'CRJ-700', seats: 70, airframe: 'regional_ttail' },
  CRJ9: { model: 'CRJ-900', seats: 76, airframe: 'regional_ttail' },
  DA40: { model: 'Diamond DA40', seats: 4, airframe: 'single_prop' },
  DC10: { model: 'DC-10F', airframe: 'trijet' },
  DH8D: { model: 'Dash 8 Q400', seats: 76, airframe: 'turboprop' },
  E145: { model: 'Embraer ERJ-145', seats: 50, airframe: 'regional_ttail' },
  E170: { model: 'Embraer E170', seats: 70, airframe: 'narrowbody' },
  E190: { model: 'Embraer E190', seats: 100, airframe: 'narrowbody' },
  E55P: { model: 'Embraer Phenom 300', seats: 9, airframe: 'bizjet' },
  E75L: { model: 'Embraer E175', seats: 76, airframe: 'narrowbody' },
  E75S: { model: 'Embraer E175', seats: 76, airframe: 'narrowbody' },
  EC35: { model: 'Airbus H135', seats: 7, airframe: 'helicopter' },
  EC45: { model: 'Airbus H145', seats: 9, airframe: 'helicopter' },
  FA7X: { model: 'Dassault Falcon 7X', seats: 14, airframe: 'bizjet' },
  GLF4: { model: 'Gulfstream G450', seats: 14, airframe: 'bizjet' },
  GLF5: { model: 'Gulfstream G550', seats: 16, airframe: 'bizjet' },
  GLF6: { model: 'Gulfstream G650', seats: 18, airframe: 'bizjet' },
  GLEX: { model: 'Global Express', seats: 14, airframe: 'bizjet' },
  LJ45: { model: 'Learjet 45', seats: 9, airframe: 'bizjet' },
  MD11: { model: 'MD-11F', airframe: 'trijet' },
  MD88: { model: 'MD-88', seats: 149, airframe: 'regional_ttail' },
  P28A: { model: 'Piper Cherokee', seats: 4, airframe: 'single_prop' },
  PC12: { model: 'Pilatus PC-12', seats: 9, airframe: 'single_prop' },
  R22: { model: 'Robinson R22', seats: 2, airframe: 'helicopter' },
  R44: { model: 'Robinson R44', seats: 4, airframe: 'helicopter' },
  R66: { model: 'Robinson R66', seats: 5, airframe: 'helicopter' },
  S76: { model: 'Sikorsky S-76', seats: 12, airframe: 'helicopter' },
  SF34: { model: 'Saab 340', seats: 34, airframe: 'turboprop' },
  SR20: { model: 'Cirrus SR20', seats: 4, airframe: 'single_prop' },
  SR22: { model: 'Cirrus SR22', seats: 4, airframe: 'single_prop' },
  A139: { model: 'AgustaWestland AW139', seats: 15, airframe: 'helicopter' },
  AS50: { model: 'Airbus H125 AStar', seats: 6, airframe: 'helicopter' },
};

function classifyAirframeFromIcao(code: string): AirframeClass {
  const c = code.trim().toUpperCase();
  if (/^B74/.test(c)) return 'jumbo_747';
  if (/^A38/.test(c)) return 'a380';
  if (/^(MD1|DC1|L10|B72)/.test(c)) return 'trijet';
  if (/^(B76|B77|B78|A33|A34|A35|A30|A310|IL96)/.test(c)) return 'widebody';
  if (/^(CRJ|ERJ|E13|E14|MD8|MD9|B71|F70|F100)/.test(c)) return 'regional_ttail';
  if (/^(GLF|GLEX|GL5|GL7|CL3|CL6|C25|C50|C51|C52|C55|C56|C65|C68|C70|C75|FA|F2TH|F900|LJ|E50|E55|HDJT|PRM1|H25|GALX)/.test(c)) {
    return 'bizjet';
  }
  if (/^(DH8|AT4|AT7|B19|BE20|BE30|BE9|SF34|SB20|DHC|JS3|JS4|C130|P180|SW4|F50)/.test(c)) {
    return 'turboprop';
  }
  if (/^(R22|R44|R66|EC|H12|H13|H14|H16|H17|AS3|AS5|B06|B21|B40|B41|B42|B50|S76|S92|A109|A119|A139|UH|CH47|MD5|BK17)/.test(c)) {
    return 'helicopter';
  }
  if (/^(C15|C17|C18|C20|C21|SR2|P28|PA|PC12|PC24|DA2|DA4|BE3|BE5|M20|TBM|RV|AA5|SLG)/.test(c)) {
    return 'single_prop';
  }
  return 'narrowbody';
}

function resolveAirlineProfile(ac: FlightAircraft): AirlineVisualProfile {
  const clean = ac.callsign.trim().toUpperCase();
  const prefix = clean.slice(0, 3);
  if (/^[A-Z]{3}\d/.test(clean) && AIRLINE_PROFILES[prefix]) {
    const base = AIRLINE_PROFILES[prefix];
    return {
      ...base,
      name: ac.airlineName || base.name,
    };
  }
  if (ac.airlineName) {
    return {
      name: ac.airlineName,
      shortName: ac.airlineName.split(' ')[0],
      iata: ac.callsignIata?.slice(0, 2) || prefix.slice(0, 2),
      badgeBg: '#0E2444',
      badgeText: '#FFFFFF',
      bellyColor: '#12325C',
      tailPrimary: '#0E2444',
      tailAccent: '#38BDF8',
      stripeColor: '#38BDF8',
    };
  }
  const isPrivate = /^N[1-9][0-9A-Z]{1,4}$/.test(clean) || /^C-?[FG][A-Z]{3}$/.test(clean);
  return {
    name: isPrivate ? 'General Aviation' : 'Airborne Aircraft',
    shortName: isPrivate ? 'Private' : prefix || 'ADS-B',
    iata: '',
    badgeBg: '#0F253E',
    badgeText: '#E2E8F0',
    bellyColor: '#1E3A5F',
    tailPrimary: '#0F253E',
    tailAccent: '#38BDF8',
    stripeColor: '#38BDF8',
  };
}

function resolveAircraftSpec(code: string): AircraftSpecInfo {
  const clean = code.trim().toUpperCase();
  if (AIRCRAFT_SPEC_LOOKUP[clean]) {
    return AIRCRAFT_SPEC_LOOKUP[clean];
  }
  return {
    model: clean || 'Commercial Aircraft',
    airframe: classifyAirframeFromIcao(clean),
  };
}

function resolveIataCallsign(ac: FlightAircraft, profile: AirlineVisualProfile): string {
  if (ac.callsignIata) return ac.callsignIata;
  const clean = ac.callsign.trim().toUpperCase();
  if (profile.iata && /^[A-Z]{3}(\d+[A-Z]?)$/.test(clean)) {
    return `${profile.iata}${clean.slice(3)}`;
  }
  return '';
}

function AircraftSideProfileSvg({
  profile,
  airframe = 'narrowbody',
}: {
  profile: AirlineVisualProfile;
  airframe?: AirframeClass;
}) {
  const label = `${profile.name} ${airframe.replace('_', ' ')} profile`;

  if (airframe === 'helicopter') {
    return (
      <svg viewBox="0 0 320 82" className="w-full h-[64px] select-none" role="img" aria-label={label}>
        {/* Main rotor blur & blades */}
        <ellipse cx="145" cy="14" rx="108" ry="3.2" fill="#94A3B8" opacity="0.28" />
        <rect x="44" y="12.5" width="202" height="3" rx="1.5" fill="#E2E8F0" />
        <rect x="141" y="14" width="8" height="12" rx="2" fill="#64748B" />
        {/* Tail boom */}
        <path d="M188,38 L286,34 L288,42 L188,50 Z" fill="#E2E8F0" />
        <path d="M192,44 L286,38 L288,42 L192,49 Z" fill={profile.bellyColor} />
        {/* Tail fin & tail rotor */}
        <path d="M276,36 L292,16 L302,16 L292,40 L298,52 L288,52 L280,41 Z" fill={profile.tailPrimary} />
        <circle cx="290" cy="34" r="10" fill="none" stroke="#94A3B8" strokeWidth="1.5" strokeDasharray="4 3" />
        <circle cx="290" cy="34" r="2.5" fill={profile.tailAccent} />
        {/* Fuselage pod */}
        <path
          d="M72,52 C72,34 94,24 134,24 L178,24 C194,24 202,34 202,46 C202,56 190,62 170,62 L96,62 C78,62 72,58 72,52 Z"
          fill="#F1F5F9"
        />
        <path
          d="M76,53 C92,55 112,55 142,55 L199,52 C196,58 186,62 170,62 L96,62 C82,62 76,58 76,53 Z"
          fill={profile.bellyColor}
        />
        <rect x="86" y="51" width="108" height="2.4" rx="1.2" fill={profile.stripeColor} />
        {/* Bubble cockpit & cabin glass */}
        <path d="M78,44 C82,31 98,27 118,27 L122,45 L78,47 Z" fill="#0F172A" />
        <rect x="128" y="30" width="22" height="14" rx="3" fill="#1E293B" />
        <rect x="155" y="30" width="18" height="13" rx="3" fill="#1E293B" />
        {/* Landing skids */}
        <path d="M108,62 L102,73 M168,62 L172,73" stroke="#94A3B8" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M84,72 C88,74 96,74 102,74 L184,74" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round" fill="none" />
      </svg>
    );
  }

  if (airframe === 'single_prop') {
    return (
      <svg viewBox="0 0 320 82" className="w-full h-[64px] select-none" role="img" aria-label={label}>
        {/* Spinning nose propeller */}
        <ellipse cx="44" cy="46" rx="2.5" ry="20" fill="#CBD5E1" opacity="0.65" />
        <path d="M40,42 L50,41 L50,51 L40,50 Z" fill={profile.tailAccent} />
        {/* Vertical tail fin */}
        <path d="M234,42 L262,14 L274,14 L266,44 Z" fill={profile.tailPrimary} />
        <path d="M248,42 L265,19 L271,19 L262,43 Z" fill={profile.tailAccent} />
        <path d="M254,45 L278,43 L276,48 L252,49 Z" fill="#CBD5E1" />
        {/* Compact GA fuselage */}
        <path
          d="M50,46 C52,38 66,35 88,35 L112,26 L166,26 L186,38 L258,42 L256,50 L182,56 L92,58 C66,58 50,54 50,46 Z"
          fill="#F1F5F9"
        />
        <path d="M56,51 L254,47 L253,51 L182,56 L92,58 C70,58 58,55 56,51 Z" fill={profile.bellyColor} />
        <path d="M62,48 L252,45" stroke={profile.stripeColor} strokeWidth="2.2" />
        {/* High wing & strut */}
        <rect x="108" y="23" width="66" height="5" rx="2.5" fill="#CBD5E1" />
        <line x1="138" y1="28" x2="122" y2="54" stroke="#94A3B8" strokeWidth="2" />
        {/* Cockpit & side windows */}
        <path d="M104,35 L116,28 L136,28 L136,40 L104,40 Z" fill="#0F172A" />
        <rect x="141" y="29" width="22" height="11" rx="2" fill="#1E293B" />
        {/* Fixed tricycle gear */}
        <line x1="86" y1="57" x2="82" y2="69" stroke="#94A3B8" strokeWidth="2.2" />
        <line x1="146" y1="57" x2="152" y2="69" stroke="#94A3B8" strokeWidth="2.4" />
        <circle cx="82" cy="71" r="4" fill="#334155" stroke="#94A3B8" strokeWidth="1" />
        <circle cx="152" cy="71" r="4.5" fill="#334155" stroke="#94A3B8" strokeWidth="1" />
      </svg>
    );
  }

  if (airframe === 'turboprop') {
    return (
      <svg viewBox="0 0 320 82" className="w-full h-[64px] select-none" role="img" aria-label={label}>
        {/* High T-Tail */}
        <path d="M254,44 L286,10 L300,10 L290,46 Z" fill={profile.tailPrimary} />
        <path d="M270,44 L291,15 L297,15 L286,45 Z" fill={profile.tailAccent} />
        <path d="M272,9 L312,9 L310,14 L274,14 Z" fill="#CBD5E1" />
        {/* Fuselage */}
        <path
          d="M28,51 C28,42 42,36 66,36 L252,36 C270,36 286,41 296,46 L290,54 C280,57 264,58 244,58 L62,58 C38,58 28,55 28,51 Z"
          fill="#F1F5F9"
        />
        <path d="M34,52 L288,52 L286,56 C274,58 258,59 242,59 L62,59 C42,59 34,56 34,52 Z" fill={profile.bellyColor} />
        <rect x="46" y="50.5" width="214" height="2" rx="1" fill={profile.stripeColor} />
        {/* High-mounted wing */}
        <path d="M126,35 L186,35 L178,40 L132,40 Z" fill="#94A3B8" />
        {/* Nacelle + spinning turboprop disc */}
        <rect x="136" y="38" width="34" height="9" rx="4" fill="#CBD5E1" stroke="#475569" strokeWidth="1" />
        <ellipse cx="133" cy="42.5" rx="2.8" ry="18" fill="#E2E8F0" opacity="0.55" />
        <circle cx="133" cy="42.5" r="2.8" fill="#1E293B" />
        {/* Cockpit & cabin windows */}
        <path d="M40,44 L52,40 L56,44 L44,47 Z" fill="#0F172A" />
        {Array.from({ length: 16 }).map((_, i) => (
          <rect key={i} x={68 + i * 10.5} y="43" width="3.8" height="4.2" rx="1.2" fill="#1E293B" opacity="0.85" />
        ))}
        <text x="72" y="40.5" fill={profile.tailPrimary} fontSize="7" fontWeight="800" letterSpacing="0.8" fontFamily="DM Sans, sans-serif">
          {profile.shortName.toUpperCase()}
        </text>
      </svg>
    );
  }

  if (airframe === 'bizjet') {
    return (
      <svg viewBox="0 0 320 82" className="w-full h-[64px] select-none" role="img" aria-label={label}>
        {/* Swept T-Tail */}
        <path d="M244,46 L284,12 L298,12 L282,48 Z" fill={profile.tailPrimary} />
        <path d="M262,46 L288,16 L294,16 L278,47 Z" fill={profile.tailAccent} />
        <path d="M272,11 L310,11 L306,15 L274,15 Z" fill="#CBD5E1" />
        {/* Sleek pointed business jet fuselage */}
        <path
          d="M26,53 C36,44 54,39 82,39 L236,39 C256,39 276,43 288,48 L280,55 C268,57 252,58 232,58 L72,58 C46,58 32,56 26,53 Z"
          fill="#F8FAFC"
        />
        <path d="M40,54 L274,52 L272,56 C258,58 242,58.5 228,58.5 L72,58.5 C52,58.5 42,56.5 40,54 Z" fill={profile.bellyColor} />
        <path d="M48,51.5 Q160,49 272,49" stroke={profile.stripeColor} strokeWidth="2.4" fill="none" />
        {/* Sharp cockpit glass */}
        <path d="M48,46 L64,41 L70,45 L54,48 Z" fill="#0F172A" />
        {/* Signature large oval bizjet cabin windows */}
        {Array.from({ length: 7 }).map((_, i) => (
          <ellipse key={i} cx={92 + i * 17} cy="46" rx="4.5" ry="3.2" fill="#1E293B" />
        ))}
        {/* Clean swept wing (no underwing pod) */}
        <path d="M138,54 L188,53 L200,62 L152,62 Z" fill="#94A3B8" />
        {/* Rear fuselage mounted jet engine */}
        <rect x="218" y="37" width="32" height="10" rx="5" fill="#CBD5E1" stroke="#475569" strokeWidth="1" />
        <rect x="216" y="38.5" width="4.5" height="7" rx="2" fill="#0F172A" />
      </svg>
    );
  }

  if (airframe === 'regional_ttail') {
    return (
      <svg viewBox="0 0 320 82" className="w-full h-[64px] select-none" role="img" aria-label={label}>
        {/* T-Tail vertical & high horizontal stabilizer */}
        <path d="M254,46 L290,9 L304,9 L290,48 Z" fill={profile.tailPrimary} />
        <path d="M272,46 L294,14 L300,14 L286,47 Z" fill={profile.tailAccent} />
        <path d="M278,8 L315,8 L312,13 L280,13 Z" fill="#CBD5E1" />
        {/* Slender regional jet fuselage */}
        <path
          d="M22,53 C24,44 38,38 64,38 L248,38 C268,38 286,43 296,48 L290,55 C278,57 262,58 242,58 L60,58 C36,58 22,56 22,53 Z"
          fill="#F1F5F9"
        />
        <path d="M28,54 L286,54 L284,57 C272,58.5 256,59 240,59 L60,59 C40,59 30,57 28,54 Z" fill={profile.bellyColor} />
        <rect x="44" y="52" width="222" height="2" rx="1" fill={profile.stripeColor} />
        <path d="M36,46 L48,42 L53,46 L41,49 Z" fill="#0F172A" />
        {Array.from({ length: 18 }).map((_, i) => (
          <rect key={i} x={62 + i * 8.4} y="44.5" width="3.4" height="4" rx="1.2" fill="#1E293B" opacity="0.85" />
        ))}
        <text x="72" y="42.5" fill={profile.tailPrimary} fontSize="7" fontWeight="800" letterSpacing="0.8" fontFamily="DM Sans, sans-serif">
          {profile.shortName.toUpperCase()}
        </text>
        {/* Clean wing + rear-fuselage turbofan */}
        <path d="M138,54 L184,53 L196,62 L152,62 Z" fill="#94A3B8" />
        <rect x="224" y="38" width="32" height="10" rx="5" fill="#CBD5E1" stroke="#475569" strokeWidth="1" />
        <rect x="222" y="39.5" width="4.5" height="7" rx="2" fill="#1E293B" />
      </svg>
    );
  }

  if (airframe === 'jumbo_747') {
    return (
      <svg viewBox="0 0 320 82" className="w-full h-[64px] select-none" role="img" aria-label={label}>
        {/* Tall 747 vertical fin */}
        <path d="M254,44 L296,5 L311,5 L296,46 Z" fill={profile.tailPrimary} stroke="#0A1424" strokeWidth="1" />
        <path d="M274,44 L301,10 L307,10 L292,45 Z" fill={profile.tailAccent} />
        <path d="M286,46 L314,43 L312,48 L285,50 Z" fill="#CBD5E1" />
        {/* Iconic 747 upper-deck hump fuselage */}
        <path
          d="M16,52 C16,42 28,36 44,33 C52,25 66,22 96,22 L126,22 C142,22 150,31 164,34 L254,34 C274,34 292,40 302,47 L296,56 C284,59 266,61 246,61 L56,61 C30,61 16,58 16,52 Z"
          fill="#F1F5F9"
        />
        <path
          d="M22,54 C36,57 52,55 74,55 L280,55 L294,56 C282,59.5 266,61.5 246,61.5 L56,61.5 C34,61.5 22,58.5 22,54 Z"
          fill={profile.bellyColor}
        />
        <rect x="40" y="52.5" width="226" height="2" rx="1" fill={profile.stripeColor} />
        {/* Elevated upper-deck cockpit windshield */}
        <path d="M48,31 L60,26 L65,30 L52,34 Z" fill="#0F172A" />
        {/* Upper deck windows */}
        {Array.from({ length: 8 }).map((_, i) => (
          <rect key={`u-${i}`} x={72 + i * 7.5} y="27" width="3.2" height="3.6" rx="1" fill="#1E293B" opacity="0.9" />
        ))}
        {/* Main deck windows */}
        {Array.from({ length: 25 }).map((_, i) => (
          <rect key={`m-${i}`} x={44 + i * 8} y="43" width="3.2" height="3.8" rx="1" fill="#1E293B" opacity="0.85" />
        ))}
        <text x="166" y="40" fill={profile.tailPrimary} fontSize="7.5" fontWeight="800" letterSpacing="0.8" fontFamily="DM Sans, sans-serif">
          {profile.shortName.toUpperCase()}
        </text>
        {/* Swept wing + dual underwing engines (4-engine silhouette) */}
        <path d="M124,54 L184,53 L200,64 L142,64 Z" fill="#94A3B8" />
        <rect x="130" y="57" width="24" height="10" rx="5" fill="#CBD5E1" stroke="#475569" strokeWidth="1" />
        <rect x="128" y="58" width="4.5" height="8" rx="2" fill="#1E293B" />
        <rect x="160" y="59" width="22" height="9" rx="4.5" fill="#CBD5E1" stroke="#475569" strokeWidth="1" />
        <rect x="158" y="60" width="4" height="7" rx="2" fill="#1E293B" />
      </svg>
    );
  }

  if (airframe === 'a380') {
    return (
      <svg viewBox="0 0 320 82" className="w-full h-[64px] select-none" role="img" aria-label={label}>
        {/* Massive A380 vertical tail */}
        <path d="M250,42 L292,4 L310,4 L296,46 Z" fill={profile.tailPrimary} stroke="#0A1424" strokeWidth="1" />
        <path d="M270,42 L298,9 L306,9 L292,45 Z" fill={profile.tailAccent} />
        <path d="M286,46 L314,43 L312,48 L285,50 Z" fill="#CBD5E1" />
        {/* Full-length double-deck fuselage */}
        <path
          d="M18,50 C18,34 32,24 62,24 L244,24 C270,24 290,34 302,46 L296,57 C284,60 264,62 242,62 L58,62 C32,62 18,58 18,50 Z"
          fill="#F1F5F9"
        />
        <path d="M24,54 L292,54 L290,58 C278,60.5 262,62 242,62 L58,62 C36,62 24,58.5 24,54 Z" fill={profile.bellyColor} />
        <rect x="40" y="52.5" width="228" height="2" rx="1" fill={profile.stripeColor} />
        <path d="M32,42 L46,38 L50,42 L36,45 Z" fill="#0F172A" />
        {/* Upper deck full row of windows */}
        {Array.from({ length: 22 }).map((_, i) => (
          <rect key={`u-${i}`} x={62 + i * 8} y="31" width="3.2" height="3.5" rx="1" fill="#1E293B" opacity="0.85" />
        ))}
        {/* Main deck full row of windows */}
        {Array.from({ length: 24 }).map((_, i) => (
          <rect key={`m-${i}`} x={50 + i * 8} y="43" width="3.2" height="3.8" rx="1" fill="#1E293B" opacity="0.85" />
        ))}
        <text x="72" y="29" fill={profile.tailPrimary} fontSize="6.8" fontWeight="800" letterSpacing="0.8" fontFamily="DM Sans, sans-serif">
          {profile.shortName.toUpperCase()}
        </text>
        {/* Wing + twin engine pods */}
        <path d="M122,55 L184,54 L200,65 L140,65 Z" fill="#94A3B8" />
        <rect x="128" y="58" width="24" height="10" rx="5" fill="#CBD5E1" stroke="#475569" strokeWidth="1" />
        <rect x="126" y="59" width="4.5" height="8" rx="2" fill="#1E293B" />
        <rect x="158" y="60" width="22" height="9" rx="4.5" fill="#CBD5E1" stroke="#475569" strokeWidth="1" />
        <rect x="156" y="61" width="4" height="7" rx="2" fill="#1E293B" />
      </svg>
    );
  }

  if (airframe === 'trijet') {
    return (
      <svg viewBox="0 0 320 82" className="w-full h-[64px] select-none" role="img" aria-label={label}>
        {/* Vertical stabilizer with iconic tail-mounted #2 engine */}
        <path d="M256,46 L294,7 L308,7 L294,46 Z" fill={profile.tailPrimary} stroke="#0A1424" strokeWidth="1" />
        <path d="M274,46 L298,13 L304,13 L290,46 Z" fill={profile.tailAccent} />
        {/* #2 Tail Engine Nacelle */}
        <rect x="262" y="28" width="38" height="11" rx="5.5" fill="#CBD5E1" stroke="#475569" strokeWidth="1" />
        <rect x="260" y="29.5" width="5" height="8" rx="2.5" fill="#0F172A" />
        <path d="M286,47 L312,44 L310,49 L285,51 Z" fill="#CBD5E1" />
        {/* Fuselage */}
        <path
          d="M20,52 C20,42 34,35 62,35 L252,35 C272,35 290,42 300,48 L294,56 C284,59 266,60 248,60 L58,60 C34,60 20,57 20,52 Z"
          fill="#F1F5F9"
        />
        <path d="M26,54 L290,55 C280,59 264,61 246,61 L58,61 C38,61 26,58 26,54 Z" fill={profile.bellyColor} />
        <rect x="44" y="52.5" width="220" height="2" rx="1" fill={profile.stripeColor} />
        <path d="M34,44 L46,40 L51,44 L39,47 Z" fill="#0F172A" />
        <text x="80" y="46" fill={profile.tailPrimary} fontSize="8.5" fontWeight="800" letterSpacing="1" fontFamily="DM Sans, sans-serif">
          {profile.shortName.toUpperCase()}
        </text>
        <path d="M130,54 L184,53 L196,63 L144,63 Z" fill="#94A3B8" />
        <rect x="136" y="57" width="30" height="11" rx="5.5" fill="#CBD5E1" stroke="#475569" strokeWidth="1" />
        <rect x="134" y="58" width="5" height="9" rx="2.5" fill="#1E293B" />
      </svg>
    );
  }

  const isWide = airframe === 'widebody';
  return (
    <svg viewBox="0 0 320 82" className="w-full h-[64px] select-none" role="img" aria-label={label}>
      {/* Tail fin (vertical stabilizer) */}
      <path
        d={isWide ? 'M254,45 L296,6 L310,6 L295,46 Z' : 'M258,46 L295,10 L307,10 L293,46 Z'}
        fill={profile.tailPrimary}
        stroke="#0A1424"
        strokeWidth="1"
      />
      <path
        d={isWide ? 'M274,45 L300,12 L306,12 L292,46 Z' : 'M276,46 L299,15 L304,15 L290,46 Z'}
        fill={profile.tailAccent}
      />
      <path d="M286,47 L312,44 L310,49 L285,51 Z" fill="#CBD5E1" />
      {/* Main fuselage upper body (longer/fuller for widebody, sleeker for narrowbody) */}
      <path
        d={
          isWide
            ? 'M18,52 C18,41 34,34 62,34 L254,34 C274,34 292,41 302,48 L296,57 C284,59 266,61 248,61 L58,61 C32,61 18,58 18,52 Z'
            : 'M26,52 C26,43 40,37 64,37 L250,37 C270,37 288,43 298,48 L292,55 C282,58 264,59 246,59 L60,59 C38,59 26,56 26,52 Z'
        }
        fill="#F1F5F9"
      />
      {/* Lower belly livery */}
      <path
        d={
          isWide
            ? 'M24,54 C38,57 54,55 76,55 L280,55 L294,56 C282,60 266,62 246,62 L58,62 C36,62 24,58.5 24,54 Z'
            : 'M32,54 C44,56.5 58,55 76,55 L278,55 L290,56 C278,59 262,60 244,60 L60,60 C42,60 32,57.5 32,54 Z'
        }
        fill={profile.bellyColor}
      />
      {/* Accent cheatline */}
      <rect x="44" y="52.5" width="218" height="2" rx="1" fill={profile.stripeColor} opacity="0.85" />
      {/* Cockpit windshield */}
      <path d={isWide ? 'M32,44 L45,39 L50,43 L37,47 Z' : 'M38,45 L50,41 L54,45 L42,48 Z'} fill="#0F172A" />
      {/* Cabin windows */}
      {Array.from({ length: isWide ? 25 : 21 }).map((_, i) => (
        <rect
          key={i}
          x={(isWide ? 56 : 62) + i * (isWide ? 7.7 : 8.2)}
          y={isWide ? '42.5' : '44'}
          width="3.4"
          height="4.1"
          rx="1.2"
          fill="#1E293B"
          opacity="0.85"
        />
      ))}
      {/* Airline wordmark on forward fuselage */}
      <text
        x="82"
        y={isWide ? '40' : '42'}
        fill={profile.tailPrimary}
        fontSize="7.5"
        fontWeight="800"
        letterSpacing="0.8"
        fontFamily="DM Sans, sans-serif"
      >
        {profile.shortName.toUpperCase()}
      </text>
      {/* Wing root + upturned winglet/sharklet */}
      <path d="M132,54 L184,53 L196,63 L146,63 Z" fill="#94A3B8" />
      <path d="M192,62 L203,50 L206,51 L197,63 Z" fill={profile.tailAccent} opacity="0.9" />
      {/* Underwing turbofan engine (larger high-bypass pod for widebody) */}
      <rect
        x="136"
        y={isWide ? '56' : '57'}
        width={isWide ? '34' : '28'}
        height={isWide ? '13' : '10'}
        rx={isWide ? '6.5' : '5'}
        fill="#CBD5E1"
        stroke="#475569"
        strokeWidth="1"
      />
      <rect x="134" y={isWide ? '57.5' : '58'} width="5" height={isWide ? '10' : '8'} rx="2.5" fill="#1E293B" />
      <ellipse cx={isWide ? '170' : '164'} cy={isWide ? '62.5' : '62'} rx="3" ry={isWide ? '4.5' : '3.5'} fill="#334155" />
    </svg>
  );
}

function esriDarkBaseUrl(z: number, x: number, y: number): string {
  return `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/${z}/${y}/${x}`;
}

function esriDarkRefUrl(z: number, x: number, y: number): string {
  return `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/${z}/${y}/${x}`;
}

function latLonToTileFloat(lat: number, lon: number, zoom: number): { x: number; y: number } {
  const n = 2 ** zoom;
  const clampedLat = Math.max(-85, Math.min(85, lat));
  const latRad = (clampedLat * Math.PI) / 180;
  return {
    x: ((lon + 180) / 360) * n,
    y: ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n,
  };
}

function CircularAviationRadar({
  aircraft,
  selectedHex,
  centerLat,
  centerLon,
  radiusNm,
  mapImage,
  onSelectPlane,
  onCycleOrTrack,
}: {
  aircraft: FlightAircraft[];
  selectedHex: string | null;
  centerLat: number;
  centerLon: number;
  radiusNm: number;
  mapImage: string | null;
  onSelectPlane: (ac: FlightAircraft) => void;
  onCycleOrTrack: () => void;
}) {
  const zoom = radiusNm <= 20 ? 9 : radiusNm <= 45 ? 8 : 7;

  // Compute 3x3 ESRI World Dark Gray Base + Reference tile mosaic centered on user coordinates
  const mapMosaic = useMemo(() => {
    const n = 2 ** zoom;
    const { x: xFloat, y: yFloat } = latLonToTileFloat(centerLat, centerLon, zoom);
    const cxTile = Math.floor(xFloat);
    const cyTile = Math.floor(yFloat);
    const fracX = xFloat - cxTile;
    const fracY = yFloat - cyTile;

    const tiles: Array<{ key: string; baseUrl: string; refUrl: string }> = [];
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const tx = (((cxTile + dx) % n) + n) % n;
        const ty = Math.max(0, Math.min(n - 1, cyTile + dy));
        tiles.push({
          key: `${zoom}-${tx}-${ty}`,
          baseUrl: esriDarkBaseUrl(zoom, tx, ty),
          refUrl: esriDarkRefUrl(zoom, tx, ty),
        });
      }
    }
    const shiftXPct = (0.5 - fracX) * (100 / 3);
    const shiftYPct = (0.5 - fracY) * (100 / 3);
    return { tiles, shiftXPct, shiftYPct };
  }, [centerLat, centerLon, zoom]);

  const cx = 150;
  const cy = 150;
  const maxR = 136;
  const cosLat = Math.max(0.2, Math.cos((centerLat * Math.PI) / 180));

  const plotted = aircraft.map((ac, idx) => {
    let px = cx;
    let py = cy;
    if (ac.lat !== null && ac.lon !== null) {
      const dLatNm = (ac.lat - centerLat) * 60;
      const dLonNm = (ac.lon - centerLon) * 60 * cosLat;
      const dist = Math.hypot(dLonNm, dLatNm);
      const scale = dist > 0 ? Math.min(0.94, dist / Math.max(5, radiusNm)) * (maxR - 12) : 0;
      const angle = Math.atan2(dLonNm, dLatNm);
      px = cx + Math.sin(angle) * scale;
      py = cy - Math.cos(angle) * scale;
    } else {
      const fallbackAngle = (idx * 1.15 + 0.45) % (Math.PI * 2);
      const fallbackR = Math.min(
        maxR - 16,
        ((ac.distanceNm ?? 8 + idx * 4) / Math.max(5, radiusNm)) * (maxR - 14)
      );
      px = cx + Math.sin(fallbackAngle) * fallbackR;
      py = cy - Math.cos(fallbackAngle) * fallbackR;
    }
    return { ...ac, px, py, isSelected: ac.hex === selectedHex };
  });

  return (
    <div className="relative h-full aspect-square max-w-full max-h-full mx-auto flex items-center justify-center">
      {/* Circular Clipped Map + Aviation Radar Overlay */}
      <div
        className="relative w-full h-full rounded-full overflow-hidden shadow-2xl"
        style={{
          backgroundColor: '#071322',
          border: '1.5px solid rgba(56, 189, 248, 0.55)',
          boxShadow: 'inset 0 0 28px rgba(56, 189, 248, 0.14)',
        }}
      >
        {/* Keyless ESRI World Dark Gray Base + Labels (or Android-relayed map on hardware) */}
        {mapImage ? (
          <img
            src={mapImage}
            alt=""
            className="absolute inset-0 w-full h-full object-cover pointer-events-none opacity-85 select-none"
            style={{ filter: 'hue-rotate(195deg) saturate(1.35) brightness(0.92)' }}
          />
        ) : (
          <div
            className="absolute -inset-[26%] grid grid-cols-3 grid-rows-3 pointer-events-none opacity-85"
            style={{
              transform: `translate(${mapMosaic.shiftXPct.toFixed(2)}%, ${mapMosaic.shiftYPct.toFixed(2)}%)`,
              filter: 'sepia(0.28) hue-rotate(180deg) saturate(1.8) brightness(0.92) contrast(1.08)',
            }}
          >
            {mapMosaic.tiles.map((t) => (
              <div key={t.key} className="relative w-full h-full overflow-hidden">
                <img
                  src={t.baseUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover select-none"
                />
                <img
                  src={t.refUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover select-none opacity-85"
                />
              </div>
            ))}
          </div>
        )}

        {/* Subtle Aviation Blue Tint + Radar SVG */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, rgba(14, 116, 144, 0.08) 0%, rgba(7, 19, 34, 0.42) 82%, rgba(4, 11, 20, 0.72) 100%)',
          }}
        />

        <svg
          viewBox="0 0 300 300"
          className="relative z-10 w-full h-full"
          role="img"
          aria-label={`Circular aviation radar showing ${plotted.length} nearby aircraft`}
        >
          {/* Crosshairs */}
          <line x1={cx} y1={10} x2={cx} y2={290} stroke="rgba(125, 211, 252, 0.2)" strokeWidth="1" />
          <line x1={10} y1={cy} x2={290} y2={cy} stroke="rgba(125, 211, 252, 0.2)" strokeWidth="1" />

          {/* Concentric range rings */}
          <circle
            cx={cx}
            cy={cy}
            r={maxR * 0.5}
            fill="none"
            stroke="rgba(125, 211, 252, 0.2)"
            strokeDasharray="3 4"
            strokeWidth="1"
          />
          <circle
            cx={cx}
            cy={cy}
            r={maxR}
            fill="none"
            stroke="rgba(56, 189, 248, 0.32)"
            strokeWidth="1"
          />

          {/* Compass cardinal markers (N / E / S / W) */}
          <text x={cx} y={20} textAnchor="middle" fill="#CBD5E1" fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">
            N
          </text>
          <text x={cx} y={288} textAnchor="middle" fill="#CBD5E1" fontSize="11" fontWeight="700" fontFamily="JetBrains Mono, monospace">
            S
          </text>
          <text x={286} y={cy + 4} textAnchor="middle" fill="#94A3B8" fontSize="10" fontWeight="600" fontFamily="JetBrains Mono, monospace">
            E
          </text>
          <text x={14} y={cy + 4} textAnchor="middle" fill="#94A3B8" fontSize="10" fontWeight="600" fontFamily="JetBrains Mono, monospace">
            W
          </text>

          {/* Center User Location Beacon (Amber + White core like reference screenshot) */}
          <circle cx={cx} cy={cy} r="10" fill="#F59E0B" opacity="0.28" />
          <circle cx={cx} cy={cy} r="5" fill="#F59E0B" />
          <circle cx={cx} cy={cy} r="2.8" fill="#FFFFFF" />

          {/* Live Airborne Aircraft Icons */}
          {plotted.map((ac) => {
            const rot = ac.headingDeg ?? 0;
            const color = ac.isSelected ? '#FFFFFF' : '#38BDF8';
            const scale = ac.isSelected ? 1.25 : 0.98;
            return (
              <g
                key={ac.hex}
                onClick={() => onSelectPlane(ac)}
                className="cursor-pointer"
              >
                {ac.isSelected && (
                  <circle cx={ac.px} cy={ac.py} r="15" fill="#38BDF8" opacity="0.24" />
                )}
                <g
                  transform={`translate(${ac.px.toFixed(1)}, ${ac.py.toFixed(1)}) rotate(${rot}) scale(${scale})`}
                >
                  <path
                    d="M0,-9.5 L1.6,-2.5 L8.5,2 L8.5,4.2 L1.6,2.1 L1.2,6.5 L4,8.2 L4,9.5 L0,8.3 L-4,9.5 L-4,8.2 L-1.2,6.5 L-1.6,2.1 L-8.5,4.2 L-8.5,2 L-1.6,-2.5 Z"
                    fill={color}
                    stroke="#04101E"
                    strokeWidth="0.9"
                    strokeLinejoin="round"
                  />
                </g>
                {ac.isSelected && (
                  <g>
                    <rect
                      x={Math.max(12, Math.min(230, ac.px - 28))}
                      y={ac.py < 42 ? ac.py + 12 : ac.py - 24}
                      width="56"
                      height="14"
                      rx="4"
                      fill="rgba(5, 11, 20, 0.88)"
                      stroke="#38BDF8"
                      strokeWidth="0.9"
                    />
                    <text
                      x={Math.max(40, Math.min(258, ac.px))}
                      y={(ac.py < 42 ? ac.py + 12 : ac.py - 24) + 10}
                      textAnchor="middle"
                      fill="#F8FAFC"
                      fontSize="8.5"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {ac.callsign}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>

        {/* Bottom-Right Circular Aviation Action Button */}
        <button
          type="button"
          onClick={onCycleOrTrack}
          aria-label="Next overhead aircraft"
          title="Next overhead aircraft"
          className="absolute bottom-3 right-3 z-20 w-10 h-10 rounded-full flex items-center justify-center cursor-pointer transition-transform active:scale-90"
          style={{
            backgroundColor: 'rgba(15, 29, 48, 0.88)',
            border: '1.5px solid rgba(56, 189, 248, 0.65)',
            color: '#38BDF8',
          }}
        >
          <Plane className="w-4 h-4 -rotate-45" />
        </button>
      </div>
    </div>
  );
}

function FullScreenAviationMap({
  aircraft,
  selectedHex,
  centerLat,
  centerLon,
  radiusNm,
  mapImage,
  onSelectPlane,
}: {
  aircraft: FlightAircraft[];
  selectedHex: string | null;
  centerLat: number;
  centerLon: number;
  radiusNm: number;
  mapImage: string | null;
  onSelectPlane: (ac: FlightAircraft) => void;
}) {
  const zoom = radiusNm <= 20 ? 9 : radiusNm <= 45 ? 8 : 7;

  const mapMosaic = useMemo(() => {
    const n = 2 ** zoom;
    const { x: xFloat, y: yFloat } = latLonToTileFloat(centerLat, centerLon, zoom);
    const cxTile = Math.floor(xFloat);
    const cyTile = Math.floor(yFloat);
    const fracX = xFloat - cxTile;
    const fracY = yFloat - cyTile;

    const tiles: Array<{ key: string; baseUrl: string; refUrl: string }> = [];
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        const tx = (((cxTile + dx) % n) + n) % n;
        const ty = Math.max(0, Math.min(n - 1, cyTile + dy));
        tiles.push({
          key: `fs-${zoom}-${tx}-${ty}`,
          baseUrl: esriDarkBaseUrl(zoom, tx, ty),
          refUrl: esriDarkRefUrl(zoom, tx, ty),
        });
      }
    }
    // Shift 5x3 grid so exact center coordinate sits slightly left-of-center (leaving breathing room for right hover card)
    const shiftXPct = (0.5 - fracX) * (100 / 5);
    const shiftYPct = (0.5 - fracY) * (100 / 3);
    return { tiles, shiftXPct, shiftYPct };
  }, [centerLat, centerLon, zoom]);

  const vbW = 720;
  const vbH = 380;
  const cx = 290;
  const cy = 195;
  const maxR = 165;
  const cosLat = Math.max(0.2, Math.cos((centerLat * Math.PI) / 180));

  const plotted = aircraft.map((ac, idx) => {
    let px = cx;
    let py = cy;
    if (ac.lat !== null && ac.lon !== null) {
      const dLatNm = (ac.lat - centerLat) * 60;
      const dLonNm = (ac.lon - centerLon) * 60 * cosLat;
      const pxPerNm = maxR / Math.max(8, radiusNm);
      px = Math.max(24, Math.min(vbW - 24, cx + dLonNm * pxPerNm));
      py = Math.max(30, Math.min(vbH - 24, cy - dLatNm * pxPerNm));
    } else {
      const fallbackAngle = (idx * 1.15 + 0.45) % (Math.PI * 2);
      const fallbackR = Math.min(maxR - 14, ((ac.distanceNm ?? 8 + idx * 4) / Math.max(5, radiusNm)) * maxR);
      px = cx + Math.sin(fallbackAngle) * fallbackR;
      py = cy - Math.cos(fallbackAngle) * fallbackR;
    }
    return { ...ac, px, py, isSelected: ac.hex === selectedHex };
  });

  return (
    <div className="absolute inset-0 bg-[#06111F] overflow-hidden">
      {mapImage ? (
        <img
          src={mapImage}
          alt=""
          className="absolute inset-0 w-full h-full object-cover pointer-events-none opacity-85 select-none"
          style={{ filter: 'hue-rotate(195deg) saturate(1.35) brightness(0.92)' }}
        />
      ) : (
        <div
          className="absolute -inset-x-[18%] -inset-y-[24%] grid grid-cols-5 grid-rows-3 pointer-events-none opacity-90"
          style={{
            transform: `translate(${mapMosaic.shiftXPct.toFixed(2)}%, ${mapMosaic.shiftYPct.toFixed(2)}%)`,
            filter: 'sepia(0.28) hue-rotate(180deg) saturate(1.85) brightness(0.94) contrast(1.08)',
          }}
        >
          {mapMosaic.tiles.map((t) => (
            <div key={t.key} className="relative w-full h-full overflow-hidden">
              <img
                src={t.baseUrl}
                alt=""
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover select-none"
              />
              <img
                src={t.refUrl}
                alt=""
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover select-none opacity-90"
              />
            </div>
          ))}
        </div>
      )}

      {/* Subtle cockpit vignette over map */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 42% 52%, rgba(14, 116, 144, 0.06) 0%, rgba(5, 12, 23, 0.34) 70%, rgba(3, 9, 18, 0.62) 100%)',
        }}
      />

      <svg
        viewBox={`0 0 ${vbW} ${vbH}`}
        preserveAspectRatio="xMidYMid slice"
        className="relative z-10 w-full h-full"
        role="img"
        aria-label={`Full-screen aviation map showing ${plotted.length} airborne aircraft`}
      >
        {/* Crosshairs & Range Rings */}
        <line x1={cx} y1={0} x2={cx} y2={vbH} stroke="rgba(125, 211, 252, 0.16)" strokeWidth="1" />
        <line x1={0} y1={cy} x2={vbW} y2={cy} stroke="rgba(125, 211, 252, 0.16)" strokeWidth="1" />
        <circle
          cx={cx}
          cy={cy}
          r={maxR * 0.5}
          fill="none"
          stroke="rgba(125, 211, 252, 0.22)"
          strokeDasharray="4 5"
          strokeWidth="1"
        />
        <circle
          cx={cx}
          cy={cy}
          r={maxR}
          fill="none"
          stroke="rgba(56, 189, 248, 0.34)"
          strokeWidth="1.2"
        />
        <text
          x={cx + 6}
          y={cy - maxR + 14}
          fill="#7DD3FC"
          fontSize="10"
          fontWeight="600"
          fontFamily="JetBrains Mono, monospace"
        >
          {radiusNm}nm
        </text>

        {/* Center User Beacon */}
        <circle cx={cx} cy={cy} r="13" fill="#F59E0B" opacity="0.24" />
        <circle cx={cx} cy={cy} r="5.5" fill="#F59E0B" />
        <circle cx={cx} cy={cy} r="2.8" fill="#FFFFFF" />

        {/* Plotted Aircraft with Interactive Tap Targets */}
        {plotted.map((ac) => {
          const rot = ac.headingDeg ?? 0;
          const color = ac.isSelected ? '#FFFFFF' : '#38BDF8';
          const scale = ac.isSelected ? 1.45 : 1.1;
          const labelX = Math.max(36, Math.min(vbW - 36, ac.px));
          const labelY = ac.py < 42 ? ac.py + 15 : ac.py - 26;
          return (
            <g
              key={ac.hex}
              onClick={() => onSelectPlane(ac)}
              className="cursor-pointer"
            >
              {ac.isSelected && (
                <>
                  <circle cx={ac.px} cy={ac.py} r="22" fill="#38BDF8" opacity="0.2" />
                  <circle
                    cx={ac.px}
                    cy={ac.py}
                    r="16"
                    fill="none"
                    stroke="#38BDF8"
                    strokeWidth="1.4"
                    strokeDasharray="3 3"
                  />
                </>
              )}
              <g transform={`translate(${ac.px.toFixed(1)}, ${ac.py.toFixed(1)}) rotate(${rot}) scale(${scale})`}>
                <path
                  d="M0,-9.5 L1.6,-2.5 L8.5,2 L8.5,4.2 L1.6,2.1 L1.2,6.5 L4,8.2 L4,9.5 L0,8.3 L-4,9.5 L-4,8.2 L-1.2,6.5 L-1.6,2.1 L-8.5,4.2 L-8.5,2 L-1.6,-2.5 Z"
                  fill={color}
                  stroke="#04101E"
                  strokeWidth="0.9"
                  strokeLinejoin="round"
                />
              </g>
              <g>
                <rect
                  x={labelX - 30}
                  y={labelY}
                  width="60"
                  height="15"
                  rx="4"
                  fill={ac.isSelected ? 'rgba(14, 165, 233, 0.92)' : 'rgba(5, 11, 20, 0.86)'}
                  stroke={ac.isSelected ? '#FFFFFF' : 'rgba(56, 189, 248, 0.45)'}
                  strokeWidth="0.9"
                />
                <text
                  x={labelX}
                  y={labelY + 10.5}
                  textAnchor="middle"
                  fill={ac.isSelected ? '#04101E' : '#F8FAFC'}
                  fontSize="9"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {ac.callsign}
                </text>
              </g>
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
}: InfoAppletsProps) {
  const { stocks, flights, rss, sports } = daemon.infoFeeds;
  const [flightMode, setFlightMode] = useState<'cockpit' | 'details' | 'expanded'>('cockpit');
  const [selectedHex, setSelectedHex] = useState<string | null>(null);
  const [useTrackedFocus, setUseTrackedFocus] = useState<boolean>(
    flights.config.defaultTab === 'track'
  );
  const [activeLiveGameId, setActiveLiveGameId] = useState<string | null>(null);
  const [liveRefreshCountdown, setLiveRefreshCountdown] = useState<number>(30);
  const sportsCarouselRef = useRef<HTMLDivElement | null>(null);
  const lastFlightCycleSeqRef = useRef<number>(daemon.flightCycleSignal.seq);
  const lastSportsExpandSeqRef = useRef<number>(daemon.sportsExpandSignal);

  useEffect(() => {
    setUseTrackedFocus(flights.config.defaultTab === 'track');
  }, [flights.config.defaultTab]);

  // Hardware rotary dial cycles overhead flights on the Flight Tracker screen
  useEffect(() => {
    if (daemon.flightCycleSignal.seq <= lastFlightCycleSeqRef.current) return;
    lastFlightCycleSeqRef.current = daemon.flightCycleSignal.seq;
    if (daemon.activeView !== 'flights') return;
    setUseTrackedFocus(false);
    if (flights.nearby.length === 0) return;
    const currentIdx = flights.nearby.findIndex((a) => a.hex === selectedHex);
    const baseIdx = currentIdx >= 0 ? currentIdx : 0;
    const nextIdx =
      (baseIdx + daemon.flightCycleSignal.delta + flights.nearby.length) % flights.nearby.length;
    setSelectedHex(flights.nearby[nextIdx].hex);
  }, [
    daemon.flightCycleSignal.seq,
    daemon.flightCycleSignal.delta,
    daemon.activeView,
    flights.nearby,
    selectedHex,
  ]);

  useEffect(() => {
    if (
      daemon.activeView === 'flights' &&
      useTrackedFocus &&
      flights.config.trackedCallsign
    ) {
      flights.lookupCallsign(flights.config.trackedCallsign);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [daemon.activeView, useTrackedFocus, flights.config.trackedCallsign]);

  // Clear full-screen live sports selection when leaving Sports or switching leagues
  useEffect(() => {
    if (daemon.activeView !== 'sports') {
      setActiveLiveGameId(null);
      setLiveRefreshCountdown(30);
    }
  }, [daemon.activeView]);

  useEffect(() => {
    setActiveLiveGameId(null);
    setLiveRefreshCountdown(30);
    daemon.setDialIndex(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sports.config.league]);

  // Keep rotary-focused Sports game card centered in the carousel
  useEffect(() => {
    if (daemon.activeView !== 'sports' || activeLiveGameId || sports.games.length === 0) return;
    const focusedIdx = daemon.dialIndex % sports.games.length;
    const el = sportsCarouselRef.current?.querySelector<HTMLElement>(
      `[data-sports-idx="${focusedIdx}"]`
    );
    el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [daemon.activeView, daemon.dialIndex, activeLiveGameId, sports.games.length]);

  // Pressing rotary dial on Sports expands the highlighted game (or returns to scoreboard if open)
  useEffect(() => {
    if (daemon.sportsExpandSignal <= lastSportsExpandSeqRef.current) return;
    lastSportsExpandSeqRef.current = daemon.sportsExpandSignal;
    if (daemon.activeView !== 'sports') return;
    if (activeLiveGameId) {
      setActiveLiveGameId(null);
      return;
    }
    if (sports.games.length === 0) return;
    const focusedIdx = daemon.dialIndex % sports.games.length;
    const target = sports.games[focusedIdx];
    if (target) {
      setActiveLiveGameId(target.id);
      setLiveRefreshCountdown(30);
      sports.refreshLive();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [daemon.sportsExpandSignal, daemon.activeView, activeLiveGameId, daemon.dialIndex, sports.games]);

  // Automatic every-30-second live score pull whenever a live game is open in full screen
  const activeLiveGame = activeLiveGameId
    ? sports.games.find((g) => g.id === activeLiveGameId) ?? null
    : null;
  const activeLiveGameIsInProgress = activeLiveGame?.state === 'in';

  useEffect(() => {
    if (daemon.activeView !== 'sports' || !activeLiveGameId || !activeLiveGameIsInProgress) {
      return;
    }
    setLiveRefreshCountdown(30);
    const ticker = window.setInterval(() => {
      setLiveRefreshCountdown((prev) => {
        if (prev <= 1) {
          sports.refreshLive();
          return 30;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(ticker);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [daemon.activeView, activeLiveGameId, activeLiveGameIsInProgress]);

  /* 1. ALPHA VANTAGE STOCK TICKER SCREEN */
  if (daemon.activeView === 'stocks') {
    if (!stocks.config.enabled) {
      return (
        <div className="w-full h-full flex flex-col items-center justify-center text-center gap-3 px-4">
          <TrendingUp className="w-10 h-10" style={{ color: activeAccent }} />
          <p className="font-display text-xl font-bold">Stock Ticker Mode is Off</p>
          <p className="text-sm max-w-sm" style={{ color: palette.mutedForeground }}>
            Enable and configure your Stock Watchlist in the MediaThang Android app.
          </p>
        </div>
      );
    }

    return (
      <div className="w-full h-full flex flex-col justify-between gap-2.5 px-0.5 overflow-hidden">
        <div className="flex items-center justify-start gap-3 shrink-0">
          <h3 className="font-display text-lg font-bold truncate flex items-center gap-2 min-w-0">
            <TrendingUp className="w-5 h-5 shrink-0" style={{ color: activeAccent }} />
            <span>Stock Ticker</span>
          </h3>
          <button
            type="button"
            onClick={stocks.refresh}
            aria-label="Refresh stock quotes"
            className="min-w-[48px] min-h-[48px] rounded-xl flex items-center justify-center cursor-pointer shrink-0"
            style={{ backgroundColor: palette.surfaceOverlay, color: palette.foreground }}
          >
            <RefreshCw className={`w-[22px] h-[22px] ${stocks.loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div
          className={`flex-1 min-h-0 overflow-y-auto grid gap-3 auto-rows-fr pr-0.5 ${
            isPortrait ? 'grid-cols-1' : 'grid-cols-2'
          }`}
        >
          {stocks.quotes.length === 0 ? (
            <div className="col-span-full flex items-center justify-center text-sm font-mono-tabular py-8">
              {stocks.loading ? 'Fetching Alpha Vantage watchlist...' : 'Tap Refresh to load quotes'}
            </div>
          ) : (
            stocks.quotes.map((q) => {
              const up = q.change >= 0;
              return (
                <div
                  key={q.symbol}
                  className="p-4 rounded-2xl flex items-center justify-between gap-3"
                  style={{
                    backgroundColor: palette.surfaceOverlay,
                    border: `1px solid ${palette.borderColor}`,
                  }}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5">
                      <span className="font-display text-xl font-bold tracking-tight">
                        {q.symbol}
                      </span>
                      <span
                        className="text-sm font-mono-tabular font-semibold flex items-center gap-1"
                        style={{ color: up ? '#4ADE80' : '#FB7185' }}
                      >
                        {up ? (
                          <TrendingUp className="w-4 h-4" />
                        ) : (
                          <TrendingDown className="w-4 h-4" />
                        )}
                        <span>
                          {up ? '+' : ''}
                          {q.changePercent.toFixed(2)}%
                        </span>
                      </span>
                    </div>
                    <div className="font-mono-tabular text-2xl font-bold mt-1">
                      ${q.price.toFixed(2)}
                    </div>
                    <div
                      className="text-xs font-mono-tabular mt-0.5"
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

  /* 2. FLIGHT TRACKER COCKPIT SCREEN (Matching Reference Screenshot + Full Overhead & Callsign Tracking) */
  if (daemon.activeView === 'flights') {
    if (!flights.config.enabled) {
      return (
        <div className="w-full h-full flex flex-col items-center justify-center text-center gap-3 px-4">
          <Plane className="w-10 h-10" style={{ color: activeAccent }} />
          <p className="font-display text-xl font-bold">Flight Tracker Mode is Off</p>
          <p className="text-sm max-w-sm" style={{ color: palette.mutedForeground }}>
            Enable and configure Flight Tracking in the MediaThang Android app.
          </p>
        </div>
      );
    }

    const nearbyList = flights.nearby;
    const activeAircraft: FlightAircraft | null =
      (useTrackedFocus && flights.tracked) ||
      nearbyList.find((a) => a.hex === selectedHex) ||
      nearbyList[0] ||
      flights.tracked ||
      null;

    const activeIdx = activeAircraft
      ? nearbyList.findIndex((a) => a.hex === activeAircraft.hex)
      : -1;

    const radarAircraftList: FlightAircraft[] =
      flights.tracked && !nearbyList.some((a) => a.hex === flights.tracked?.hex)
        ? [flights.tracked, ...nearbyList]
        : nearbyList;

    const cycleNextPlane = () => {
      setUseTrackedFocus(false);
      if (nearbyList.length === 0) {
        flights.refreshNearby();
        return;
      }
      const nextIdx = activeIdx >= 0 ? (activeIdx + 1) % nearbyList.length : 0;
      setSelectedHex(nearbyList[nextIdx].hex);
    };

    const profile = activeAircraft ? resolveAirlineProfile(activeAircraft) : null;
    const spec = activeAircraft ? resolveAircraftSpec(activeAircraft.aircraftType) : null;
    const iataCode = activeAircraft && profile ? resolveIataCallsign(activeAircraft, profile) : '';
    const speedMph =
      activeAircraft?.groundSpeedKt !== null && activeAircraft?.groundSpeedKt !== undefined
        ? Math.round(activeAircraft.groundSpeedKt * 1.15078)
        : null;
    const distMiles =
      activeAircraft?.distanceNm !== null && activeAircraft?.distanceNm !== undefined
        ? Math.round(activeAircraft.distanceNm * 1.15078)
        : null;
    const headingParts = formatCompassParts(activeAircraft?.headingDeg ?? null);

    // EXPANDED FULL-SCREEN AVIATION MAP WITH FLOATING FLIGHT DETAIL HOVER WINDOW & BACK BUTTON
    if (flightMode === 'expanded') {
      return (
        <div
          className="relative w-full h-full rounded-2xl overflow-hidden"
          style={{
            backgroundColor: '#050C17',
            border: '1px solid rgba(56, 189, 248, 0.45)',
            color: '#F8FAFC',
          }}
        >
          {/* Full-Screen Live Keyless ESRI World Dark Gray Aviation Map */}
          <FullScreenAviationMap
            aircraft={radarAircraftList}
            selectedHex={activeAircraft?.hex ?? null}
            centerLat={daemon.weather.location.latitude}
            centerLon={daemon.weather.location.longitude}
            radiusNm={flights.config.radiusNm}
            mapImage={flights.mapImage}
            onSelectPlane={(ac) => {
              setUseTrackedFocus(false);
              setSelectedHex(ac.hex);
            }}
          />

          {/* Floating Top-Left Controls: Back + Refresh on Row 1, Next Flight Pill underneath Back */}
          <div className="absolute top-3 left-3 z-20 flex flex-col items-start gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFlightMode('cockpit')}
                className="min-h-[42px] px-4 rounded-xl text-xs font-bold tracking-wider flex items-center gap-1.5 cursor-pointer shadow-lg transition-transform active:scale-95"
                style={{
                  backgroundColor: '#38BDF8',
                  color: '#04101E',
                }}
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>BACK</span>
              </button>

              <button
                type="button"
                onClick={() => flights.refreshNearby()}
                aria-label="Refresh full-screen radar map"
                className="min-w-[46px] min-h-[46px] rounded-xl flex items-center justify-center cursor-pointer shadow-lg transition-transform active:scale-95"
                style={{
                  backgroundColor: 'rgba(5, 12, 23, 0.90)',
                  border: '1px solid rgba(56, 189, 248, 0.5)',
                  color: '#38BDF8',
                }}
              >
                <RefreshCw className={`w-[18px] h-[18px] ${flights.loading ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {nearbyList.length > 1 && (
              <button
                type="button"
                onClick={cycleNextPlane}
                aria-label="Cycle to next flight"
                title="Next overhead flight"
                className="min-w-[42px] min-h-[42px] px-3 rounded-xl flex items-center justify-center gap-1 text-xs font-mono-tabular font-bold cursor-pointer shadow-lg transition-transform active:scale-95"
                style={{
                  backgroundColor: 'rgba(5, 12, 23, 0.90)',
                  border: '1px solid rgba(56, 189, 248, 0.5)',
                  color: '#7DD3FC',
                }}
              >
                <span>{activeIdx >= 0 ? `${activeIdx + 1}/${nearbyList.length}` : `${nearbyList.length}`}</span>
                <ChevronRight className="w-4 h-4 shrink-0" />
              </button>
            )}
          </div>

          {/* Floating Flight Detail Hover Window Above the Map (Shifted Left to Clear Hardware Dial) */}
          <div
            className={`absolute z-20 rounded-2xl p-3 shadow-2xl flex flex-col gap-2 ${
              isPortrait
                ? 'bottom-3 inset-x-3'
                : 'top-3 right-14 w-[242px]'
            }`}
            style={{
              backgroundColor: 'rgba(5, 12, 23, 0.91)',
              border: '1px solid rgba(56, 189, 248, 0.5)',
            }}
          >
            {activeAircraft && profile && spec ? (
              <>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono-tabular text-xl font-bold leading-none text-white">
                        {activeAircraft.callsign}
                      </span>
                      {iataCode && (
                        <span className="font-mono-tabular text-[11px] text-slate-400">
                          {iataCode}
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-semibold text-sky-300 truncate mt-1">
                      {profile.name}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {spec.model}
                      {activeAircraft.registration && activeAircraft.registration !== '—'
                        ? ` · ${activeAircraft.registration}`
                        : ''}
                    </div>
                  </div>
                  <div
                    className="px-2 py-0.5 rounded-md text-[10px] font-display font-extrabold shrink-0"
                    style={{
                      backgroundColor: profile.badgeBg,
                      color: profile.badgeText,
                      border: '1px solid rgba(255,255,255,0.14)',
                    }}
                  >
                    {profile.shortName}
                  </div>
                </div>

                {activeAircraft.originIata && activeAircraft.destinationIata && (
                  <div className="font-mono-tabular text-sm font-bold text-sky-400 tracking-wide">
                    {activeAircraft.originIata}  ›  {activeAircraft.destinationIata}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-1.5 font-mono-tabular">
                  <div className="px-2.5 py-1.5 rounded-lg bg-black/45 border border-sky-400/20">
                    <div className="text-[9px] text-slate-400">ALT FT</div>
                    <div className="text-sm font-bold text-white">
                      {activeAircraft.altitudeFt !== null
                        ? activeAircraft.altitudeFt.toLocaleString()
                        : '--'}
                    </div>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-lg bg-black/45 border border-sky-400/20">
                    <div className="text-[9px] text-slate-400">SPEED MPH</div>
                    <div className="text-sm font-bold text-white">{speedMph ?? '--'}</div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular text-slate-300 pt-0.5">
                  <span>
                    HDG {headingParts.dir} {headingParts.degText}
                  </span>
                  <span>{distMiles !== null ? `${distMiles} mi` : `${flights.config.radiusNm} nm`}</span>
                  <button
                    type="button"
                    onClick={() => setFlightMode('details')}
                    className="px-2.5 py-1 rounded-lg text-[10px] font-bold tracking-wider cursor-pointer"
                    style={{
                      backgroundColor: '#0B1A2D',
                      border: '1px solid rgba(56, 189, 248, 0.45)',
                      color: '#38BDF8',
                    }}
                  >
                    LIST ({nearbyList.length})
                  </button>
                </div>
              </>
            ) : (
              <div className="py-3 text-center text-xs text-slate-400">
                No airborne aircraft inside {flights.config.radiusNm}nm
              </div>
            )}
          </div>
        </div>
      );
    }

    // OVERHEAD AIRCRAFT LIST SUBVIEW (Callsign Search & Tracking Managed in Android Companion APK)
    if (flightMode === 'details') {
      return (
        <div
          className="w-full h-full rounded-2xl p-3 flex flex-col gap-2.5 overflow-hidden"
          style={{
            backgroundColor: '#050C17',
            border: '1px solid rgba(56, 189, 248, 0.38)',
            color: '#F8FAFC',
          }}
        >
          <div className="flex items-center justify-start gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setFlightMode('cockpit')}
              className="min-h-[44px] px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
              style={{ backgroundColor: '#38BDF8', color: '#04101E' }}
            >
              <ArrowLeft className="w-4 h-4" />
              <span>RADAR VIEW</span>
            </button>

            <button
              type="button"
              onClick={() => flights.refreshNearby()}
              aria-label="Refresh overhead flights"
              className="min-w-[46px] min-h-[46px] rounded-xl flex items-center justify-center cursor-pointer shrink-0"
              style={{
                backgroundColor: '#0B1A2D',
                border: '1px solid rgba(56, 189, 248, 0.35)',
                color: '#38BDF8',
              }}
            >
              <RefreshCw className={`w-[18px] h-[18px] ${flights.loading ? 'animate-spin' : ''}`} />
            </button>

            <div className="flex-1 min-w-0 flex items-center justify-start gap-2 pl-2">
              <span className="font-display text-sm sm:text-base font-bold tracking-wide text-white truncate">
                OVERHEAD FLIGHTS ({nearbyList.length})
              </span>
              {useTrackedFocus && flights.config.trackedCallsign && (
                <span
                  className="px-2 py-0.5 rounded-md text-[10px] font-mono-tabular font-bold shrink-0"
                  style={{
                    backgroundColor: '#0B1A2D',
                    border: '1px solid rgba(56, 189, 248, 0.45)',
                    color: '#38BDF8',
                  }}
                >
                  PHONE TRACK: {flights.config.trackedCallsign}
                </span>
              )}
            </div>
          </div>

          <div
            className={`flex-1 min-h-0 overflow-y-auto grid gap-2 pr-0.5 content-start ${
              isPortrait ? 'grid-cols-1' : 'grid-cols-2'
            }`}
          >
            {nearbyList.length === 0 ? (
              <div className="col-span-full py-10 text-center text-sm font-mono-tabular text-slate-400">
                {flights.loading
                  ? 'Scanning nearby sky via ADSB.lol...'
                  : flights.error ?? `No airborne planes inside ${flights.config.radiusNm}nm`}
              </div>
            ) : (
              nearbyList.map((ac) => {
                const p = resolveAirlineProfile(ac);
                const s = resolveAircraftSpec(ac.aircraftType);
                const isSelected = activeAircraft?.hex === ac.hex;
                const mph = ac.groundSpeedKt !== null ? Math.round(ac.groundSpeedKt * 1.15078) : null;
                const mi = ac.distanceNm !== null ? Math.round(ac.distanceNm * 1.15078) : null;
                return (
                  <button
                    key={ac.hex}
                    type="button"
                    onClick={() => {
                      setUseTrackedFocus(false);
                      setSelectedHex(ac.hex);
                      setFlightMode('cockpit');
                    }}
                    className="p-3 rounded-xl text-left flex items-center justify-between gap-2 cursor-pointer transition-transform active:scale-[0.98]"
                    style={{
                      backgroundColor: isSelected ? '#0F2540' : '#091423',
                      border: isSelected
                        ? '1.5px solid #38BDF8'
                        : '1px solid rgba(56, 189, 248, 0.2)',
                    }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono-tabular text-base font-bold text-white shrink-0">
                          {ac.callsign}
                        </span>
                        <span className="text-xs font-semibold text-sky-300 truncate">{p.shortName}</span>
                        {ac.originIata && ac.destinationIata && (
                          <span className="text-xs font-mono-tabular text-sky-400 shrink-0">
                            {ac.originIata}›{ac.destinationIata}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400 truncate mt-0.5">
                        {s.model} · {ac.altitudeFt !== null ? `${ac.altitudeFt.toLocaleString()} ft` : '--'} ·{' '}
                        {mph !== null ? `${mph} mph` : '--'}
                      </div>
                    </div>
                    <div className="text-right font-mono-tabular shrink-0">
                      <div className="text-sm font-bold text-white">{mi !== null ? `${mi} mi` : '--'}</div>
                      <div className="text-[11px] text-slate-400">
                        {formatCompassParts(ac.headingDeg).dir} {formatCompassParts(ac.headingDeg).degText}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      );
    }

    // PRIMARY FLIGHT TRACKER COCKPIT VIEW (Styled to match attached screenshot)
    return (
      <div
        className="w-full h-full rounded-2xl px-3.5 py-2.5 flex flex-col justify-between gap-2 overflow-hidden"
        style={{
          backgroundColor: '#050C17',
          border: '1px solid rgba(56, 189, 248, 0.38)',
          color: '#F8FAFC',
        }}
      >
        {/* TOP HEADER ROW: Callsign + IATA/Reg on Left | ALT FT & SPEED MPH Boxes on Right */}
        <div className="flex items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-display text-3xl sm:text-[34px] font-bold tracking-tight leading-none text-white truncate">
              {activeAircraft?.callsign ?? (flights.loading ? 'SCAN...' : 'NO TRAFFIC')}
            </span>
            {activeAircraft && (
              <div className="flex flex-col leading-tight text-xs font-mono-tabular text-slate-300 shrink-0">
                <span>{iataCode || activeAircraft.hex}</span>
                <span className="text-slate-400">
                  {activeAircraft.registration !== '—' ? activeAircraft.registration : activeAircraft.hex}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0 mr-10">
            <div
              className="px-3 py-1.5 rounded-xl flex items-baseline gap-2.5 font-mono-tabular"
              style={{
                backgroundColor: '#0B1829',
                border: '1px solid rgba(56, 189, 248, 0.25)',
              }}
            >
              <span className="text-[10px] font-semibold tracking-wider text-slate-400">ALT FT</span>
              <span className="text-2xl font-bold leading-none text-white">
                {activeAircraft?.altitudeFt !== null && activeAircraft?.altitudeFt !== undefined
                  ? activeAircraft.altitudeFt
                  : '--'}
              </span>
            </div>

            <div
              className="px-3 py-1.5 rounded-xl flex items-baseline gap-2.5 font-mono-tabular"
              style={{
                backgroundColor: '#0B1829',
                border: '1px solid rgba(56, 189, 248, 0.25)',
              }}
            >
              <span className="text-[10px] font-semibold tracking-wider text-slate-400">
                SPEED MPH
              </span>
              <span className="text-2xl font-bold leading-none text-white">
                {speedMph !== null ? speedMph : '--'}
              </span>
            </div>
          </div>
        </div>

        {/* MAIN SPLIT BODY: Airline + Specs + Aircraft Profile (Left) | Circular Live Map Radar (Right) */}
        <div
          className={`flex-1 min-h-0 grid gap-3 items-stretch ${
            isPortrait ? 'grid-cols-1' : 'grid-cols-12'
          }`}
        >
          {/* Left Column: Airline Identity, Specs, Route, Aircraft Livery, DETAILS & EXPAND */}
          <div
            className={`${
              isPortrait ? 'order-2' : 'col-span-6'
            } min-h-0 flex flex-col justify-between gap-1`}
          >
            {activeAircraft && profile && spec ? (
              <>
                <div className="flex flex-col gap-1 min-w-0">
                  {/* Airline Brand Bar */}
                  <div className="flex items-center gap-2.5">
                    <div
                      className="px-4 py-1 rounded-lg font-display text-lg font-extrabold tracking-tight truncate max-w-[170px]"
                      style={{
                        backgroundColor: profile.badgeBg,
                        color: profile.badgeText,
                        border: '1px solid rgba(255,255,255,0.12)',
                      }}
                    >
                      {profile.shortName}
                    </div>
                    {nearbyList.length > 1 && (
                      <span className="text-xs font-mono-tabular text-slate-400 shrink-0">
                        {activeIdx >= 0 ? `${activeIdx + 1}/${nearbyList.length}` : 'TRACK'}
                      </span>
                    )}
                  </div>

                  {/* Full Airline Name */}
                  <div className="font-display text-lg font-semibold leading-tight text-white truncate">
                    {profile.name}
                  </div>

                  {/* Aircraft Model + Seats */}
                  <div className="flex items-center gap-2 text-xs text-slate-300 truncate">
                    <span className="truncate">
                      {spec.model}
                      {spec.seats ? ` - ${spec.seats} seats` : ''}
                    </span>
                    {spec.seats && <Users className="w-3.5 h-3.5 text-sky-400 shrink-0" />}
                  </div>

                  {/* Heading & Distance in Miles */}
                  <div className="flex items-center gap-3 text-xs font-mono-tabular text-slate-300">
                    <span>
                      HDG {headingParts.dir} {headingParts.degText}
                    </span>
                    <span>{distMiles !== null ? `${distMiles} mi` : `${flights.config.radiusNm} nm`}</span>
                  </div>

                  {/* Live Origin > Destination Route */}
                  <div className="font-mono-tabular text-base font-bold tracking-wide text-sky-400 truncate">
                    {activeAircraft.originIata && activeAircraft.destinationIata
                      ? `${activeAircraft.originIata}  ›  ${activeAircraft.destinationIata}`
                      : `NEARBY  ·  ${daemon.weather.location.name.toUpperCase()}`}
                  </div>
                </div>

                {/* Side-Profile Aircraft Livery Illustration Matched to Actual Airframe Type */}
                <div className="my-0.5 flex items-center justify-start overflow-hidden">
                  <AircraftSideProfileSvg profile={profile} airframe={spec.airframe} />
                </div>
              </>
            ) : (
              <div className="flex-1 flex flex-col justify-center gap-1.5 text-slate-300">
                <p className="font-display text-lg font-bold">
                  {flights.loading ? 'Scanning Local Airspace...' : 'No Airborne Flights Nearby'}
                </p>
                <p className="text-xs text-slate-400">
                  {flights.error ??
                    `No active ADS-B traffic within ${flights.config.radiusNm}nm of ${daemon.weather.location.name}. Search or track a specific callsign in the MediaThang Android app.`}
                </p>
              </div>
            )}

            {/* Bottom Controls: DETAILS (Sky Blue) + EXPAND (Dark Bordered) + Cycle Flight Chevron */}
            <div className="flex items-center gap-2 shrink-0 pt-0.5">
              <button
                type="button"
                onClick={() => setFlightMode('details')}
                className="min-h-[42px] px-4 rounded-xl text-xs font-bold tracking-wider flex items-center justify-center gap-1.5 cursor-pointer transition-transform active:scale-95"
                style={{
                  backgroundColor: '#38BDF8',
                  color: '#04101E',
                }}
              >
                <Image className="w-4 h-4 shrink-0" />
                <span>DETAILS</span>
              </button>

              <button
                type="button"
                onClick={() => setFlightMode('expanded')}
                className="min-h-[42px] px-4 rounded-xl text-xs font-bold tracking-wider flex items-center justify-center gap-1.5 cursor-pointer transition-transform active:scale-95"
                style={{
                  backgroundColor: '#091729',
                  border: '1.5px solid rgba(56, 189, 248, 0.55)',
                  color: '#7DD3FC',
                }}
              >
                <Maximize2 className="w-4 h-4 shrink-0" />
                <span>EXPAND</span>
              </button>

              <button
                type="button"
                onClick={cycleNextPlane}
                aria-label="Cycle to next available flight"
                title="Next available flight"
                className="min-w-[44px] min-h-[42px] px-2.5 rounded-xl flex items-center justify-center cursor-pointer transition-transform active:scale-95"
                style={{
                  backgroundColor: '#091729',
                  border: '1.5px solid rgba(56, 189, 248, 0.55)',
                  color: '#38BDF8',
                }}
              >
                <ChevronRight className="w-5 h-5 shrink-0" />
              </button>
            </div>
          </div>

          {/* Right Column: Circular Aviation Radar Scope + Bottom-Right Refresh Button */}
          <div
            className={`${
              isPortrait ? 'order-1 h-[240px]' : 'col-span-6 h-full min-h-0'
            } relative flex items-center justify-center py-0.5`}
          >
            <CircularAviationRadar
              aircraft={radarAircraftList}
              selectedHex={activeAircraft?.hex ?? null}
              centerLat={daemon.weather.location.latitude}
              centerLon={daemon.weather.location.longitude}
              radiusNm={flights.config.radiusNm}
              mapImage={flights.mapImage}
              onSelectPlane={(ac) => {
                setUseTrackedFocus(false);
                setSelectedHex(ac.hex);
              }}
              onCycleOrTrack={cycleNextPlane}
            />

            <button
              type="button"
              onClick={() =>
                useTrackedFocus && flights.config.trackedCallsign
                  ? flights.lookupCallsign(flights.config.trackedCallsign)
                  : flights.refreshNearby()
              }
              aria-label="Refresh flight tracker"
              className="absolute bottom-0.5 right-0.5 z-20 w-12 h-12 rounded-xl flex items-center justify-center cursor-pointer shadow-lg transition-transform active:scale-95"
              style={{
                backgroundColor: '#0B1829',
                border: '1px solid rgba(56, 189, 248, 0.35)',
                color: '#38BDF8',
              }}
            >
              <RefreshCw className={`w-[20px] h-[20px] ${flights.loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* 3. LIVE SPORTS SCOREBOARD SCREEN (KEYLESS ESPN PUBLIC API; SETTINGS MANAGED IN ANDROID APK) */
  if (daemon.activeView === 'sports') {
    if (!sports.config.enabled) {
      return (
        <div className="w-full h-full flex flex-col items-center justify-center text-center gap-3 px-4">
          <Trophy className="w-10 h-10" style={{ color: activeAccent }} />
          <p className="font-display text-xl font-bold">Sports Scores Mode is Off</p>
          <p className="text-sm max-w-sm" style={{ color: palette.mutedForeground }}>
            Enable Sports Scores and choose your default league in the MediaThang Android app.
          </p>
        </div>
      );
    }

    const getLiveTeamColor = (
      game: { state: string; away: { score: string }; home: { score: string } },
      side: 'away' | 'home'
    ): string | undefined => {
      if (game.state !== 'in') return undefined;
      const awayScore = Number(game.away.score);
      const homeScore = Number(game.home.score);
      if (!Number.isFinite(awayScore) || !Number.isFinite(homeScore) || awayScore === homeScore) {
        return undefined;
      }
      const isWinning = side === 'away' ? awayScore > homeScore : homeScore > awayScore;
      return isWinning ? '#4ADE80' : '#F87171';
    };

    // FULL-SCREEN LIVE GAME CENTER (Auto-pulls fresh game info & score every 30 seconds)
    if (activeLiveGame) {
      const isStillLive = activeLiveGame.state === 'in';
      const awayAccent = activeLiveGame.away.color || activeAccent;
      const homeAccent = activeLiveGame.home.color || activeAccent;

      return (
        <div className="w-full h-full flex flex-col justify-between gap-2.5 px-0.5 overflow-hidden">
          {/* Top Live HUD Bar */}
          <div className="flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveLiveGameId(null)}
              className="min-h-[44px] px-4 rounded-xl text-xs font-display font-bold tracking-wider flex items-center gap-1.5 cursor-pointer transition-transform active:scale-95 shrink-0"
              style={{
                backgroundColor: activeAccent,
                color: '#FFFFFF',
              }}
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>SCORES</span>
            </button>

            <div
              className="flex-1 min-w-0 min-h-[44px] px-3 rounded-xl flex items-center justify-center gap-2 font-mono-tabular"
              style={{
                backgroundColor: palette.surfaceOverlay,
                border: `1px solid ${isStillLive ? 'rgba(74, 222, 128, 0.5)' : palette.borderColor}`,
              }}
            >
              {isStillLive && (
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
              )}
              <span
                className="text-sm font-bold truncate"
                style={{ color: isStillLive ? '#4ADE80' : palette.foreground }}
              >
                {activeLiveGame.statusText}
              </span>
              {activeLiveGame.broadcast && (
                <span
                  className="text-xs font-semibold shrink-0 hidden sm:inline"
                  style={{ color: palette.mutedForeground }}
                >
                  · {activeLiveGame.broadcast}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setLiveRefreshCountdown(30);
                sports.refreshLive();
              }}
              aria-label="Pull live game update now"
              className="mr-3.5 min-h-[48px] px-3.5 rounded-xl flex items-center gap-1.5 cursor-pointer transition-transform active:scale-95 shrink-0 font-mono-tabular text-[13px] font-bold"
              style={{
                backgroundColor: palette.surfaceOverlay,
                color: palette.foreground,
                border: `1px solid ${palette.borderColor}`,
              }}
            >
              <RefreshCw className={`w-[18px] h-[18px] ${sports.loading ? 'animate-spin' : ''}`} />
              <span>{isStillLive ? `${liveRefreshCountdown}s` : 'SYNC'}</span>
            </button>
          </div>

          {/* Center Hero Matchup Scoreboard */}
          <div
            className={`grid gap-2.5 shrink-0 ${
              isPortrait ? 'grid-cols-1' : 'grid-cols-2'
            }`}
          >
            {[
              { team: activeLiveGame.away, side: 'AWAY' as const, sideKey: 'away' as const, accent: awayAccent },
              { team: activeLiveGame.home, side: 'HOME' as const, sideKey: 'home' as const, accent: homeAccent },
            ].map(({ team, side, sideKey, accent }) => {
              const hasPossession =
                Boolean(activeLiveGame.possessionTeamAbbr) &&
                activeLiveGame.possessionTeamAbbr === team.abbr;
              const liveColor = getLiveTeamColor(activeLiveGame, sideKey);
              return (
                <div
                  key={`${activeLiveGame.id}-${side}`}
                  className="relative rounded-2xl p-3.5 pl-4 flex items-center justify-between gap-3 overflow-hidden"
                  style={{
                    backgroundColor: palette.surfaceOverlay,
                    border: `1px solid ${palette.borderColor}`,
                    color: liveColor ?? palette.foreground,
                  }}
                >
                  {/* Authentic Team Color Edge Accent */}
                  <div
                    className="absolute left-0 top-0 bottom-0 w-2"
                    style={{ backgroundColor: liveColor ?? accent }}
                  />
                  <div className="min-w-0 flex-1 pl-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tabular text-2xl sm:text-3xl font-black tracking-tight leading-none">
                        {team.abbr}
                      </span>
                      {hasPossession && (
                        <span
                          className="w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0"
                          title="Possession"
                        />
                      )}
                      <span
                        className="text-[11px] font-mono-tabular uppercase tracking-wider shrink-0"
                        style={{ color: liveColor ?? palette.mutedForeground }}
                      >
                        {side}
                      </span>
                    </div>
                    <div className="font-display text-sm sm:text-base font-semibold truncate mt-1">
                      {team.name}
                    </div>
                    {team.record && (
                      <div
                        className="text-xs font-mono-tabular mt-0.5"
                        style={{ color: liveColor ?? palette.mutedForeground }}
                      >
                        {team.record}
                      </div>
                    )}
                  </div>
                  <div className="font-mono-tabular text-5xl sm:text-6xl font-black tracking-tight leading-none shrink-0">
                    {activeLiveGame.state === 'pre' ? '—' : team.score}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Expanded Game Activity Feed / Play-by-Play (fills space below hero scoreboard) */}
          <div
            className="flex-1 min-h-0 rounded-2xl px-4 py-3.5 flex flex-col justify-between gap-2.5 overflow-hidden"
            style={{
              backgroundColor: palette.surfaceOverlay,
              border: `1px solid ${palette.borderColor}`,
            }}
          >
            <div className="flex items-center justify-between gap-2 shrink-0">
              <span
                className="text-xs font-mono-tabular font-bold uppercase tracking-wider"
                style={{ color: palette.mutedForeground }}
              >
                Game Activity Feed
              </span>
              {activeLiveGame.situationText && (
                <span className="text-sm font-mono-tabular font-bold text-emerald-400 truncate">
                  {activeLiveGame.situationText}
                </span>
              )}
            </div>

            <div className="flex-1 min-h-0 flex flex-col justify-center gap-2.5 overflow-y-auto pr-0.5">
              {activeLiveGame.lastPlay ? (
                <p className="text-base sm:text-lg font-medium leading-snug line-clamp-4">
                  {activeLiveGame.lastPlay}
                </p>
              ) : (
                <p
                  className="text-base font-medium leading-snug"
                  style={{ color: palette.mutedForeground }}
                >
                  {activeLiveGame.state === 'pre'
                    ? `Upcoming matchup · ${activeLiveGame.statusText}`
                    : activeLiveGame.state === 'post'
                      ? `Final · ${activeLiveGame.away.abbr} ${activeLiveGame.away.score} - ${activeLiveGame.home.abbr} ${activeLiveGame.home.score}`
                      : 'Waiting for next play-by-play update...'}
                </p>
              )}

              {(activeLiveGame.away.leader || activeLiveGame.home.leader) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm font-mono-tabular pt-1">
                  {activeLiveGame.away.leader && (
                    <div className="truncate">
                      <span
                        className="font-bold mr-1.5"
                        style={{ color: getLiveTeamColor(activeLiveGame, 'away') }}
                      >
                        {activeLiveGame.away.abbr}:
                      </span>
                      <span style={{ color: palette.mutedForeground }}>
                        {activeLiveGame.away.leader}
                      </span>
                    </div>
                  )}
                  {activeLiveGame.home.leader && (
                    <div className="truncate">
                      <span
                        className="font-bold mr-1.5"
                        style={{ color: getLiveTeamColor(activeLiveGame, 'home') }}
                      >
                        {activeLiveGame.home.abbr}:
                      </span>
                      <span style={{ color: palette.mutedForeground }}>
                        {activeLiveGame.home.leader}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div
              className="flex items-center justify-between gap-2 text-xs font-mono-tabular pt-2 border-t shrink-0"
              style={{
                borderColor: palette.borderColor,
                color: palette.mutedForeground,
              }}
            >
              <span className="truncate">
                {activeLiveGame.venue || `${sports.leagueName} Game Center`}
              </span>
              {isStillLive && (
                <span className="shrink-0 text-emerald-400 font-semibold">
                  Auto-updating every 30s
                </span>
              )}
            </div>
          </div>
        </div>
      );
    }

    const favUpper = sports.config.favoriteTeam.trim().toUpperCase();
    const focusedSportsIdx =
      sports.games.length > 0 ? daemon.dialIndex % sports.games.length : 0;

    return (
      <div className="w-full h-full flex flex-col justify-between gap-2.5 px-0.5 overflow-hidden">
        {/* League Tabs aligned with right edge of top Queue button (leaving Apps/dial zone clear) */}
        <div
          className="flex items-center shrink-0 w-full"
          style={
            isPortrait
              ? undefined
              : { paddingRight: 'calc((100% - 92px) / 5 + 6px)' }
          }
        >
          <div className="flex-1 min-w-0 grid grid-cols-7 gap-1.5">
            {SPORTS_LEAGUE_OPTIONS.map((lg) => {
              const selected = sports.config.league === lg.id;
              return (
                <button
                  key={lg.id}
                  type="button"
                  onClick={() => sports.selectLeague(lg.id)}
                  className="w-full min-h-[48px] px-0.5 rounded-xl text-base sm:text-[17px] font-display font-extrabold tracking-tight cursor-pointer whitespace-nowrap transition-transform active:scale-95"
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
        </div>

        {/* Horizontal Snap-Scrolling Sports Scoreboard Carousel (Rotary Dial Driven) */}
        <div
          ref={sportsCarouselRef}
          className="flex-1 min-h-0 overflow-x-auto overflow-y-hidden flex items-stretch gap-3 pb-1 snap-x snap-mandatory"
        >
          {sports.games.length === 0 ? (
            <div
              className="w-full rounded-2xl p-6 flex flex-col items-center justify-center text-center gap-2.5"
              style={{
                backgroundColor: palette.surfaceOverlay,
                border: `1px solid ${palette.borderColor}`,
              }}
            >
              <Trophy className="w-9 h-9 opacity-75" />
              <p className="text-base font-mono-tabular">
                {sports.loading
                  ? `Loading ${sports.leagueName} scoreboard...`
                  : sports.error ?? `No ${sports.leagueName} games scheduled today`}
              </p>
            </div>
          ) : (
            sports.games.map((g, gameIdx) => {
              const isLive = g.state === 'in';
              const isFocused = gameIdx === focusedSportsIdx;
              const isFav =
                Boolean(favUpper) &&
                (g.home.abbr === favUpper ||
                  g.away.abbr === favUpper ||
                  g.home.name.toUpperCase().includes(favUpper) ||
                  g.away.name.toUpperCase().includes(favUpper));

              return (
                <button
                  key={g.id}
                  data-sports-idx={gameIdx}
                  type="button"
                  onClick={() => {
                    daemon.setDialIndex(gameIdx);
                    setActiveLiveGameId(g.id);
                    setLiveRefreshCountdown(30);
                    sports.refreshLive();
                  }}
                  aria-label={`Open game view for ${g.away.name} at ${g.home.name}`}
                  className="w-[338px] sm:w-[356px] h-full shrink-0 snap-start p-4 rounded-2xl flex flex-col justify-between gap-3 text-left cursor-pointer transition-transform active:scale-[0.98]"
                  style={{
                    backgroundColor: palette.surfaceOverlay,
                    border: isFocused
                      ? `2.5px solid ${activeAccent}`
                      : isFav
                        ? `2px solid ${activeAccent}`
                        : isLive
                          ? '1.5px solid rgba(74, 222, 128, 0.55)'
                          : `1px solid ${palette.borderColor}`,
                    color: palette.foreground,
                  }}
                >
                  <div className="flex items-center justify-between gap-2 text-sm font-mono-tabular w-full shrink-0">
                    <span
                      className="flex items-center gap-1.5 font-bold truncate"
                      style={{ color: isLive ? '#4ADE80' : palette.mutedForeground }}
                    >
                      {isLive && (
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                      )}
                      <span className="truncate">{g.statusText}</span>
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {g.broadcast && <span className="opacity-85 font-semibold">{g.broadcast}</span>}
                      <Maximize2
                        className="w-4 h-4 shrink-0"
                        style={{ color: isLive ? '#4ADE80' : palette.mutedForeground }}
                      />
                    </div>
                  </div>

                  <div className="flex-1 flex flex-col justify-center gap-4 w-full">
                    {(
                      [
                        { team: g.away, sideKey: 'away' as const },
                        { team: g.home, sideKey: 'home' as const },
                      ]
                    ).map(({ team, sideKey }, idx) => {
                      const liveColor = getLiveTeamColor(g, sideKey);
                      return (
                        <div
                          key={`${g.id}-${idx}`}
                          className="flex items-center justify-between gap-3"
                          style={{ color: liveColor }}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="font-mono-tabular text-2xl font-black w-16 shrink-0 text-left tracking-tight">
                              {team.abbr}
                            </span>
                            <div className="min-w-0 flex-1 text-left">
                              <div className="font-display text-base font-bold truncate">
                                {team.name}
                              </div>
                              {g.state !== 'pre' && team.record && (
                                <div
                                  className="text-xs font-mono-tabular truncate"
                                  style={{ color: liveColor ?? palette.mutedForeground }}
                                >
                                  {team.record}
                                </div>
                              )}
                            </div>
                          </div>
                          <span
                            className={`font-mono-tabular font-black tracking-tight shrink-0 ${
                              g.state === 'pre' ? 'text-2xl' : 'text-4xl'
                            } ${g.state === 'post' && !team.winner ? 'opacity-55' : ''}`}
                          >
                            {g.state === 'pre' ? team.record || '—' : team.score}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <div
                    className="flex items-center justify-between gap-2 text-xs font-mono-tabular pt-2 border-t w-full shrink-0"
                    style={{
                      borderColor: palette.borderColor,
                      color: palette.mutedForeground,
                    }}
                  >
                    <span className="truncate">
                      {g.venue || sports.leagueName}
                    </span>
                    {isLive ? (
                      <span className="text-emerald-400 font-bold shrink-0">TAP / PRESS DIAL</span>
                    ) : isFocused ? (
                      <span className="font-bold shrink-0" style={{ color: activeAccent }}>
                        PRESS DIAL
                      </span>
                    ) : null}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    );
  }

  /* 4. RSS & HYPERLOCAL NEWS HEADLINE SCREEN (Top-Bar Transport + Expanded Full-Height Summary Card) */
  if (!rss.config.enabled) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center text-center gap-3 px-4">
        <Newspaper className="w-10 h-10" style={{ color: activeAccent }} />
        <p className="font-display text-xl font-bold">News Feed Mode is Off</p>
        <p className="text-sm max-w-sm" style={{ color: palette.mutedForeground }}>
          Enable News Headlines and select feeds in the MediaThang Android app.
        </p>
      </div>
    );
  }

  const currentItem = rss.headlines[rss.currentIndex] ?? null;

  return (
    <div className="w-full h-full flex flex-col gap-2.5 px-0.5 overflow-hidden">
      <div className="flex items-center justify-start gap-3 shrink-0">
        <h3 className="font-display text-lg font-bold truncate flex items-center gap-2 min-w-0 max-w-[230px]">
          {rss.config.localMode ? (
            <MapPin className="w-5 h-5 shrink-0" style={{ color: activeAccent }} />
          ) : (
            <Newspaper className="w-5 h-5 shrink-0" style={{ color: activeAccent }} />
          )}
          <span className="truncate">{rss.sourceName}</span>
        </h3>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={rss.refresh}
            aria-label="Refresh news feed"
            className="min-w-[53px] min-h-[53px] rounded-xl flex items-center justify-center cursor-pointer transition-transform active:scale-95"
            style={{ backgroundColor: palette.surfaceOverlay, color: palette.foreground }}
          >
            <RefreshCw className={`w-[22px] h-[22px] ${rss.loading ? 'animate-spin' : ''}`} />
          </button>

          {/* Larger Back / Pause / Forward controls immediately to the left of Local */}
          <button
            type="button"
            onClick={() => rss.stepHeadline(-1)}
            aria-label="Previous headline"
            className="min-w-[54px] min-h-[48px] rounded-xl flex items-center justify-center cursor-pointer transition-transform active:scale-95"
            style={{ backgroundColor: palette.surfaceOverlay, color: palette.foreground }}
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <button
            type="button"
            onClick={rss.togglePaused}
            aria-label={rss.paused ? 'Resume headline scroll' : 'Pause headline scroll'}
            className="min-w-[54px] min-h-[48px] rounded-xl flex items-center justify-center cursor-pointer transition-transform active:scale-95"
            style={{
              backgroundColor: palette.foreground,
              color: palette.isLightBackdrop ? '#F8FAFC' : '#0B0F17',
            }}
          >
            {rss.paused ? (
              <Play className="w-5 h-5 fill-current" />
            ) : (
              <Pause className="w-5 h-5 fill-current" />
            )}
          </button>
          <button
            type="button"
            onClick={() => rss.stepHeadline(1)}
            aria-label="Next headline"
            className="min-w-[54px] min-h-[48px] rounded-xl flex items-center justify-center cursor-pointer transition-transform active:scale-95"
            style={{ backgroundColor: palette.surfaceOverlay, color: palette.foreground }}
          >
            <ChevronRight className="w-6 h-6" />
          </button>

          <button
            type="button"
            onClick={rss.toggleLocalMode}
            title="Toggle between Hyperlocal City News (Google News Geo) and RSS Feed"
            className="min-h-[48px] px-4 rounded-xl text-sm font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: rss.config.localMode ? activeAccent : palette.surfaceOverlay,
              color: rss.config.localMode ? '#FFFFFF' : palette.foreground,
            }}
          >
            <MapPin className="w-4 h-4 shrink-0" />
            <span>{rss.config.localMode ? daemon.weather.location.name : 'Local'}</span>
          </button>
        </div>
      </div>

      {/* Expanded Full-Height Glare-Safe Headline + Clean Story Summary Card */}
      <div
        className="flex-1 min-h-0 rounded-2xl p-6 flex flex-col justify-between gap-3 overflow-hidden"
        style={{
          backgroundColor: palette.surfaceOverlay,
          border: `1px solid ${palette.borderColor}`,
        }}
      >
        {currentItem ? (
          <>
            <div
              className="text-sm font-mono-tabular flex items-center justify-between gap-2 shrink-0"
              style={{ color: palette.mutedForeground }}
            >
              <span className="truncate font-semibold" style={{ color: activeAccent }}>
                {currentItem.source}
              </span>
              <span className="shrink-0">
                {rss.currentIndex + 1}/{rss.headlines.length} ·{' '}
                {formatRelativePubDate(currentItem.publishedAt)}
              </span>
            </div>
            <div className="flex-1 min-h-0 flex flex-col justify-center gap-3 overflow-hidden">
              <h2
                className={`font-display font-bold leading-snug ${
                  currentItem.summary
                    ? 'text-2xl sm:text-[28px] line-clamp-3'
                    : 'text-3xl sm:text-[34px] line-clamp-5'
                }`}
              >
                {currentItem.title}
              </h2>
              {currentItem.summary && (
                <p
                  className="text-[17px] leading-relaxed line-clamp-5"
                  style={{ color: palette.mutedForeground }}
                >
                  {currentItem.summary}
                </p>
              )}
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-center text-sm font-mono-tabular">
            {rss.loading
              ? `Loading ${rss.sourceName}...`
              : rss.error ?? 'Tap Refresh to load latest headlines'}
          </div>
        )}
      </div>
    </div>
  );
}
