package app.mediathang.companion

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.net.Uri
import android.service.notification.NotificationListenerService
import android.util.Base64
import org.json.JSONObject
import java.io.ByteArrayOutputStream

/**
 * MediaThang Android 14 MediaSession Relay.
 * Observes all 8 supported audio & video apps via NotificationListenerService + MediaSessionManager,
 * emits normalized Now Playing JSON (with 300x300 JPEG artwork), and forwards transport/seek commands
 * without touching audio streams (A2DP stays directly paired to the car stereo).
 */
class MediaSessionRelay : NotificationListenerService() {

    private var sessionManager: MediaSessionManager? = null
    private var activeController: MediaController? = null

    private val controllerCallback = object : MediaController.Callback() {
        override fun onPlaybackStateChanged(state: PlaybackState?) {
            emitCurrentSnapshot()
        }

        override fun onMetadataChanged(metadata: MediaMetadata?) {
            emitCurrentSnapshot()
        }
    }

    private val sessionsListener = MediaSessionManager.OnActiveSessionsChangedListener { controllers ->
        bindBestController(controllers.orEmpty())
    }

    override fun onListenerConnected() {
        super.onListenerConnected()
        instance = this
        val mgr = getSystemService(Context.MEDIA_SESSION_SERVICE) as? MediaSessionManager ?: return
        sessionManager = mgr
        val component = ComponentName(this, MediaSessionRelay::class.java)
        try {
            mgr.addOnActiveSessionsChangedListener(sessionsListener, component)
            bindBestController(mgr.getActiveSessions(component))
        } catch (_: SecurityException) {
            // Notification access not yet granted by user
        }
    }

    override fun onListenerDisconnected() {
        super.onListenerDisconnected()
        detachController()
        sessionManager?.removeOnActiveSessionsChangedListener(sessionsListener)
        instance = null
    }

    private fun detachController() {
        activeController?.unregisterCallback(controllerCallback)
        activeController = null
    }

    private fun bindBestController(controllers: List<MediaController>) {
        val supported = controllers.filter { SUPPORTED_PACKAGES.containsKey(it.packageName) }
        val chosen = supported.firstOrNull {
            it.playbackState?.state == PlaybackState.STATE_PLAYING
        } ?: supported.firstOrNull()

        if (chosen?.sessionToken == activeController?.sessionToken) {
            emitCurrentSnapshot()
            return
        }

        detachController()
        activeController = chosen
        activeController?.registerCallback(controllerCallback)
        emitCurrentSnapshot()
    }

    private fun emitCurrentSnapshot() {
        val payload = buildSnapshotJson() ?: return
        lastSnapshot = payload
        onSnapshotListener?.invoke(payload)
    }

    fun buildSnapshotJson(): JSONObject? {
        val ctrl = activeController ?: return null
        val providerId = SUPPORTED_PACKAGES[ctrl.packageName] ?: return null
        val meta = ctrl.metadata
        val pb = ctrl.playbackState

        val title = meta?.getString(MediaMetadata.METADATA_KEY_TITLE) ?: "Unknown Title"
        val artist = meta?.getString(MediaMetadata.METADATA_KEY_ARTIST)
            ?: meta?.getString(MediaMetadata.METADATA_KEY_AUTHOR)
            ?: ""
        val album = meta?.getString(MediaMetadata.METADATA_KEY_ALBUM) ?: ""
        val durationMs = meta?.getLong(MediaMetadata.METADATA_KEY_DURATION) ?: 0L
        val positionMs = pb?.position ?: 0L
        val isPlaying = pb?.state == PlaybackState.STATE_PLAYING

        val artBitmap = meta?.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART)
            ?: meta?.getBitmap(MediaMetadata.METADATA_KEY_ART)
        val artBase64 = artBitmap?.let { encodeThumbnailBase64(it) }

        return JSONObject().apply {
            put("event", "media.now_playing")
            put("provider", providerId)
            put("packageName", ctrl.packageName)
            put("title", title)
            put("artist", artist)
            put("album", album)
            put("durationMs", durationMs)
            put("positionMs", positionMs)
            put("isPlaying", isPlaying)
            if (artBase64 != null) {
                put("artJpegBase64", artBase64)
            }
        }
    }

    fun handleControl(action: String, seekDeltaMs: Long = 0L): Boolean {
        val ctrl = activeController ?: return false
        val controls = ctrl.transportControls
        return when (action) {
            "play" -> { controls.play(); true }
            "pause" -> { controls.pause(); true }
            "toggle" -> {
                if (ctrl.playbackState?.state == PlaybackState.STATE_PLAYING) controls.pause()
                else controls.play()
                true
            }
            "next" -> { controls.skipToNext(); true }
            "previous" -> { controls.skipToPrevious(); true }
            "seek_delta" -> {
                val cur = ctrl.playbackState?.position ?: 0L
                val target = (cur + seekDeltaMs).coerceAtLeast(0L)
                controls.seekTo(target)
                true
            }
            else -> false
        }
    }

    private fun encodeThumbnailBase64(bitmap: Bitmap): String {
        val scaled = Bitmap.createScaledBitmap(bitmap, 300, 300, true)
        val baos = ByteArrayOutputStream()
        scaled.compress(Bitmap.CompressFormat.JPEG, 78, baos)
        return Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP)
    }

    companion object {
        val SUPPORTED_PACKAGES: Map<String, String> = mapOf(
            "com.google.android.apps.youtube.music" to "youtube_music",
            "com.google.android.youtube" to "youtube",
            "com.spotify.music" to "spotify",
            "com.pandora.android" to "pandora",
            "com.amazon.mp3" to "amazon_music",
            "com.aspiro.tidal" to "tidal",
            "com.audible.application" to "audible",
            "com.soundcloud.android" to "soundcloud",
        )

        private val ALLOWED_HANDOFF_HOSTS = setOf(
            "music.youtube.com",
            "www.youtube.com",
            "youtu.be",
            "open.spotify.com",
            "www.pandora.com",
            "music.amazon.com",
            "listen.tidal.com",
            "www.audible.com",
            "soundcloud.com",
        )

        @Volatile
        var instance: MediaSessionRelay? = null

        @Volatile
        var lastSnapshot: JSONObject? = null

        @Volatile
        var onSnapshotListener: ((JSONObject) -> Unit)? = null

        fun launchOfficialUri(context: Context, rawUrl: String): Boolean {
            val parsed = runCatching { Uri.parse(rawUrl) }.getOrNull() ?: return false
            if (parsed.scheme != "https") return false
            val host = parsed.host?.lowercase() ?: return false
            if (host !in ALLOWED_HANDOFF_HOSTS) return false
            val intent = Intent(Intent.ACTION_VIEW, parsed).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            return runCatching {
                context.startActivity(intent)
                true
            }.getOrDefault(false)
        }
    }
}
