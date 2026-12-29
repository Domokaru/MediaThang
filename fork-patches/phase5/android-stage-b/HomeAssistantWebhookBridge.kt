// Phase 5 Android 14 Companion Patch — Multi-Provider MediaSession Map & Home Assistant Webhook Bridge
// License: GPL-3.0-or-later (compatible with usenocturne/nocturne)
//
// Zero hardcoded tokens or webhook secrets. User configures their Home Assistant base URL
// and webhook IDs in the Android 14 companion settings screen; Car Thing triggers actions
// over Bluetooth SPP (UUID 00001101-0000-1000-8000-00805f9b34fb).

package dev.nocturne.companion.bridge

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

enum class SupportedProvider(
    val id: String,
    val displayName: String,
    val androidPackage: String,
    val defaultPodcastQuickSkip: Boolean = false
) {
    YOUTUBE_MUSIC("youtube_music", "YouTube Music", "com.google.android.apps.youtube.music"),
    SPOTIFY("spotify", "Spotify", "com.spotify.music"),
    PANDORA("pandora", "Pandora", "com.pandora.android"),
    AMAZON_MUSIC("amazon_music", "Amazon Music", "com.amazon.mp3"),
    TIDAL("tidal", "Tidal", "com.aspiro.tidal"),
    AUDIBLE("audible", "Audible", "com.audible.application", defaultPodcastQuickSkip = true),
    SOUNDCLOUD("soundcloud", "SoundCloud", "com.soundcloud.android");

    companion object {
        fun fromPackage(pkg: String): SupportedProvider? =
            entries.firstOrNull { it.androidPackage == pkg }
    }
}

data class HomeAssistantResult(
    val ok: Boolean,
    val statusCode: Int,
    val message: String
)

class HomeAssistantWebhookBridge(
    private val baseUrlProvider: () -> String
) {
    /**
     * Dispatches a Home Assistant Webhook trigger (`POST {baseUrl}/api/webhook/{webhookId}`).
     * Uses unauthenticated webhook IDs (standard Home Assistant automation trigger) so no
     * long-lived bearer token is ever stored on the Car Thing hardware.
     */
    suspend fun triggerWebhook(
        webhookId: String,
        actionId: String
    ): HomeAssistantResult = withContext(Dispatchers.IO) {
        val cleanBase = baseUrlProvider().trim().trimEnd('/')
        if (!cleanBase.startsWith("https://") && !cleanBase.startsWith("http://")) {
            return@withContext HomeAssistantResult(
                ok = false,
                statusCode = 0,
                message = "Home Assistant URL not configured"
            )
        }
        val cleanId = webhookId.trim()
        if (cleanId.isEmpty() || !cleanId.matches(Regex("^[a-zA-Z0-9_-]{4,96}$"))) {
            return@withContext HomeAssistantResult(
                ok = false,
                statusCode = 0,
                message = "Invalid webhook ID format"
            )
        }

        val endpoint = URL("$cleanBase/api/webhook/$cleanId")
        val conn = (endpoint.openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 5000
            readTimeout = 5000
            doOutput = true
            setRequestProperty("Content-Type", "application/json; charset=utf-8")
        }

        try {
            val payload = JSONObject()
                .put("source", "nocturne_car_thing")
                .put("action_id", actionId)
                .toString()

            conn.outputStream.use { out ->
                out.write(payload.toByteArray(Charsets.UTF_8))
            }

            val code = conn.responseCode
            HomeAssistantResult(
                ok = code in 200..299,
                statusCode = code,
                message = if (code in 200..299) "Triggered ($code)" else "HTTP $code"
            )
        } catch (ex: Exception) {
            HomeAssistantResult(
                ok = false,
                statusCode = -1,
                message = ex.message ?: "Network error"
            )
        } finally {
            conn.disconnect()
        }
    }
}
