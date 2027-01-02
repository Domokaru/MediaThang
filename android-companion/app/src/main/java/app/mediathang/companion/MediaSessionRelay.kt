package app.mediathang.companion

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothDevice
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import android.media.AudioManager
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSession
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import android.service.notification.NotificationListenerService
import android.util.Base64
import android.view.KeyEvent
import androidx.core.content.ContextCompat
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL

/**
 * MediaThang Android 14 MediaSession Relay & Bluetooth Car-Start Auto-Connector.
 *
 * - Observes ALL active Android MediaControllers simultaneously so switching or starting playback
 *   in any of the 8 supported apps (YouTube Music, YouTube, Spotify, Pandora, Amazon Music, Tidal,
 *   Audible, SoundCloud) or other Android players immediately switches the Car Thing UI.
 * - Uses a 3-tier album artwork resolver (MediaMetadata Bitmap -> content:// & cached https://
 *   URI -> active Notification largeIcon) to guarantee cover art across Spotify, Audible,
 *   Amazon Music, YouTube Music, Tidal, Pandora, and SoundCloud on Android 14/15.
 * - Listens for BluetoothDevice.ACTION_ACL_CONNECTED while bound by the OS to auto-start
 *   BluetoothSppService when the Car Thing powers on in the car (Android 14 FGS-safe).
 */
