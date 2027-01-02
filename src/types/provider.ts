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
export type NowPlayingStyle = 'cover' | 'vinyl';

export interface DisplaySettings {
  brightnessPercent: number;
  nightDimMode: NightDimMode;
  idleScreensaverEnabled: boolean;
  idleTimeoutSec: IdleTimeoutSeconds;
  podcastSkipMode: PodcastSkipMode;
  nowPlayingStyle: NowPlayingStyle;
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
  callsignIata?: string;
  airlineName?: string;
  originIata?: string;
  destinationIata?: string;
  originCity?: string;
  destinationCity?: string;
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

export type RssPresetId =
  | 'npr'
  | 'npr_national'
  | 'npr_world'
  | 'reuters'
  | 'ap'
  | 'nyt_world'
  | 'nyt_us'
  | 'nyt_business'
  | 'wsj_business'
  | 'wapo_world'
  | 'wapo_national'
  | 'bbc'
  | 'hn'
  | 'espn'
  | 'verge'
  | 'ars'
  | 'custom';

export interface RssConfig {
  enabled: boolean;
  presetId: RssPresetId;
  localMode: boolean;
  customFeedUrl: string;
  autoAdvanceSec: 10 | 15 | 30;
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
  color?: string;
  linescores?: string[];
  leader?: string;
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
  venue?: string;
  clock?: string;
  period?: number;
  lastPlay?: string;
  situationText?: string;
  possessionTeamAbbr?: string;
}

export type TransportMode = 'auto' | 'device_ws' | 'simulator_http';

export interface DeviceTransportStatus {
  mode: TransportMode;
  activeLink: 'device_ws' | 'simulator_http';
  wsConnected: boolean;
  phoneConnected: boolean;
  peerDevice?: string;
  wsEndpoint: string;
}

export interface LiveMediaEventPayload {
  event: 'media.now_playing';
  provider?: string;
  packageName?: string;
  appLabel?: string;
  title?: string;
  artist?: string;
  album?: string;
  durationMs?: number;
  positionMs?: number;
  isPlaying?: boolean;
  volumePercent?: number;
  artJpegBase64?: string;
}

export interface BridgeStatusEventPayload {
  event: 'bridge.status';
  phoneConnected: boolean;
  devicePath?: string;
  uuid?: string;
}

export interface StocksKeyUpdatedEventPayload {
  event: 'feeds.stocks_key_updated';
}

export interface LocationUpdateEventPayload {
  event: 'location.update';
  latitude: number;
  longitude: number;
  name?: string;
  region?: string;
  manual?: boolean;
  source?: string;
}

export interface CompanionConfigSyncEventPayload {
  event: 'config.sync';
  stocks?: Partial<StocksConfig>;
  flights?: Partial<FlightsConfig>;
  rss?: Partial<RssConfig>;
  sports?: Partial<SportsConfig>;
}

export type DeviceBridgeEvent =
  | LiveMediaEventPayload
  | BridgeStatusEventPayload
  | StocksKeyUpdatedEventPayload
  | LocationUpdateEventPayload
  | CompanionConfigSyncEventPayload;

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

export interface WeatherRadarTile {
  x: number;
  y: number;
  baseUrl: string;
  labelUrl?: string;
  radarUrl: string;
}

export interface WeatherRadarFrame {
  timestampIso: string;
  tiles: WeatherRadarTile[];
}

export interface WeatherRadarSnapshot {
  imageBase64?: string;
  tiles?: WeatherRadarTile[];
  frames?: WeatherRadarFrame[];
  cols?: number;
  rows?: number;
  pinXPercent?: number;
  pinYPercent?: number;
  zoom: number;
  timestampIso: string;
  source: string;
  locationName?: string;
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
