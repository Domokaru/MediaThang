package app.mediathang.companion

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import org.xmlpull.v1.XmlPullParser
import org.xmlpull.v1.XmlPullParserFactory
import java.io.ByteArrayOutputStream
import java.io.StringReader
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.URL
import java.net.URLEncoder
import java.util.Locale
import java.util.concurrent.Callable
import java.util.concurrent.Executors
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.ln
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.math.tan

/**
 * MediaThang On-Device Feed Relay for Android 14.
 * Fetches live Weather + RainViewer Local Radar, Alpha Vantage Stocks, ADSB.lol Flights,
 * ESPN Sports, Google News Geo RSS / Curated & Custom RSS, and Home Assistant Webhooks.
 */
class InfoFeedsRelay(private val context: Context) {

    private data class CacheItem(val expiresAt: Long, val payload: JSONObject)
    private val cache = LinkedHashMap<String, CacheItem>(48, 0.75f, true)
    private val tilePool = Executors.newFixedThreadPool(6)

    fun shutdown() {
        runCatching { tilePool.shutdownNow() }
        synchronized(cache) {
            cache.clear()
        }
    }

    fun handleRpc(method: String, params: JSONObject): JSONObject {
        return when (method) {
            "feeds.weather" -> fetchWeather(params)
            "feeds.weather.radar" -> fetchWeatherRadar(params)
            "feeds.geocode" -> fetchGeocode(params)
            "feeds.stocks" -> fetchStocks(params)
            "feeds.flights.nearby" -> fetchNearbyFlights(params)
            "feeds.flights.callsign" -> fetchFlightByCallsign(params)
            "feeds.flights.map" -> fetchFlightMap(params)
            "feeds.sports" -> fetchSports(params)
            "feeds.rss" -> fetchRss(params)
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

    /**
     * Pulls a local rain radar composite on demand whenever the user taps Radar on Car Thing:
     * composites a 3x2 ESRI Dark basemap mosaic + RainViewer live precipitation overlay in parallel,
     * draws a glowing cyan location pin, and returns a compact JPEG Base64 image over SPP.
     */
    private fun fetchWeatherRadar(params: JSONObject): JSONObject {
        val lat = params.optDouble("lat", 47.6062).coerceIn(-85.0, 85.0)
        val lon = params.optDouble("lon", -122.3321).coerceIn(-180.0, 180.0)
        // RainViewer free public Weather Maps API enforces max zoom level 7
        val zoom = params.optInt("zoom", 7).coerceIn(4, 7)
        val force = params.optBoolean("force", false)
        val cacheKey = "radar:${"%.2f".format(Locale.US, lat)}:${"%.2f".format(Locale.US, lon)}:$zoom"
        if (!force) {
            getCached(cacheKey)?.let { return it }
        }

        return try {
            val mapsJson = JSONObject(
                httpGet("https://api.rainviewer.com/public/weather-maps.json", allowRedirects = true)
            )
            val host = mapsJson.optString("host", "https://tilecache.rainviewer.com").trimEnd('/')
            val pastFrames = mapsJson.optJSONObject("radar")?.optJSONArray("past")
            if (pastFrames == null || pastFrames.length() == 0) {
                throw IllegalStateException("No live radar frames available")
            }
            val latest = pastFrames.getJSONObject(pastFrames.length() - 1)
            val radarPath = latest.optString("path", "")
            val radarTimeSec = latest.optLong("time", System.currentTimeMillis() / 1000L)
            if (radarPath.isBlank()) throw IllegalStateException("Radar tile path missing")

            val nInt = 1 shl zoom
            val n = nInt.toDouble()
            val exactX = ((lon + 180.0) / 360.0) * n
            val latRad = Math.toRadians(lat)
            val exactY = ((1.0 - ln(tan(latRad) + 1.0 / cos(latRad)) / Math.PI) / 2.0) * n
            val centerTileX = floor(exactX).toInt()
            val centerTileY = floor(exactY).toInt()

            val startX = centerTileX - 1
            val startY = (if (exactY - centerTileY >= 0.5) centerTileY else centerTileY - 1)
                .coerceIn(0, (nInt - 2).coerceAtLeast(0))

            data class RadarCellFutures(
                val col: Int,
                val row: Int,
                val base: java.util.concurrent.Future<ByteArray?>,
                val ref: java.util.concurrent.Future<ByteArray?>,
                val radar: java.util.concurrent.Future<ByteArray?>
            )
            val cellFutures = ArrayList<RadarCellFutures>(6)
            for (row in 0 until 2) {
                for (col in 0 until 3) {
                    val tx = ((startX + col) % nInt + nInt) % nInt
                    val ty = (startY + row).coerceIn(0, nInt - 1)
                    val baseUrl = "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/$zoom/$ty/$tx"
                    val refUrl = "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/$zoom/$ty/$tx"
                    val radarUrl = "$host$radarPath/256/$zoom/$tx/$ty/2/1_1.png"
                    cellFutures.add(
                        RadarCellFutures(
                            col = col,
                            row = row,
                            base = tilePool.submit(Callable { runCatching { httpGetBytes(baseUrl) }.getOrNull() }),
                            ref = tilePool.submit(Callable { runCatching { httpGetBytes(refUrl) }.getOrNull() }),
                            radar = tilePool.submit(Callable { runCatching { httpGetBytes(radarUrl) }.getOrNull() })
                        )
                    )
                }
            }

            val mosaic = Bitmap.createBitmap(768, 512, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(mosaic)
            canvas.drawColor(Color.parseColor("#0B111A"))

            val radarPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                alpha = 205
            }

            for (cell in cellFutures) {
                val left = cell.col * 256f
                val top = cell.row * 256f
                runCatching { cell.base.get() }.getOrNull()?.let { bytes ->
                    BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.let { bmp ->
                        canvas.drawBitmap(bmp, left, top, null)
                        bmp.recycle()
                    }
                }
                runCatching { cell.ref.get() }.getOrNull()?.let { bytes ->
                    BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.let { bmp ->
                        canvas.drawBitmap(bmp, left, top, null)
                        bmp.recycle()
                    }
                }
                runCatching { cell.radar.get() }.getOrNull()?.let { bytes ->
                    BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.let { bmp ->
                        canvas.drawBitmap(bmp, left, top, radarPaint)
                        bmp.recycle()
                    }
                }
            }

            // Draw glowing user location crosshair pin
            val pinX = ((exactX - startX) * 256.0).toFloat().coerceIn(24f, 744f)
            val pinY = ((exactY - startY) * 256.0).toFloat().coerceIn(24f, 488f)
            val haloPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.argb(90, 44, 227, 245)
                style = Paint.Style.FILL
            }
            val ringPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.parseColor("#2CE3F5")
                style = Paint.Style.STROKE
                strokeWidth = 4f
            }
            val dotPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.WHITE
                style = Paint.Style.FILL
            }
            canvas.drawCircle(pinX, pinY, 20f, haloPaint)
            canvas.drawCircle(pinX, pinY, 12f, ringPaint)
            canvas.drawCircle(pinX, pinY, 5.5f, dotPaint)

            val scaled = Bitmap.createScaledBitmap(mosaic, 576, 384, true)
            mosaic.recycle()
            val out = ByteArrayOutputStream()
            scaled.compress(Bitmap.CompressFormat.JPEG, 76, out)
            scaled.recycle()
            val b64 = Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)