class MediaSessionRelay : NotificationListenerService() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var sessionManager: MediaSessionManager? = null
    private var activeController: MediaController? = null
    private val trackedControllers =
        LinkedHashMap<MediaSession.Token, Pair<MediaController, MediaController.Callback>>()

    // Small bounded LRU cache for remote https:// artwork URLs (Spotify, SoundCloud, etc.)
    private val artUrlCache = object : LinkedHashMap<String, String>(16, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, String>?): Boolean {
            return size > 12
        }
    }
    private val artInFlight = HashSet<String>()
    private var btReceiverRegistered = false

    private val sessionsListener = MediaSessionManager.OnActiveSessionsChangedListener { controllers ->
        syncControllers(controllers.orEmpty())
    }

    // Android 14 FGS-safe auto-connect when the Car Thing powers on and establishes Bluetooth ACL
    private val btAclReceiver = object : BroadcastReceiver() {
        @SuppressLint("MissingPermission")
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action != BluetoothDevice.ACTION_ACL_CONNECTED) return
            val prefs = applicationContext.getSharedPreferences(InfoFeedsRelay.PREFS_NAME, Context.MODE_PRIVATE)
            if (!prefs.getBoolean(PREF_AUTO_CONNECT, true)) return

            val device: BluetoothDevice? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE, BluetoothDevice::class.java)
            } else {
                @Suppress("DEPRECATION")
                intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE)
            }
            val addr = device?.address ?: return
            val savedAddr = prefs.getString(PREF_LAST_DEVICE_ADDRESS, "").orEmpty()
            val hasBtPerm = Build.VERSION.SDK_INT < Build.VERSION_CODES.S ||
                ContextCompat.checkSelfPermission(
                    applicationContext,
                    Manifest.permission.BLUETOOTH_CONNECT
                ) == PackageManager.PERMISSION_GRANTED
            val devName = if (hasBtPerm) runCatching { device.name.orEmpty().lowercase() }.getOrDefault("") else ""
            val looksLikeCarThing = devName.contains("car thing") ||
                devName.contains("nocturne") ||
                devName.contains("mediathang")

            if ((savedAddr.isNotEmpty() && addr.equals(savedAddr, ignoreCase = true)) || looksLikeCarThing) {
                val svcIntent = Intent(applicationContext, BluetoothSppService::class.java).apply {
                    action = BluetoothSppService.ACTION_START
                    putExtra(BluetoothSppService.EXTRA_DEVICE_ADDRESS, addr)
                }
                runCatching {
                    ContextCompat.startForegroundService(applicationContext, svcIntent)
                }
            }
        }
    }

    override fun onListenerConnected() {
        super.onListenerConnected()
        instance = this
        registerBtAutoConnectReceiver()

        val mgr = getSystemService(Context.MEDIA_SESSION_SERVICE) as? MediaSessionManager ?: return
        sessionManager = mgr
        val component = ComponentName(this, MediaSessionRelay::class.java)
        try {
            mgr.addOnActiveSessionsChangedListener(sessionsListener, component)
            syncControllers(mgr.getActiveSessions(component))
        } catch (_: SecurityException) {
            // Notification access not yet granted by user
        }
    }

    override fun onListenerDisconnected() {
        super.onListenerDisconnected()
        unregisterBtAutoConnectReceiver()
        clearAllControllers()
        sessionManager?.removeOnActiveSessionsChangedListener(sessionsListener)
        instance = null
    }

    override fun onDestroy() {
        unregisterBtAutoConnectReceiver()
        clearAllControllers()
        scope.cancel()
        super.onDestroy()
    }

    private fun registerBtAutoConnectReceiver() {
        if (btReceiverRegistered) return
        val filter = IntentFilter(BluetoothDevice.ACTION_ACL_CONNECTED)
        runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(btAclReceiver, filter, Context.RECEIVER_EXPORTED)
            } else {
                registerReceiver(btAclReceiver, filter)
            }
            btReceiverRegistered = true
        }
    }

    private fun unregisterBtAutoConnectReceiver() {
        if (!btReceiverRegistered) return
        runCatching { unregisterReceiver(btAclReceiver) }
        btReceiverRegistered = false
    }

    private fun clearAllControllers() {
        synchronized(trackedControllers) {
            for ((_, pair) in trackedControllers) {
                runCatching { pair.first.unregisterCallback(pair.second) }
            }
            trackedControllers.clear()
            activeController = null
        }
    }

    private fun syncControllers(controllers: List<MediaController>) {
        synchronized(trackedControllers) {
            val activeTokens = controllers.map { it.sessionToken }.toSet()
            val iterator = trackedControllers.entries.iterator()
            while (iterator.hasNext()) {
                val entry = iterator.next()
                if (entry.key !in activeTokens) {
                    runCatching { entry.value.first.unregisterCallback(entry.value.second) }
                    iterator.remove()
                }
            }

            for (ctrl in controllers) {
                if (!trackedControllers.containsKey(ctrl.sessionToken)) {
                    val cb = makeCallbackFor(ctrl)
                    runCatching { ctrl.registerCallback(cb) }
                    trackedControllers[ctrl.sessionToken] = ctrl to cb
                }
            }

            activeController = pickBestController(controllers)
        }
        emitCurrentSnapshot()
    }

    private fun makeCallbackFor(ctrl: MediaController): MediaController.Callback {
        return object : MediaController.Callback() {
            override fun onPlaybackStateChanged(state: PlaybackState?) {
                val st = state?.state
                val becamePlaying =
                    st == PlaybackState.STATE_PLAYING || st == PlaybackState.STATE_BUFFERING
                val shouldEmit = synchronized(trackedControllers) {
                    if (becamePlaying) {
                        activeController = ctrl
                    } else if (activeController == null) {
                        activeController = ctrl
                    }
                    becamePlaying || activeController?.sessionToken == ctrl.sessionToken
                }
                if (shouldEmit) {
                    emitCurrentSnapshot()
                }
            }

            override fun onMetadataChanged(metadata: MediaMetadata?) {
                val hasTitle = !metadata?.getString(MediaMetadata.METADATA_KEY_TITLE).isNullOrBlank()
                val shouldEmit = synchronized(trackedControllers) {
                    val activeIsPlaying =
                        activeController?.playbackState?.state == PlaybackState.STATE_PLAYING
                    if (activeController == null || (!activeIsPlaying && hasTitle && isSupported(ctrl.packageName))) {
                        activeController = ctrl
                    }
                    activeController?.sessionToken == ctrl.sessionToken
                }
                if (shouldEmit) {
                    emitCurrentSnapshot()
                }
            }
        }
    }

    private fun pickBestController(controllers: List<MediaController>): MediaController? {
        if (controllers.isEmpty()) return null
        val playingSupported = controllers.firstOrNull {
            isSupported(it.packageName) && isPlayingState(it.playbackState?.state)
        }
        if (playingSupported != null) return playingSupported

        val playingAny = controllers.firstOrNull { isPlayingState(it.playbackState?.state) }
        if (playingAny != null) return playingAny

        val firstSupported = controllers.firstOrNull { isSupported(it.packageName) }
        if (firstSupported != null) return firstSupported

        return controllers.firstOrNull()
    }

    private fun isPlayingState(state: Int?): Boolean {
        return state == PlaybackState.STATE_PLAYING || state == PlaybackState.STATE_BUFFERING
    }

    private fun isSupported(pkg: String?): Boolean {
        if (pkg.isNullOrBlank()) return false
        return resolveProviderId(pkg) != null
    }

    fun refreshAndEmitSnapshot(): JSONObject? {
        val mgr = sessionManager ?: (getSystemService(Context.MEDIA_SESSION_SERVICE) as? MediaSessionManager)
        if (mgr != null) {
            val component = ComponentName(this, MediaSessionRelay::class.java)
            runCatching {
                syncControllers(mgr.getActiveSessions(component))
            }
        }
        return buildSnapshotJson()?.also { payload ->
            lastSnapshot = payload
            onSnapshotListener?.invoke(payload)
        }
    }

    private fun emitCurrentSnapshot() {
        val payload = buildSnapshotJson() ?: return
        lastSnapshot = payload
        onSnapshotListener?.invoke(payload)
    }

    fun buildSnapshotJson(): JSONObject? {
        val ctrl = synchronized(trackedControllers) { activeController } ?: return null
        val providerId = resolveProviderId(ctrl.packageName) ?: "youtube_music"
        val meta = ctrl.metadata
        val pb = ctrl.playbackState

        val title = meta?.getString(MediaMetadata.METADATA_KEY_TITLE)?.takeIf { it.isNotBlank() }
            ?: meta?.getString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE)?.takeIf { it.isNotBlank() }
            ?: "Now Playing"
        val artist = meta?.getString(MediaMetadata.METADATA_KEY_ARTIST)?.takeIf { it.isNotBlank() }
            ?: meta?.getString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST)?.takeIf { it.isNotBlank() }
            ?: meta?.getString(MediaMetadata.METADATA_KEY_AUTHOR)?.takeIf { it.isNotBlank() }
            ?: meta?.getString(MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE).orEmpty()
        val album = meta?.getString(MediaMetadata.METADATA_KEY_ALBUM).orEmpty()
        val durationMs = (meta?.getLong(MediaMetadata.METADATA_KEY_DURATION) ?: 0L).coerceAtLeast(0L)
        val isPlaying = pb?.state == PlaybackState.STATE_PLAYING

        var positionMs = (pb?.position ?: 0L).coerceAtLeast(0L)
        if (isPlaying && pb != null && pb.lastPositionUpdateTime > 0L) {
            val delta = (SystemClock.elapsedRealtime() - pb.lastPositionUpdateTime).coerceAtLeast(0L)
            val speed = if (pb.playbackSpeed > 0f) pb.playbackSpeed else 1.0f
            positionMs += (delta * speed).toLong()
        }
        if (durationMs > 0L) {
            positionMs = positionMs.coerceIn(0L, durationMs)
        }

        val artBase64 = resolveArtworkBase64(ctrl, meta)

        val appLabel = runCatching {
            val ai = packageManager.getApplicationInfo(ctrl.packageName, 0)
            packageManager.getApplicationLabel(ai).toString()
        }.getOrDefault(FRIENDLY_PACKAGE_LABELS[ctrl.packageName] ?: ctrl.packageName)

        return JSONObject().apply {
            put("event", "media.now_playing")
            put("provider", providerId)
            put("packageName", ctrl.packageName)
            put("appLabel", appLabel)
            put("title", title)
            put("artist", artist)
            put("album", album)
            put("durationMs", durationMs)
            put("positionMs", positionMs)
            put("isPlaying", isPlaying)
            put("volumePercent", getCurrentMusicVolumePercent())
            if (artBase64 != null) {
                put("artJpegBase64", artBase64)
            }
        }
    }

    /**
     * 3-Tier Artwork Resolver for Android 14/15 compatibility across all 8 media apps:
     * 1) Direct MediaMetadata Bitmap (ALBUM_ART / ART / DISPLAY_ICON)
     * 2) MediaMetadata URI (content:// decoded immediately, or https:// fetched & cached async)
     * 3) Active Notification largeIcon fallback (helps Amazon Music, Audible, Pandora, Tidal)
     */
    private fun resolveArtworkBase64(ctrl: MediaController, meta: MediaMetadata?): String? {
        // Tier 1: Direct Bitmap
        val directBmp = meta?.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART)
            ?: meta?.getBitmap(MediaMetadata.METADATA_KEY_ART)
            ?: meta?.getBitmap(MediaMetadata.METADATA_KEY_DISPLAY_ICON)
        if (directBmp != null) {
            return encodeThumbnailBase64(directBmp)
        }

        // Tier 2: Artwork URI (content:// or https://)
        val artUriStr = meta?.getString(MediaMetadata.METADATA_KEY_ALBUM_ART_URI)?.takeIf { it.isNotBlank() }
            ?: meta?.getString(MediaMetadata.METADATA_KEY_ART_URI)?.takeIf { it.isNotBlank() }
            ?: meta?.getString(MediaMetadata.METADATA_KEY_DISPLAY_ICON_URI)?.takeIf { it.isNotBlank() }

        if (artUriStr != null) {
            synchronized(artUrlCache) {
                artUrlCache[artUriStr]?.let { return it }
            }
            if (artUriStr.startsWith("content://")) {
                val decoded = decodeContentUriBitmap(artUriStr)
                if (decoded != null) {
                    val encoded = encodeThumbnailBase64(decoded)
                    synchronized(artUrlCache) { artUrlCache[artUriStr] = encoded }
                    return encoded
                }
            } else if (artUriStr.startsWith("https://")) {
                fetchRemoteArtworkAsync(artUriStr, ctrl.sessionToken)
            }
        }

        // Tier 3: Active Notification largeIcon fallback
        val notifBmp = extractNotificationLargeIcon(ctrl.packageName)
        if (notifBmp != null) {
            return encodeThumbnailBase64(notifBmp)
        }
        return null
    }

    private fun decodeContentUriBitmap(uriStr: String): Bitmap? {
        return runCatching {
            val uri = Uri.parse(uriStr)
            contentResolver.openInputStream(uri)?.use { stream ->
                val opts = BitmapFactory.Options().apply { inSampleSize = 1 }
                BitmapFactory.decodeStream(stream, null, opts)
            }
        }.getOrNull()
    }

    private fun fetchRemoteArtworkAsync(urlStr: String, token: MediaSession.Token) {
        synchronized(artInFlight) {
            if (artInFlight.contains(urlStr)) return
            artInFlight.add(urlStr)
        }
        scope.launch {
            try {
                val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = 5000
                    readTimeout = 5000
                    instanceFollowRedirects = true
                    setRequestProperty("User-Agent", "MediaThang-Companion/1.0")
                }
                try {
                    if (conn.responseCode in 200..299) {
                        val contentLen = conn.contentLengthLong
                        if (contentLen <= 3_000_000L) {
                            val rawBytes = conn.inputStream.use { input ->
                                val out = ByteArrayOutputStream()
                                val buf = ByteArray(8192)
                                var total = 0
                                var read: Int
                                var exceeded = false
                                while (input.read(buf).also { read = it } != -1) {
                                    total += read
                                    if (total > 3_000_000) {
                                        exceeded = true
                                        break
                                    }
                                    out.write(buf, 0, read)
                                }
                                if (exceeded) ByteArray(0) else out.toByteArray()
                            }
                            if (rawBytes.isNotEmpty()) {
                                val bmp = BitmapFactory.decodeByteArray(rawBytes, 0, rawBytes.size)
                                if (bmp != null) {
                                    val encoded = encodeThumbnailBase64(bmp)
                                    bmp.recycle()
                                    synchronized(artUrlCache) { artUrlCache[urlStr] = encoded }
                                    val stillActive = synchronized(trackedControllers) {
                                        activeController?.sessionToken == token
                                    }
                                    if (stillActive) {
                                        emitCurrentSnapshot()
                                    }
                                }
                            }
                        }
                    }
                } finally {
                    conn.disconnect()
                }
            } catch (_: Exception) {
                // Non-fatal: Car Thing keeps showing provider disc cover fallback
            } finally {
                synchronized(artInFlight) { artInFlight.remove(urlStr) }
            }
        }
    }

    private fun extractNotificationLargeIcon(pkg: String): Bitmap? {
        return runCatching {
            val active = activeNotifications ?: return null
            val sbn = active.firstOrNull { it.packageName == pkg } ?: return null
            val icon = sbn.notification.getLargeIcon() ?: return null
            val drawable = icon.loadDrawable(this) ?: return null
            drawableToBitmap(drawable)
        }.getOrNull()
    }

    private fun drawableToBitmap(drawable: Drawable): Bitmap? {
        if (drawable is BitmapDrawable && drawable.bitmap != null) {
            return drawable.bitmap
        }
        val w = drawable.intrinsicWidth.coerceIn(64, 512)
        val h = drawable.intrinsicHeight.coerceIn(64, 512)
        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bmp)
        drawable.setBounds(0, 0, w, h)
        drawable.draw(canvas)
        return bmp
    }

    fun handleControl(action: String, seekDeltaMs: Long = 0L, seekPositionMs: Long = -1L): Boolean {
        val ctrl = synchronized(trackedControllers) { activeController }
        if (ctrl == null) {
            // Cold-start failover: wake last-played media app via Android hardware media key event
            if (action == "play" || action == "toggle") {
                val am = getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return false
                val now = SystemClock.uptimeMillis()
                runCatching {
                    am.dispatchMediaKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_MEDIA_PLAY, 0))
                    am.dispatchMediaKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_UP, KeyEvent.KEYCODE_MEDIA_PLAY, 0))
                }
                return true
            }
            return false
        }
        val controls = ctrl.transportControls
        val pb = ctrl.playbackState
        val supportedActions = pb?.actions ?: 0L

        return when (action) {
            "play" -> { controls.play(); true }
            "pause" -> { controls.pause(); true }
            "toggle" -> {
                if (pb?.state == PlaybackState.STATE_PLAYING) controls.pause()
                else controls.play()
                true
            }
            "next" -> { controls.skipToNext(); true }
            "previous" -> { controls.skipToPrevious(); true }
            "seek_delta" -> {
                val canSeek = (supportedActions and PlaybackState.ACTION_SEEK_TO) != 0L
                if (canSeek || supportedActions == 0L) {
                    var cur = pb?.position ?: 0L
                    if (pb?.state == PlaybackState.STATE_PLAYING && pb.lastPositionUpdateTime > 0L) {
                        val elapsed = (SystemClock.elapsedRealtime() - pb.lastPositionUpdateTime).coerceAtLeast(0L)
                        val speed = if (pb.playbackSpeed > 0f) pb.playbackSpeed else 1.0f
                        cur += (elapsed * speed).toLong()
                    }
                    val target = (cur + seekDeltaMs).coerceAtLeast(0L)
                    controls.seekTo(target)
                    true
                } else if (seekDeltaMs >= 0L && (supportedActions and PlaybackState.ACTION_FAST_FORWARD) != 0L) {
                    controls.fastForward()
                    true
                } else if (seekDeltaMs < 0L && (supportedActions and PlaybackState.ACTION_REWIND) != 0L) {
                    controls.rewind()
                    true
                } else {
                    false
                }
            }
            "seek_to" -> {
                if (seekPositionMs >= 0L) {
                    controls.seekTo(seekPositionMs)
                    true
                } else {
                    false
                }
            }
            else -> false
        }
    }

    fun adjustVolume(delta: Int): Int {
        val am = getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return 70
        val direction = when {
            delta > 0 -> AudioManager.ADJUST_RAISE
            delta < 0 -> AudioManager.ADJUST_LOWER
            else -> AudioManager.ADJUST_SAME
        }
        runCatching {
            am.adjustStreamVolume(AudioManager.STREAM_MUSIC, direction, 0)
        }
        return getCurrentMusicVolumePercent()
    }

    private fun getCurrentMusicVolumePercent(): Int {
        val am = getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return 70
        val max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC).coerceAtLeast(1)
        val cur = am.getStreamVolume(AudioManager.STREAM_MUSIC).coerceIn(0, max)
        return ((cur * 100f) / max).toInt()
    }

    private fun encodeThumbnailBase64(bitmap: Bitmap): String {
        val w = bitmap.width
        val h = bitmap.height
        val square = if (w > 0 && h > 0 && w != h) {
            val side = minOf(w, h)
            val x = (w - side) / 2
            val y = (h - side) / 2
            Bitmap.createBitmap(bitmap, x, y, side, side)
        } else {
            bitmap
        }
        val scaled = Bitmap.createScaledBitmap(square, 300, 300, true)
        val baos = ByteArrayOutputStream()
        scaled.compress(Bitmap.CompressFormat.JPEG, 76, baos)
        if (scaled !== square && scaled !== bitmap) {
            scaled.recycle()
        }
        if (square !== bitmap) {
            square.recycle()
        }
        return Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP)
    }

    companion object {
        const val PREF_LAST_DEVICE_ADDRESS = "last_carthing_address"
        const val PREF_LAST_DEVICE_NAME = "last_carthing_name"
        const val PREF_AUTO_CONNECT = "auto_connect_carthing"

        val SUPPORTED_PACKAGES: Map<String, String> = mapOf(
            "com.google.android.apps.youtube.music" to "youtube_music",
            "com.google.android.apps.youtube.music.pwa" to "youtube_music",
            "com.google.android.youtube" to "youtube",
            "com.spotify.music" to "spotify",
            "com.spotify.lite" to "spotify",
            "com.pandora.android" to "pandora",
            "com.amazon.mp3" to "amazon_music",
            "com.amazon.music" to "amazon_music",
            "com.aspiro.tidal" to "tidal",
            "com.audible.application" to "audible",
            "com.soundcloud.android" to "soundcloud",
        )

        val PROVIDER_TO_PACKAGES: Map<String, List<String>> = mapOf(
            "youtube_music" to listOf("com.google.android.apps.youtube.music", "com.google.android.apps.youtube.music.pwa"),
            "youtube" to listOf("com.google.android.youtube"),
            "spotify" to listOf("com.spotify.music", "com.spotify.lite"),
            "pandora" to listOf("com.pandora.android"),
            "amazon_music" to listOf("com.amazon.mp3", "com.amazon.music"),
            "tidal" to listOf("com.aspiro.tidal"),
            "audible" to listOf("com.audible.application"),
            "soundcloud" to listOf("com.soundcloud.android"),
        )

        private val FRIENDLY_PACKAGE_LABELS: Map<String, String> = mapOf(
            "com.google.android.apps.youtube.music" to "YouTube Music",
            "com.google.android.apps.youtube.music.pwa" to "YouTube Music",
            "com.google.android.youtube" to "YouTube",
            "com.spotify.music" to "Spotify",
            "com.spotify.lite" to "Spotify Lite",
            "com.pandora.android" to "Pandora",
            "com.amazon.mp3" to "Amazon Music",
            "com.amazon.music" to "Amazon Music",
            "com.aspiro.tidal" to "Tidal",
            "com.audible.application" to "Audible",
            "com.soundcloud.android" to "SoundCloud",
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

        fun resolveProviderId(packageName: String?): String? {
            if (packageName.isNullOrBlank()) return null
            val exact = SUPPORTED_PACKAGES[packageName]
            if (exact != null) return exact
            val lower = packageName.lowercase()
            return when {
                lower.contains("youtube.music") -> "youtube_music"
                lower.contains("youtube") -> "youtube"
                lower.contains("spotify") -> "spotify"
                lower.contains("pandora") -> "pandora"
                lower.contains("amazon.mp3") || lower.contains("amazon.music") -> "amazon_music"
                lower.contains("tidal") -> "tidal"
                lower.contains("audible") -> "audible"
                lower.contains("soundcloud") -> "soundcloud"
                else -> null
            }
        }

        fun launchProviderApp(context: Context, providerId: String): Boolean {
            val packages = PROVIDER_TO_PACKAGES[providerId] ?: return false
            for (pkg in packages) {
                val launchIntent = context.packageManager.getLaunchIntentForPackage(pkg) ?: continue
                launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                val started = runCatching {
                    context.startActivity(launchIntent)
                    true
                }.getOrDefault(false)
                if (started) return true
            }
            return false
        }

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
