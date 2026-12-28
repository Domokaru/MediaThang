# MediaThang

<p align="center">
  <img src="./public/mediathang-icon.png" alt="MediaThang Icon" width="112" />
</p>

**MediaThang** turns a discontinued **Spotify Car Thing** into a fast, customizable `800×480` car dashboard controller paired with an **Android 14** phone — built on top of the open-source [Nocturne](https://github.com/usenocturne/nocturne) firmware.

Your phone continues streaming audio directly to your car stereo over Bluetooth (A2DP) while your Car Thing acts as a crisp, glanceable touchscreen & rotary-dial controller with live dashboard feeds relayed over Bluetooth SPP.

---

## Features

- **8 Audio & Video Media Apps**: Switch with one tap between **YouTube Music**, **YouTube** (video playback + `±15s` / `±30s` quick-skip), **Spotify**, **Pandora**, **Amazon Music**, **Tidal**, **Audible**, and **SoundCloud** — with clean top-left provider logos and **Basic Controls** / **Full Companion** modes.
- **40 Built-in Themes**: Launches with the default **MediaThang Signature** colorway (obsidian gunmetal, ice cyan & neon purple) plus Auto Album Art and 39 curated themes organized under **All**, **Movies & TV** (including Marvel), **Holidays**, **Sports**, and **Parks & Travel**.
- **Glanceable Dashboard Applets**:
  - **Live Weather** (keyless Open-Meteo): Column-aligned 6-hour temperature sparkline over local clock hours with weather icon & precipitation `%` chance, GPS/city selector, and `°F / °C` toggle.
  - **Live Sports Scores** (keyless ESPN): NFL, NBA, MLB, NHL, MLS, Premier League, and NCAAF scoreboards with favorite-team pinning.
  - **News & Hyperlocal City Feed**: 15-second auto-scrolling headlines with one-tap toggle between curated/custom RSS feeds and **Local City News** (Google News Geo RSS synced to your Weather city), plus **Read Aloud** over car speakers.
  - **Overhead Flight Radar** (keyless ADSB.lol): Live SVG radar showing the **3 nearest aircraft** overhead (5-minute auto-refresh countdown) plus ICAO callsign lookup.
  - **Stock Watchlist** (Alpha Vantage): Live quotes with private in-app API key entry directly inside the **MediaThang** Android app.
  - **Apple-Inspired Pomodoro Timer**, **Dashboard Clock + Idle Parked Screensaver** (`30s / 60s / 5m`), **Auto Night-Dimming**, **Home Assistant One-Tap Car Actions**, and **Remappable Hardware Preset Buttons 1–4**.
- **Hardware-First Footprint**: The slim device kiosk build (`dist-device/`) is **~745 KB** uncompressed (~196 KB gzipped) with zero blur filters, tailored for the Car Thing's Amlogic S905D2 + 512 MB RAM budget.

---

## Quick Start (Zero Coding Required)

### What You Need
1. A **Spotify Car Thing** and a **USB-C data cable** (not a charge-only cable).
2. A **Windows 10/11, macOS, or Linux** computer.
3. An **Android 14 phone** with Bluetooth enabled.
4. *(Optional, for live stocks)* A free API key from [Alpha Vantage](https://www.alphavantage.co/support/#api-key) — enter it directly inside the MediaThang Android app.

### Step 1 — Download the Release Files
Download both prebuilt packages from the **[Releases](../../releases)** page (or from the **Actions** tab → latest green workflow runs):
- **`mediathang-carthing-ui.zip`** — Slim Car Thing kiosk UI bundle
- **`MediaThang.apk`** — Android 14 Bluetooth SPP companion app

### Step 2 — Flash Nocturne OS (First-Time Only)
> **Skip to Step 3** if your Car Thing is already running Nocturne.

1. Download the latest **Nocturne dev image** (`flashthing` zip) from [usenocturne/nocturne Releases](https://github.com/usenocturne/nocturne/releases).
2. Open **[Terbium](https://terbium.app/)** in Chrome or Edge.
3. Enter **Mask-ROM (USB Burn) mode**:
   - Unplug the Car Thing.
   - Hold **Preset Button 1 + Preset Button 4** together on the top edge.
   - Plug the USB-C cable into your computer while still holding both buttons. The screen stays black (`1b8e:c003`).
   - *(Windows only)* If Windows doesn't recognize `GX-CHIP`, install the **WinUSB** driver via [Zadig](https://zadig.akeo.ie/).
4. Flash the Nocturne image in Terbium and wait for the Car Thing to reboot.

### Step 3 — Install MediaThang UI onto Your Car Thing
Plug your Nocturne-flashed Car Thing into your PC via USB, wait ~20 seconds for boot, and run the included installer (automatically backs up your existing UI so you can roll back anytime):

**Windows (PowerShell — uses built-in Windows OpenSSH):**
```powershell
.\scripts\install-mediathang-windows.ps1 -UiPath "$env:USERPROFILE\Downloads\mediathang-carthing-ui.zip"
```

**macOS / Linux:**
```bash
chmod +x ./scripts/install-mediathang-mac-linux.sh
./scripts/install-mediathang-mac-linux.sh --ui ~/Downloads/mediathang-carthing-ui.zip
```

*(Rollback anytime with `-RollbackUi` on Windows or `--rollback` on macOS/Linux.)*

### Step 4 — Install & Connect the MediaThang Android 14 App
1. Copy **`MediaThang.apk`** to your Android 14 phone and tap to install (allow **Install unknown apps** when prompted), or sideload over USB by adding `-ApkPath` / `--apk` to Step 3.
2. Pair your Car Thing in **Android Settings → Bluetooth** *(keep your car stereo paired as usual; disable "Media audio" on the Car Thing Bluetooth profile so audio stays on your car stereo)*.
3. Open **MediaThang** on your phone:
   - Tap **1. Grant Bluetooth & Notification Permissions**.
   - Tap **2. Enable Media Notification Access** and switch **MediaThang Media Relay** ON.
   - *(Optional)* Paste your free **Alpha Vantage API Key** and tap **Save Key**.
   - Under **3. Connect to Paired Car Thing**, tap your Car Thing.

---

## Full Technical & Hardware Implementation Guide

For complete architecture diagrams, Rust `nocturned` SPP feed-bridge patching (`fork-patches/`), local Gradle APK builds, troubleshooting, and cutting your own GitHub Release (`v1.0.0`), see **[IMPLEMENTATION.md](./IMPLEMENTATION.md)**.

---

## Running the Desktop Simulator Locally

```bash
npm install
npm run dev          # Express feed proxy + Vite simulator on http://localhost:3000
npm run lint         # TypeScript check (tsc --noEmit)
npm run build        # Full web simulator & workbench bundle (dist/)
npm run build:device # Slim ~745 KB Car Thing hardware kiosk bundle (dist-device/)
```

### Simulator Keyboard Shortcuts
- **`1`–`4`**: Hardware Preset Buttons 1–4 (remappable in **Menu → Preset Buttons**)
- **`←` / `→` or Mouse Wheel**: Rotary Dial · **`Enter`**: Dial Press · **`Escape`**: Back
- **`P`** or click Top-Left Provider Logo: Cycle all 8 media apps · **`Space`**: Play / Pause

---

## License & Legal

- Licensed under **GNU General Public License v3.0 (GPL-3.0)** — see [LICENSE](./LICENSE).
- Built on top of the open-source [Nocturne](https://github.com/usenocturne/nocturne) ecosystem. Zero audio extraction, zero DRM/entitlement bypassing — playback stays inside official apps.
- Not affiliated with or endorsed by Spotify AB, Google LLC, YouTube, Pandora, Amazon/Audible, Tidal, or SoundCloud.
