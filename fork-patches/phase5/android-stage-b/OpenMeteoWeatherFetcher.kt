// Phase 5 Add-On: Android 14 Live Open-Meteo Weather Fetcher over Bluetooth SPP
//
// Drop into your sideloaded Android 14 Kotlin companion app alongside
// `NocturneYtmStageABridge.kt` and `YtmCatalogAdapter.kt`.
//
// Why this runs on the phone:
// - Spotify Car Thing has NO Wi-Fi or cellular radio.
// - Open-Meteo (`api.open-meteo.com`) is free and requires ZERO API keys.
// - Fetches once every 15 minutes (or on manual refresh), caches the compact JSON
//   payload (~350 bytes) in memory/prefs for offline tunnels, and emits a
//   `weather_glance_update` event over Nocturne's existing Bluetooth SPP UUID
//   `00001101-0000-1000-8000-00805f9b34fb`.

package dev.nocturne.ytmcompanion

import android.annotation.SuppressLint
import android.content.Context
import android.location.Location
import android.location.LocationManager
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.net.HttpURLConnection
import java.net.URL
import kotlin.math.roundToInt

@Serializable
data class WeatherHourWire(
    val label: String,
    val temp: Int,
    val precipProb: Int,
)

@Serializable
data class WeatherGlancePayload(
    val type: String = "weather_glance_update",
    val locationName: String,
    val currentTemp: Int,
    val conditionLabel: String,
    val wmoCode: Int,
    val windSpeed: Int,
    val windUnit: String,
    val windCompass: String,
    val precipProbNow: Int,
    val unit: String,
    val hourly: List<WeatherHourWire>,
    val fetchedAtEpochMs: Long,
)

