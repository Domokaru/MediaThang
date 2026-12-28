package app.mediathang.companion

import android.content.Context
import android.speech.tts.TextToSpeech
import org.json.JSONArray
import org.json.JSONObject
import org.xmlpull.v1.XmlPullParser
import org.xmlpull.v1.XmlPullParserFactory
import java.io.StringReader
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.URL
import java.net.URLEncoder
import java.util.Locale
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * MediaThang On-Device Feed Relay for Android 14.
 * Fetches live Weather, Alpha Vantage Stocks, ADSB.lol Flights, ESPN Sports,
 * Google News Geo RSS / Custom RSS, Home Assistant Webhooks, and speaks headlines
 * via Android TextToSpeech over car stereo A2DP.
 */
class InfoFeedsRelay(private val context: Context) {

    private var tts: TextToSpeech? = null

    @Volatile
    private var ttsReady = false

    init {
        tts = TextToSpeech(context.applicationContext) { status ->
            if (status == TextToSpeech.SUCCESS) {
                ttsReady = true
                tts?.language = Locale.US
            }
        }
    }

    private data class CacheItem(val expiresAt: Long, val payload: JSONObject)
    private val cache = LinkedHashMap<String, CacheItem>(32, 0.75f, true)

    fun shutdown() {
        runCatching {
            tts?.stop()
            tts?.shutdown()
        }
    }

    fun handleRpc(method: String, params: JSONObject): JSONObject {
        return when (method) {
            "feeds.weather" -> fetchWeather(params)
            "feeds.stocks" -> fetchStocks(params)
            "feeds.flights.nearby" -> fetchNearbyFlights(params)
            "feeds.flights.callsign" -> fetchFlightByCallsign(params)
            "feeds.sports" -> fetchSports(params)
            "feeds.rss" -> fetchRss(params)
            "feeds.tts.speak" -> speakHeadline(params)
            "feeds.home_assistant.webhook" -> triggerHomeAssistantWebhook(params)
            else -> throw IllegalArgumentException("Unsupported feed method: $method")
        }
    }

    private fun getCached(key: String): JSONObject? {
        val now = System.currentTimeMillis()
        synchronized(cache) {
            val item = cache[key]
            if (item != null && item.expiresAt > now) return item.payload
            return null
        }
    }

    private fun getStale(key: String): JSONObject? = synchronized(cache) { cache[key]?.payload }

    private fun putCached(key: String, ttlMs: Long, payload: JSONObject) {
        synchronized(cache) {
            if (cache.size >= 40) {
                val eldest = cache.keys.firstOrNull()
                if (eldest != null) cache.remove(eldest)
            }
            cache[key] = CacheItem(System.currentTimeMillis() + ttlMs, payload)
        }
    }

    private fun fetchWeather(params: JSONObject): JSONObject {
        val lat = params.optDouble("lat", 47.6062).coerceIn(-90.0, 90.0)
        val lon = params.optDouble("lon", -122.3321).coerceIn(-180.0, 180.0)
        val unit = if (params.optString("unit") == "celsius") "celsius" else "fahrenheit"
        val windUnit = if (unit == "fahrenheit") "mph" else "kmh"
        val key = "weather:$lat:$lon:$unit"
        getCached(key)?.let { return it }

        val url = "https://api.open-meteo.com/v1/forecast" +
            "?latitude=$lat&longitude=$lon" +
            "&current=temperature_2m,weather_code,wind_speed_10m,wind_direction_10m" +
            "&hourly=temperature_2m,precipitation_probability,weather_code" +
            "&daily=sunrise,sunset" +
            "&temperature_unit=$unit&wind_speed_unit=$windUnit&forecast_days=2&timezone=auto"
        return try {
            val json = JSONObject(httpGet(url, allowRedirects = false))
            putCached(key, 10 * 60_000L, json)
            json
        } catch (e: Exception) {
            getStale(key) ?: throw e
        }
    }

    fun clearStocksCache() {
        synchronized(cache) {
            val keysToRemove = cache.keys.filter { it.startsWith("stocks:") }
            for (k in keysToRemove) {
                cache.remove(k)
            }
        }
    }

