import 'dotenv/config';
import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = 3000;

interface StockQuoteResponseItem {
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

interface FlightAircraftItem {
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

interface RssHeadlineItem {
  id: string;
  title: string;
  summary: string;
  source: string;
  publishedAt: string;
  link: string;
}

interface SportsGameTeamItem {
  abbr: string;
  name: string;
  score: string;
  winner: boolean;
  record: string;
}

interface SportsGameResponseItem {
  id: string;
  league: string;
  state: 'pre' | 'in' | 'post';
  statusText: string;
  startTimeIso: string;
  home: SportsGameTeamItem;
  away: SportsGameTeamItem;
  broadcast: string;
}

const CURATED_RSS_FEEDS: Record<string, { name: string; url: string }> = {
  npr: { name: 'NPR News', url: 'https://feeds.npr.org/1001/rss.xml' },
  bbc: { name: 'BBC World', url: 'https://feeds.bbci.co.uk/news/world/rss.xml' },
  hn: { name: 'Hacker News', url: 'https://hnrss.org/frontpage' },
  espn: { name: 'ESPN Top', url: 'https://www.espn.com/espn/rss/news' },
  verge: { name: 'The Verge', url: 'https://www.theverge.com/rss/index.xml' },
  ars: { name: 'Ars Technica', url: 'https://feeds.arstechnica.com/arstechnica/index' },
  nasa: { name: 'NASA Breaking', url: 'https://www.nasa.gov/rss/dyn/breaking_news.rss' },
};

const ESPN_LEAGUES: Record<string, { name: string; path: string }> = {
  nfl: { name: 'NFL', path: 'football/nfl' },
  nba: { name: 'NBA', path: 'basketball/nba' },
  mlb: { name: 'MLB', path: 'baseball/mlb' },
  nhl: { name: 'NHL', path: 'hockey/nhl' },
  mls: { name: 'MLS', path: 'soccer/usa.1' },
  epl: { name: 'Premier League', path: 'soccer/eng.1' },
  ncaaf: { name: 'College Football', path: 'football/college-football' },
};

// 15-minute per-symbol cache to stay comfortably inside Alpha Vantage's 25 req/day free tier
const stockCache = new Map<string, { fetchedAt: number; item: StockQuoteResponseItem }>();
const STOCK_CACHE_TTL_MS = 15 * 60 * 1000;

// Short cache for ADSB.lol nearby queries
const flightCache = new Map<string, { fetchedAt: number; payload: unknown }>();
const FLIGHT_CACHE_TTL_MS = 15 * 1000;

// 45-second cache for ESPN sports scoreboards (with stale failover)
const sportsCache = new Map<string, { fetchedAt: number; payload: unknown }>();
const SPORTS_CACHE_TTL_MS = 45 * 1000;

// 2-minute cache for RSS & Hyperlocal Geo news (with stale failover)
const rssCache = new Map<string, { fetchedAt: number; payload: unknown }>();
const RSS_CACHE_TTL_MS = 2 * 60 * 1000;

const MAX_CACHE_ENTRIES = 200;

function setBoundedCache<T>(map: Map<string, T>, key: string, value: T) {
  if (map.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) {
      map.delete(oldestKey);
    }
  }
  map.set(key, value);
}

async function readResponseTextBounded(res: Response, maxBytes: number): Promise<string> {
  if (!res.body) {
    const text = await res.text();
    if (Buffer.byteLength(text, 'utf8') > maxBytes) {
      throw new Error('Feed payload exceeds safety size limit');
    }
    return text;
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel();
          throw new Error('Feed payload exceeds 600KB safety limit');
        }
        chunks.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
}

function seededSparkline(seedStr: string, price: number, change: number): number[] {
  let hash = 0;
  for (let i = 0; i < seedStr.length; i += 1) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) | 0;
  }
  const base = Math.max(1, price - change);
  const points: number[] = [];
  for (let i = 0; i < 10; i += 1) {
    const t = i / 9;
    const jitter = Math.sin(hash + i * 1.4) * Math.max(0.15, Math.abs(change) * 0.35);
    const value = i === 9 ? price : base + change * t + jitter;
    points.push(Number(value.toFixed(2)));
  }
  return points;
}

