# MediaThang — Implementation, Hardware & Release Guide

This document covers the complete technical architecture, on-device deployment, Rust daemon relay patches, Android 14 APK compilation, and GitHub Release publishing workflow for **MediaThang**.

---

## 1. System Architecture

The Spotify Car Thing (`superbird`, Amlogic S905D2, 512 MB RAM, 4 GB eMMC) has **no Wi-Fi** and **no Node.js runtime**. MediaThang uses a split transport architecture so the exact same React UI runs both in the desktop simulator and directly on Car Thing hardware:

```
┌──────────────────────────────┐        ┌────────────────────────────────┐        ┌──────────────────────────────────────┐
│  Car Thing (800x480 Kiosk)   │        │   Nocturne Rust Daemon         │        │   MediaThang Android 14 Companion    │
│  Chromium + dist-device/     │◄──WS──►│   nocturned (127.0.0.1:5000)   │◄──BT──►│   BluetoothSppService (UUID 0x1101)  │
│  (~745 KB, zero blur)        │        │   feeds_bridge.rs              │  SPP   │   MediaSessionRelay + InfoFeedsRelay │
└──────────────────────────────┘        └────────────────────────────────┘        └──────────────────────────────────────┘
                                                                                                    │
                                                                                                    ▼ (Phone 5G / LTE)
                                                                                   Open-Meteo · ESPN · ADSB.lol · RSS
                                                                                   Google News Geo · Alpha Vantage · HA
```

