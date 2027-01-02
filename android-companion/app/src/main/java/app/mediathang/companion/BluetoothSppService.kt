package app.mediathang.companion

import android.Manifest
import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothSocket
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.location.Geocoder
import android.location.Location
import android.location.LocationManager
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.io.BufferedReader
import java.io.BufferedWriter
import java.io.IOException
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.util.Locale
import java.util.UUID
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Foreground Bluetooth RFCOMM/SPP Service connecting directly to MediaThang's on-device
 * mediathang-bridge daemon (UUID 7e57c0de-1337-4a8e-9c12-6d6564696174).
 * Bridges newline-delimited JSON-RPC calls, live media.now_playing pushes, and coarse Phone GPS
 * location updates for Weather, Local News, and Overhead Flights while A2DP stays on car stereo.
 */
class BluetoothSppService : Service() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private lateinit var feedsRelay: InfoFeedsRelay
    private var connectionJob: Job? = null
    private var locationJob: Job? = null
    private var activeSocket: BluetoothSocket? = null
    private var activeWriter: BufferedWriter? = null
    private val writeLock = Any()

    private var lastPushedLat: Double? = null
    private var lastPushedLon: Double? = null

    override fun onCreate() {
        super.onCreate()
        activeInstance = this
        feedsRelay = InfoFeedsRelay(this)
        createNotificationChannel()
        MediaSessionRelay.onSnapshotListener = { snapshot ->
            sendLine(snapshot.toString())
            onMediaChanged?.invoke(snapshot)
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopBridge()
            stopSelf()
            return START_NOT_STICKY
        }

        val prefs = applicationContext.getSharedPreferences(InfoFeedsRelay.PREFS_NAME, Context.MODE_PRIVATE)
        val deviceAddress = intent?.getStringExtra(EXTRA_DEVICE_ADDRESS).orEmpty()
            .ifBlank { prefs.getString(MediaSessionRelay.PREF_LAST_DEVICE_ADDRESS, "").orEmpty() }

        val notification = buildNotification(
            if (deviceAddress.isNotEmpty()) "Connecting to Car Thing ($deviceAddress)..."
            else "Waiting for paired Car Thing..."
        )
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val hasLocPerm = ContextCompat.checkSelfPermission(
                    this,
                    Manifest.permission.ACCESS_COARSE_LOCATION
                ) == PackageManager.PERMISSION_GRANTED
                val fgsType = if (hasLocPerm) {
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE or
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION
                } else {
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE
                }
                startForeground(NOTIFICATION_ID, notification, fgsType)
            } else {
                startForeground(NOTIFICATION_ID, notification)
            }
        } catch (_: SecurityException) {
            updateStatus("Bluetooth permission required")
            stopSelf()
            return START_NOT_STICKY
        }

        if (deviceAddress.isNotEmpty()) {
            prefs.edit().putString(MediaSessionRelay.PREF_LAST_DEVICE_ADDRESS, deviceAddress).apply()
            startConnectionLoop(deviceAddress)
        }
        return START_STICKY
    }

    @SuppressLint("MissingPermission")
    private fun connectRfcommSocket(adapter: BluetoothAdapter, device: BluetoothDevice): BluetoothSocket {
        // Active Bluetooth discovery severely degrades RFCOMM handshakes on Android
        runCatching {
            if (adapter.isDiscovering) adapter.cancelDiscovery()
        }

        var lastError: Exception? = null

        // Stage 1: Standard Secure RFCOMM via SDP UUID lookup
        try {
            val sock = device.createRfcommSocketToServiceRecord(MEDIATHANG_SPP_UUID)
            try {
                sock.connect()
                return sock
            } catch (e: Exception) {
                runCatching { sock.close() }
                lastError = e
            }
        } catch (e: Exception) {
            lastError = e
        }

        // Stage 2: Insecure RFCOMM via SDP UUID lookup
        try {
            val sock = device.createInsecureRfcommSocketToServiceRecord(MEDIATHANG_SPP_UUID)
            try {
                sock.connect()
                return sock
            } catch (e: Exception) {
                runCatching { sock.close() }
                lastError = e
            }
        } catch (e: Exception) {
            lastError = e
        }

        // Stage 3 & 4: Direct RFCOMM channel bypass across all candidate bridge channels (22, 23, 24, 19)
        for (channel in MEDIATHANG_RFCOMM_CHANNELS) {
            for (methodName in listOf("createInsecureRfcommSocket", "createRfcommSocket")) {
                try {
                    val method = device.javaClass.getMethod(methodName, Int::class.javaPrimitiveType)
                    val sock = method.invoke(device, channel) as? BluetoothSocket
                    if (sock != null) {
                        try {
                            sock.connect()
                            return sock
                        } catch (e: Exception) {
                            runCatching { sock.close() }
                            lastError = e
                        }
                    }
                } catch (e: Exception) {
                    lastError = e
                }
            }
        }

        // Refresh SDP UUIDs in the background so subsequent retries see newly registered profiles
        runCatching { device.fetchUuidsWithSdp() }
        throw (lastError as? IOException) ?: IOException(lastError?.message ?: "Bluetooth RFCOMM socket failed")
    }

    @SuppressLint("MissingPermission")
    private fun startConnectionLoop(address: String) {
        connectionJob?.cancel()
        connectionJob = scope.launch {
            var backoffMs = 2000L
            while (isActive) {
                try {
                    updateStatus("Connecting to $address...")
                    val btManager = getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager
                    val adapter: BluetoothAdapter = btManager.adapter
                        ?: throw IllegalStateException("Bluetooth adapter unavailable")
                    val device = adapter.getRemoteDevice(address)
                    val socket = connectRfcommSocket(adapter, device)

                    synchronized(writeLock) {
                        activeSocket = socket
                        activeWriter = BufferedWriter(OutputStreamWriter(socket.outputStream, Charsets.UTF_8))
                    }
                    backoffMs = 2000L

                    val devName = device.name ?: address
                    applicationContext
                        .getSharedPreferences(InfoFeedsRelay.PREFS_NAME, Context.MODE_PRIVATE)
                        .edit()
                        .putString(MediaSessionRelay.PREF_LAST_DEVICE_ADDRESS, address)
                        .putString(MediaSessionRelay.PREF_LAST_DEVICE_NAME, devName)
                        .apply()

                    updateStatus("Connected to $devName")

                    // Push live media snapshot immediately upon connect
                    val fresh = MediaSessionRelay.instance?.refreshAndEmitSnapshot()
                        ?: MediaSessionRelay.lastSnapshot
                    if (fresh != null) {
                        sendLine(fresh.toString())
                    }

                    // Push Stocks, Flights, and News settings managed on the Android phone
                    sendLine(InfoFeedsRelay.buildCompanionConfigJson(this@BluetoothSppService).toString())

                    // Start periodic Phone GPS relay (coarse location for Weather, Local News & Flights)
                    startLocationRelayLoop()

                    val reader = BufferedReader(InputStreamReader(socket.inputStream, Charsets.UTF_8))
                    while (isActive) {
                        val line = reader.readLine() ?: break
                        if (line.isBlank()) continue
                        launch { handleInboundLine(line) }
                    }
                } catch (e: Exception) {
                    updateStatus("Reconnecting (${e.message ?: "SPP link lost"})...")
                } finally {
                    locationJob?.cancel()
                    closeSocket()
                }
                delay(backoffMs)
                backoffMs = (backoffMs * 2).coerceAtMost(15_000L)
            }
        }
    }

    private fun startLocationRelayLoop() {
        locationJob?.cancel()
        lastPushedLat = null
        lastPushedLon = null
        locationJob = scope.launch {
            var manualSentOnConnect = false
            while (isActive) {
                runCatching {
                    val manualLoc = InfoFeedsRelay.buildManualWeatherLocationJson(this@BluetoothSppService)
                    if (manualLoc != null) {
                        if (!manualSentOnConnect) {
                            sendLine(manualLoc.toString())
                            manualSentOnConnect = true
                        }
                    } else {
                        manualSentOnConnect = false
                        val payload = resolvePhoneLocationJson(force = lastPushedLat == null)
                        if (payload != null) {
                            sendLine(payload.toString())
                        }
                    }
                }
                delay(5 * 60_000L) // Re-check every 5 minutes while driving
            }
        }
    }

    @SuppressLint("MissingPermission")
    private fun resolvePhoneLocationJson(force: Boolean): JSONObject? {
        val hasLocationPerm = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.ACCESS_COARSE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        if (!hasLocationPerm) return null

        val lm = getSystemService(Context.LOCATION_SERVICE) as? LocationManager ?: return null
        val candidates = listOfNotNull(
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                runCatching { lm.getLastKnownLocation(LocationManager.FUSED_PROVIDER) }.getOrNull()
            } else null,
            runCatching { lm.getLastKnownLocation(LocationManager.NETWORK_PROVIDER) }.getOrNull(),
            runCatching { lm.getLastKnownLocation(LocationManager.GPS_PROVIDER) }.getOrNull(),
            runCatching { lm.getLastKnownLocation(LocationManager.PASSIVE_PROVIDER) }.getOrNull()
        )
        val best: Location = candidates.maxByOrNull { it.time } ?: return null
        val lat = best.latitude
        val lon = best.longitude

        val prevLat = lastPushedLat
        val prevLon = lastPushedLon
        if (!force && prevLat != null && prevLon != null) {
            if (distanceKm(prevLat, prevLon, lat, lon) < 3.0) {
                return null // Still in the same area
            }
        }

        lastPushedLat = lat
        lastPushedLon = lon

        var cityName = "Current Location"
        var regionName = "${"%.2f".format(Locale.US, lat)}, ${"%.2f".format(Locale.US, lon)}"
        runCatching {
            if (Geocoder.isPresent()) {
                @Suppress("DEPRECATION")
                val addresses = Geocoder(this, Locale.US).getFromLocation(lat, lon, 1)
                val first = addresses?.firstOrNull()
                if (first != null) {
                    cityName = first.locality
                        ?: first.subAdminArea
                        ?: first.adminArea
                        ?: cityName
                    regionName = first.adminArea ?: first.countryCode ?: regionName
                }
            }
        }

        return JSONObject().apply {
            put("event", "location.update")
            put("latitude", lat)
            put("longitude", lon)
            put("name", cityName)
            put("region", regionName)
        }
    }

    private fun distanceKm(lat1: Double, lon1: Double, lat2: Double, lon2: Double): Double {
        val r = 6371.0
        val dLat = Math.toRadians(lat2 - lat1)
        val dLon = Math.toRadians(lon2 - lon1)
        val a = sin(dLat / 2).pow(2) +
            cos(Math.toRadians(lat1)) * cos(Math.toRadians(lat2)) * sin(dLon / 2).pow(2)
        return 2 * r * atan2(sqrt(a), sqrt(1 - a))
    }

    private fun handleInboundLine(rawLine: String) {
        val req = runCatching { JSONObject(rawLine) }.getOrNull() ?: return
        val id = req.optString("id", "")
        val method = req.optString("method", "")
        val params = req.optJSONObject("params") ?: JSONObject()

        try {
            val result: JSONObject = when {
                method == "feeds.location" -> {
                    applicationContext
                        .getSharedPreferences(InfoFeedsRelay.PREFS_NAME, Context.MODE_PRIVATE)
                        .edit()
                        .putBoolean(InfoFeedsRelay.PREF_WEATHER_MANUAL_MODE, false)
                        .apply()
                    val loc = resolvePhoneLocationJson(force = true)
                        ?: throw IllegalStateException("Location permission not granted on phone")
                    loc
                }
                method.startsWith("feeds.") -> feedsRelay.handleRpc(method, params)
                method == "config.get" -> {
                    val cfg = InfoFeedsRelay.buildCompanionConfigJson(this)
                    sendLine(cfg.toString())
                    cfg
                }
                method == "media.request_snapshot" -> {
                    val snap = MediaSessionRelay.instance?.refreshAndEmitSnapshot()
                        ?: MediaSessionRelay.lastSnapshot
                    if (snap != null) {
                        sendLine(snap.toString())
                    }
                    JSONObject().put("ok", snap != null)
                }
                method == "media.control" -> {
                    val ok = MediaSessionRelay.instance?.handleControl(
                        action = params.optString("action", "toggle"),
                        seekDeltaMs = params.optLong("seekDeltaMs", 0L),
                        seekPositionMs = params.optLong("positionMs", -1L)
                    ) ?: false
                    JSONObject().put("ok", ok)
                }
                method == "media.volume" -> {
                    val pct = MediaSessionRelay.instance?.adjustVolume(params.optInt("delta", 0)) ?: 70
                    JSONObject().put("ok", true).put("volumePercent", pct)
                }
                method == "provider.launch" -> {
                    val ok = MediaSessionRelay.launchProviderApp(this, params.optString("provider", ""))
                    JSONObject().put("ok", ok)
                }
                method == "provider.handoff" -> {
                    val ok = MediaSessionRelay.launchOfficialUri(this, params.optString("uri", ""))
                    JSONObject().put("ok", ok)
                }
                else -> throw IllegalArgumentException("Unknown method: $method")
            }

            if (id.isNotEmpty()) {
                val resp = JSONObject().put("id", id).put("result", result)
                sendLine(resp.toString())
            }
        } catch (e: Exception) {
            if (id.isNotEmpty()) {
                val errResp = JSONObject()
                    .put("id", id)
                    .put("error", e.message ?: "Companion request failed")
                sendLine(errResp.toString())
            }
        }
    }

    private fun sendLine(json: String) {
        var failed = false
        synchronized(writeLock) {
            val writer = activeWriter ?: return
            try {
                writer.write(json)
                writer.write("\n")
                writer.flush()
            } catch (_: Exception) {
                failed = true
            }
        }
        if (failed) {
            // Unblock readLine() immediately so connectionJob enters exponential-backoff reconnect
            closeSocket()
        }
    }

    private fun closeSocket() {
        synchronized(writeLock) {
            runCatching { activeWriter?.close() }
            runCatching { activeSocket?.close() }
            activeWriter = null
            activeSocket = null
        }
    }

    private fun stopBridge() {
        locationJob?.cancel()
        connectionJob?.cancel()
        closeSocket()
        updateStatus("Stopped")
    }

    private fun updateStatus(message: String) {
        currentStatus = message
        onStatusChanged?.invoke(message)
        runCatching {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.notify(NOTIFICATION_ID, buildNotification(message))
        }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "MediaThang Bluetooth Bridge",
                NotificationManager.IMPORTANCE_LOW
            )
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.createNotificationChannel(channel)
        }
    }

    private fun buildNotification(text: String): Notification {
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("MediaThang")
            .setContentText(text)
            .setSmallIcon(R.drawable.ic_mediathang)
            .setOngoing(true)
            .build()
    }

    override fun onDestroy() {
        activeInstance = null
        MediaSessionRelay.onSnapshotListener = null
        stopBridge()
        feedsRelay.shutdown()
        scope.cancel()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        val MEDIATHANG_SPP_UUID: UUID = UUID.fromString("7e57c0de-1337-4a8e-9c12-6d6564696174")
        val MEDIATHANG_RFCOMM_CHANNELS = listOf(22, 23, 24, 19)
        const val ACTION_START = "app.mediathang.companion.START"
        const val ACTION_STOP = "app.mediathang.companion.STOP"
        const val EXTRA_DEVICE_ADDRESS = "device_address"
        private const val CHANNEL_ID = "mediathang_spp_bridge"
        private const val NOTIFICATION_ID = 4108

        @Volatile
        private var activeInstance: BluetoothSppService? = null

        @Volatile
        private var fallbackFeedsRelay: InfoFeedsRelay? = null

        @Volatile
        var currentStatus: String = "Idle"

        @Volatile
        var onStatusChanged: ((String) -> Unit)? = null

        @Volatile
        var onMediaChanged: ((JSONObject) -> Unit)? = null

        fun getSharedFeedsRelay(context: Context): InfoFeedsRelay {
            activeInstance?.let { return it.feedsRelay }
            val existing = fallbackFeedsRelay
            if (existing != null) return existing
            return synchronized(this) {
                fallbackFeedsRelay ?: InfoFeedsRelay(context.applicationContext).also {
                    fallbackFeedsRelay = it
                }
            }
        }

        fun clearStocksCache() {
            fallbackFeedsRelay?.clearStocksCache()
            val svc = activeInstance ?: return
            svc.feedsRelay.clearStocksCache()
            svc.scope.launch {
                svc.sendLine(
                    JSONObject().put("event", "feeds.stocks_key_updated").toString()
                )
            }
        }

        fun pushCompanionConfig(context: Context) {
            val payload = InfoFeedsRelay.buildCompanionConfigJson(context).toString()
            val svc = activeInstance ?: return
            svc.scope.launch {
                svc.sendLine(payload)
            }
        }

        fun pushWeatherLocation(context: Context, useGpsReset: Boolean = false) {
            val svc = activeInstance ?: return
            svc.scope.launch {
                runCatching {
                    if (useGpsReset) {
                        svc.lastPushedLat = null
                        svc.lastPushedLon = null
                        val gps = svc.resolvePhoneLocationJson(force = true)
                        if (gps != null) {
                            gps.put("manual", false)
                            gps.put("source", "phone_gps_reset")
                            svc.sendLine(gps.toString())
                        }
                    } else {
                        val manual = InfoFeedsRelay.buildManualWeatherLocationJson(context)
                        if (manual != null) {
                            svc.sendLine(manual.toString())
                        }
                    }
                }
            }
        }
    }
}
