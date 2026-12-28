package app.mediathang.companion

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothSocket
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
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
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.util.UUID

/**
 * Foreground Bluetooth RFCOMM/SPP Service matching Nocturne's daemon SPP UUID (00001101).
 * Bridges newline-delimited JSON-RPC calls from the Car Thing (127.0.0.1:5000 -> nocturned)
 * to InfoFeedsRelay and MediaSessionRelay while A2DP audio remains on your car stereo.
 */
class BluetoothSppService : Service() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private lateinit var feedsRelay: InfoFeedsRelay
    private var connectionJob: Job? = null
    private var activeSocket: BluetoothSocket? = null
    private var activeWriter: BufferedWriter? = null
    private val writeLock = Any()

    override fun onCreate() {
        super.onCreate()
        activeInstance = this
        feedsRelay = InfoFeedsRelay(this)
        createNotificationChannel()
        MediaSessionRelay.onSnapshotListener = { snapshot ->
            sendLine(snapshot.toString())
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopBridge()
            stopSelf()
            return START_NOT_STICKY
        }

        val deviceAddress = intent?.getStringExtra(EXTRA_DEVICE_ADDRESS).orEmpty()
        val notification = buildNotification(
            if (deviceAddress.isNotEmpty()) "Connecting to Car Thing ($deviceAddress)..."
            else "Waiting for paired Car Thing..."
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }

        if (deviceAddress.isNotEmpty()) {
            startConnectionLoop(deviceAddress)
        }
        return START_STICKY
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
                    val socket = device.createRfcommSocketToServiceRecord(NOCTURNE_SPP_UUID)
                    socket.connect()

                    activeSocket = socket
                    activeWriter = BufferedWriter(OutputStreamWriter(socket.outputStream, Charsets.UTF_8))
                    backoffMs = 2000L
                    updateStatus("Connected to ${device.name ?: address}")

                    // Push current media track immediately upon reconnect
                    MediaSessionRelay.lastSnapshot?.let { sendLine(it.toString()) }

                    val reader = BufferedReader(InputStreamReader(socket.inputStream, Charsets.UTF_8))
                    while (isActive) {
                        val line = reader.readLine() ?: break
                        if (line.isBlank()) continue
                        launch { handleInboundLine(line) }
                    }
                } catch (e: Exception) {
                    updateStatus("Reconnecting (${e.message ?: "SPP link lost"})...")
                } finally {
                    closeSocket()
                }
                delay(backoffMs)
                backoffMs = (backoffMs * 2).coerceAtMost(15_000L)
            }
        }
    }

    private fun handleInboundLine(rawLine: String) {
        val req = runCatching { JSONObject(rawLine) }.getOrNull() ?: return
        val id = req.optString("id", "")
        val method = req.optString("method", "")
        val params = req.optJSONObject("params") ?: JSONObject()

        try {
            val result: JSONObject = when {
                method.startsWith("feeds.") -> feedsRelay.handleRpc(method, params)
                method == "media.control" -> {
                    val ok = MediaSessionRelay.instance?.handleControl(
                        params.optString("action", "toggle"),
                        params.optLong("seekDeltaMs", 0L)
                    ) ?: false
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
        synchronized(writeLock) {
            runCatching {
                activeWriter?.write(json)
                activeWriter?.write("\n")
                activeWriter?.flush()
            }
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
        connectionJob?.cancel()
        closeSocket()
        updateStatus("Stopped")
    }

    private fun updateStatus(message: String) {
        currentStatus = message
        onStatusChanged?.invoke(message)
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.notify(NOTIFICATION_ID, buildNotification(message))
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
        val NOCTURNE_SPP_UUID: UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")
        const val ACTION_START = "app.mediathang.companion.START"
        const val ACTION_STOP = "app.mediathang.companion.STOP"
        const val EXTRA_DEVICE_ADDRESS = "device_address"
        private const val CHANNEL_ID = "mediathang_spp_bridge"
        private const val NOTIFICATION_ID = 4108

        @Volatile
        private var activeInstance: BluetoothSppService? = null

        @Volatile
        var currentStatus: String = "Idle"

        @Volatile
        var onStatusChanged: ((String) -> Unit)? = null

        fun clearStocksCache() {
            activeInstance?.feedsRelay?.clearStocksCache()
        }
    }
}