            val result = JSONObject().apply {
                put("source", "RainViewer Weather Maps API")
                put("timestampIso", java.time.Instant.ofEpochSecond(radarTimeSec).toString())
                put("zoom", zoom)
                put("imageBase64", b64)
            }
            putCached(cacheKey, 5 * 60_000L, result)
            result
        } catch (e: Exception) {
            getStale(cacheKey) ?: throw e
        }
    }

    /**
     * Composites a keyless ESRI World Dark Gray Base + Reference map around (lat, lon) in parallel
     * so offline Car Thing hardware renders a real dark geographic map behind overhead flights.
     */
    private fun fetchFlightMap(params: JSONObject): JSONObject {
        val lat = params.optDouble("lat", 47.6062).coerceIn(-85.0, 85.0)
        val lon = params.optDouble("lon", -122.3321).coerceIn(-180.0, 180.0)
        val zoom = params.optInt("zoom", 8).coerceIn(5, 10)
        val cacheKey = "flightmap:${"%.2f".format(Locale.US, lat)}:${"%.2f".format(Locale.US, lon)}:$zoom"
        getCached(cacheKey)?.let { return it }

        return try {
            val nInt = 1 shl zoom
            val n = nInt.toDouble()
            val exactX = ((lon + 180.0) / 360.0) * n
            val latRad = Math.toRadians(lat)
            val exactY = ((1.0 - ln(tan(latRad) + 1.0 / cos(latRad)) / Math.PI) / 2.0) * n
            val cxTile = floor(exactX).toInt()
            val cyTile = floor(exactY).toInt().coerceIn(1, (nInt - 2).coerceAtLeast(1))

            data class MapCell(val dx: Int, val dy: Int, val base: ByteArray?, val ref: ByteArray?)
            val futures = ArrayList<java.util.concurrent.Future<MapCell>>(9)
            for (dy in -1..1) {
                for (dx in -1..1) {
                    val tx = ((cxTile + dx) % nInt + nInt) % nInt
                    val ty = (cyTile + dy).coerceIn(0, nInt - 1)
                    val baseUrl = "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/$zoom/$ty/$tx"
                    val refUrl = "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/$zoom/$ty/$tx"
                    futures.add(tilePool.submit(Callable {
                        MapCell(
                            dx = dx,
                            dy = dy,
                            base = runCatching { httpGetBytes(baseUrl) }.getOrNull(),
                            ref = runCatching { httpGetBytes(refUrl) }.getOrNull()
                        )
                    }))
                }
            }
            val cells = futures.mapNotNull { runCatching { it.get() }.getOrNull() }

            val mosaic = Bitmap.createBitmap(768, 768, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(mosaic)
            canvas.drawColor(Color.parseColor("#071322"))

            for (cell in cells) {
                val left = (cell.dx + 1) * 256f
                val top = (cell.dy + 1) * 256f
                cell.base?.let { bytes ->
                    BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.let { bmp ->
                        canvas.drawBitmap(bmp, left, top, null)
                        bmp.recycle()
                    }
                }
                cell.ref?.let { bytes ->
                    BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.let { bmp ->
                        canvas.drawBitmap(bmp, left, top, null)
                        bmp.recycle()
                    }
                }
            }

            val scaled = Bitmap.createScaledBitmap(mosaic, 512, 512, true)
            mosaic.recycle()
            val out = ByteArrayOutputStream()
            scaled.compress(Bitmap.CompressFormat.JPEG, 74, out)
            scaled.recycle()
            val b64 = Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)

            val result = JSONObject().apply {
                put("source", "ESRI World Dark Gray")
                put("zoom", zoom)
                put("imageBase64", b64)
            }
            putCached(cacheKey, 30 * 60_000L, result)
            result
        } catch (e: Exception) {
            getStale(cacheKey) ?: throw e
        }
    }

    private fun fetchGeocode(params: JSONObject): JSONObject {
        val query = params.optString("query", "").trim().take(64)
        if (query.isEmpty()) throw IllegalArgumentException("City query is empty")
        val url = "https://geocoding-api.open-meteo.com/v1/search?name=" +
            URLEncoder.encode(query, "UTF-8") + "&count=1&language=en&format=json"
        return JSONObject(httpGet(url, allowRedirects = false))
    }

    fun clearStocksCache() {
        synchronized(cache) {
            val keysToRemove = cache.keys.filter { it.startsWith("stocks:") || it.startsWith("stock_sym:") }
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

    private fun isUsMarketHoursOpen(): Boolean {
        val et = java.time.ZonedDateTime.now(java.time.ZoneId.of("America/New_York"))
        val dow = et.dayOfWeek
        if (dow == java.time.DayOfWeek.SATURDAY || dow == java.time.DayOfWeek.SUNDAY) return false
        val minutes = et.hour * 60 + et.minute
        return minutes in (9 * 60 + 30)..(16 * 60)
    }

    private fun fetchStocks(params: JSONObject): JSONObject {
        val rawList = mutableListOf<String>()
        val symArray = params.optJSONArray("symbols")
        if (symArray != null) {
            for (i in 0 until symArray.length()) {
                rawList.add(symArray.optString(i))
            }
        } else {
            rawList.addAll(params.optString("symbols", "AAPL,MSFT,NVDA,SPY").split(","))
        }
        val symbols = rawList
            .map { it.trim().uppercase(Locale.US) }
            .filter { SYMBOL_REGEX.matches(it) }
            .distinct()
            .take(6)
        val marketHoursOnly = params.optBoolean("marketHoursOnly", false)
        val force = params.optBoolean("force", false)
        val key = "stocks:${symbols.joinToString(",")}"
        if (!force) {
            getCached(key)?.let { return it }
        }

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

        if (marketHoursOnly && !force && !isUsMarketHoursOpen()) {
            getStale(key)?.let { stale ->
                val copy = JSONObject(stale.toString())
                copy.put("notice", "US markets closed — showing last cached close")
                return copy
            }
        }

        val quotes = JSONArray()
        var rateLimited = false
        var liveRequestCount = 0

        for (sym in symbols) {
            val symKey = "stock_sym:$sym"
            val cachedSym = if (!force) getCached(symKey) else null
            if (cachedSym != null) {
                quotes.put(cachedSym)
                continue
            }
            if (rateLimited) {
                getStale(symKey)?.let { quotes.put(it) }
                continue
            }
            if (liveRequestCount > 0) {
                // Respect Alpha Vantage's 1 request/second free-tier burst limit
                runCatching { Thread.sleep(1150L) }
            }
            liveRequestCount += 1
            var fetchedQuote: JSONObject? = null
            runCatching {
                val url = "https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=" +
                    URLEncoder.encode(sym, "UTF-8") + "&apikey=" + URLEncoder.encode(apiKey, "UTF-8")
                val body = JSONObject(httpGet(url, allowRedirects = false))
                if (body.has("Note") || body.has("Information")) {
                    rateLimited = true
                    return@runCatching
                }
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
                fetchedQuote = JSONObject().apply {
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
            }
            val finalQuote = fetchedQuote ?: getStale(symKey)
            if (fetchedQuote != null) {
                putCached(symKey, 15 * 60_000L, fetchedQuote!!)
            }
            if (finalQuote != null) {
                quotes.put(finalQuote)
            }
        }

        val notice: Any = when {
            rateLimited && quotes.length() == 0 ->
                "Alpha Vantage free-tier quota reached (25 req/day). Try again later."
            rateLimited ->
                "Alpha Vantage rate limit reached — showing available/cached quotes"
            quotes.length() == 0 ->
                "No live quotes returned. Verify your Alpha Vantage key and ticker symbols."
            else -> JSONObject.NULL
        }

        val result = JSONObject().apply {
            put("configured", true)
            put("mode", if (quotes.length() > 0) "live" else "demo")
            put("notice", notice)
            put("fetchedAtIso", nowIso)
            put("quotes", quotes)
        }
        if (quotes.length() > 0) {
            putCached(key, 15 * 60_000L, result)
        }
        return result
    }

    private fun lookupFlightRoute(callsign: String): JSONObject? {
        val clean = callsign.trim().uppercase(Locale.US).replace(Regex("[^A-Z0-9]"), "")
        if (clean.length < 3 || !Regex("^[A-Z]{2,3}\\d{1,4}[A-Z]?$").matches(clean)) {
            return null
        }
        val key = "route:$clean"
        getCached(key)?.let { cached ->
            return if (cached.optBoolean("empty", false)) null else cached
        }
        return try {
            val url = "https://api.adsbdb.com/v0/callsign/${URLEncoder.encode(clean, "UTF-8")}"
            val root = JSONObject(httpGet(url, allowRedirects = false))
            val fr = root.optJSONObject("response")?.optJSONObject("flightroute")
            if (fr == null) {
                putCached(key, 30 * 60_000L, JSONObject().put("empty", true))
                return null
            }
            val parsed = JSONObject().apply {
                val cIata = fr.optString("callsign_iata", "").trim()
                if (cIata.isNotEmpty()) put("callsignIata", cIata)
                val airlineName = fr.optJSONObject("airline")?.optString("name", "")?.trim().orEmpty()
                if (airlineName.isNotEmpty()) put("airlineName", airlineName)
                val orig = fr.optJSONObject("origin")
                val origIata = orig?.optString("iata_code", "")?.trim().orEmpty()
                if (origIata.isNotEmpty()) put("originIata", origIata)
                val origCity = orig?.optString("municipality", "")?.trim().orEmpty()
                if (origCity.isNotEmpty()) put("originCity", origCity)
                val dest = fr.optJSONObject("destination")
                val destIata = dest?.optString("iata_code", "")?.trim().orEmpty()
                if (destIata.isNotEmpty()) put("destinationIata", destIata)
                val destCity = dest?.optString("municipality", "")?.trim().orEmpty()
                if (destCity.isNotEmpty()) put("destinationCity", destCity)
            }
            putCached(key, 30 * 60_000L, parsed)
            parsed
        } catch (_: Exception) {
            putCached(key, 10 * 60_000L, JSONObject().put("empty", true))
            null
        }
    }

    private fun attachRouteMetadata(target: JSONObject, route: JSONObject?) {
        if (route == null) return
        listOf("callsignIata", "airlineName", "originIata", "destinationIata", "originCity", "destinationCity")
            .forEach { field ->
                val v = route.optString(field, "")
                if (v.isNotEmpty()) target.put(field, v)
            }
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
                val rawAlt = ac.opt("alt_baro")
                if (rawAlt?.toString().equals("ground", ignoreCase = true)) continue

                val altNum = when (rawAlt) {
                    is Number -> rawAlt.toInt()
                    else -> ac.optInt("alt_geom", -1).takeIf { it >= 0 }
                }
                val gsNum = ac.optDouble("gs", Double.NaN).takeIf { !it.isNaN() }?.toInt()
                val hdgNum = ac.optDouble("track", Double.NaN).takeIf { !it.isNaN() }?.toInt()
                val dNm = haversineNm(lat, lon, aLat, aLon)
                val callsign = ac.optString("flight", "").trim()
                    .ifEmpty { ac.optString("r", "").trim() }
                    .ifEmpty { ac.optString("hex", "UNKNOWN").uppercase(Locale.US) }

                val item = JSONObject().apply {
                    put("hex", ac.optString("hex", "ac-$i"))
                    put("callsign", callsign)
                    put("aircraftType", ac.optString("t", "AIRCRAFT"))
                    put("registration", ac.optString("r", ""))
                    put("altitudeFt", altNum ?: JSONObject.NULL)
                    put("groundSpeedKt", gsNum ?: JSONObject.NULL)
                    put("headingDeg", hdgNum ?: JSONObject.NULL)
                    put("onGround", false)
                    put("distanceNm", (dNm * 10).toInt() / 10.0)
                    put("lat", aLat)
                    put("lon", aLon)
                }
                mapped.add(dNm to item)
            }

            val top10List = mapped.sortedBy { it.first }.take(10).map { it.second }
            for (idx in 0 until minOf(4, top10List.size)) {
                val acItem = top10List[idx]
                attachRouteMetadata(acItem, lookupFlightRoute(acItem.optString("callsign", "")))
            }

            val top10 = JSONArray().apply { top10List.forEach { put(it) } }
            val result = JSONObject().apply {
                put("source", "ADSB.lol")
                put("fetchedAtIso", java.time.Instant.now().toString())
                put("radiusNm", dist)
                put("count", top10.length())
                put("aircraft", top10)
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
                val rawAlt = ac.opt("alt_baro")
                val isGround = rawAlt?.toString().equals("ground", ignoreCase = true)
                val altNum = if (isGround) 0 else when (rawAlt) {
                    is Number -> rawAlt.toInt()
                    else -> ac.optInt("alt_geom", -1).takeIf { it >= 0 }
                }
                val gsNum = ac.optDouble("gs", Double.NaN).takeIf { !it.isNaN() }?.toInt()
                val hdgNum = ac.optDouble("track", Double.NaN).takeIf { !it.isNaN() }?.toInt()
                val cs = ac.optString("flight", raw).trim().ifEmpty { raw }
                val flightObj = JSONObject().apply {
                    put("hex", ac.optString("hex", raw))
                    put("callsign", cs)
                    put("aircraftType", ac.optString("t", "AIRCRAFT"))
                    put("registration", ac.optString("r", ""))
                    put("altitudeFt", altNum ?: JSONObject.NULL)
                    put("groundSpeedKt", gsNum ?: JSONObject.NULL)
                    put("headingDeg", hdgNum ?: JSONObject.NULL)
                    put("onGround", isGround)
                    put("lat", ac.optDouble("lat", 0.0))
                    put("lon", ac.optDouble("lon", 0.0))
                }
                attachRouteMetadata(flightObj, lookupFlightRoute(cs))
                put("flight", flightObj)
            }
        }
    }

    private fun fetchSports(params: JSONObject): JSONObject {
        val leagueId = params.optString("league", "nba").lowercase(Locale.US)
        val forceFresh = params.optBoolean("force", false)
        val meta = ESPN_LEAGUES[leagueId] ?: ESPN_LEAGUES["nba"]!!
        val key = "sports:$leagueId"
        if (!forceFresh) {
            getCached(key)?.let { return it }
        }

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
                val statusObj = comp.optJSONObject("status") ?: ev.optJSONObject("status")
                val stType = statusObj?.optJSONObject("type")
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

                val venueObj = comp.optJSONObject("venue")
                val venueName = venueObj?.optString("fullName", "").orEmpty().trim()
                val venueCity = venueObj?.optJSONObject("address")?.optString("city", "").orEmpty().trim()
                val venue = when {
                    venueName.isNotEmpty() && venueCity.isNotEmpty() -> "$venueName · $venueCity"
                    venueName.isNotEmpty() -> venueName
                    else -> ""
                }

                val clock = statusObj?.optString("displayClock", "").orEmpty().trim()
                val period = if (statusObj != null && statusObj.has("period")) statusObj.optInt("period", 0) else 0

                val homeMapped = mapTeam(home)
                val awayMapped = mapTeam(away)

                val situation = comp.optJSONObject("situation")
                val lastPlay = situation?.optJSONObject("lastPlay")?.optString("text", "").orEmpty().trim().take(180)
                val downDist = situation?.optString("shortDownDistanceText", "").orEmpty().trim()
                    .ifEmpty { situation?.optString("downDistanceText", "").orEmpty().trim() }
                val possText = situation?.optString("possessionText", "").orEmpty().trim()
                val situationText = when {
                    downDist.isNotEmpty() && possText.isNotEmpty() -> "$downDist · $possText"
                    downDist.isNotEmpty() -> downDist
                    situation != null && (situation.has("balls") || situation.has("strikes") || situation.has("outs")) -> {
                        val b = situation.optInt("balls", 0)
                        val s = situation.optInt("strikes", 0)
                        val o = situation.optInt("outs", 0)
                        "$b-$s Count · $o ${if (o == 1) "Out" else "Outs"}"
                    }
                    else -> ""
                }

                val possId = situation?.optString("possession", "").orEmpty()
                val homeId = home.optJSONObject("team")?.optString("id", "").orEmpty().ifEmpty { home.optString("id", "") }
                val awayId = away.optJSONObject("team")?.optString("id", "").orEmpty().ifEmpty { away.optString("id", "") }
                val possAbbr = when {
                    possId.isNotEmpty() && possId == homeId -> homeMapped.optString("abbr", "")
                    possId.isNotEmpty() && possId == awayId -> awayMapped.optString("abbr", "")
                    else -> ""
                }

                games.put(
                    JSONObject().apply {
                        put("id", ev.optString("id", "$leagueId-$i"))
                        put("league", leagueId)
                        put("state", state)
                        put("statusText", stType?.optString("shortDetail", "Scheduled") ?: "Scheduled")
                        put("startTimeIso", ev.optString("date", ""))
                        put("broadcast", broadcast)
                        put("away", awayMapped)
                        put("home", homeMapped)
                        if (venue.isNotEmpty()) put("venue", venue)
                        if (clock.isNotEmpty()) put("clock", clock)
                        if (period > 0) put("period", period)
                        if (lastPlay.isNotEmpty()) put("lastPlay", lastPlay)
                        if (situationText.isNotEmpty()) put("situationText", situationText)
                        if (possAbbr.isNotEmpty()) put("possessionTeamAbbr", possAbbr)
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
            putCached(key, 25_000L, result)
            result
        } catch (e: Exception) {
            getStale(key) ?: throw e
        }
    }

    private fun mapTeam(comp: JSONObject): JSONObject {
        val t = comp.optJSONObject("team") ?: JSONObject()
        val record = comp.optJSONArray("records")
            ?.optJSONObject(0)
            ?.optString("summary", "")
            .orEmpty()

        val linescoresArr = JSONArray()
        val rawLs = comp.optJSONArray("linescores")
        if (rawLs != null) {
            for (i in 0 until rawLs.length()) {
                val ls = rawLs.optJSONObject(i) ?: continue
                val dv = ls.optString("displayValue", "").trim()
                if (dv.isNotEmpty()) {
                    linescoresArr.put(dv)
                } else if (ls.has("value")) {
                    linescoresArr.put(ls.optDouble("value", 0.0).toInt().toString())
                }
            }
        }

        var leaderStr = ""
        val leadersArr = comp.optJSONArray("leaders")
        if (leadersArr != null) {
            for (i in 0 until leadersArr.length()) {
                val cat = leadersArr.optJSONObject(i) ?: continue
                val catShort = cat.optString("shortDisplayName", cat.optString("abbreviation", "")).trim()
                val top = cat.optJSONArray("leaders")?.optJSONObject(0) ?: continue
                val athlete = top.optJSONObject("athlete") ?: continue
                val name = athlete.optString("shortName", athlete.optString("displayName", "")).trim()
                val valStr = top.optString("displayValue", "").trim()
                if (name.isNotEmpty() && valStr.isNotEmpty()) {
                    leaderStr = if (catShort.isNotEmpty()) "$name · $valStr $catShort" else "$name · $valStr"
                    break
                }
            }
        }

        return JSONObject().apply {
            put("abbr", t.optString("abbreviation", "TBD"))
            put("name", t.optString("shortDisplayName", t.optString("displayName", "Team")))
            put("score", comp.optString("score", "0"))
            put("winner", comp.optBoolean("winner", false))
            if (record.isNotBlank()) put("record", record)
            val color = t.optString("color", "").trim().removePrefix("#")
            if (color.length == 6) put("color", "#$color")
            if (linescoresArr.length() > 0) put("linescores", linescoresArr)
            if (leaderStr.isNotEmpty()) put("leader", leaderStr)
        }
    }

    private fun fetchRss(params: JSONObject): JSONObject {
        val geo = params.optString("geo", "").replace(Regex("[^a-zA-Z0-9 ,.-]"), "").trim().take(60)
        val preset = params.optString("preset", "npr")
        val customUrl = params.optString("url", "").trim()

        val feedUrl: String
        val feedLabel: String
        val allowRedirects: Boolean
        var extractPublisher = geo.isNotEmpty()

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
            if (preset == "reuters" || preset == "ap") {
                extractPublisher = true
            }
        }

        val key = "rss:$feedUrl"
        getCached(key)?.let { return it }

        return try {
            val xml = httpGet(feedUrl, allowRedirects = allowRedirects)
            val items = parseRssXml(xml, extractPublisher, feedLabel)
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
                            "description", "summary", "content" -> if (summary.length < 700) summary += txt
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
                        if (extractPublisher && cleanTitle.contains(" - ")) {
                            val idx = cleanTitle.lastIndexOf(" - ")
                            if (idx > 6) {
                                if (publisher.isEmpty()) {
                                    publisher = cleanTitle.substring(idx + 3).trim()
                                }
                                cleanTitle = cleanTitle.substring(0, idx).trim()
                            }
                        }
                        var cleanSummary = stripBracketedNotation(
                            summary
                                .replace("&amp;", "&")
                                .replace("&quot;", "\"")
                                .replace("&#39;", "'")
                                .replace("&apos;", "'")
                                .replace("&nbsp;", " ")
                                .replace("&lt;", "<")
                                .replace("&gt;", ">")
                        )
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
                                    put("summary", cleanSummary.take(260))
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

    private fun triggerHomeAssistantWebhook(params: JSONObject): JSONObject {
        var webhookUrl = params.optString("url", "").trim()
        if (webhookUrl.isEmpty()) {
            val baseUrl = params.optString("baseUrl", "").trim().trimEnd('/')
            val webhookId = params.optString("webhookId", "").trim()
            if (baseUrl.isNotEmpty() && webhookId.isNotEmpty()) {
                webhookUrl = "$baseUrl/api/webhook/${URLEncoder.encode(webhookId, "UTF-8")}"
            }
        }
        val parsed = URL(webhookUrl)
        if (parsed.protocol != "https" && parsed.protocol != "http") {
            throw IllegalArgumentException("Home Assistant webhook must use http:// or https://")
        }
        if (parsed.protocol == "http") {
            val host = parsed.host.lowercase(Locale.US)
            val isLocalDomain = host == "localhost" || host.endsWith(".local") || host.endsWith(".lan")
            val isPrivateIp = runCatching {
                InetAddress.getAllByName(host).all { addr ->
                    addr.isSiteLocalAddress || addr.isLoopbackAddress || addr.isLinkLocalAddress
                }
            }.getOrDefault(false)
            if (!isLocalDomain && !isPrivateIp) {
                throw IllegalArgumentException("Non-local Home Assistant webhooks must use https://")
            }
        }
        val conn = (parsed.openConnection() as HttpURLConnection).apply {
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
            connectTimeout = 6500
            readTimeout = 6500
            instanceFollowRedirects = allowRedirects
            setRequestProperty("User-Agent", BROWSER_USER_AGENT)
            setRequestProperty("Accept", "application/json, application/rss+xml, application/xml, text/xml, */*")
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

    private fun httpGetBytes(urlStr: String): ByteArray {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = 6000
            readTimeout = 6000
            instanceFollowRedirects = true
            setRequestProperty("User-Agent", BROWSER_USER_AGENT)
            setRequestProperty("Accept", "image/png, image/jpeg, */*")
        }
        return try {
            val code = conn.responseCode
            if (code !in 200..299) throw IllegalStateException("HTTP $code")
            conn.inputStream.use { input ->
                val out = ByteArrayOutputStream()
                val buf = ByteArray(8192)
                var read: Int
                while (input.read(buf).also { read = it } != -1) {
                    if (out.size() + read > 500_000) {
                        throw IllegalStateException("Tile exceeds 500KB limit")
                    }
                    out.write(buf, 0, read)
                }
                out.toByteArray()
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

        // Companion-managed Stocks, Flights, News, and Sports preferences synced to Car Thing
        const val PREF_STOCKS_ENABLED = "cfg_stocks_enabled"
        const val PREF_STOCKS_SYMBOLS = "cfg_stocks_symbols"
        const val PREF_STOCKS_REFRESH_MIN = "cfg_stocks_refresh_min"
        const val PREF_STOCKS_MARKET_HOURS = "cfg_stocks_market_hours"

        const val PREF_FLIGHTS_ENABLED = "cfg_flights_enabled"
        const val PREF_FLIGHTS_DEFAULT_TAB = "cfg_flights_default_tab"
        const val PREF_FLIGHTS_CALLSIGN = "cfg_flights_callsign"
        const val PREF_FLIGHTS_RADIUS_NM = "cfg_flights_radius_nm"

        const val PREF_RSS_ENABLED = "cfg_rss_enabled"
        const val PREF_RSS_LOCAL_MODE = "cfg_rss_local_mode"
        const val PREF_RSS_PRESET_ID = "cfg_rss_preset_id"
        const val PREF_RSS_CUSTOM_URL = "cfg_rss_custom_url"
        const val PREF_RSS_AUTO_ADVANCE_SEC = "cfg_rss_auto_advance_sec"

        const val PREF_SPORTS_ENABLED = "cfg_sports_enabled"
        const val PREF_SPORTS_LEAGUE = "cfg_sports_league"
        const val PREF_SPORTS_FAVORITE_TEAM = "cfg_sports_favorite_team"
        const val PREF_SPORTS_REFRESH_SEC = "cfg_sports_refresh_sec"

        const val PREF_WEATHER_MANUAL_MODE = "cfg_weather_manual_mode"
        const val PREF_WEATHER_CITY_NAME = "cfg_weather_city_name"
        const val PREF_WEATHER_CITY_REGION = "cfg_weather_city_region"
        const val PREF_WEATHER_LAT = "cfg_weather_lat"
        const val PREF_WEATHER_LON = "cfg_weather_lon"

        private const val BROWSER_USER_AGENT =
            "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36"

        val SYMBOL_REGEX = Regex("^[A-Z0-9.\\-]{1,10}$")
        val CALLSIGN_REGEX = Regex("^[A-Z0-9]{2,10}$")

        private val ANGLE_REGEX = Regex("<[^<>]*>")
        private val CURLY_REGEX = Regex("\\{[^{}]*\\}")
        private val SQUARE_REGEX = Regex("\\[[^\\[\\]]*\\]")
        private val PAREN_REGEX = Regex("\\([^()]*\\)")
        private val STRAY_BRACKETS_REGEX = Regex("[<>\\{\\}\\[\\]\\(\\)]")

        fun stripBracketedNotation(input: String): String {
            var prev = input
            for (pass in 0 until 4) {
                val next = prev
                    .replace(ANGLE_REGEX, " ")
                    .replace(CURLY_REGEX, " ")
                    .replace(SQUARE_REGEX, " ")
                    .replace(PAREN_REGEX, " ")
                if (next == prev) break
                prev = next
            }
            return prev
                .replace(STRAY_BRACKETS_REGEX, " ")
                .replace(Regex("\\s+([,.;:!?])"), "$1")
                .replace(Regex("\\s+"), " ")
                .trim()
        }

        private val ESPN_LEAGUES = mapOf(
            "nfl" to ("football/nfl" to "NFL"),
            "nba" to ("basketball/nba" to "NBA"),
            "mlb" to ("baseball/mlb" to "MLB"),
            "nhl" to ("hockey/nhl" to "NHL"),
            "mls" to ("soccer/usa.1" to "MLS"),
            "epl" to ("soccer/eng.1" to "Premier League"),
            "ncaaf" to ("football/college-football" to "NCAAF"),
        )

        val SPORTS_LEAGUE_OPTIONS: List<Pair<String, String>> = listOf(
            "nfl" to "NFL",
            "nba" to "NBA",
            "mlb" to "MLB",
            "nhl" to "NHL",
            "mls" to "MLS",
            "epl" to "Premier League",
            "ncaaf" to "NCAAF",
        )

        val RSS_PRESET_OPTIONS: List<Pair<String, String>> = listOf(
            "npr" to "NPR Top News",
            "npr_national" to "NPR National",
            "npr_world" to "NPR World",
            "reuters" to "Reuters",
            "ap" to "Associated Press",
            "nyt_world" to "NYT World",
            "nyt_us" to "NYT U.S.",
            "nyt_business" to "NYT Business",
            "wsj_business" to "WSJ Business",
            "wapo_world" to "WashPost World",
            "wapo_national" to "WashPost National",
            "bbc" to "BBC World",
            "hn" to "Hacker News",
            "espn" to "ESPN Top",
            "verge" to "The Verge",
            "ars" to "Ars Technica",
        )

        private val CURATED_RSS = mapOf(
            "npr" to ("https://feeds.npr.org/1001/rss.xml" to "NPR Top News"),
            "npr_national" to ("https://www.npr.org/rss/rss.php?id=1003" to "NPR National"),
            "npr_world" to ("https://www.npr.org/rss/rss.php?id=1004" to "NPR World"),
            "reuters" to ("https://news.google.com/rss/search?q=site:reuters.com&hl=en-US&gl=US&ceid=US:en" to "Reuters"),
            "ap" to ("https://news.google.com/rss/search?q=site:apnews.com&hl=en-US&gl=US&ceid=US:en" to "Associated Press"),
            "nyt_world" to ("https://rss.nytimes.com/services/xml/rss/nyt/World.xml" to "NYT World"),
            "nyt_us" to ("https://rss.nytimes.com/services/xml/rss/nyt/US.xml" to "NYT U.S."),
            "nyt_business" to ("https://rss.nytimes.com/services/xml/rss/nyt/Business.xml" to "NYT Business"),
            "wsj_business" to ("https://feeds.content.dowjones.io/public/rss/WSJcomUSBusiness" to "WSJ Business"),
            "wapo_world" to ("https://www.washingtonpost.com/arcio/rss/category/world/" to "WashPost World"),
            "wapo_national" to ("https://www.washingtonpost.com/arcio/rss/category/national/" to "WashPost National"),
            "bbc" to ("https://feeds.bbci.co.uk/news/world/rss.xml" to "BBC World"),
            "hn" to ("https://hnrss.org/frontpage" to "Hacker News"),
            "espn" to ("https://www.espn.com/espn/rss/news" to "ESPN Top"),
            "verge" to ("https://www.theverge.com/rss/index.xml" to "The Verge"),
            "ars" to ("https://feeds.arstechnica.com/arstechnica/index" to "Ars Technica"),
        )

        fun buildCompanionConfigJson(context: Context): JSONObject {
            val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

            val rawSymbols = prefs.getString(PREF_STOCKS_SYMBOLS, "AAPL,MSFT,NVDA,SPY").orEmpty()
            val cleanSymbols = rawSymbols.split(",")
                .map { it.trim().uppercase(Locale.US) }
                .filter { SYMBOL_REGEX.matches(it) }
                .distinct()
                .take(6)
                .ifEmpty { listOf("AAPL", "MSFT", "NVDA", "SPY") }
            val symArray = JSONArray().apply { cleanSymbols.forEach { put(it) } }
            val refreshMin = prefs.getInt(PREF_STOCKS_REFRESH_MIN, 30).let {
                if (it == 15 || it == 30 || it == 60) it else 30
            }

            val defaultTab = prefs.getString(PREF_FLIGHTS_DEFAULT_TAB, "nearby").let {
                if (it == "track") "track" else "nearby"
            }
            val callsign = prefs.getString(PREF_FLIGHTS_CALLSIGN, "DAL402")
                .orEmpty()
                .trim()
                .uppercase(Locale.US)
                .take(10)
                .ifEmpty { "DAL402" }
            val radiusNm = prefs.getInt(PREF_FLIGHTS_RADIUS_NM, 25).coerceIn(10, 75)

            val customUrl = prefs.getString(PREF_RSS_CUSTOM_URL, "").orEmpty().trim()
            val savedPreset = prefs.getString(PREF_RSS_PRESET_ID, "npr").orEmpty()
            val presetId = when {
                customUrl.isNotEmpty() -> "custom"
                CURATED_RSS.containsKey(savedPreset) -> savedPreset
                else -> "npr"
            }
            val autoAdvance = prefs.getInt(PREF_RSS_AUTO_ADVANCE_SEC, 15).let {
                if (it == 10 || it == 15 || it == 30) it else 15
            }

            val savedLeague = prefs.getString(PREF_SPORTS_LEAGUE, "nba").orEmpty().lowercase(Locale.US)
            val sportsLeague = if (ESPN_LEAGUES.containsKey(savedLeague)) savedLeague else "nba"
            val favoriteTeam = prefs.getString(PREF_SPORTS_FAVORITE_TEAM, "")
                .orEmpty()
                .trim()
                .uppercase(Locale.US)
                .replace(Regex("[^A-Z0-9 ]"), "")
                .take(18)
            val sportsRefreshSec = prefs.getInt(PREF_SPORTS_REFRESH_SEC, 60).let {
                if (it == 45 || it == 60 || it == 120) it else 60
            }

            return JSONObject().apply {
                put("event", "config.sync")
                put(
                    "stocks",
                    JSONObject().apply {
                        put("enabled", prefs.getBoolean(PREF_STOCKS_ENABLED, true))
                        put("symbols", symArray)
                        put("refreshMinutes", refreshMin)
                        put("marketHoursOnly", prefs.getBoolean(PREF_STOCKS_MARKET_HOURS, true))
                    }
                )
                put(
                    "flights",
                    JSONObject().apply {
                        put("enabled", prefs.getBoolean(PREF_FLIGHTS_ENABLED, true))
                        put("defaultTab", defaultTab)
                        put("trackedCallsign", callsign)
                        put("radiusNm", radiusNm)
                    }
                )
                put(
                    "rss",
                    JSONObject().apply {
                        put("enabled", prefs.getBoolean(PREF_RSS_ENABLED, true))
                        put("localMode", prefs.getBoolean(PREF_RSS_LOCAL_MODE, false))
                        put("presetId", presetId)
                        put("customFeedUrl", customUrl)
                        put("autoAdvanceSec", autoAdvance)
                    }
                )
                put(
                    "sports",
                    JSONObject().apply {
                        put("enabled", prefs.getBoolean(PREF_SPORTS_ENABLED, true))
                        put("league", sportsLeague)
                        put("favoriteTeam", favoriteTeam)
                        put("refreshSec", sportsRefreshSec)
                    }
                )
            }
        }

        fun buildManualWeatherLocationJson(context: Context): JSONObject? {
            val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            if (!prefs.getBoolean(PREF_WEATHER_MANUAL_MODE, false)) return null
            val lat = prefs.getString(PREF_WEATHER_LAT, null)?.toDoubleOrNull() ?: return null
            val lon = prefs.getString(PREF_WEATHER_LON, null)?.toDoubleOrNull() ?: return null
            if (!lat.isFinite() || !lon.isFinite()) return null
            val name = prefs.getString(PREF_WEATHER_CITY_NAME, "")?.trim().orEmpty().ifEmpty { "Selected City" }
            val region = prefs.getString(PREF_WEATHER_CITY_REGION, "")?.trim().orEmpty()
            return JSONObject().apply {
                put("event", "location.update")
                put("latitude", lat)
                put("longitude", lon)
                put("name", name)
                put("region", region)
                put("manual", true)
                put("source", "phone_manual_city")
            }
        }
    }
}