    private fun resolveAlphaVantageKey(): String {
        val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val saved = prefs.getString(PREF_ALPHA_VANTAGE_KEY, "").orEmpty().trim()
        if (saved.isNotEmpty()) return saved
        return BuildConfig.ALPHA_VANTAGE_API_KEY.trim()
    }

    private fun fetchStocks(params: JSONObject): JSONObject {
        val rawList = mutableListOf<String>()
        val symArray = params.optJSONArray("symbols")
        if (symArray != null) {
            for (i in 0 until symArray.length()) {
                rawList.add(symArray.optString(i))
            }
        } else {
            rawList.addAll(params.optString("symbols", "AAPL,NVDA,SPY").split(","))
        }
        val symbols = rawList
            .map { it.trim().uppercase(Locale.US) }
            .filter { SYMBOL_REGEX.matches(it) }
            .distinct()
            .take(5)
        val key = "stocks:${symbols.joinToString(",")}"
        getCached(key)?.let { return it }

        val apiKey = resolveAlphaVantageKey()
        val nowIso = java.time.Instant.now().toString()
        if (apiKey.isBlank()) {
            return JSONObject().apply {
                put("configured", false)
                put("mode", "demo")
                put("notice", "Open MediaThang on your phone to enter your free Alpha Vantage API key")
                put("fetchedAtIso", nowIso)
                put("quotes", JSONArray())
            }
        }

        val quotes = JSONArray()
        for (sym in symbols) {
            runCatching {
                val url = "https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=" +
                    URLEncoder.encode(sym, "UTF-8") + "&apikey=" + URLEncoder.encode(apiKey, "UTF-8")
                val body = JSONObject(httpGet(url, allowRedirects = false))
                val q = body.optJSONObject("Global Quote") ?: return@runCatching
                val price = q.optString("05. price").toDoubleOrNull() ?: return@runCatching
                val change = q.optString("09. change").toDoubleOrNull() ?: 0.0
                val changePct = q.optString("10. change percent").replace("%", "").toDoubleOrNull() ?: 0.0
                val high = q.optString("03. high").toDoubleOrNull() ?: price
                val low = q.optString("04. low").toDoubleOrNull() ?: price
                val spark = JSONArray()
                val base = (price - change).coerceAtLeast(1.0)
                for (pt in 0..9) {
                    val t = pt / 9.0
                    val v = if (pt == 9) price else base + change * t
                    spark.put(kotlin.math.round(v * 100.0) / 100.0)
                }
                quotes.put(
                    JSONObject().apply {
                        put("symbol", q.optString("01. symbol", sym))
                        put("price", price)
                        put("change", change)
                        put("changePercent", changePct)
                        put("high", high)
                        put("low", low)
                        put("latestTradingDay", q.optString("07. latest trading day", ""))
                        put("sparkline", spark)
                        put("source", "alpha_vantage")
                    }
                )
            }
        }
        val result = JSONObject().apply {
            put("configured", true)
            put("mode", "live")
            put("notice", JSONObject.NULL)
            put("fetchedAtIso", nowIso)
            put("quotes", quotes)
        }
        if (quotes.length() > 0) {
            putCached(key, 15 * 60_000L, result)
        }
        return result
    }

