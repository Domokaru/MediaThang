package dev.nocturne.ytmstagea

import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothSocket
import android.content.ComponentName
import android.graphics.Bitmap
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.service.notification.NotificationListenerService
import android.util.Base64
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.OutputStream
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicLong

/**
 * Minimal Android 14 Stage A YouTube Music Bridge (Clean-Room, GPL-3.0).
 *
 * Why this exists:
 * - Zero unofficial YouTube API calls, zero cookies, zero audio stream extraction.
 * - Keeps Bluetooth A2DP audio routed cleanly to your car stereo while sending
 *   live YouTube Music metadata, pre-scaled 300x300 artwork, and transport controls
 *   over Nocturne's verified SPP RFCOMM UUID (00001101-0000-1000-8000-00805f9b34fb).
 * - Playback stays 100% inside the official YouTube Music app on Android 14.
 *
 * Required Android 14 manifest declarations:
 * - <uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />
 * - Bind NotificationListenerService in Settings -> Notification Access.
 */
class NocturneYtmStageABridge : NotificationListenerService() {

    companion object {
        const val YTM_PACKAGE = "com.google.android.apps.youtube.music"
        val NOCTURNE_SPP_UUID: UUID = UUID.fromString("00001101-0000-1000-8000-00805f9b34fb")
        const val ARTWORK_MAX_DIM_PX = 300
        const val ARTWORK_JPEG_QUALITY = 78
    }

    private val ioExecutor = Executors.newSingleThreadExecutor()
    private val mediaGeneration = AtomicLong(1)
    private var activeYtmController: MediaController? = null
    private var btSocket: BluetoothSocket? = null
    private var btOut: OutputStream? = null

    private val sessionListener =
        MediaSessionManager.OnActiveSessionsChangedListener { controllers ->
            attachYouTubeMusicController(controllers)
        }

    private val controllerCallback = object : MediaController.Callback() {
        override fun onMetadataChanged(metadata: MediaMetadata?) {
            pushNowPlayingSnapshot()
        }

        override fun onPlaybackStateChanged(state: PlaybackState?) {
            pushNowPlayingSnapshot()
        }
    }

    override fun onListenerConnected() {
        super.onListenerConnected()
        val manager = getSystemService(MEDIA_SESSION_SERVICE) as MediaSessionManager
        val listenerComponent = ComponentName(this, NocturneYtmStageABridge::class.java)
        manager.addOnActiveSessionsChangedListener(sessionListener, listenerComponent)
        attachYouTubeMusicController(manager.getActiveSessions(listenerComponent))
    }

    override fun onListenerDisconnected() {
        detachCurrentController()
        closeBluetoothSocket()
        super.onListenerDisconnected()
    }

    private fun attachYouTubeMusicController(controllers: List<MediaController>?) {
        val ytm = controllers?.firstOrNull { it.packageName == YTM_PACKAGE }
        if (ytm?.sessionToken == activeYtmController?.sessionToken) return

        detachCurrentController()
        activeYtmController = ytm
        activeYtmController?.registerCallback(controllerCallback)
        pushNowPlayingSnapshot()
    }

    private fun detachCurrentController() {
        activeYtmController?.unregisterCallback(controllerCallback)
        activeYtmController = null
    }

    /** Connects over classic Bluetooth SPP to the paired Car Thing device. */
    fun connectToCarThing(carThingDevice: BluetoothDevice) {
        ioExecutor.execute {
            closeBluetoothSocket()
            val adapter = BluetoothAdapter.getDefaultAdapter() ?: return@execute
            adapter.cancelDiscovery()
            val socket = carThingDevice.createRfcommSocketToServiceRecord(NOCTURNE_SPP_UUID)
            socket.connect()
            btSocket = socket
            btOut = socket.outputStream
            pushNowPlayingSnapshot()
        }
    }

    /** Handles canonical `media.control.*` commands forwarded from `nocturned`. */
    fun handleInboundControlMethod(method: String, seekPositionMs: Long? = null) {
        val controls = activeYtmController?.transportControls ?: return
        when (method) {
            "media.control.play" -> controls.play()
            "media.control.pause" -> controls.pause()
            "media.control.next" -> controls.skipToNext()
            "media.control.previous", "media.control.prev" -> controls.skipToPrevious()
            "provider.playback.seek" -> if (seekPositionMs != null) controls.seekTo(seekPositionMs)
        }
    }

    private fun pushNowPlayingSnapshot() {
        val controller = activeYtmController ?: return
        val metadata = controller.metadata
        val playback = controller.playbackState
        val gen = mediaGeneration.incrementAndGet()

        val title = metadata?.getString(MediaMetadata.METADATA_KEY_TITLE).orEmpty()
        val artist = metadata?.getString(MediaMetadata.METADATA_KEY_ARTIST).orEmpty()
        val album = metadata?.getString(MediaMetadata.METADATA_KEY_ALBUM).orEmpty()
        val durationMs = metadata?.getLong(MediaMetadata.METADATA_KEY_DURATION) ?: 0L
        val positionMs = playback?.position ?: 0L
        val isPlaying = playback?.state == PlaybackState.STATE_PLAYING

        val updateEvent = JSONObject().apply {
            put("event", "media_now_playing_update")
            put("data", JSONObject().apply {
                put("media_generation", gen)
                put("media_item_attributes", JSONObject().apply {
                    put("title", title)
                    put("artist", artist)
                    put("album", album)
                    put("durationMs", durationMs)
                })
                put("playback_attributes", JSONObject().apply {
                    put("packageName", YTM_PACKAGE)
                    put("isPlaying", isPlaying)
                    put("positionMs", positionMs)
                })
            })
        }

        writeFrameLine(updateEvent.toString())

        // Pre-scale artwork to 300x300 JPEG on Android so Car Thing RAM/BT stays fast.
        val rawArt: Bitmap? = metadata?.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART)
            ?: metadata?.getBitmap(MediaMetadata.METADATA_KEY_ART)
        if (rawArt != null) {
            val scaled = Bitmap.createScaledBitmap(rawArt, ARTWORK_MAX_DIM_PX, ARTWORK_MAX_DIM_PX, true)
            val baos = ByteArrayOutputStream()
            scaled.compress(Bitmap.CompressFormat.JPEG, ARTWORK_JPEG_QUALITY, baos)
            val b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP)

            val artEvent = JSONObject().apply {
                put("event", "media_now_playing_artwork")
                put("data", JSONObject().apply {
                    put("content_type", "image/jpeg")
                    put("media_generation", gen)
                    put("data", b64)
                })
            }
            writeFrameLine(artEvent.toString())
        }
    }

    private fun writeFrameLine(payload: String) {
        ioExecutor.execute {
            val out = btOut ?: return@execute
            try {
                out.write((payload + "\n").toByteArray(Charsets.UTF_8))
                out.flush()
            } catch (_: Exception) {
                closeBluetoothSocket()
            }
        }
    }

    private fun closeBluetoothSocket() {
        try {
            btOut?.close()
            btSocket?.close()
        } catch (_: Exception) {
            // Best-effort socket cleanup on disconnect.
        } finally {
            btOut = null
            btSocket = null
        }
    }
}
