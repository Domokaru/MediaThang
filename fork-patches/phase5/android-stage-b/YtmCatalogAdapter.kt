// Phase 5: Android 14 YouTube Music Stage B Catalog Adapter + "Do Less" Fallback
//
// Drop into your sideloaded Android 14 Kotlin companion app alongside
// `NocturneYtmStageABridge.kt` and the generated bindings from
// `crates/shared/generated/kotlin/` (`package dev.nocturne.schema`).
//
// HARD CONSTRAINTS ENFORCED:
// 1. ZERO audio stream downloading, ripping, or caching (no yt-dlp, no googlevideo URLs).
// 2. Playback ALWAYS happens inside the official YouTube Music app
//    (`com.google.android.apps.youtube.music`) launched via `Intent.ACTION_VIEW`.
// 3. Unofficial InnerTube access is isolated behind `YtmCatalogAdapter` and documented
//    as fragile. No cookies, credentials, or API keys are hardcoded anywhere.
// 4. Includes `StaticPlaylistFallbackAdapter` ("Do Less" fallback) so you can skip
//    InnerTube scraping entirely and still browse/launch favorite playlists from Car Thing.

package dev.nocturne.ytmcompanion

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

private const val YTM_PACKAGE = "com.google.android.apps.youtube.music"
private const val YTM_BASE_URL = "https://music.youtube.com"

@Serializable
data class StageBTrackItem(
    val id: String,
    val title: String,
    val artist: String,
    val album: String? = null,
    val durationMs: Long = 0L,
    val artworkUrl: String? = null,
    val externalUri: String,
)

@Serializable
data class StageBPlaylistItem(
    val id: String,
    val title: String,
    val subtitle: String? = null,
    val trackCount: Int = 0,
    val artworkUrl: String? = null,
    val externalUri: String,
)

sealed class CatalogResult<out T> {
    data class Success<T>(val mode: String, val items: List<T>) : CatalogResult<T>()
    data class RateLimited(val retryAfterSecs: Long) : CatalogResult<Nothing>()
    data class Broken(val reason: String) : CatalogResult<Nothing>()
}

/**
 * Isolated catalog contract. Swap between [StaticPlaylistFallbackAdapter] (zero scraping,
 * recommended for reliability) and [InnerTubeCatalogAdapter] (unofficial YouTube Music API)
 * without touching Bluetooth SPP framing or Car Thing UI code.
 */
interface YtmCatalogAdapter {
    val modeName: String
    suspend fun searchTracks(query: String, limit: Int = 12): CatalogResult<StageBTrackItem>
    suspend fun listPlaylists(limit: Int = 20): CatalogResult<StageBPlaylistItem>
}

/**
 * Hands playback strictly to the official YouTube Music app on Android 14.
 * Rejects any URI outside `https://music.youtube.com/`.
 */
object OfficialYtmIntentLauncher {
    fun launch(context: Context, rawUri: String): Boolean {
        val trimmed = rawUri.trim()
        if (!trimmed.startsWith("$YTM_BASE_URL/")) {
            return false
        }

        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(trimmed)).apply {
            setPackage(YTM_PACKAGE)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }

        return try {
            context.startActivity(intent)
            true
        } catch (_: ActivityNotFoundException) {
            // Fallback to default browser handler only for official music.youtube.com URLs.
            val browserIntent = Intent(Intent.ACTION_VIEW, Uri.parse(trimmed)).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            try {
                context.startActivity(browserIntent)
                true
            } catch (_: ActivityNotFoundException) {
                false
            }
        }
    }
}

/**
 * OPTION 2 (RECOMMENDED "DO LESS" FALLBACK):
 * Zero unofficial YouTube API calls, zero scraping fragility, zero cookie expiry.
 * Stores user-curated YouTube Music playlist URLs locally on Android 14 (imported via
 * Android Share Sheet -> Nocturne YTM Bridge) and exposes them to the Car Thing grid.
 */
class StaticPlaylistFallbackAdapter(
    private val loadShortcuts: () -> List<StageBPlaylistItem>,
) : YtmCatalogAdapter {
    override val modeName: String = "static_shortcuts"

    override suspend fun searchTracks(
        query: String,
        limit: Int,
    ): CatalogResult<StageBTrackItem> {
        val needle = query.trim().lowercase()
        val matches = loadShortcuts()
            .filter { item ->
                needle.isEmpty() ||
                    item.title.lowercase().contains(needle) ||
                    (item.subtitle?.lowercase()?.contains(needle) == true)
            }
            .take(limit)
            .map { playlist ->
                StageBTrackItem(
                    id = playlist.id,
                    title = playlist.title,
                    artist = playlist.subtitle ?: "Saved YouTube Music Shortcut",
                    artworkUrl = playlist.artworkUrl,
                    externalUri = playlist.externalUri,
                )
            }
        return CatalogResult.Success(mode = modeName, items = matches)
    }

    override suspend fun listPlaylists(limit: Int): CatalogResult<StageBPlaylistItem> {
        val valid = loadShortcuts()
            .filter { it.externalUri.startsWith("$YTM_BASE_URL/") }
            .take(limit)
        return CatalogResult.Success(mode = modeName, items = valid)
    }
}