function buildDemoQuote(symbol: string): StockQuoteResponseItem {
  const presets: Record<string, { price: number; change: number }> = {
    AAPL: { price: 228.45, change: 2.34 },
    MSFT: { price: 431.2, change: 4.15 },
    NVDA: { price: 138.9, change: 3.82 },
    SPY: { price: 589.6, change: 1.94 },
    TSLA: { price: 256.8, change: -3.45 },
    AMZN: { price: 207.15, change: 1.62 },
    GOOGL: { price: 184.7, change: 1.18 },
    META: { price: 594.3, change: -2.12 },
    NFLX: { price: 762.4, change: 6.5 },
    QQQ: { price: 502.1, change: 2.08 },
    DIS: { price: 112.4, change: 0.94 },
  };
  const fallbackSeed = symbol
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const preset = presets[symbol] ?? {
    price: Number((45 + (fallbackSeed % 280) + (fallbackSeed % 100) / 100).toFixed(2)),
    change: Number((((fallbackSeed % 9) - 4) * 0.78).toFixed(2)),
  };
  const prevClose = Math.max(1, preset.price - preset.change);
  const pct = (preset.change / prevClose) * 100;
  return {
    symbol,
    price: preset.price,
    change: preset.change,
    changePercent: Number(pct.toFixed(2)),
    high: Number((preset.price + Math.abs(preset.change) * 0.6 + 0.8).toFixed(2)),
    low: Number((preset.price - Math.abs(preset.change) * 0.6 - 0.8).toFixed(2)),
    latestTradingDay: new Date().toISOString().slice(0, 10),
    sparkline: seededSparkline(symbol, preset.price, preset.change),
    source: 'demo',
  };
}

function isPrivateOrReservedIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (version === 6) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true;
    if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) {
      return true;
    }
    if (lower.startsWith('::ffff:')) {
      const mapped = lower.slice(7);
      if (net.isIP(mapped) === 4) return isPrivateOrReservedIp(mapped);
    }
    return false;
  }
  return true;
}

async function assertPublicHttpsUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid feed URL');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Only HTTPS RSS feed URLs are allowed');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Feed URL must not include embedded credentials');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    throw new Error('Private or local hostnames are not allowed');
  }
  if (net.isIP(host) !== 0) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error('Private IP addresses are not allowed');
    }
    return parsed;
  }
  const records = await dns.lookup(host, { all: true });
  if (records.length === 0) {
    throw new Error('Unable to resolve feed host');
  }
  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error('Feed host resolves to a private network address');
    }
  }
  return parsed;
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block: string, tag: string): string {
  const match = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i'));
  return match ? decodeXmlEntities(match[1]) : '';
}

function extractAtomLink(block: string): string {
  const hrefMatch = block.match(/<link[^>]*href=["']([^"']+)["'][^>]*\/?>/i);
  if (hrefMatch?.[1]) return hrefMatch[1].trim();
  return extractTag(block, 'link');
}

function sanitizeSafeExternalUrl(raw: string): string {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Ignore invalid links
  }
  return '';
}

function cleanRssSummary(rawSummary: string, title: string): string {
  let clean = rawSummary
    .replace(/View Full Coverage on Google News/gi, '')
    .replace(/\bComments\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!clean) return '';

  // Avoid echoing the exact headline at the beginning of the summary
  const normTitle = title.trim().toLowerCase();
  const normClean = clean.toLowerCase();
  if (normClean === normTitle) return '';
  if (normTitle.length > 12 && normClean.startsWith(normTitle)) {
    clean = clean.slice(title.trim().length).replace(/^[\s\-–—:|·]+/, '').trim();
  }

  // Strip bare URLs or tiny publisher-only leftovers
  clean = clean.replace(/https?:\/\/\S+/gi, '').replace(/\s+/g, ' ').trim();
  if (clean.length < 18) return '';
  return clean.slice(0, 240);
}