    private fun fetchNearbyFlights(params: JSONObject): JSONObject {
        val lat = params.optDouble("lat", 47.6062).coerceIn(-90.0, 90.0)
        val lon = params.optDouble("lon", -122.3321).coerceIn(-180.0, 180.0)
        val dist = params.optInt("dist", 25).coerceIn(5, 100)
        val key = "flights:$lat:$lon:$dist"
        getCached(key)?.let { return it }

        return try {
            val url = "https://api.adsb.lol/v2/lat/$lat/lon/$lon/dist/$dist"
            val body = JSONObject(httpGet(url, allowRedirects = false))
            val acList = body.optJSONArray("ac") ?: JSONArray()
            val mapped = mutableListOf<Pair<Double, JSONObject>>()

            for (i in 0 until acList.length()) {
                val ac = acList.optJSONObject(i) ?: continue
                val aLat = ac.optDouble("lat", Double.NaN)
                val aLon = ac.optDouble("lon", Double.NaN)
                if (aLat.isNaN() || aLon.isNaN()) continue
                val dNm = haversineNm(lat, lon, aLat, aLon)
                val item = JSONObject().apply {
                    put("hex", ac.optString("hex", "ac-$i"))
                    put("callsign", ac.optString("flight", "").trim().ifEmpty { ac.optString("r", "UNKNOWN") })
                    put("aircraftType", ac.optString("t", "AIRCRAFT"))
                    put("registration", ac.optString("r", ""))
                    put("altitudeFt", ac.optInt("alt_baro", 0))
                    put("groundSpeedKt", ac.optInt("gs", 0))
                    put("headingDeg", ac.optInt("track", 0))
                    put("distanceNm", (dNm * 10).toInt() / 10.0)
                    put("lat", aLat)
                    put("lon", aLon)
                }
                mapped.add(dNm to item)
            }

            val top3 = JSONArray()
            mapped.sortedBy { it.first }.take(3).forEach { top3.put(it.second) }

            val result = JSONObject().apply {
                put("source", "ADSB.lol")
                put("fetchedAtIso", java.time.Instant.now().toString())
                put("radiusNm", dist)
                put("count", top3.length())
                put("aircraft", top3)
            }
            putCached(key, 60_000L, result)
            result
        } catch (e: Exception) {
            getStale(key) ?: throw e
        }
    }

    private fun fetchFlightByCallsign(params: JSONObject): JSONObject {
        val raw = params.optString("code", "").ifBlank { params.optString("callsign", "") }
            .trim()
            .uppercase(Locale.US)
        if (!CALLSIGN_REGEX.matches(raw)) {
            throw IllegalArgumentException("Invalid flight callsign")
        }
        val url = "https://api.adsb.lol/v2/callsign/${URLEncoder.encode(raw, "UTF-8")}"
        val body = JSONObject(httpGet(url, allowRedirects = false))
        val ac = body.optJSONArray("ac")?.optJSONObject(0)
        return JSONObject().apply {
            put("source", "ADSB.lol")
            put("fetchedAtIso", java.time.Instant.now().toString())
            if (ac == null) {
                put("flight", JSONObject.NULL)
            } else {
                put(
                    "flight",
                    JSONObject().apply {
                        put("hex", ac.optString("hex", raw))
                        put("callsign", ac.optString("flight", raw).trim().ifEmpty { raw })
                        put("aircraftType", ac.optString("t", "AIRCRAFT"))
                        put("registration", ac.optString("r", ""))
                        put("altitudeFt", ac.optInt("alt_baro", 0))
                        put("groundSpeedKt", ac.optInt("gs", 0))
                        put("headingDeg", ac.optInt("track", 0))
                        put("lat", ac.optDouble("lat", 0.0))
                        put("lon", ac.optDouble("lon", 0.0))
                    }
                )
            }
        }
    }

