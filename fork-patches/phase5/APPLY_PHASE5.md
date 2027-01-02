# Phase 5: YouTube Music Stage B (Search, Browse & Playlists) + "Do Less" Fallback

## Brutally Honest Feasibility Check (Android 14 + Beginner with Zero Local Toolchains)

| Question | Honest Answer |
|---|---|
| Is a companion app feasible on **Android 14**? | **Yes.** Unlike iOS (which requires a $99/yr developer account or 7-day re-signing and kills background Bluetooth), Android 14 allows free sideloading, persistent `connectedDevice` foreground services, `NotificationListenerService`, and `Intent.ACTION_VIEW` deep-linking into `com.google.android.apps.youtube.music`. |
| Do you need to install Android Studio on Windows? | **No.** Use the included `build-android-companion.yml` GitHub Actions workflow to compile a sideloadable debug APK in the cloud, download the `.apk` to your phone, and enable **Install unknown apps** for your browser/Files app. |
| What is the catch with Full Stage B (InnerTube)? | **Ongoing breakage risk.** YouTube Music has no official public API. `music.youtube.com/youtubei/v1/*` changes `clientVersion`, browse shelf JSON structure, and rate-limit rules without notice. Private library playlists also require user-supplied session headers that expire periodically. |
| What is the recommended beginner path? | **Start with Option 2 ("Do Less" Fallback):** Stage A Now Playing + transport paired with `StaticPlaylistFallbackAdapter` (save your favorite YouTube Music playlist URLs on the phone via Android Share Sheet). It never breaks from YouTube API changes and still gives you big artwork tiles + one-tap playback on the Car Thing! |

---

## Architecture: Two Swappable Modes Behind One Interface

Both options share the exact same Rust daemon router (`crates/daemon/src/provider/youtube_stage_b.rs`) and Android Kotlin contract (`YtmCatalogAdapter`):

1. **Option 2 — "Do Less" Fallback (`StaticPlaylistFallbackAdapter`, Recommended First)**
   - Zero unofficial YouTube API calls, zero scraping, zero credentials.
   - Share any YouTube Music playlist URL from the official app to your companion bridge -> stored locally on your phone -> synced to Car Thing as Browse/Playlist tiles.
   - Tapping a tile sends `OpenExternalUri` (`https://music.youtube.com/playlist?list=...`) -> Android runs `OfficialYtmIntentLauncher.launch(...)` -> official YouTube Music app starts playing -> Stage A immediately displays live album art and transport!

2. **Option 1 — Full Stage B (`InnerTubeCatalogAdapter`, Opt-In)**
   - Strictly isolated behind `YtmCatalogAdapter` (`modeName = "unofficial_innertube"`).
   - Queries only metadata (`search` and `browse`) and returns compact `<= 300px` artwork URLs plus official `https://music.youtube.com/watch?v=...` deep links.
   - **Automatic Degradation**: If YouTube returns HTTP 429 or changes JSON fields, `YouTubeStageBCatalog::record_catalog_error` automatically downgrades `ProviderCapabilities` back to Stage A so Now Playing and Play/Pause/Skip keep working uninterrupted.

---

## Step-by-Step Apply Commands (in GitHub Codespaces)

1. **Create a Phase 5 branch on top of Phase 4**:
   ```bash
   git checkout -b feat/phase5-ytm-stage-b
   ```

2. **Install the Rust Stage B router in `nocturned`** (zero new Cargo dependencies):
   - Copy `fork-patches/phase5/crates/daemon/src/provider/youtube_stage_b.rs` -> `crates/daemon/src/provider/youtube_stage_b.rs`
   - Export it in `crates/daemon/src/provider/mod.rs`:
     ```rust
     pub mod youtube_stage_b;
     ```
   - Hold `catalog: YouTubeStageBCatalog` inside `YouTubeMusicProvider` and forward `provider.search`, `provider.playlists`, and `OpenExternalUri` over the existing SPP channel when connected.

3. **Verify Rust lint and unit tests**:
   ```bash
   just lint
   just test
   ```
   *Expected passing tests:*
   - `validates_only_official_youtube_music_deep_links`
   - `degrades_gracefully_to_stage_a_when_innertube_rate_limits`
   - `filters_non_official_uris_and_enforces_cache_bound`
   - `rejects_disallowed_external_uri_requests`

4. **Build the Android 14 Companion APK in GitHub Actions (Zero Windows Installs)**:
   - Copy `fork-patches/phase5/android-stage-b/YtmCatalogAdapter.kt` into your Android companion project alongside `NocturneYtmStageABridge.kt` from Phase 4.
   - Copy `fork-patches/phase5/android-stage-b/build-android-companion.yml` to `.github/workflows/android-companion.yml`.
   - Declare Android 14 permissions in `AndroidManifest.xml`:
     - `android.permission.BLUETOOTH_CONNECT`
     - `android.permission.FOREGROUND_SERVICE`
     - `android.permission.FOREGROUND_SERVICE_CONNECTED_DEVICE`
     - `android.permission.BIND_NOTIFICATION_LISTENER_SERVICE`
     - `android.permission.INTERNET` (only required if enabling `InnerTubeCatalogAdapter`)
   - Run the workflow in GitHub -> Actions -> download `nocturne-ytm-companion-android14-debug` -> install APK on your Android 14 phone.

---

## Legal, Security & Hardware Guardrails
- **Strict URI Allowlist**: `is_allowed_youtube_music_uri` rejects any URL not starting with `https://music.youtube.com/{watch?v=,playlist?list=,browse/,channel/}`.
- **Zero Audio Ripping**: Never calls `player` stream endpoints, never touches `googlevideo.com`, never caches audio.
- **Zero Hardcoded Secrets**: Optional private-playlist headers are read strictly at runtime from Android `EncryptedSharedPreferences`.
- **Car Thing RAM Budget**: Daemon caches at most 24 search queries and 48 playlists with a 5-minute TTL and compact thumbnails.