function parseRssOrAtomXml(xml: string, fallbackSource: string): RssHeadlineItem[] {
  const channelTitle = extractTag(xml, 'title') || fallbackSource;
  const items: RssHeadlineItem[] = [];

  const rssItemRegex = /<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi;
  let match: RegExpExecArray | null;
  while ((match = rssItemRegex.exec(xml)) !== null && items.length < 12) {
    const chunk = match[1];
    const title = extractTag(chunk, 'title');
    if (!title) continue;
    const rawSummary =
      extractTag(chunk, 'description') || extractTag(chunk, 'content:encoded') || '';
    const summary = cleanRssSummary(rawSummary, title);
    const pubDate = extractTag(chunk, 'pubDate') || extractTag(chunk, 'dc:date') || '';
    const link = sanitizeSafeExternalUrl(extractTag(chunk, 'link'));
    items.push({
      id: `rss-${items.length}-${title.slice(0, 18)}`,
      title,
      summary,
      source: channelTitle,
      publishedAt: pubDate,
      link,
    });
  }

  if (items.length === 0) {
    const atomEntryRegex = /<entry(?:\s[^>]*)?>([\s\S]*?)<\/entry>/gi;
    while ((match = atomEntryRegex.exec(xml)) !== null && items.length < 12) {
      const chunk = match[1];
      const title = extractTag(chunk, 'title');
      if (!title) continue;
      const rawSummary = extractTag(chunk, 'summary') || extractTag(chunk, 'content') || '';
      const summary = cleanRssSummary(rawSummary, title);
      const pubDate = extractTag(chunk, 'updated') || extractTag(chunk, 'published') || '';
      const link = sanitizeSafeExternalUrl(extractAtomLink(chunk));
      items.push({
        id: `atom-${items.length}-${title.slice(0, 18)}`,
        title,
        summary,
        source: channelTitle,
        publishedAt: pubDate,
        link,
      });
    }
  }

  return items;
}

function haversineNm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 3440.065; // Earth radius in nautical miles
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Number((2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(1));
}

function normalizeAdsbAircraft(
  raw: Record<string, unknown>,
  refLat?: number,
  refLon?: number
): FlightAircraftItem {
  const hex = typeof raw.hex === 'string' ? raw.hex.toUpperCase() : 'UNKNOWN';
  const flightRaw = typeof raw.flight === 'string' ? raw.flight.trim() : '';
  const regRaw = typeof raw.r === 'string' ? raw.r.trim() : '';
  const typeRaw = typeof raw.t === 'string' ? raw.t.trim() : '';
  const lat = typeof raw.lat === 'number' ? raw.lat : null;
  const lon = typeof raw.lon === 'number' ? raw.lon : null;
  const altBaro = raw.alt_baro;
  const onGround = altBaro === 'ground';
  const altitudeFt =
    typeof altBaro === 'number'
      ? Math.round(altBaro)
      : typeof raw.alt_geom === 'number'
        ? Math.round(raw.alt_geom)
        : null;
  const groundSpeedKt = typeof raw.gs === 'number' ? Math.round(raw.gs) : null;
  const headingDeg = typeof raw.track === 'number' ? Math.round(raw.track) : null;
  const distanceNm =
    lat !== null && lon !== null && refLat !== undefined && refLon !== undefined
      ? haversineNm(refLat, refLon, lat, lon)
      : null;

  return {
    hex,
    callsign: flightRaw || regRaw || hex,
    registration: regRaw || '—',
    aircraftType: typeRaw || 'Aircraft',
    altitudeFt,
    groundSpeedKt,
    headingDeg,
    distanceNm,
    lat,
    lon,
    onGround,
  };
}

