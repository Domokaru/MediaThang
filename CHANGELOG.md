# Changelog

All notable changes to **MediaThang** are documented in this file.

## [1.0.0] - 2026-12-29

### Added
- **Standalone 1-File Terbium Car Thing OS Image (`mediathang-carthing-os.zip`)**: Automatically packages MediaThang's slim `dist-device/` UI and the native static ARM64 **`mediathang-bridge`** Go Bluetooth SPP daemon directly into the `bandaid.ext4` overlay partition (with `e2fsck -fn` verification), keeping the signed bootloader and root filesystem untouched.
- **Native Go Bluetooth SPP Bridge (`device-bridge/main.go`)**: Registers BlueZ D-Bus `Profile1` (`7e57c0de-1337-4a8e-9c12-6d6564696174`), serves local WebSocket `ws://127.0.0.1:5055/ws`, caches the latest media/location/config frames for instant reload sync, and detaches half-open sockets immediately on write errors.
- **8 Media Providers + Auto-Switching + Vinyl Player Mode**:
  - One-tap provider switching and automatic active-app detection for **YouTube Music**, **YouTube** (`±15s` / `±30s` skip), **Spotify**, **Pandora**, **Amazon Music**, **Tidal**, **Audible**, and **SoundCloud**.
  - **Alternate Vinyl Player Mode** with centered spinning record, raised bezel ring, and tonearm.
  - 3-tier album artwork resolver (Bitmap → `content://`/`https://` → Notification `largeIcon`) and Android `KEYCODE_MEDIA_PLAY` cold-start wake fallback.
- **40 Built-in Colorway Themes**: Default **MediaThang Signature** theme (obsidian gunmetal, ice cyan `#2CE3F5`, neon purple `#C054FF`), Auto Album Art, and 39 curated themes across *All*, *Movies & TV*, *Holidays*, *Sports*, and *Parks & Travel*.
- **Glanceable Dashboard Applets**:
  - **Live Weather & Local Rain Radar** (Open-Meteo + RainViewer): Column-aligned 6-hour temperature sparkline over local clock hours (`°F / °C`, GPS/city picker) plus a full-screen RainViewer precipitation radar view.
  - **Overhead Flight Radar** (ADSB.lol + ESRI World Dark Gray map): Real-time aircraft tracker with **10 aircraft-type silhouettes**, flight cycler chevron, altitude/speed/heading/route metrics, and an **expandable full-screen radar map** with floating HUD.
  - **Live Sports Scoreboard & Full-Screen Game Center** (ESPN): NFL, NBA, MLB, NHL, MLS, Premier League, and NCAAF scoreboards with favorite-team pinning — tapping any live game opens a full-screen Live Game Center with automatic **30-second score refreshes**.
  - **News & Hyperlocal City Feed**: 16 curated RSS presets (Reuters, AP, NPR National/World, NYT World/US/Business, WSJ Business, Washington Post World/National, BBC, Ars Technica, The Verge, and more), custom RSS, one-tap **Local City News** (Google News Geo), automatic bracketed-markup sanitization, and `10s / 15s / 30s` auto-advance.
  - **Stock Watchlist** (Alpha Vantage): Live quotes with private in-app API key storage.
  - **Enlarged Desk Clock + Idle Parked Screensaver**: Date positioned above oversized clock digits, compact media bar (`-15s` / Play-Pause / `+30s`), and configurable idle timeout (`30s / 60s / 5m`).
  - **Theme-Aware Pomodoro Timer** (`±5 min` adjusters), **Full-Screen Apps Grid** with wrapping labels, **Home Assistant Car Actions**, **Auto Night-Dimming**, and **Remappable Hardware Preset Buttons 1–4**.
- **Material 3 Android 14+ Companion App (`MediaThang.apk`)**: Clean Material Design 3 interface with guided permission & Android 13–15 Restricted Settings unblock flow, automatic Bluetooth car-start reconnect, and centralized settings editors for **Stocks, Flights, News, and Sports** synced live via `config.sync`.
- **Single Omnibus GitHub Actions Workflow (`.github/workflows/build-mediathang.yml`)**: Compiles Car Thing UI, Standalone Terbium OS Image, and Android APK in parallel, publishes GitHub Releases on `v*` tags or manual dispatch, and automatically prunes obsolete workflow runs and stale artifacts.