    private fun fetchSports(params: JSONObject): JSONObject {
        val leagueId = params.optString("league", "nba").lowercase(Locale.US)
        val meta = ESPN_LEAGUES[leagueId] ?: ESPN_LEAGUES["nba"]!!
        val key = "sports:$leagueId"
        getCached(key)?.let { return it }

        return try {
            val url = "https://site.api.espn.com/apis/site/v2/sports/${meta.first}/scoreboard"
            val body = JSONObject(httpGet(url, allowRedirects = false))
            val events = body.optJSONArray("events") ?: JSONArray()
            val games = JSONArray()

            for (i in 0 until minOf(events.length(), 12)) {
                val ev = events.optJSONObject(i) ?: continue
                val comp = ev.optJSONArray("competitions")?.optJSONObject(0) ?: continue
                val competitors = comp.optJSONArray("competitors") ?: continue
                var home: JSONObject? = null
                var away: JSONObject? = null
                for (cIdx in 0 until competitors.length()) {
                    val c = competitors.optJSONObject(cIdx) ?: continue
                    if (c.optString("homeAway") == "home") home = c else away = c
                }
                if (home == null || away == null) continue
                val stType = ev.optJSONObject("status")?.optJSONObject("type")
                val stateRaw = stType?.optString("state", "pre") ?: "pre"
                val state = when (stateRaw) {
                    "in", "post", "pre" -> stateRaw
                    else -> "pre"
                }
                val broadcast = comp.optJSONArray("broadcasts")
                    ?.optJSONObject(0)
                    ?.optJSONArray("names")
                    ?.optString(0, "")
                    .orEmpty()

                games.put(
                    JSONObject().apply {
                        put("id", ev.optString("id", "$leagueId-$i"))
                        put("league", leagueId)
                        put("state", state)
                        put("statusText", stType?.optString("shortDetail", "Scheduled") ?: "Scheduled")
                        put("startTimeIso", ev.optString("date", ""))
                        put("broadcast", broadcast)
                        put("away", mapTeam(away))
                        put("home", mapTeam(home))
                    }
                )
            }

            val result = JSONObject().apply {
                put("league", leagueId)
                put("leagueName", meta.second)
                put("source", "ESPN Live")
                put("fetchedAtIso", java.time.Instant.now().toString())
                put("games", games)
            }
            putCached(key, 45_000L, result)
            result
        } catch (e: Exception) {
            getStale(key) ?: throw e
        }
    }

    private fun mapTeam(comp: JSONObject): JSONObject {
        val t = comp.optJSONObject("team") ?: JSONObject()
        return JSONObject().apply {
            put("abbr", t.optString("abbreviation", "TBD"))
            put("name", t.optString("shortDisplayName", t.optString("displayName", "Team")))
            put("score", comp.optString("score", "0"))
            put("winner", comp.optBoolean("winner", false))
            val color = t.optString("color", "")
            if (color.isNotBlank()) put("color", "#$color")
        }
    }

    private fun fetchRss(params: JSONObject): JSONObject {
        val geo = params.optString("geo", "").replace(Regex("[^a-zA-Z0-9 ,.-]"), "").trim().take(60)
        val preset = params.optString("preset", "npr")
        val customUrl = params.optString("url", "").trim()

        val feedUrl: String
        val feedLabel: String
        val allowRedirects: Boolean

        if (geo.isNotEmpty()) {
            feedUrl = "https://news.google.com/rss/headlines/section/geo/${URLEncoder.encode(geo, "UTF-8")}?hl=en-US&gl=US&ceid=US:en"
            feedLabel = "Local · $geo"
            allowRedirects = true
        } else if (customUrl.isNotEmpty()) {
            validatePublicHttpsUrl(customUrl)
            feedUrl = customUrl
            feedLabel = "Custom RSS"
            allowRedirects = false
        } else {
            val selected = CURATED_RSS[preset] ?: CURATED_RSS["npr"]!!
            feedUrl = selected.first
            feedLabel = selected.second
            allowRedirects = true
        }

        val key = "rss:$feedUrl"
        getCached(key)?.let { return it }

        return try {
            val xml = httpGet(feedUrl, allowRedirects = allowRedirects)
            val items = parseRssXml(xml, geo.isNotEmpty(), feedLabel)
            val result = JSONObject().apply {
                put("source", feedLabel)
                put("isLocal", geo.isNotEmpty())
                put("fetchedAtIso", java.time.Instant.now().toString())
                put("items", items)
            }
            putCached(key, 120_000L, result)
            result
        } catch (e: Exception) {
            getStale(key) ?: throw e
        }
    }

