# Phase 4: YouTube Music Stage A (Now Playing + Transport on Android 14)

## What We Verified in `usenocturne/nocturne` Before Writing Phase 4
1. **Existing Wire Schema (`crates/shared/generated/rust/media_control.rs`)**: Nocturne already generates `MediaNowPlayingUpdateEvent`, `MediaNowPlayingArtworkEvent`, and all `media.control.*` transport commands (`play`, `pause`, `next`, `previous`, `shuffle`, `repeat`).
2. **Existing Bluetooth Transports (`crates/daemon/src/bluetooth/mod.rs`)**:
   - **iAP2** on RFCOMM channel 1 (Apple iOS only, MFi chip).
   - **SPP (Serial Port Profile)** UUID `00001101-0000-1000-8000-00805f9b34fb` (used for Android / macOS MessagePack communication).
   - **BlueZ AVRCP (`org.bluez.MediaPlayer1`)**: Not currently wired in `nocturned`, though `dbus` and `dbus-tokio` are already in `crates/daemon/Cargo.toml`.
3. **Critical Car-Audio Coexistence Finding**:
   - Because the Car Thing has **no speaker**, your Android 14 phone streams Bluetooth A2DP audio to your **car stereo**, not to the Car Thing.
   - Pure BlueZ AVRCP (`bluez_avrcp.rs`) works great on a test bench, but in a car Android usually attaches AVRCP to the car stereo's A2DP sink.
   - **Recommended Stage A Path**: Use the minimal Android 14 `NotificationListenerService` + `MediaSessionManager` bridge (`NocturneYtmStageABridge.kt`) over Nocturne's existing SPP UUID `00001101-0000-1000-8000-00805f9b34fb`. It reads `com.google.android.apps.youtube.music`, pre-scales artwork to `300x300` JPEG, sends standard `MediaNowPlayingUpdateEvent` updates, and runs `transportControls.play/pause/skipToNext/skipToPrevious/seekTo` inside the official YouTube Music app while keeping your car stereo audio untouched!

## Step-by-Step Apply Commands (in GitHub Codespaces)

1. **Create a Phase 4 branch on top of Phase 3**:
   ```bash
   git checkout -b feat/phase4-ytm-stage-a
   ```

2. **Add the two Rust modules to `nocturned`** (zero new Cargo dependencies):
   - Copy `fork-patches/phase4/crates/daemon/src/provider/youtube_stage_a.rs` -> `crates/daemon/src/provider/youtube_stage_a.rs`
   - Copy `fork-patches/phase4/crates/daemon/src/provider/bluez_avrcp.rs` -> `crates/daemon/src/provider/bluez_avrcp.rs`
   - Export both inside `crates/daemon/src/provider/mod.rs`:
     ```rust
     pub mod bluez_avrcp;
     pub mod youtube_stage_a;
     ```
   - In `crates/daemon/src/app/websocket_handler.rs`, when a `MediaNowPlayingUpdateEvent` arrives and `youtube_stage_a::is_youtube_music_session(&event)` is `true`, feed `parse_stage_a_update(&event, artwork_url)` into `YouTubeMusicProvider::ingest_media_session_update(...)` and broadcast `provider.state.changed` over `127.0.0.1:5000`.

3. **Verify Rust formatting, clippy, and unit tests**:
   ```bash
   just lint
   just test
   ```
   *What you should see:* `parses_pascal_case_media_now_playing_event`, `parses_companion_camel_case_and_filters_non_ytm_packages`, and `maps_transport_commands_to_existing_media_control_methods` all pass alongside all existing Nocturne workspace tests.

4. **Deploy fast to a running Nocturne dev image (no Yocto rebuild needed)**:
   ```bash
   just daemon-deploy-cross nocturne.local
   ```
   *(Automatically backs up `/var/lib/bandaid/nocturne/daemon/nocturned.previous` before swapping `nocturned.current`.)*

5. **Sideload the Minimal Android 14 Stage A Bridge (Free — No Play Store Account Needed)**:
   - Open a blank Android Studio Empty Activity project (or GitHub Actions Gradle workflow), drop in `NocturneYtmStageABridge.kt`, declare `BLUETOOTH_CONNECT` and `BIND_NOTIFICATION_LISTENER_SERVICE` in `AndroidManifest.xml`, build a debug APK, and sideload via USB onto your Android 14 phone.
   - Enable **Settings -> Notifications -> Device & app notifications -> Nocturne YTM Bridge**.
   - Play any song in the official **YouTube Music** app -> Car Thing updates album art, title, artist, duration, and responds to Play/Pause/Next/Prev!

## Safety & Legal Guarantees
- **Zero unofficial YouTube APIs** in Stage A (cannot break from InnerTube header changes).
- **Zero audio extraction or caching** — playback happens exclusively inside the official YouTube Music app on Android 14.
- **Zero modifications** to Spotify paths or `useSubscription.ts`.
