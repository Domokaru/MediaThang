import { useCallback, useEffect, useRef, useState } from 'react';
import { deviceTransport } from '../services/deviceTransport';
import type {
  FlightAircraft,
  FlightsConfig,
  KioskView,
  RssConfig,
  RssHeadline,
  RssPresetId,
  SportsConfig,
  SportsGameItem,
  SportsLeagueId,
  StockQuoteItem,
  StocksConfig,
  WeatherLocation,
} from '../types/provider';

const KEYS = {
  stocks: 'nocturne_yt_stocks_cfg',
  flights: 'nocturne_yt_flights_cfg',
  rss: 'nocturne_yt_rss_cfg',
  sports: 'mediathang_sports_cfg',
};

export const RSS_PRESET_OPTIONS: Array<{ id: Exclude<RssPresetId, 'custom'>; label: string }> = [
  { id: 'npr', label: 'NPR Top' },
  { id: 'npr_national', label: 'NPR National' },
  { id: 'npr_world', label: 'NPR World' },
  { id: 'reuters', label: 'Reuters' },
  { id: 'ap', label: 'Associated Press' },
  { id: 'nyt_world', label: 'NYT World' },
  { id: 'nyt_us', label: 'NYT U.S.' },
  { id: 'nyt_business', label: 'NYT Business' },
  { id: 'wsj_business', label: 'WSJ Business' },
  { id: 'wapo_world', label: 'WashPost World' },
  { id: 'wapo_national', label: 'WashPost National' },
  { id: 'bbc', label: 'BBC World' },
  { id: 'hn', label: 'Hacker News' },
  { id: 'espn', label: 'ESPN Top' },
  { id: 'verge', label: 'The Verge' },
  { id: 'ars', label: 'Ars Technica' },
];

const VALID_RSS_PRESETS = new Set<string>([...RSS_PRESET_OPTIONS.map((o) => o.id), 'custom']);

export function stripBracketedNotation(input: string): string {
  let text = input;
  for (let pass = 0; pass < 4; pass += 1) {
    const next = text
      .replace(/<[^<>]*>/g, ' ')
      .replace(/\{[^{}]*\}/g, ' ')
      .replace(/\[[^[\]]*\]/g, ' ')
      .replace(/\([^()]*\)/g, ' ');
    if (next === text) break;
    text = next;
  }
  return text
    .replace(/[<>{}[\]()]/g, '')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export const SPORTS_LEAGUE_OPTIONS: Array<{ id: SportsLeagueId; label: string }> = [
  { id: 'nfl', label: 'NFL' },
  { id: 'nba', label: 'NBA' },
  { id: 'mlb', label: 'MLB' },
  { id: 'nhl', label: 'NHL' },
  { id: 'mls', label: 'MLS' },
  { id: 'epl', label: 'EPL' },
  { id: 'ncaaf', label: 'NCAAF' },
];

const DEFAULT_STOCKS_CONFIG: StocksConfig = {
  enabled: true,
  symbols: ['AAPL', 'MSFT', 'NVDA', 'SPY'],
  refreshMinutes: 30,
  marketHoursOnly: true,
};

const DEFAULT_FLIGHTS_CONFIG: FlightsConfig = {
  enabled: true,
  defaultTab: 'nearby',
  trackedCallsign: 'DAL402',
  radiusNm: 25,
};

const FLIGHT_REFRESH_INTERVAL_SEC = 300; // 5 minutes

const DEFAULT_RSS_CONFIG: RssConfig = {
  enabled: true,
  presetId: 'npr',
  localMode: false,
  customFeedUrl: '',
  autoAdvanceSec: 15,
};

const DEFAULT_SPORTS_CONFIG: SportsConfig = {
  enabled: true,
  league: 'nba',
  favoriteTeam: '',
  refreshSec: 60,
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...(JSON.parse(raw) as Partial<T>) };
  } catch {
    return fallback;
  }
}

function isUsMarketHoursOpen(now = new Date()): boolean {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);
    const weekday = parts.find((p) => p.type === 'weekday')?.value ?? '';
    if (weekday === 'Sat' || weekday === 'Sun') return false;
    const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
    const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
    const totalMinutes = hour * 60 + minute;
    return totalMinutes >= 9 * 60 + 30 && totalMinutes <= 16 * 60;
  } catch {
    return true;
  }
}