    private fun parseRssXml(xml: String, extractPublisher: Boolean, defaultSource: String): JSONArray {
        val factory = XmlPullParserFactory.newInstance()
        factory.isNamespaceAware = false
        val parser = factory.newPullParser()
        parser.setInput(StringReader(xml))

        val items = JSONArray()
        var inItem = false
        var tag = ""
        var title = ""
        var summary = ""
        var link = ""
        var pubDate = ""
        var sourceName = ""

        var eventType = parser.eventType
        while (eventType != XmlPullParser.END_DOCUMENT && items.length() < 15) {
            when (eventType) {
                XmlPullParser.START_TAG -> {
                    tag = parser.name.lowercase(Locale.US)
                    if (tag == "item" || tag == "entry") {
                        inItem = true
                        title = ""
                        summary = ""
                        link = ""
                        pubDate = ""
                        sourceName = ""
                    } else if (inItem && tag == "link" && link.isEmpty()) {
                        val href = parser.getAttributeValue(null, "href")
                        if (!href.isNullOrBlank()) link = href
                    }
                }
                XmlPullParser.TEXT -> {
                    if (inItem) {
                        val txt = parser.text ?: ""
                        when (tag) {
                            "title" -> title += txt
                            "description", "summary", "content" -> if (summary.length < 600) summary += txt
                            "link" -> if (link.isEmpty()) link += txt
                            "pubdate", "updated" -> pubDate += txt
                            "source" -> sourceName += txt
                        }
                    }
                }
                XmlPullParser.END_TAG -> {
                    val endTag = parser.name.lowercase(Locale.US)
                    if (endTag == "item" || endTag == "entry") {
                        inItem = false
                        var cleanTitle = title.trim()
                        var publisher = sourceName.trim()
                        if (extractPublisher && publisher.isEmpty() && cleanTitle.contains(" - ")) {
                            val idx = cleanTitle.lastIndexOf(" - ")
                            if (idx > 6) {
                                publisher = cleanTitle.substring(idx + 3).trim()
                                cleanTitle = cleanTitle.substring(0, idx).trim()
                            }
                        }
                        var cleanSummary = summary
                            .replace(Regex("<[^>]+>"), " ")
                            .replace("&amp;", "&")
                            .replace("&quot;", "\"")
                            .replace("&#39;", "'")
                            .replace("&apos;", "'")
                            .replace("&nbsp;", " ")
                            .replace(Regex("View Full Coverage on Google News", RegexOption.IGNORE_CASE), "")
                            .replace(Regex("\\bComments\\b", RegexOption.IGNORE_CASE), "")
                            .replace(Regex("https?://\\S+", RegexOption.IGNORE_CASE), "")
                            .replace(Regex("\\s+"), " ")
                            .trim()
                        if (cleanSummary.equals(cleanTitle, ignoreCase = true)) {
                            cleanSummary = ""
                        } else if (cleanTitle.length > 12 && cleanSummary.startsWith(cleanTitle, ignoreCase = true)) {
                            cleanSummary = cleanSummary.substring(cleanTitle.length)
                                .trimStart(' ', '-', '–', '—', ':', '|', '·')
                                .trim()
                        }
                        if (cleanSummary.length < 18) cleanSummary = ""
                        if (cleanTitle.isNotEmpty()) {
                            items.put(
                                JSONObject().apply {
                                    put("id", "rss-${items.length()}")
                                    put("title", cleanTitle)
                                    put("summary", cleanSummary.take(240))
                                    put("link", link.trim())
                                    put("publishedAt", pubDate.trim())
                                    put("source", publisher.ifEmpty { defaultSource })
                                }
                            )
                        }
                    }
                    tag = ""
                }
            }
            eventType = parser.next()
        }
        return items
    }