async function fetchWithTimeout(url: string, timeoutMs = 6000, noRedirect = false) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      redirect: noRedirect ? 'error' : 'follow',
      headers: {
        'User-Agent': 'MediaThang/1.0 (+https://github.com/usenocturne/nocturne)',
        Accept: 'application/json, application/rss+xml, application/atom+xml, application/xml, text/xml',
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

function normalizeEspnEvent(
  ev: Record<string, unknown>,
  league: string
): SportsGameResponseItem | null {
  const competitions = Array.isArray(ev.competitions)
    ? (ev.competitions as Array<Record<string, unknown>>)
    : [];
  const comp = competitions[0];
  if (!comp) return null;

  const competitors = Array.isArray(comp.competitors)
    ? (comp.competitors as Array<Record<string, unknown>>)
    : [];
  const homeRaw = competitors.find((c) => c.homeAway === 'home') ?? competitors[0];
  const awayRaw = competitors.find((c) => c.homeAway === 'away') ?? competitors[1];
  if (!homeRaw || !awayRaw) return null;

  const mapTeam = (raw: Record<string, unknown>): SportsGameTeamItem => {
    const team = (raw.team as Record<string, unknown> | undefined) ?? {};
    const records = Array.isArray(raw.records)
      ? (raw.records as Array<Record<string, unknown>>)
      : [];
    const summary = typeof records[0]?.summary === 'string' ? records[0].summary : '';
    return {
      abbr:
        typeof team.abbreviation === 'string'
          ? team.abbreviation.toUpperCase()
          : typeof team.shortDisplayName === 'string'
            ? team.shortDisplayName.slice(0, 4).toUpperCase()
            : 'TBD',
      name:
        typeof team.shortDisplayName === 'string'
          ? team.shortDisplayName
          : typeof team.displayName === 'string'
            ? team.displayName
            : 'Team',
      score: typeof raw.score === 'string' ? raw.score : '0',
      winner: Boolean(raw.winner),
      record: summary,
    };
  };

  const statusObj = (comp.status as Record<string, unknown> | undefined) ??
    (ev.status as Record<string, unknown> | undefined) ?? {};
  const statusType = (statusObj.type as Record<string, unknown> | undefined) ?? {};
  const rawState = typeof statusType.state === 'string' ? statusType.state : 'pre';
  const state: 'pre' | 'in' | 'post' =
    rawState === 'in' || rawState === 'post' ? rawState : 'pre';
  const statusText =
    typeof statusType.shortDetail === 'string'
      ? statusType.shortDetail
      : typeof statusType.detail === 'string'
        ? statusType.detail
        : state === 'in'
          ? 'LIVE'
          : state === 'post'
            ? 'Final'
            : 'Scheduled';

  const broadcasts = Array.isArray(comp.broadcasts)
    ? (comp.broadcasts as Array<Record<string, unknown>>)
    : [];
  const names = Array.isArray(broadcasts[0]?.names)
    ? (broadcasts[0].names as string[])
    : [];

  return {
    id: typeof ev.id === 'string' ? ev.id : `${league}-${Math.random().toString(36).slice(2, 8)}`,
    league,
    state,
    statusText,
    startTimeIso: typeof ev.date === 'string' ? ev.date : '',
    home: mapTeam(homeRaw),
    away: mapTeam(awayRaw),
    broadcast: typeof names[0] === 'string' ? names[0] : '',
  };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  // 1. Alpha Vantage Stock Quotes Proxy (API key stays strictly server-side in process.env)
  app.get('/api/stocks', async (req, res) => {
    const rawSymbols = typeof req.query.symbols === 'string' ? req.query.symbols : 'AAPL,MSFT,NVDA,SPY';
    const symbols = Array.from(
      new Set(
        rawSymbols
          .split(',')
          .map((s) => s.trim().toUpperCase())
          .filter((s) => /^[A-Z0-9.-]{1,10}$/.test(s))
      )
    ).slice(0, 6);

    if (symbols.length === 0) {
      res.status(400).json({ error: 'Provide 1 to 6 valid ticker symbols.' });
      return;
    }

    const apiKey = (process.env.ALPHA_VANTAGE_API_KEY ?? '').trim();
    if (!apiKey) {
      res.json({
        configured: false,
        provider: 'Alpha Vantage',
        mode: 'demo',
        notice: 'Set ALPHA_VANTAGE_API_KEY in Settings -> Secrets to enable live Alpha Vantage quotes.',
        fetchedAtIso: new Date().toISOString(),
        quotes: symbols.map(buildDemoQuote),
      });
      return;
    }

    const quotes: StockQuoteResponseItem[] = [];
    let rateLimitedNotice: string | null = null;
    const now = Date.now();

    for (const sym of symbols) {
      const cached = stockCache.get(sym);
      if (cached && now - cached.fetchedAt < STOCK_CACHE_TTL_MS) {
        quotes.push(cached.item);
        continue;
      }

      if (rateLimitedNotice) {
        quotes.push(buildDemoQuote(sym));
        continue;
      }

      try {
        const avUrl = `https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=${encodeURIComponent(
          sym
        )}&apikey=${encodeURIComponent(apiKey)}`;
        const upstream = await fetchWithTimeout(avUrl, 6000);
        if (!upstream.ok) {
          throw new Error(`HTTP ${upstream.status}`);
        }
        const json = (await upstream.json()) as Record<string, unknown>;
        if (typeof json.Note === 'string' || typeof json.Information === 'string') {
          rateLimitedNotice = 'Alpha Vantage free-tier quota reached; serving cached/preview quotes.';
          quotes.push(cached?.item ?? buildDemoQuote(sym));
          continue;
        }
        const gq = json['Global Quote'] as Record<string, string> | undefined;
        const price = gq ? Number(gq['05. price']) : Number.NaN;
        if (!gq || Number.isNaN(price) || price <= 0) {
          quotes.push(cached?.item ?? buildDemoQuote(sym));
          continue;
        }
        const change = Number(gq['09. change']) || 0;
        const changePercentRaw = (gq['10. change percent'] ?? '0').replace('%', '');
        const changePercent = Number(changePercentRaw) || 0;
        const high = Number(gq['03. high']) || price;
        const low = Number(gq['04. low']) || price;
        const latestTradingDay = gq['07. latest trading day'] || new Date().toISOString().slice(0, 10);

        const liveItem: StockQuoteResponseItem = {
          symbol: sym,
          price: Number(price.toFixed(2)),
          change: Number(change.toFixed(2)),
          changePercent: Number(changePercent.toFixed(2)),
          high: Number(high.toFixed(2)),
          low: Number(low.toFixed(2)),
          latestTradingDay,
          sparkline: seededSparkline(sym, price, change),
          source: 'alpha_vantage',
        };
        setBoundedCache(stockCache, sym, { fetchedAt: now, item: liveItem });
        quotes.push(liveItem);
      } catch {
        quotes.push(cached?.item ?? buildDemoQuote(sym));
      }
    }

    const hasLive = quotes.some((q) => q.source === 'alpha_vantage');
    res.json({
      configured: true,
      provider: 'Alpha Vantage',
      mode: hasLive ? 'live' : 'demo',
      notice: rateLimitedNotice,
      fetchedAtIso: new Date().toISOString(),
      quotes,
    });
  });

  // 2. Live Keyless Overhead Flight Radar Proxy (ADSB.lol)
  app.get('/api/flights/nearby', async (req, res) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    const dist = Math.max(5, Math.min(100, Number(req.query.dist) || 25));

    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
      res.status(400).json({ error: 'Valid latitude and longitude are required.' });
      return;
    }

    const cacheKey = `nearby:${lat.toFixed(2)}:${lon.toFixed(2)}:${Math.round(dist)}`;
    const cached = flightCache.get(cacheKey);
    if (cached && Date.now() - cached.fetchedAt < FLIGHT_CACHE_TTL_MS) {
      res.json(cached.payload);
      return;
    }

    try {
      const adsbUrl = `https://api.adsb.lol/v2/lat/${lat.toFixed(4)}/lon/${lon.toFixed(4)}/dist/${Math.round(dist)}`;
      const upstream = await fetchWithTimeout(adsbUrl, 6000);
      if (!upstream.ok) {
        throw new Error(`ADSB.lol HTTP ${upstream.status}`);
      }
      const data = (await upstream.json()) as { ac?: Array<Record<string, unknown>> };
      const list = Array.isArray(data.ac) ? data.ac : [];
      const aircraft = list
        .map((row) => normalizeAdsbAircraft(row, lat, lon))
        .filter((a) => !a.onGround && a.callsign.length > 0)
        .sort((a, b) => (a.distanceNm ?? 999) - (b.distanceNm ?? 999))
        .slice(0, 8);

      const payload = {
        source: 'ADSB.lol',
        fetchedAtIso: new Date().toISOString(),
        radiusNm: Math.round(dist),
        count: aircraft.length,
        aircraft,
      };
      setBoundedCache(flightCache, cacheKey, { fetchedAt: Date.now(), payload });
      res.json(payload);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to reach ADSB.lol',
        aircraft: [],
      });
    }
  });

  // 3. Live Keyless Flight Callsign Lookup Proxy (ADSB.lol)
  app.get('/api/flights/callsign', async (req, res) => {
    const rawCode = typeof req.query.code === 'string' ? req.query.code.trim().toUpperCase() : '';
    if (!/^[A-Z0-9]{2,8}$/.test(rawCode)) {
      res.status(400).json({ error: 'Enter a valid ICAO flight callsign (e.g. DAL402, UAL128).' });
      return;
    }

    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    const hasRef = Number.isFinite(lat) && Number.isFinite(lon);

    try {
      const adsbUrl = `https://api.adsb.lol/v2/callsign/${encodeURIComponent(rawCode)}`;
      const upstream = await fetchWithTimeout(adsbUrl, 6000);
      if (!upstream.ok) {
        throw new Error(`ADSB.lol HTTP ${upstream.status}`);
      }
      const data = (await upstream.json()) as { ac?: Array<Record<string, unknown>> };
      const list = Array.isArray(data.ac) ? data.ac : [];
      const match =
        list.length > 0
          ? normalizeAdsbAircraft(list[0], hasRef ? lat : undefined, hasRef ? lon : undefined)
          : null;

      res.json({
        source: 'ADSB.lol',
        query: rawCode,
        fetchedAtIso: new Date().toISOString(),
        flight: match,
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to query flight callsign',
        flight: null,
      });
    }
  });

  // 4. SSRF-Guarded RSS / Atom + Hyperlocal Google News Geo Proxy
  app.get('/api/rss', async (req, res) => {
    const geoRaw = typeof req.query.geo === 'string' ? req.query.geo.trim() : '';
    const presetKey = typeof req.query.preset === 'string' ? req.query.preset.trim().toLowerCase() : '';
    const customUrlRaw = typeof req.query.url === 'string' ? req.query.url.trim() : '';

    let targetUrl: string;
    let sourceLabel = 'RSS Feed';
    let isCustomUrl = false;
    let cacheKey = '';

    if (geoRaw) {
      const safeCity = geoRaw.replace(/[^a-zA-Z0-9 ,.-]/g, '').trim().slice(0, 64);
      if (safeCity.length < 2) {
        res.status(400).json({ error: 'Invalid city name for hyperlocal news.', items: [] });
        return;
      }
      targetUrl = `https://news.google.com/rss/headlines/section/geo/${encodeURIComponent(
        safeCity
      )}?hl=en-US&gl=US&ceid=US:en`;
      sourceLabel = `Local · ${safeCity}`;
      cacheKey = `geo:${safeCity.toLowerCase()}`;
    } else if (customUrlRaw) {
      isCustomUrl = true;
      try {
        const validated = await assertPublicHttpsUrl(customUrlRaw);
        targetUrl = validated.toString();
        sourceLabel = validated.hostname.replace(/^www\./, '');
        cacheKey = `url:${targetUrl}`;
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Invalid custom RSS feed URL',
          items: [],
        });
        return;
      }
    } else {
      const preset = CURATED_RSS_FEEDS[presetKey] ?? CURATED_RSS_FEEDS.npr;
      targetUrl = preset.url;
      sourceLabel = preset.name;
      cacheKey = `preset:${presetKey || 'npr'}`;
    }

    const cached = rssCache.get(cacheKey);
    if (cached && Date.now() - cached.fetchedAt < RSS_CACHE_TTL_MS) {
      res.json(cached.payload);
      return;
    }

    try {
      // Custom user URLs forbid redirects to prevent SSRF redirect bypass; curated & Google Geo endpoints allow standard 301s.
      const upstream = await fetchWithTimeout(targetUrl, 6500, isCustomUrl);
      if (!upstream.ok) {
        throw new Error(`Feed HTTP ${upstream.status}`);
      }
      const rawText = await readResponseTextBounded(upstream, 600_000);
      const parsedItems = parseRssOrAtomXml(rawText, sourceLabel);
      const items = geoRaw
        ? parsedItems.map((item) => {
            // Google News appends " - Publisher" to headline titles; preserve clean headline & extract publisher
            const dashIdx = item.title.lastIndexOf(' - ');
            if (dashIdx > 12 && dashIdx < item.title.length - 3) {
              return {
                ...item,
                title: item.title.slice(0, dashIdx).trim(),
                source: item.title.slice(dashIdx + 3).trim(),
              };
            }
            return { ...item, source: sourceLabel };
          })
        : parsedItems;

      const payload = {
        source: sourceLabel,
        isLocal: Boolean(geoRaw),
        fetchedAtIso: new Date().toISOString(),
        items,
      };
      setBoundedCache(rssCache, cacheKey, { fetchedAt: Date.now(), payload });
      res.json(payload);
    } catch (err) {
      if (cached) {
        res.json({ ...(cached.payload as Record<string, unknown>), stale: true });
        return;
      }
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to load RSS feed',
        source: sourceLabel,
        items: [],
      });
    }
  });

  // 5. Keyless Live Sports Scoreboard Proxy (ESPN Public JSON API)
  app.get('/api/sports', async (req, res) => {
    const leagueKey =
      typeof req.query.league === 'string' ? req.query.league.trim().toLowerCase() : 'nba';
    const meta = ESPN_LEAGUES[leagueKey];
    if (!meta) {
      res.status(400).json({
        error: 'Unsupported league. Choose nfl, nba, mlb, nhl, mls, epl, or ncaaf.',
        games: [],
      });
      return;
    }

    const cacheKey = `sports:${leagueKey}`;
    const cached = sportsCache.get(cacheKey);
    if (cached && Date.now() - cached.fetchedAt < SPORTS_CACHE_TTL_MS) {
      res.json(cached.payload);
      return;
    }

    try {
      const espnUrl = `https://site.api.espn.com/apis/site/v2/sports/${meta.path}/scoreboard`;
      const upstream = await fetchWithTimeout(espnUrl, 6500);
      if (!upstream.ok) {
        throw new Error(`ESPN HTTP ${upstream.status}`);
      }
      const data = (await upstream.json()) as { events?: Array<Record<string, unknown>> };
      const rawEvents = Array.isArray(data.events) ? data.events : [];
      const games = rawEvents
        .map((ev) => normalizeEspnEvent(ev, leagueKey))
        .filter((g): g is SportsGameResponseItem => g !== null)
        .sort((a, b) => {
          const rank = { in: 0, pre: 1, post: 2 };
          return rank[a.state] - rank[b.state];
        })
        .slice(0, 12);

      const payload = {
        league: leagueKey,
        leagueName: meta.name,
        source: 'ESPN Public API',
        fetchedAtIso: new Date().toISOString(),
        games,
      };
      setBoundedCache(sportsCache, cacheKey, { fetchedAt: Date.now(), payload });
      res.json(payload);
    } catch (err) {
      if (cached) {
        res.json({ ...(cached.payload as Record<string, unknown>), stale: true });
        return;
      }
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to reach ESPN scoreboard',
        league: leagueKey,
        leagueName: meta.name,
        games: [],
      });
    }
  });

  // Mount Vite dev middleware in development, or static dist/ in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MediaThang server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
