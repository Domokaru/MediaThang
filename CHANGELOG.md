# Changelog

All notable changes to **MediaThang** are documented in this file.

## [1.0.0] - 2026-12-28

### Added
- **Car Thing Slim Hardware Kiosk (`dist-device/`, ~745 KB)**: Dedicated `800×480` / `480×800` GPU-friendly build with zero backdrop-blur filters and local `ws://127.0.0.1:5000` Nocturne WebSocket transport + offline `localStorage` failover cache.
- **8 Media App Providers**: One-tap switching with clean borderless top-left provider logos for **YouTube Music**, **YouTube** (video + `±15s`/`±30s` skip), **Spotify**, **Pandora**, **Amazon Music**, **Tidal**, **Audible**, and **SoundCloud**, plus **Basic Controls** / **Full Companion** playback mode toggle.
- **40 Built-in Colorway Themes**: Default **MediaThang Signature** theme (obsidian gunmetal, ice cyan `#2CE3F5`, neon purple `#C054FF`) plus Auto Album Art and 39 curated themes organized cleanly under `All`, `Movies & TV` (including Marvel), `Holidays`, `Sports`, and `Parks & Travel`.
- **Glanceable Dashboard Applets**:
  - **Live Weather** (Open-Meteo): Column-aligned 6-hour temperature curve above actual local clock hours with compact `[icon] / [precip %]` readouts in crisp uniform text, GPS/city selector, and `°F / °C` toggle.
  - **Live Sports Scoreboard** (ESPN): NFL, NBA, MLB, NHL, MLS, Premier League, and NCAAF with favorite-team pinning.
  - **News & Hyperlocal City Feed**: 15-second auto-scroll with instant toggle between curated/custom RSS feeds and Google News Geo local city headlines + Read Aloud TTS.
  - **Overhead Flight Radar** (ADSB.lol): Live SVG radar displaying the 3 nearest aircraft overhead (5-minute auto-refresh countdown) plus callsign lookup.
  - **Stock Watchlist** (Alpha Vantage): Live quotes with private in-app API key configuration inside the Android app.
  - **Apple-Inspired Pomodoro Timer**, **Dashboard Clock + Idle Parked Screensaver** (`30s / 60s / 5m`), **Auto Night-Dimming**, **Home Assistant One-Tap Car Actions**, and **Remappable Hardware Preset Buttons 1–4**.
- **MediaThang Android 14 Companion APK (`/android-companion`)**: Bluetooth SPP bridge (`00001101`), `MediaSession` relay for all 8 apps, live feed relay (`InfoFeedsRelay.kt`), TTS Read Aloud, and in-app Alpha Vantage key storage styled in the MediaThang Signature palette.
- **Automated Deployment & GitHub Releases**: Windows PowerShell & macOS/Linux SSH deploy/rollback scripts (`scripts/`) plus GitHub Actions workflows for CI, slim Car Thing UI, Android APK, and one-tag GitHub Releases (`release.yml`).
