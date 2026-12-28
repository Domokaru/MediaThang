/*
 * Phase 5 Android 14 Companion Relay: Alpha Vantage Stocks, ADSB.lol Flights & RSS + TTS
 * GPL-3.0-or-later (compatible with usenocturne/nocturne)
 *
 * Runs on Android 14 and sends compact JSON payloads over Bluetooth SPP to the Car Thing
 * (800x480 ARM kiosk). Keeps API keys strictly in Android BuildConfig / encrypted preferences
 * and never transmits secrets to the Car Thing hardware.
 */

package app.nocturne.companion.feeds

import android.content.Context
import android.speech.tts.TextToSpeech
import android.util.Xml
import org.json.JSONArray
import org.json.JSONObject
import org.xmlpull.v1.XmlPullParser
import java.io.StringReader
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.URI
import java.net.URL
import java.net.URLEncoder
import java.util.Locale

class InfoFeedsRelay(
    context: Context,
    private val alphaVantageApiKey: String // Loaded from BuildConfig.ALPHA_VANTAGE_API_KEY
) {
    private val symbolRegex = Regex("^[A-Z0-9.\\-]{1,8}$")
    private val callsignRegex = Regex("^[A-Z0-9]{2,8}$")
    private var tts: TextToSpeech? = null
    private var ttsReady = false

    init {
        tts = TextToSpeech(context.applicationContext) { status ->
            ttsReady = status == TextToSpeech.SUCCESS
            if (ttsReady) {
                tts?.language = Locale.US
            }
        }
    }

    /**
     * Fetches a single Alpha Vantage GLOBAL_QUOTE (caller enforces 15-60 min cache
     * to stay comfortably inside the 25 req/day free tier).
     */
    fun fetchStockQuote(rawSymbol: String): JSONObject? {
        val symbol = rawSymbol.trim().uppercase(Locale.US)
        if (!symbolRegex.matches(symbol) || alphaVantageApiKey.isBlank()) return null

        val encodedSym = URLEncoder.encode(symbol, "UTF-8")
        val encodedKey = URLEncoder.encode(alphaVantageApiKey, "UTF-8")
        val endpoint =
            "https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=$encodedSym&apikey=$encodedKey"

        val body = httpGetBounded(endpoint, maxBytes = 128 * 1024) ?: return null
        val root = JSONObject(body)
        val quote = root.optJSONObject("Global Quote") ?: return null
        val price = quote.optString("05. price").toDoubleOrNull() ?: return null
        val change = quote.optString("09. change").toDoubleOrNull() ?: 0.0
        val changePct = quote.optString("10. change percent").replace("%", "").toDoubleOrNull() ?: 0.0

        return JSONObject()
            .put("symbol", symbol)
            .put("price", price)
            .put("change", change)
            .put("changePercent", changePct)
            .put("source", "alpha_vantage")
    }

    /**
     * Fetches nearby airborne aircraft within [radiusNm] nautical miles via keyless ADSB.lol.
     */
    fun fetchNearbyFlights(lat: Double, lon: Double, radiusNm: Int): JSONArray {
        val safeLat = lat.coerceIn(-90.0, 90.0)
        val safeLon = lon.coerceIn(-180.0, 180.0)
        val safeDist = radiusNm.coerceIn(5, 100)
        val endpoint = "https://api.adsb.lol/v2/lat/$safeLat/lon/$safeLon/dist/$safeDist"

        val body = httpGetBounded(endpoint, maxBytes = 512 * 1024) ?: return JSONArray()
        val acList = JSONObject(body).optJSONArray("ac") ?: return JSONArray()
        val out = JSONArray()

        val limit = minOf(acList.length(), 8)
        for (i in 0 until limit) {
            val item = acList.optJSONObject(i) ?: continue
            val callsign = item.optString("flight").trim().ifEmpty { item.optString("hex", "N/A") }
            val altBaro = item.opt("alt_baro")
            val altFt = when (altBaro) {
                is Number -> altBaro.toInt()
                else -> 0
            }
            out.put(
                JSONObject()
                    .put("hex", item.optString("hex"))
                    .put("callsign", callsign)
                    .put("aircraftType", item.optString("t", "AIR"))
                    .put("altitudeFt", altFt)
                    .put("groundSpeedKt", item.optDouble("gs", 0.0).toInt())
                    .put("trackDeg", item.optDouble("track", 0.0).toInt())
            )
        }
        return out
    }

    /**
     * Tracks a specific flight callsign via keyless ADSB.lol.
     */
    fun fetchFlightByCallsign(rawCallsign: String): JSONObject? {
        val code = rawCallsign.trim().uppercase(Locale.US)
        if (!callsignRegex.matches(code)) return null
        val endpoint = "https://api.adsb.lol/v2/callsign/${URLEncoder.encode(code, "UTF-8")}"
        val body = httpGetBounded(endpoint, maxBytes = 256 * 1024) ?: return null
        val acList = JSONObject(body).optJSONArray("ac") ?: return null
        return if (acList.length() > 0) acList.optJSONObject(0) else null
    }

    /**
     * Parses a public HTTPS RSS/Atom feed using Android's native XmlPullParser.
     * Blocks non-HTTPS URLs and private/loopback IP addresses.
     */
    fun fetchRssHeadlines(feedUrl: String, maxItems: Int = 12): JSONArray {
        if (!isSafePublicHttpsUrl(feedUrl)) return JSONArray()
        val xmlText = httpGetBounded(feedUrl, maxBytes = 600 * 1024, followRedirects = false)
            ?: return JSONArray()

        val parser = Xml.newPullParser()
        parser.setFeature(XmlPullParser.FEATURE_PROCESS_NAMESPACES, false)
        parser.setInput(StringReader(xmlText))

        val out = JSONArray()
        var inItem = false
        var currentTitle = ""
        var currentSummary = ""
        var currentPubDate = ""
        var eventType = parser.eventType

        while (eventType != XmlPullParser.END_DOCUMENT && out.length() < maxItems) {
            when (eventType) {
                XmlPullParser.START_TAG -> {
                    val tag = parser.name.lowercase(Locale.US)
                    if (tag == "item" || tag == "entry") {
                        inItem = true
                        currentTitle = ""
                        currentSummary = ""
                        currentPubDate = ""
                    } else if (inItem) {
                        when (tag) {
                            "title" -> currentTitle = parser.nextText().trim()
                            "description", "summary" -> currentSummary = parser.nextText()
                                .replace(Regex("<[^>]*>"), " ")
                                .replace(Regex("\\s+"), " ")
                                .trim()
                                .take(180)
                            "pubdate", "updated", "published" -> currentPubDate = parser.nextText().trim()
                        }
                    }
                }
                XmlPullParser.END_TAG -> {
                    val tag = parser.name.lowercase(Locale.US)
                    if ((tag == "item" || tag == "entry") && inItem) {
                        if (currentTitle.isNotBlank()) {
                            out.put(
                                JSONObject()
                                    .put("title", currentTitle.take(150))
                                    .put("summary", currentSummary)
                                    .put("publishedAt", currentPubDate)
                            )
                        }
                        inItem = false
                    }
                }
            }
            eventType = parser.next()
        }
        return out
    }

    /**
     * Reads the active Car Thing RSS headline aloud through the car's Bluetooth A2DP stereo.
     */
    fun speakHeadline(headline: String) {
        if (!ttsReady || headline.isBlank()) return
        tts?.speak(headline.take(280), TextToSpeech.QUEUE_FLUSH, null, "nocturne_rss_tts")
    }

    fun shutdown() {
        tts?.stop()
        tts?.shutdown()
    }

    private fun isSafePublicHttpsUrl(rawUrl: String): Boolean {
        return try {
            val uri = URI(rawUrl)
            if (!uri.scheme.equals("https", ignoreCase = true)) return false
            if (!uri.userInfo.isNullOrEmpty()) return false
            val host = uri.host ?: return false
            val addrs = InetAddress.getAllByName(host)
            if (addrs.isEmpty()) return false
            addrs.none { addr ->
                addr.isAnyLocalAddress ||
                    addr.isLoopbackAddress ||
                    addr.isLinkLocalAddress ||
                    addr.isSiteLocalAddress ||
                    addr.isMulticastAddress
            }
        } catch (_: Exception) {
            false
        }
    }

    private fun httpGetBounded(
        urlStr: String,
        maxBytes: Int,
        followRedirects: Boolean = true
    ): String? {
        val conn = (URL(urlStr).openConnection() as? HttpURLConnection) ?: return null
        return try {
            conn.instanceFollowRedirects = followRedirects
            conn.connectTimeout = 6000
            conn.readTimeout = 8000
            conn.setRequestProperty("User-Agent", "NocturneAndroidCompanion/1.0")
            if (conn.responseCode !in 200..299) return null
            conn.inputStream.use { stream ->
                val bytes = stream.readNBytes(maxBytes)
                String(bytes, Charsets.UTF_8)
            }
        } catch (_: Exception) {
            null
        } finally {
            conn.disconnect()
        }
    }
}