/**
 * OPTION 1 (UNOFFICIAL STAGE B):
 * Isolated InnerTube metadata adapter.
 *
 * FRAGILITY NOTICE:
 * - YouTube Music has no official public catalog API.
 * - `clientVersion`, browse IDs, and response shelf paths may change without notice.
 * - Requests may be rate-limited (HTTP 429) or blocked at any time.
 * - Optional user-supplied auth headers for private playlists must be read only from
 *   on-device Android EncryptedSharedPreferences via [runtimeHeadersProvider] and NEVER
 *   committed to source control.
 */
class InnerTubeCatalogAdapter(
    private val clientVersion: String = "1.20260101.01.00",
    private val runtimeHeadersProvider: () -> Map<String, String> = { emptyMap() },
) : YtmCatalogAdapter {
    override val modeName: String = "unofficial_innertube"
    private val json = Json { ignoreUnknownKeys = true }

    override suspend fun searchTracks(
        query: String,
        limit: Int,
    ): CatalogResult<StageBTrackItem> = withContext(Dispatchers.IO) {
        val cleanQuery = query.trim()
        if (cleanQuery.isEmpty()) {
            return@withContext CatalogResult.Success(modeName, emptyList())
        }

        val payload = """
            {
              "context": {
                "client": {
                  "clientName": "WEB_REMIX",
                  "clientVersion": "$clientVersion",
                  "hl": "en",
                  "gl": "US"
                }
              },
              "query": ${json.encodeToString(kotlinx.serialization.serializer<String>(), cleanQuery)},
              "params": "EgWKAQIIAWoKEAMQBBAJEAoQBQ%3D%3D"
            }
        """.trimIndent()

        when (val response = postInnerTube("search", payload)) {
            is RawHttpResult.Ok -> {
                val parsed = parseSearchSongs(response.body, limit)
                CatalogResult.Success(modeName, parsed)
            }
            is RawHttpResult.RateLimited -> CatalogResult.RateLimited(response.retryAfterSecs)
            is RawHttpResult.Error -> CatalogResult.Broken(response.message)
        }
    }

    override suspend fun listPlaylists(limit: Int): CatalogResult<StageBPlaylistItem> =
        withContext(Dispatchers.IO) {
            val payload = """
                {
                  "context": {
                    "client": {
                      "clientName": "WEB_REMIX",
                      "clientVersion": "$clientVersion",
                      "hl": "en",
                      "gl": "US"
                    }
                  },
                  "browseId": "FEmusic_liked_playlists"
                }
            """.trimIndent()

            when (val response = postInnerTube("browse", payload)) {
                is RawHttpResult.Ok -> {
                    val parsed = parsePlaylists(response.body, limit)
                    CatalogResult.Success(modeName, parsed)
                }
                is RawHttpResult.RateLimited -> CatalogResult.RateLimited(response.retryAfterSecs)
                is RawHttpResult.Error -> CatalogResult.Broken(response.message)
            }
        }

    private sealed class RawHttpResult {
        data class Ok(val body: String) : RawHttpResult()
        data class RateLimited(val retryAfterSecs: Long) : RawHttpResult()
        data class Error(val message: String) : RawHttpResult()
    }

    private fun postInnerTube(endpoint: String, body: String): RawHttpResult {
        val url = URL("$YTM_BASE_URL/youtubei/v1/$endpoint?prettyPrint=false")
        val conn = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 8_000
            readTimeout = 8_000
            doOutput = true
            setRequestProperty("Content-Type", "application/json")
            setRequestProperty("Origin", YTM_BASE_URL)
            setRequestProperty("X-YouTube-Client-Name", "67")
            setRequestProperty("X-YouTube-Client-Version", clientVersion)
            runtimeHeadersProvider().forEach { (k, v) -> setRequestProperty(k, v) }
        }

        return try {
            OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { it.write(body) }
            val status = conn.responseCode
            when {
                status in 200..299 -> RawHttpResult.Ok(conn.inputStream.bufferedReader().readText())
                status == 429 -> {
                    val retryAfter = conn.getHeaderField("Retry-After")?.toLongOrNull() ?: 60L
                    RawHttpResult.RateLimited(retryAfter)
                }
                else -> RawHttpResult.Error("InnerTube HTTP $status on $endpoint")
            }
        } catch (ex: Exception) {
            RawHttpResult.Error("InnerTube network error: ${ex.message ?: "unknown"}")
        } finally {
            conn.disconnect()
        }
    }

    private fun parseSearchSongs(rawJson: String, limit: Int): List<StageBTrackItem> {
        val root = runCatching { json.parseToJsonElement(rawJson) }.getOrNull() ?: return emptyList()
        val found = mutableListOf<StageBTrackItem>()
        collectFlexItems(root, found, limit)
        return found
    }

    private fun collectFlexItems(
        node: JsonElement,
        out: MutableList<StageBTrackItem>,
        limit: Int,
    ) {
        if (out.size >= limit) return
        when (node) {
            is JsonObject -> {
                val renderer = node["musicResponsiveListItemRenderer"]?.jsonObject
                if (renderer != null) {
                    val videoId = extractVideoId(renderer)
                    val title = extractRunText(renderer, columnIndex = 0)
                    val artist = extractRunText(renderer, columnIndex = 1) ?: "YouTube Music"
                    if (!videoId.isNullOrBlank() && !title.isNullOrBlank()) {
                        out.add(
                            StageBTrackItem(
                                id = videoId,
                                title = title,
                                artist = artist,
                                artworkUrl = extractSmallThumbnail(renderer),
                                externalUri = "$YTM_BASE_URL/watch?v=$videoId",
                            ),
                        )
                    }
                }
                node.values.forEach { child -> collectFlexItems(child, out, limit) }
            }
            is JsonArray -> node.forEach { child -> collectFlexItems(child, out, limit) }
            else -> Unit
        }
    }

    private fun parsePlaylists(rawJson: String, limit: Int): List<StageBPlaylistItem> {
        val root = runCatching { json.parseToJsonElement(rawJson) }.getOrNull() ?: return emptyList()
        val found = mutableListOf<StageBPlaylistItem>()
        collectTwoRowPlaylists(root, found, limit)
        return found
    }

    private fun collectTwoRowPlaylists(
        node: JsonElement,
        out: MutableList<StageBPlaylistItem>,
        limit: Int,
    ) {
        if (out.size >= limit) return
        when (node) {
            is JsonObject -> {
                val renderer = node["musicTwoRowItemRenderer"]?.jsonObject
                if (renderer != null) {
                    val browseId = renderer["navigationEndpoint"]?.jsonObject
                        ?.get("browseEndpoint")?.jsonObject
                        ?.get("browseId")?.jsonPrimitive?.contentOrNull
                    val title = renderer["title"]?.jsonObject
                        ?.get("runs")?.jsonArray?.firstOrNull()?.jsonObject
                        ?.get("text")?.jsonPrimitive?.contentOrNull
                    if (!browseId.isNullOrBlank() && !title.isNullOrBlank()) {
                        val playlistId = browseId.removePrefix("VL")
                        out.add(
                            StageBPlaylistItem(
                                id = playlistId,
                                title = title,
                                subtitle = "YouTube Music Playlist",
                                artworkUrl = extractSmallThumbnail(renderer),
                                externalUri = "$YTM_BASE_URL/playlist?list=$playlistId",
                            ),
                        )
                    }
                }
                node.values.forEach { child -> collectTwoRowPlaylists(child, out, limit) }
            }
            is JsonArray -> node.forEach { child -> collectTwoRowPlaylists(child, out, limit) }
            else -> Unit
        }
    }

    private fun extractVideoId(renderer: JsonObject): String? {
        return renderer["playlistItemData"]?.jsonObject
            ?.get("videoId")?.jsonPrimitive?.contentOrNull
    }

    private fun extractRunText(renderer: JsonObject, columnIndex: Int): String? {
        return renderer["flexColumns"]?.jsonArray
            ?.getOrNull(columnIndex)?.jsonObject
            ?.get("musicResponsiveListItemFlexColumnRenderer")?.jsonObject
            ?.get("text")?.jsonObject
            ?.get("runs")?.jsonArray?.firstOrNull()?.jsonObject
            ?.get("text")?.jsonPrimitive?.contentOrNull
    }

    private fun extractSmallThumbnail(renderer: JsonObject): String? {
        val thumbnails = renderer["thumbnail"]?.jsonObject
            ?.get("musicThumbnailRenderer")?.jsonObject
            ?.get("thumbnail")?.jsonObject
            ?.get("thumbnails")?.jsonArray
            ?: renderer["thumbnailRenderer"]?.jsonObject
                ?.get("musicThumbnailRenderer")?.jsonObject
                ?.get("thumbnail")?.jsonObject
                ?.get("thumbnails")?.jsonArray
            ?: return null

        // Prefer compact <= 300px artwork to respect Car Thing aarch64 RAM and GPU budget.
        return thumbnails.firstOrNull()?.jsonObject?.get("url")?.jsonPrimitive?.contentOrNull
    }
}