export function useInfoFeeds(
  location: WeatherLocation,
  activeView: KioskView,
  onLog?: (msg: string) => void,
  onToast?: (msg: string) => void
) {
  const [stocksConfig, setStocksConfig] = useState<StocksConfig>(() =>
    readJson(KEYS.stocks, DEFAULT_STOCKS_CONFIG)
  );
  const [flightsConfig, setFlightsConfig] = useState<FlightsConfig>(() =>
    readJson(KEYS.flights, DEFAULT_FLIGHTS_CONFIG)
  );
  const [rssConfig, setRssConfig] = useState<RssConfig>(() => {
    const loaded = readJson<RssConfig>(KEYS.rss, DEFAULT_RSS_CONFIG);
    const validAdvance: 10 | 15 | 30 =
      loaded.autoAdvanceSec === 10 || loaded.autoAdvanceSec === 15 || loaded.autoAdvanceSec === 30
        ? loaded.autoAdvanceSec
        : 15;
    const validPreset: RssPresetId = VALID_RSS_PRESETS.has(loaded.presetId)
      ? loaded.presetId
      : 'npr';
    return {
      enabled: loaded.enabled ?? true,
      presetId: validPreset,
      localMode: Boolean(loaded.localMode),
      customFeedUrl: typeof loaded.customFeedUrl === 'string' ? loaded.customFeedUrl : '',
      autoAdvanceSec: validAdvance,
    };
  });
  const [sportsConfig, setSportsConfig] = useState<SportsConfig>(() =>
    readJson(KEYS.sports, DEFAULT_SPORTS_CONFIG)
  );

  // Stocks state
  const [quotes, setQuotes] = useState<StockQuoteItem[]>([]);
  const [stocksLoading, setStocksLoading] = useState(false);
  const [stocksMode, setStocksMode] = useState<'live' | 'demo'>('demo');
  const [stocksConfigured, setStocksConfigured] = useState(false);
  const [stocksNotice, setStocksNotice] = useState<string | null>(null);
  const [stocksUpdatedAt, setStocksUpdatedAt] = useState<string | null>(null);

  // Flights state (up to 10 nearest overhead planes + 5-min auto-refresh + optional hardware map relay)
  const [nearbyAircraft, setNearbyAircraft] = useState<FlightAircraft[]>([]);
  const [trackedFlight, setTrackedFlight] = useState<FlightAircraft | null>(null);
  const [flightMapImage, setFlightMapImage] = useState<string | null>(null);
  const [flightsLoading, setFlightsLoading] = useState(false);
  const [flightsError, setFlightsError] = useState<string | null>(null);
  const [flightsUpdatedAt, setFlightsUpdatedAt] = useState<string | null>(null);
  const [flightsNextRefreshSec, setFlightsNextRefreshSec] = useState<number>(
    FLIGHT_REFRESH_INTERVAL_SEC
  );

  // RSS + Hyperlocal Geo News state
  const [headlines, setHeadlines] = useState<RssHeadline[]>([]);
  const [rssSourceName, setRssSourceName] = useState<string>('NPR Top');
  const [rssLoading, setRssLoading] = useState(false);
  const [rssError, setRssError] = useState<string | null>(null);
  const [rssIndex, setRssIndex] = useState(0);
  const [rssPaused, setRssPaused] = useState(false);

  // Sports Scoreboard state
  const [games, setGames] = useState<SportsGameItem[]>([]);
  const [sportsLeagueName, setSportsLeagueName] = useState<string>('NBA');
  const [sportsLoading, setSportsLoading] = useState(false);
  const [sportsError, setSportsError] = useState<string | null>(null);
  const [sportsUpdatedAt, setSportsUpdatedAt] = useState<string | null>(null);
  const forceNextSportsFreshRef = useRef<boolean>(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(KEYS.stocks, JSON.stringify(stocksConfig));
      window.localStorage.setItem(KEYS.flights, JSON.stringify(flightsConfig));
      window.localStorage.setItem(KEYS.rss, JSON.stringify(rssConfig));
      window.localStorage.setItem(KEYS.sports, JSON.stringify(sportsConfig));
    } catch {
      // Ignore storage quota issues
    }
  }, [stocksConfig, flightsConfig, rssConfig, sportsConfig]);

  // 1. Alpha Vantage Stocks (WS 127.0.0.1:5055 -> SPP OR Simulator /api/stocks with cache failover)
  const fetchStocks = useCallback(
    async (announce = false, force = false) => {
      if (!stocksConfig.enabled || stocksConfig.symbols.length === 0) return;
      setStocksLoading(true);
      try {
        const { data, via } = await deviceTransport.requestFeed<{
          configured: boolean;
          mode: 'live' | 'demo';
          notice?: string | null;
          fetchedAtIso: string;
          quotes: StockQuoteItem[];
        }>(
          'feeds.stocks',
          {
            symbols: stocksConfig.symbols,
            marketHoursOnly: stocksConfig.marketHoursOnly,
            force,
          },
          `/api/stocks?symbols=${encodeURIComponent(stocksConfig.symbols.join(','))}${
            stocksConfig.marketHoursOnly ? '&marketHoursOnly=1' : ''
          }${force ? '&force=1' : ''}`
        );
        setQuotes(data.quotes ?? []);
        setStocksConfigured(Boolean(data.configured));
        setStocksMode(data.mode ?? 'demo');
        setStocksNotice(via === 'cache' ? 'Offline — showing cached quotes' : (data.notice ?? null));
        setStocksUpdatedAt(data.fetchedAtIso ?? new Date().toISOString());
        onLog?.(
          `Stocks synced ${data.quotes?.length ?? 0} tickers via ${via} (${
            data.mode === 'live' ? 'Live' : 'Preview'
          })`
        );
        if (announce) {
          onToast?.(
            data.mode === 'live'
              ? 'Alpha Vantage quotes refreshed'
              : 'Stocks refreshed (Preview mode)'
          );
        }
      } catch (err) {
        setStocksNotice(err instanceof Error ? err.message : 'Unable to reach stock feed');
      } finally {
        setStocksLoading(false);
      }
    },
    [stocksConfig.enabled, stocksConfig.symbols, stocksConfig.marketHoursOnly, onLog, onToast]
  );

  // 2. ADSB.lol Nearby Flights (3 nearest planes + 5m cycle)
  const fetchNearbyFlights = useCallback(
    async (announce = false) => {
      if (!flightsConfig.enabled) return;
      setFlightsLoading(true);
      setFlightsError(null);
      try {
        const { data, via } = await deviceTransport.requestFeed<{
          aircraft?: FlightAircraft[];
          fetchedAtIso?: string;
        }>(
          'feeds.flights.nearby',
          {
            lat: Number(location.latitude.toFixed(4)),
            lon: Number(location.longitude.toFixed(4)),
            dist: flightsConfig.radiusNm,
          },
          `/api/flights/nearby?lat=${location.latitude.toFixed(4)}&lon=${location.longitude.toFixed(
            4
          )}&dist=${flightsConfig.radiusNm}`
        );
        const nearbyList = (data.aircraft ?? []).slice(0, 10);
        setNearbyAircraft(nearbyList);
        setFlightsUpdatedAt(data.fetchedAtIso ?? new Date().toISOString());
        setFlightsNextRefreshSec(FLIGHT_REFRESH_INTERVAL_SEC);
        if (via === 'cache') {
          setFlightsError('Showing cached radar (offline)');
        }
        onLog?.(
          `ADSB.lol synced ${nearbyList.length} overhead aircraft via ${via} (${flightsConfig.radiusNm}nm)`
        );
        if (announce) {
          onToast?.(`Radar updated (${nearbyList.length} overhead aircraft)`);
        }
      } catch (err) {
        setFlightsError(err instanceof Error ? err.message : 'Unable to reach ADSB.lol');
        setFlightsNextRefreshSec(FLIGHT_REFRESH_INTERVAL_SEC);
      } finally {
        setFlightsLoading(false);
      }
    },
    [flightsConfig.enabled, flightsConfig.radiusNm, location.latitude, location.longitude, onLog, onToast]
  );

  // 3. ADSB.lol Callsign Lookup
  const fetchTrackedFlight = useCallback(
    async (overrideCallsign?: string, announce = false) => {
      if (!flightsConfig.enabled) return;
      const clean = (overrideCallsign ?? flightsConfig.trackedCallsign).trim().toUpperCase();
      if (!clean) return;
      setFlightsLoading(true);
      setFlightsError(null);
      try {
        const { data } = await deviceTransport.requestFeed<{
          flight?: FlightAircraft | null;
          fetchedAtIso?: string;
        }>(
          'feeds.flights.callsign',
          {
            code: clean,
            lat: Number(location.latitude.toFixed(4)),
            lon: Number(location.longitude.toFixed(4)),
          },
          `/api/flights/callsign?code=${encodeURIComponent(clean)}&lat=${location.latitude.toFixed(
            4
          )}&lon=${location.longitude.toFixed(4)}`
        );
        setTrackedFlight(data.flight ?? null);
        setFlightsUpdatedAt(data.fetchedAtIso ?? new Date().toISOString());
        onLog?.(
          data.flight
            ? `Flight ${clean} tracked at ${data.flight.altitudeFt ?? '--'} ft`
            : `Flight ${clean} not currently airborne on ADSB.lol`
        );
        if (announce) {
          onToast?.(data.flight ? `Tracking ${clean}` : `${clean} not airborne right now`);
        }
      } catch (err) {
        setFlightsError(err instanceof Error ? err.message : 'Unable to query flight');
      } finally {
        setFlightsLoading(false);
      }
    },
    [flightsConfig.enabled, flightsConfig.trackedCallsign, location.latitude, location.longitude, onLog, onToast]
  );

  // 4. RSS & Hyperlocal Google News Geo Feed (Folded into News Screen)
  const fetchRss = useCallback(
    async (announce = false) => {
      if (!rssConfig.enabled) return;
      setRssLoading(true);
      setRssError(null);
      try {
        const cityQuery = location.region
          ? `${location.name}, ${location.region}`
          : location.name;
        const rpcParams: Record<string, unknown> = rssConfig.localMode
          ? { geo: cityQuery }
          : rssConfig.presetId === 'custom' && rssConfig.customFeedUrl.trim()
            ? { url: rssConfig.customFeedUrl.trim() }
            : { preset: rssConfig.presetId === 'custom' ? 'npr' : rssConfig.presetId };

        const query = rssConfig.localMode
          ? `geo=${encodeURIComponent(cityQuery)}`
          : rssConfig.presetId === 'custom' && rssConfig.customFeedUrl.trim()
            ? `url=${encodeURIComponent(rssConfig.customFeedUrl.trim())}`
            : `preset=${encodeURIComponent(
                rssConfig.presetId === 'custom' ? 'npr' : rssConfig.presetId
              )}`;

        const { data, via } = await deviceTransport.requestFeed<{
          source?: string;
          items?: RssHeadline[];
        }>('feeds.rss', rpcParams, `/api/rss?${query}`);

        const cleanedItems = (data.items ?? []).map((item) => ({
          ...item,
          summary: stripBracketedNotation(item.summary ?? ''),
        }));
        setHeadlines(cleanedItems);
        setRssSourceName(
          data.source ?? (rssConfig.localMode ? `Local · ${location.name}` : 'RSS Feed')
        );
        setRssIndex(0);
        if (via === 'cache') {
          setRssError('Showing cached headlines (offline)');
        }
        onLog?.(
          `News synced ${data.items?.length ?? 0} headlines via ${via} (${
            data.source ?? (rssConfig.localMode ? cityQuery : 'RSS')
          })`
        );
        if (announce) {
          onToast?.(`Loaded ${data.items?.length ?? 0} headlines`);
        }
      } catch (err) {
        setRssError(err instanceof Error ? err.message : 'Unable to load news feed');
      } finally {
        setRssLoading(false);
      }
    },
    [
      rssConfig.enabled,
      rssConfig.localMode,
      rssConfig.presetId,
      rssConfig.customFeedUrl,
      location.name,
      location.region,
      onLog,
      onToast,
    ]
  );

  // 5. Keyless Live Sports Scoreboard (ESPN Public API)
  const fetchSports = useCallback(
    async (announce = false, forceFresh = false) => {
      if (!sportsConfig.enabled) return;
      setSportsLoading(true);
      setSportsError(null);
      try {
        const { data, via } = await deviceTransport.requestFeed<{
          leagueName?: string;
          fetchedAtIso?: string;
          games?: SportsGameItem[];
        }>(
          'feeds.sports',
          { league: sportsConfig.league, force: forceFresh },
          `/api/sports?league=${encodeURIComponent(sportsConfig.league)}${forceFresh ? '&fresh=1' : ''}`
        );
        const fav = sportsConfig.favoriteTeam.trim().toUpperCase();
        const sorted = [...(data.games ?? [])].sort((a, b) => {
          if (fav) {
            const aFav = a.home.abbr === fav || a.away.abbr === fav || a.home.name.toUpperCase().includes(fav) || a.away.name.toUpperCase().includes(fav);
            const bFav = b.home.abbr === fav || b.away.abbr === fav || b.home.name.toUpperCase().includes(fav) || b.away.name.toUpperCase().includes(fav);
            if (aFav !== bFav) return aFav ? -1 : 1;
          }
          const rank = { in: 0, pre: 1, post: 2 };
          return rank[a.state] - rank[b.state];
        });
        setGames(sorted);
        setSportsLeagueName(data.leagueName ?? sportsConfig.league.toUpperCase());
        setSportsUpdatedAt(data.fetchedAtIso ?? new Date().toISOString());
        if (via === 'cache') {
          setSportsError('Showing cached scores (offline)');
        }
        onLog?.(
          `Sports (${data.leagueName ?? sportsConfig.league.toUpperCase()}) synced ${sorted.length} games via ${via}`
        );
        if (announce) {
          onToast?.(`${data.leagueName ?? sportsConfig.league.toUpperCase()} scores updated`);
        }
      } catch (err) {
        setSportsError(err instanceof Error ? err.message : 'Unable to reach ESPN scoreboard');
      } finally {
        setSportsLoading(false);
      }
    },
    [sportsConfig.enabled, sportsConfig.league, sportsConfig.favoriteTeam, onLog, onToast]
  );

  // Active-view-aware syncing to save RAM, battery, and API quota on Car Thing hardware
  useEffect(() => {
    if (!stocksConfig.enabled) return;
    if (quotes.length === 0) {
      void fetchStocks(false, false);
    } else if (activeView === 'stocks') {
      if (!stocksConfig.marketHoursOnly || isUsMarketHoursOpen()) {
        void fetchStocks(false, false);
      } else {
        setStocksNotice((prev) => prev ?? 'US markets closed — showing last close');
      }
    }
    const id = window.setInterval(() => {
      if (activeView === 'stocks') {
        if (!stocksConfig.marketHoursOnly || isUsMarketHoursOpen()) {
          void fetchStocks(false, false);
        } else {
          setStocksNotice('US markets closed — pausing auto-refresh until 9:30 AM ET');
        }
      }
    }, stocksConfig.refreshMinutes * 60 * 1000);
    return () => window.clearInterval(id);
  }, [
    stocksConfig.enabled,
    stocksConfig.refreshMinutes,
    stocksConfig.marketHoursOnly,
    activeView,
    fetchStocks,
    quotes.length,
  ]);

  // On real Car Thing hardware (Bluetooth SPP bridge with no direct Wi-Fi), fetch a composite
  // ESRI World Dark Gray map tile snapshot from the Android phone so the aviation radar has a real map.
  const fetchFlightMap = useCallback(async () => {
    if (!flightsConfig.enabled) return;
    if (deviceTransport.getStatus().activeLink !== 'device_ws') return;
    const zoom = flightsConfig.radiusNm <= 20 ? 9 : flightsConfig.radiusNm <= 45 ? 8 : 7;
    try {
      const resp = await deviceTransport.requestDeviceRpc<{ imageBase64?: string }>(
        'feeds.flights.map',
        {
          lat: location.latitude,
          lon: location.longitude,
          zoom,
        }
      );
      if (resp?.imageBase64) {
        setFlightMapImage(
          resp.imageBase64.startsWith('data:')
            ? resp.imageBase64
            : `data:image/jpeg;base64,${resp.imageBase64}`
        );
      }
    } catch {
      // Keep direct tile rendering / vector rings fallback if phone is offline
    }
  }, [flightsConfig.enabled, flightsConfig.radiusNm, location.latitude, location.longitude]);

  useEffect(() => {
    if (!flightsConfig.enabled) return;
    void fetchNearbyFlights(false);
    if (activeView === 'flights') {
      void fetchFlightMap();
    }
  }, [flightsConfig.enabled, activeView, fetchNearbyFlights, fetchFlightMap]);

  // 5-minute (300s) flight radar countdown & auto-refresh cycle
  useEffect(() => {
    if (!flightsConfig.enabled) return;
    const ticker = window.setInterval(() => {
      setFlightsNextRefreshSec((prev) => {
        if (prev <= 1) {
          if (activeView === 'flights') {
            void fetchNearbyFlights(false);
          }
          return FLIGHT_REFRESH_INTERVAL_SEC;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(ticker);
  }, [flightsConfig.enabled, activeView, fetchNearbyFlights]);

  useEffect(() => {
    if (!rssConfig.enabled) return;
    void fetchRss(false);
  }, [rssConfig.enabled, fetchRss]);

  // RSS Auto-advance ticker (only advances while News screen is open; options 10s / 15s / 30s)
  useEffect(() => {
    if (
      activeView !== 'rss' ||
      !rssConfig.enabled ||
      rssPaused ||
      headlines.length <= 1
    ) {
      return;
    }
    const sec =
      rssConfig.autoAdvanceSec === 10 ||
      rssConfig.autoAdvanceSec === 15 ||
      rssConfig.autoAdvanceSec === 30
        ? rssConfig.autoAdvanceSec
        : 15;
    const timer = window.setInterval(() => {
      setRssIndex((prev) => (prev + 1) % headlines.length);
    }, sec * 1000);
    return () => window.clearInterval(timer);
  }, [activeView, rssConfig.enabled, rssConfig.autoAdvanceSec, rssPaused, headlines.length]);

  // Sports sync + live refresh when Sports screen is active
  useEffect(() => {
    if (!sportsConfig.enabled) return;
    const forceFresh = forceNextSportsFreshRef.current;
    forceNextSportsFreshRef.current = false;
    void fetchSports(forceFresh, forceFresh);
    const timer = window.setInterval(() => {
      if (activeView === 'sports') {
        void fetchSports(false);
      }
    }, sportsConfig.refreshSec * 1000);
    return () => window.clearInterval(timer);
  }, [sportsConfig.enabled, sportsConfig.refreshSec, activeView, fetchSports]);

  // Automatically sync all enabled feeds when Android phone connects over Bluetooth SPP
  const prevPhoneConnectedRef = useRef<boolean>(deviceTransport.getStatus().phoneConnected);
  useEffect(() => {
    const unsubStatus = deviceTransport.subscribe((status) => {
      if (status.phoneConnected && !prevPhoneConnectedRef.current) {
        if (stocksConfig.enabled) void fetchStocks(false);
        if (flightsConfig.enabled) {
          void fetchNearbyFlights(false);
          void fetchFlightMap();
        }
        if (rssConfig.enabled) void fetchRss(false);
        if (sportsConfig.enabled) void fetchSports(false);
      }
      prevPhoneConnectedRef.current = status.phoneConnected;
    });
    const unsubEvents = deviceTransport.subscribeEvents((evt) => {
      if (evt.event === 'feeds.stocks_key_updated' && stocksConfig.enabled) {
        void fetchStocks(true, true);
      } else if (evt.event === 'config.sync') {
        if (evt.stocks) {
          const s = evt.stocks;
          setStocksConfig((prev) => ({
            enabled: typeof s.enabled === 'boolean' ? s.enabled : prev.enabled,
            symbols:
              Array.isArray(s.symbols) && s.symbols.length > 0
                ? s.symbols.slice(0, 6)
                : prev.symbols,
            refreshMinutes:
              s.refreshMinutes === 15 || s.refreshMinutes === 30 || s.refreshMinutes === 60
                ? s.refreshMinutes
                : prev.refreshMinutes,
            marketHoursOnly:
              typeof s.marketHoursOnly === 'boolean' ? s.marketHoursOnly : prev.marketHoursOnly,
          }));
        }
        if (evt.flights) {
          const f = evt.flights;
          setFlightsConfig((prev) => ({
            enabled: typeof f.enabled === 'boolean' ? f.enabled : prev.enabled,
            defaultTab: f.defaultTab === 'track' ? 'track' : f.defaultTab === 'nearby' ? 'nearby' : prev.defaultTab,
            trackedCallsign:
              typeof f.trackedCallsign === 'string' && f.trackedCallsign.trim()
                ? f.trackedCallsign.trim().toUpperCase()
                : prev.trackedCallsign,
            radiusNm:
              typeof f.radiusNm === 'number' && Number.isFinite(f.radiusNm)
                ? Math.max(10, Math.min(75, Math.round(f.radiusNm)))
                : prev.radiusNm,
          }));
        }
        if (evt.rss) {
          const r = evt.rss;
          setRssConfig((prev) => {
            const nextCustomUrl =
              typeof r.customFeedUrl === 'string' ? r.customFeedUrl.trim() : prev.customFeedUrl;
            const nextPreset: RssPresetId = nextCustomUrl
              ? 'custom'
              : typeof r.presetId === 'string' && VALID_RSS_PRESETS.has(r.presetId)
                ? (r.presetId as RssPresetId)
                : prev.presetId === 'custom'
                  ? 'npr'
                  : prev.presetId;
            return {
              enabled: typeof r.enabled === 'boolean' ? r.enabled : prev.enabled,
              presetId: nextPreset,
              localMode: typeof r.localMode === 'boolean' ? r.localMode : prev.localMode,
              customFeedUrl: nextCustomUrl,
              autoAdvanceSec:
                r.autoAdvanceSec === 10 || r.autoAdvanceSec === 15 || r.autoAdvanceSec === 30
                  ? r.autoAdvanceSec
                  : prev.autoAdvanceSec,
            };
          });
        }
        if (evt.sports) {
          const sp = evt.sports;
          const validLeagues = new Set<string>(SPORTS_LEAGUE_OPTIONS.map((o) => o.id));
          setSportsConfig((prev) => ({
            enabled: typeof sp.enabled === 'boolean' ? sp.enabled : prev.enabled,
            league:
              typeof sp.league === 'string' && validLeagues.has(sp.league)
                ? (sp.league as SportsLeagueId)
                : prev.league,
            favoriteTeam:
              typeof sp.favoriteTeam === 'string'
                ? sp.favoriteTeam.trim().toUpperCase().slice(0, 18)
                : prev.favoriteTeam,
            refreshSec:
              sp.refreshSec === 45 || sp.refreshSec === 60 || sp.refreshSec === 120
                ? sp.refreshSec
                : prev.refreshSec,
          }));
        }
        onLog?.('Synced Stocks, Flights, News & Sports settings from Android Companion');
        onToast?.('Settings synced from Android app');
      }
    });
    return () => {
      unsubStatus();
      unsubEvents();
    };
  }, [
    stocksConfig.enabled,
    flightsConfig.enabled,
    rssConfig.enabled,
    sportsConfig.enabled,
    fetchStocks,
    fetchNearbyFlights,
    fetchFlightMap,
    fetchRss,
    fetchSports,
    onLog,
    onToast,
  ]);

  const updateStocksConfig = useCallback(
    (patch: Partial<StocksConfig>, toast?: string) => {
      setStocksConfig((prev) => ({ ...prev, ...patch }));
      if (toast) onToast?.(toast);
    },
    [onToast]
  );

  const addStockSymbol = useCallback(
    (raw: string): boolean => {
      const clean = raw.trim().toUpperCase();
      if (!/^[A-Z0-9.-]{1,10}$/.test(clean)) {
        onToast?.('Invalid ticker symbol');
        return false;
      }
      let added = false;
      setStocksConfig((prev) => {
        if (prev.symbols.includes(clean)) return prev;
        if (prev.symbols.length >= 6) {
          onToast?.('Max 6 watchlist tickers');
          return prev;
        }
        added = true;
        return { ...prev, symbols: [...prev.symbols, clean] };
      });
      if (added) onToast?.(`Added ${clean} to watchlist`);
      return added;
    },
    [onToast]
  );

  const removeStockSymbol = useCallback(
    (sym: string) => {
      setStocksConfig((prev) => {
        if (prev.symbols.length <= 1) {
          onToast?.('Keep at least 1 ticker');
          return prev;
        }
        return { ...prev, symbols: prev.symbols.filter((s) => s !== sym) };
      });
    },
    [onToast]
  );

  const updateFlightsConfig = useCallback(
    (patch: Partial<FlightsConfig>, toast?: string) => {
      setFlightsConfig((prev) => ({ ...prev, ...patch }));
      if (toast) onToast?.(toast);
    },
    [onToast]
  );

  const updateRssConfig = useCallback(
    (patch: Partial<RssConfig>, toast?: string) => {
      setRssConfig((prev) => ({ ...prev, ...patch }));
      if (toast) onToast?.(toast);
    },
    [onToast]
  );

  const updateSportsConfig = useCallback(
    (patch: Partial<SportsConfig>, toast?: string) => {
      setSportsConfig((prev) => ({ ...prev, ...patch }));
      if (toast) onToast?.(toast);
    },
    [onToast]
  );

  const selectSportsLeague = useCallback(
    (league: SportsLeagueId) => {
      if (league === sportsConfig.league) {
        void fetchSports(true, true);
      } else {
        forceNextSportsFreshRef.current = true;
        setSportsConfig((prev) => ({ ...prev, league }));
      }
    },
    [sportsConfig.league, fetchSports]
  );

  const stepRssHeadline = useCallback(
    (delta: number) => {
      if (headlines.length === 0) return;
      setRssIndex((prev) => (prev + delta + headlines.length) % headlines.length);
    },
    [headlines.length]
  );

  return {
    stocks: {
      config: stocksConfig,
      updateConfig: updateStocksConfig,
      addSymbol: addStockSymbol,
      removeSymbol: removeStockSymbol,
      quotes,
      loading: stocksLoading,
      mode: stocksMode,
      configured: stocksConfigured,
      notice: stocksNotice,
      updatedAt: stocksUpdatedAt,
      refresh: () => void fetchStocks(true, true),
    },
    flights: {
      config: flightsConfig,
      updateConfig: updateFlightsConfig,
      nearby: nearbyAircraft,
      tracked: trackedFlight,
      mapImage: flightMapImage,
      loading: flightsLoading,
      error: flightsError,
      updatedAt: flightsUpdatedAt,
      nextRefreshSec: flightsNextRefreshSec,
      refreshIntervalSec: FLIGHT_REFRESH_INTERVAL_SEC,
      refreshNearby: () => {
        void fetchNearbyFlights(true);
        void fetchFlightMap();
      },
      lookupCallsign: (code?: string) => void fetchTrackedFlight(code, true),
    },
    rss: {
      config: rssConfig,
      updateConfig: updateRssConfig,
      toggleLocalMode: () =>
        setRssConfig((prev) => {
          const next = !prev.localMode;
          onToast?.(next ? `Hyperlocal News · ${location.name}` : 'Switched to RSS Feed');
          return { ...prev, localMode: next };
        }),
      headlines,
      sourceName: rssSourceName,
      loading: rssLoading,
      error: rssError,
      currentIndex: rssIndex,
      setCurrentIndex: setRssIndex,
      stepHeadline: stepRssHeadline,
      paused: rssPaused,
      togglePaused: () => setRssPaused((p) => !p),
      refresh: () => void fetchRss(true),
    },
    sports: {
      config: sportsConfig,
      updateConfig: updateSportsConfig,
      selectLeague: selectSportsLeague,
      games,
      leagueName: sportsLeagueName,
      loading: sportsLoading,
      error: sportsError,
      updatedAt: sportsUpdatedAt,
      refresh: () => void fetchSports(true, true),
      refreshLive: () => void fetchSports(false, true),
    },
  };
}