- **On Car Thing (`dist-device/` built with `VITE_MEDIATHANG_DEVICE=1`)**:
  - `src/services/deviceTransport.ts` connects to `ws://127.0.0.1:5000` (Nocturne's local WebSocket) and sends JSON-RPC feed requests (`feeds.weather`, `feeds.stocks`, `feeds.flights.nearby`, `feeds.flights.callsign`, `feeds.sports`, `feeds.rss`, `feeds.tts.speak`, `feeds.home_assistant.webhook`) plus media transport controls (`media.control`, `provider.handoff`).
  - Every response is cached locally in `localStorage` so sudden cellular drops in tunnels fall back gracefully to the last known snapshot.
- **In Desktop Simulator (`npm run dev`)**:
  - `server.ts` mounts Vite middleware alongside SSRF-hardened `/api/*` proxy routes (`/api/stocks`, `/api/flights/nearby`, `/api/flights/callsign`, `/api/rss`, `/api/sports`) with bounded caches and timeouts.

---

## 2. Repository Structure

| Path | Purpose |
| --- | --- |
| `src/` | Shared React + TypeScript UI (desktop simulator + slim device entrypoint `src/device-main.tsx`) |
| `device.html` & `vite.device.config.ts` | Ultra-slim Car Thing kiosk build config (`npm run build:device` → `dist-device/index.html`) |
| `server.ts` | Local development Express feed proxy (simulator only — never deployed to Car Thing) |
| `android-companion/` | Complete Gradle / Kotlin Android 14 companion project (`app.mediathang.companion`) |
| `fork-patches/` | Reference Rust & Kotlin patches for Nocturne `nocturned` (`phase3`–`phase6`, including `feeds_bridge.rs`) |
| `scripts/` | One-command Windows PowerShell & macOS/Linux SSH deploy + rollback installers |
| `.github/workflows/` | Automated CI, Slim UI build, Android APK build, and tag-based GitHub Release publisher |

---

## 3. Deploying to Car Thing Hardware

### Prerequisites
- Car Thing flashed with the **Nocturne `dev` image** (SSH enabled on `root@nocturne.local` over USB gadget networking).
- Built UI bundle (`dist-device/` or `mediathang-carthing-ui.zip`).

### Deploy & Rollback Commands

**Windows (PowerShell):**
```powershell
# Deploy from downloaded Release zip
.\scripts\install-mediathang-windows.ps1 -UiPath "$env:USERPROFILE\Downloads\mediathang-carthing-ui.zip"

# Or deploy from local build + sideload Android APK via adb
npm run build:device
.\scripts\install-mediathang-windows.ps1 -UiPath ".\dist-device" -ApkPath ".\MediaThang.apk"

# Roll back to previous UI backup (/opt/nocturne/webapps/nocturne.previous)
.\scripts\install-mediathang-windows.ps1 -RollbackUi
```

**macOS / Linux:**
```bash
chmod +x ./scripts/install-mediathang-mac-linux.sh
./scripts/install-mediathang-mac-linux.sh --ui ~/Downloads/mediathang-carthing-ui.zip
./scripts/install-mediathang-mac-linux.sh --rollback
```

> **Safety Guarantee**: These scripts only stage and swap `/opt/nocturne/webapps/nocturne`. They never write to bootloader or GPT partitions, so there is zero risk of bricking the device.

### Applying the On-Device Rust `nocturned` Feed Bridge (Optional for Live Feeds over BT SPP)
To enable live Sports, News, Flights, Stocks, Weather, and Home Assistant relay over Bluetooth SPP on hardware without Wi-Fi:
1. Clone [usenocturne/nocturne](https://github.com/usenocturne/nocturne).
2. Copy `fork-patches/phase5/crates/daemon/src/provider/feeds_bridge.rs` into your Nocturne daemon crate (`crates/daemon/src/provider/feeds_bridge.rs`) and wire `feeds.*` WebSocket JSON-RPC frames to the active Bluetooth SPP transport channel.
3. Follow `fork-patches/phase5/APPLY_PHASE5.md` and `fork-patches/phase6/PHASE6_BUILD_AND_FLASH_WINDOWS.md` to cross-compile for `aarch64-unknown-linux-gnu` and deploy `nocturned`.

---

## 4. Building the Android 14 Companion APK

### Option A — Automated Cloud Build (Recommended)
GitHub Actions compiles `MediaThang.apk` automatically using JDK 17 + Gradle 8.7:
- **On every Release tag (`v*`)**: `.github/workflows/release.yml` attaches `MediaThang.apk` directly to the GitHub Release.
- **Manually anytime**: Go to **Actions → Build MediaThang Android 14 APK → Run workflow**.

### Option B — Local Gradle Build
Requires **JDK 17** and **Android SDK Platform 34** (`ANDROID_HOME` set):
```bash
cd android-companion
gradle assembleDebug --no-daemon
# Output: android-companion/app/build/outputs/apk/debug/app-debug.apk
```

### Android 14 Permissions & Configuration
- **Bluetooth (`BLUETOOTH_CONNECT`, `BLUETOOTH_SCAN`)**: Connects to your paired Car Thing via standard SPP UUID `00001101-0000-1000-8000-00805F9B34FB` inside a `connectedDevice` foreground service (`BluetoothSppService.kt`).
- **Notification Access (`BIND_NOTIFICATION_LISTENER_SERVICE`)**: Lets `MediaSessionRelay.kt` read active `MediaSession` metadata/artwork and dispatch Play/Pause/Skip/Seek commands for all 8 supported media apps (`YouTube Music`, `YouTube`, `Spotify`, `Pandora`, `Amazon Music`, `Tidal`, `Audible`, `SoundCloud`).
- **Alpha Vantage Stock API Key**: Entered privately inside the MediaThang Android app UI and stored in app-private `SharedPreferences` (`mediathang_secure_prefs`). Never committed to source control. (You can also optionally bake a build-time fallback via the `ALPHA_VANTAGE_API_KEY` GitHub Actions secret.)

---

## 5. Cutting a GitHub Release

Once this repository is pushed to GitHub:

1. Ensure GitHub Actions is enabled under **Settings → Actions → General** with **Read and write permissions** enabled for `GITHUB_TOKEN` (used by `release.yml` to publish releases).
2. Push your first version tag:
   ```bash
   git tag -a v1.0.0 -m "MediaThang v1.0.0"
   git push origin v1.0.0
   ```
   *(Or open **Actions → Release MediaThang (Car Thing UI + Android 14 APK) → Run workflow** and enter `v1.0.0`.)*
3. GitHub Actions will automatically:
   - Run TypeScript validation (`npm run lint`) and build `dist-device/` (`mediathang-carthing-ui.zip`).
   - Compile `android-companion` into `MediaThang.apk`.
   - Generate `SHA256SUMS.txt`.
   - Publish **Release `MediaThang v1.0.0`** with all three assets attached.

---

## 6. Troubleshooting

| Symptom | Cause & Resolution |
| --- | --- |
| `nocturne.local` unreachable over USB | Use a USB-C data cable directly into a PC port (avoid hubs), verify you flashed the Nocturne `dev` image, and wait ~25s after power-on. |
| Audio routes to Car Thing instead of car stereo | On Android: **Settings → Bluetooth → Car Thing gear icon → toggle Media audio OFF**. MediaThang uses SPP data, leaving A2DP audio exclusively on your car stereo. |
| Stocks applet stays in Preview Mode | Open **MediaThang** on your Android phone, paste your free Alpha Vantage key, tap **Save Key**, then tap Refresh on the Car Thing Stocks screen. |
| Weather or Local News shows wrong city | Tap **City / GPS** on the Weather tab to pick your city or use GPS — Hyperlocal News automatically follows the same city. |
| Need to recover a soft-bricked Car Thing | Unplug USB, hold **Preset 1 + Preset 4**, plug into PC (`1b8e:c003`), and re-flash official Nocturne via [Terbium](https://terbium.app/). |
