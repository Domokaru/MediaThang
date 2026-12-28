export type ProviderId =
  | 'youtube_music'
  | 'youtube'
  | 'spotify'
  | 'pandora'
  | 'amazon_music'
  | 'tidal'
  | 'audible'
  | 'soundcloud';

export type YouTubeStage = 'stage_a' | 'stage_b';

export type DaemonConnectionState =
  | 'connected'
  | 'loading'
  | 'empty'
  | 'disconnected'
  | 'provider_unavailable';

export type KioskView =
  | 'now_playing'
  | 'browse'
  | 'search'
  | 'queue'
  | 'apps'
  | 'vinyl'
  | 'clock'
  | 'weather'
  | 'pomodoro'
  | 'home_assistant'
  | 'stocks'
  | 'flights'
  | 'rss'
  | 'sports'
  | 'settings';

export type PresetSlot = 1 | 2 | 3 | 4;

export type PresetBindings = Record<PresetSlot, KioskView>;

export interface PresetActionOption {
  view: KioskView;
  label: string;
  shortLabel: string;
}

export type IdleTimeoutSeconds = 30 | 60 | 300;
export type NightDimMode = 'auto' | 'day' | 'night';
export type PodcastSkipMode = 'auto' | 'always' | 'off';

export interface DisplaySettings {
  brightnessPercent: number;
  nightDimMode: NightDimMode;
  idleScreensaverEnabled: boolean;
  idleTimeoutSec: IdleTimeoutSeconds;
  podcastSkipMode: PodcastSkipMode;
}

export interface StocksConfig {
  enabled: boolean;
  symbols: string[];
  refreshMinutes: 15 | 30 | 60;
  marketHoursOnly: boolean;
}

export interface StockQuoteItem {
  symbol: string;
  price: number;
  change: number;
  changePercent: number;
  high: number;
  low: number;
  latestTradingDay: string;
  sparkline: number[];
  source: 'alpha_vantage' | 'demo';
}

export type FlightViewTab = 'nearby' | 'track';

export interface FlightsConfig {
  enabled: boolean;
  defaultTab: FlightViewTab;
  trackedCallsign: string;
  radiusNm: number;
}

export interface FlightAircraft {
  hex: string;
  callsign: string;
  registration: string;
  aircraftType: string;
  altitudeFt: number | null;
  groundSpeedKt: number | null;
  headingDeg: number | null;
  distanceNm: number | null;
  lat: number | null;
  lon: number | null;
  onGround: boolean;
}

export type RssPresetId = 'npr' | 'bbc' | 'hn' | 'espn' | 'verge' | 'ars' | 'nasa' | 'custom';

export interface RssConfig {
  enabled: boolean;
  presetId: RssPresetId;
  localMode: boolean;
  customFeedUrl: string;
  autoAdvanceSec: 0 | 6 | 10 | 15;
  readAloudEnabled: boolean;
}

export interface RssHeadline {
  id: string;
  title: string;
  summary: string;
  source: string;
  publishedAt: string;
  link: string;
}

export type SportsLeagueId = 'nfl' | 'nba' | 'mlb' | 'nhl' | 'mls' | 'epl' | 'ncaaf';

export interface SportsConfig {
  enabled: boolean;
  league: SportsLeagueId;
  favoriteTeam: string;
  refreshSec: 45 | 60 | 120;
}

export interface SportsGameTeam {
  abbr: string;
  name: string;
  score: string;
  winner: boolean;
  record: string;
}

export interface SportsGameItem {
  id: string;
  league: SportsLeagueId;
  state: 'pre' | 'in' | 'post';
  statusText: string;
  startTimeIso: string;
  home: SportsGameTeam;
  away: SportsGameTeam;
  broadcast: string;
}

export type TransportMode = 'auto' | 'device_ws' | 'simulator_http';

export interface DeviceTransportStatus {
  mode: TransportMode;
  activeLink: 'device_ws' | 'simulator_http';
  wsConnected: boolean;
  wsEndpoint: string;
}

export interface HomeAssistantAction {
  id: string;
  label: string;
  subtitle: string;
  icon: 'garage' | 'lights' | 'lock' | 'home';
  webhookId: string;
  active: boolean;
  activeLabel: string;
  inactiveLabel: string;
}

export interface HomeAssistantConfig {
  baseUrl: string;
  actions: HomeAssistantAction[];
}

export type PomodoroBlockType = 'focus' | 'short_break' | 'long_break';

export interface PomodoroBlock {
  index: number;
  type: PomodoroBlockType;
  label: string;
  focusNumber?: number;
  durationSec: number;
}

export interface PomodoroConfig {
  focusBlocks: number;
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  audioNotify: boolean;
}

export type SearchInputMode = 'companion' | 'dial' | 'keyboard';

export type DisplayOrientation = 'landscape' | 'portrait';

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
  artist: string;
  album: string;
  durationMs: number;
  artworkUrl: string;
  dominantColor: string;
  secondaryColor: string;
  provider: ProviderId;
  externalUri: string;
  liked?: boolean;
  isLongForm?: boolean;
}

export interface NormalizedPlaylist {
  id: string;
  title: string;
  subtitle: string;
  trackIds: string[];
  artworkUrl: string;
  dominantColor: string;
  provider: ProviderId;
  presetSlot?: 1 | 2 | 3 | 4;
}

export type ThemeBackdropMode = 'album_art' | 'theme_palette';

export interface ThemeTokens {
  themeId?: string;
  themeName?: string;
  backdropMode?: ThemeBackdropMode;
  backdropPrimary?: string;
  backdropSecondary?: string;
  specialEffect?: 'slime';
  bg: string;
  accentSpotify: string;
  accentYtm: string;
  radiusPx: number;
  artRadiusPx: number;
  scrimOpacity: number;
  transitionMs: number;
  titleScale: number;
}

export type ThemeCategory =
  | 'Movies & TV'
  | 'Holidays'
  | 'Sports'
  | 'Parks & Travel';

export interface ThemePreset {
  id: string;
  name: string;
  category?: ThemeCategory;
  inspiration: string;
  description: string;
  tokens: ThemeTokens;
}

export type WeatherTempUnit = 'fahrenheit' | 'celsius';

export interface WeatherLocation {
  name: string;
  region?: string;
  latitude: number;
  longitude: number;
}

export interface WeatherHourPoint {
  label: string;
  temp: number;
  precipProb: number;
  wmoCode?: number;
  precipLabel?: string;
}

export interface WeatherSnapshot {
  locationName: string;
  currentTemp: number;
  conditionLabel: string;
  wmoCode: number;
  windSpeed: number;
  windUnit: 'mph' | 'km/h';
  windCompass: string;
  precipProbNow: number;
  hourly: WeatherHourPoint[];
  sunriseIso?: string;
  sunsetIso?: string;
  isDaylight?: boolean;
  fetchedAtIso: string;
  unit: WeatherTempUnit;
}

export interface DaemonEventEntry {
  id: string;
  timestamp: string;
  source: 'ws:5000' | 'hardware' | 'android:rfcomm' | 'provider';
  message: string;
}

export interface AccessiblePalette {
  isLightBackdrop: boolean;
  foreground: string;
  mutedForeground: string;
  surfaceOverlay: string;
  borderColor: string;
  contrastRatio: number;
  wcagGrade: 'AAA' | 'AA';
}