    private fun speakHeadline(params: JSONObject): JSONObject {
        val text = params.optString("text", "").trim().take(280)
        if (ttsReady && text.isNotEmpty()) {
            tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "mt-${System.currentTimeMillis()}")
        }
        return JSONObject().put("spoken", ttsReady && text.isNotEmpty())
    }

    private fun triggerHomeAssistantWebhook(params: JSONObject): JSONObject {
        val webhookUrl = params.optString("url", "").trim()
        if (!webhookUrl.startsWith("https://")) {
            throw IllegalArgumentException("Home Assistant webhook must use https://")
        }
        val conn = (URL(webhookUrl).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 5000
            readTimeout = 5000
            instanceFollowRedirects = false
            doOutput = true
            setRequestProperty("Content-Type", "application/json")
            setRequestProperty("User-Agent", "MediaThang-Companion/1.0")
        }
        return try {
            conn.outputStream.use { it.write("{\"source\":\"mediathang\"}".toByteArray()) }
            val code = conn.responseCode
            JSONObject().put("ok", code in 200..299).put("status", code)
        } finally {
            conn.disconnect()
        }
    }

    private fun validatePublicHttpsUrl(rawUrl: String) {
        val parsed = URL(rawUrl)
        if (parsed.protocol != "https") throw IllegalArgumentException("Only HTTPS URLs are permitted")
        val addrs = InetAddress.getAllByName(parsed.host)
        for (addr in addrs) {
            if (addr.isAnyLocalAddress || addr.isLoopbackAddress || addr.isLinkLocalAddress || addr.isSiteLocalAddress) {
                throw IllegalArgumentException("Private or loopback addresses are blocked")
            }
        }
    }

    private fun httpGet(urlStr: String, allowRedirects: Boolean): String {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = 6000
            readTimeout = 6000
            instanceFollowRedirects = allowRedirects
            setRequestProperty("User-Agent", "MediaThang-Companion/1.0 (Android 14)")
            setRequestProperty("Accept", "application/json, application/rss+xml, application/xml, text/xml")
        }
        return try {
            val code = conn.responseCode
            if (code !in 200..299) throw IllegalStateException("HTTP $code")
            conn.inputStream.bufferedReader().use { reader ->
                val buf = CharArray(8192)
                val sb = StringBuilder()
                var read: Int
                while (reader.read(buf).also { read = it } != -1) {
                    if (sb.length + read > 600_000) {
                        throw IllegalStateException("Response exceeds 600KB safety limit")
                    }
                    sb.append(buf, 0, read)
                }
                sb.toString()
            }
        } finally {
            conn.disconnect()
        }
    }

    private fun haversineNm(lat1: Double, lon1: Double, lat2: Double, lon2: Double): Double {
        val rNm = 3440.065
        val dLat = Math.toRadians(lat2 - lat1)
        val dLon = Math.toRadians(lon2 - lon1)
        val a = sin(dLat / 2).pow(2) +
            cos(Math.toRadians(lat1)) * cos(Math.toRadians(lat2)) * sin(dLon / 2).pow(2)
        return 2 * rNm * atan2(sqrt(a), sqrt(1 - a))
    }

    companion object {
        const val PREFS_NAME = "mediathang_secure_prefs"
        const val PREF_ALPHA_VANTAGE_KEY = "alpha_vantage_api_key"

        private val SYMBOL_REGEX = Regex("^[A-Z0-9.\\-]{1,10}$")
        private val CALLSIGN_REGEX = Regex("^[A-Z0-9]{2,10}$")

        private val ESPN_LEAGUES = mapOf(
            "nfl" to ("football/nfl" to "NFL"),
            "nba" to ("basketball/nba" to "NBA"),
            "mlb" to ("baseball/mlb" to "MLB"),
            "nhl" to ("hockey/nhl" to "NHL"),
            "mls" to ("soccer/usa.1" to "MLS"),
            "epl" to ("soccer/eng.1" to "Premier League"),
            "ncaaf" to ("football/college-football" to "NCAAF"),
        )

        private val CURATED_RSS = mapOf(
            "npr" to ("https://feeds.npr.org/1001/rss.xml" to "NPR News"),
            "bbc" to ("https://feeds.bbci.co.uk/news/world/rss.xml" to "BBC World"),
            "hn" to ("https://hnrss.org/frontpage" to "Hacker News"),
            "espn" to ("https://www.espn.com/espn/rss/news" to "ESPN Top"),
            "verge" to ("https://www.theverge.com/rss/index.xml" to "The Verge"),
            "ars" to ("https://feeds.arstechnica.com/arstechnica/index" to "Ars Technica"),
            "nasa" to ("https://www.nasa.gov/rss/dyn/breaking_news.rss" to "NASA Breaking"),
        )
    }
}