class OpenMeteoWeatherFetcher(
    private val fallbackLat: Double = 47.6062,
    private val fallbackLon: Double = -122.3321,
    private val fallbackLabel: String = "Seattle, WA",
) {
    private val json = Json { ignoreUnknownKeys = true }
    private var cachedPayload: WeatherGlancePayload? = null
    private val cacheTtlMs = 15L * 60L * 1000L

    /**
     * Returns fresh Open-Meteo data (or cached data within 15 minutes).
     * If the phone is offline (e.g. mountain pass or tunnel), returns the last
     * successful snapshot instead of failing the Car Thing weather screen.
     */
    suspend fun fetchOrCached(
        context: Context,
        useFahrenheit: Boolean = true,
        forceRefresh: Boolean = false,
    ): WeatherGlancePayload? = withContext(Dispatchers.IO) {
        val now = System.currentTimeMillis()
        val cached = cachedPayload
        if (!forceRefresh && cached != null && (now - cached.fetchedAtEpochMs) < cacheTtlMs) {
            return@withContext cached
        }

        val (lat, lon, label) = resolveCoarseCoordinates(context)
        val tempUnit = if (useFahrenheit) "fahrenheit" else "celsius"
        val windUnitParam = if (useFahrenheit) "mph" else "kmh"
        val windUnitLabel = if (useFahrenheit) "mph" else "km/h"

        val endpoint = buildString {
            append("https://api.open-meteo.com/v1/forecast")
            append("?latitude=").append(String.format("%.4f", lat))
            append("&longitude=").append(String.format("%.4f", lon))
            append("&current=temperature_2m,weather_code,wind_speed_10m,wind_direction_10m")
            append("&hourly=temperature_2m,precipitation_probability")
            append("&temperature_unit=").append(tempUnit)
            append("&wind_speed_unit=").append(windUnitParam)
            append("&forecast_days=2")
            append("&timezone=auto")
        }

        val conn = (URL(endpoint).openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = 8_000
            readTimeout = 8_000
        }

        return@withContext try {
            if (conn.responseCode !in 200..299) {
                cached
            } else {
                val raw = conn.inputStream.bufferedReader().readText()
                val parsed = parseForecast(raw, label, tempUnit, windUnitLabel, now)
                if (parsed != null) {
                    cachedPayload = parsed
                    parsed
                } else {
                    cached
                }
            }
        } catch (_: Exception) {
            cached
        } finally {
            conn.disconnect()
        }
    }

    /** Encodes the compact payload ready to emit over Nocturne's Bluetooth SPP socket. */
    fun toWireJson(payload: WeatherGlancePayload): String = json.encodeToString(payload)

    @SuppressLint("MissingPermission")
    private fun resolveCoarseCoordinates(context: Context): Triple<Double, Double, String> {
        return try {
            val lm = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager
            val loc: Location? = lm?.getLastKnownLocation(LocationManager.NETWORK_PROVIDER)
                ?: lm?.getLastKnownLocation(LocationManager.GPS_PROVIDER)
            if (loc != null) {
                Triple(loc.latitude, loc.longitude, "Local GPS")
            } else {
                Triple(fallbackLat, fallbackLon, fallbackLabel)
            }
        } catch (_: SecurityException) {
            Triple(fallbackLat, fallbackLon, fallbackLabel)
        }
    }

    private fun parseForecast(
        rawJson: String,
        locationName: String,
        tempUnit: String,
        windUnitLabel: String,
        nowMs: Long,
    ): WeatherGlancePayload? {
        val root = runCatching { json.parseToJsonElement(rawJson).jsonObject }.getOrNull()
            ?: return null
        val current = root["current"]?.jsonObject ?: return null
        val hourly = root["hourly"]?.jsonObject ?: return null

        val currentTemp = current["temperature_2m"]?.jsonPrimitive?.doubleOrNull?.roundToInt()
            ?: return null
        val wmoCode = current["weather_code"]?.jsonPrimitive?.intOrNull ?: 0
        val windSpeed = current["wind_speed_10m"]?.jsonPrimitive?.doubleOrNull?.roundToInt() ?: 0
        val windDeg = current["wind_direction_10m"]?.jsonPrimitive?.doubleOrNull ?: 0.0
        val currentTime = current["time"]?.jsonPrimitive?.content ?: ""
        val hourPrefix = if (currentTime.length >= 13) currentTime.substring(0, 13) else ""

        val times = hourly["time"]?.jsonArray ?: return null
        val temps = hourly["temperature_2m"]?.jsonArray ?: return null
        val precips = hourly["precipitation_probability"]?.jsonArray

        val startIdx = times.indexOfFirst { it.jsonPrimitive.content.startsWith(hourPrefix) }
            .let { if (it < 0) 0 else it }

        val points = mutableListOf<WeatherHourWire>()
        for (offset in 0 until 6) {
            val idx = startIdx + offset
            if (idx < temps.size) {
                val t = temps[idx].jsonPrimitive.doubleOrNull?.roundToInt() ?: continue
                val p = precips?.getOrNull(idx)?.jsonPrimitive?.intOrNull ?: 0
                points.add(
                    WeatherHourWire(
                        label = if (offset == 0) "Now" else "+${offset}h",
                        temp = t,
                        precipProb = p,
                    ),
                )
            }
        }

        return WeatherGlancePayload(
            locationName = locationName,
            currentTemp = currentTemp,
            conditionLabel = wmoToLabel(wmoCode),
            wmoCode = wmoCode,
            windSpeed = windSpeed,
            windUnit = windUnitLabel,
            windCompass = degreesToCompass(windDeg),
            precipProbNow = points.firstOrNull()?.precipProb ?: 0,
            unit = tempUnit,
            hourly = points,
            fetchedAtEpochMs = nowMs,
        )
    }

    private fun wmoToLabel(code: Int): String = when (code) {
        0 -> "Clear Sky"
        1 -> "Mostly Clear"
        2 -> "Partly Cloudy"
        3 -> "Overcast"
        45, 48 -> "Foggy"
        in 51..57 -> "Light Drizzle"
        in 61..65 -> "Rain"
        66, 67 -> "Freezing Rain"
        in 71..77 -> "Snow"
        in 80..82 -> "Rain Showers"
        85, 86 -> "Snow Showers"
        in 95..99 -> "Thunderstorm"
        else -> "Fair"
    }

    private fun degreesToCompass(deg: Double): String {
        val dirs = arrayOf("N", "NE", "E", "SE", "S", "SW", "W", "NW")
        val normalized = ((deg % 360.0) + 360.0) % 360.0
        return dirs[((normalized / 45.0).roundToInt()) % 8]
    }
}
