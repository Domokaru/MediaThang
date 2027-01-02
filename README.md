<div align="center">

<img src="./public/mediathang-icon.png" alt="MediaThang Logo" width="112" />

# MediaThang

**A fast, glanceable `800×480` smart car dashboard & media controller for the discontinued Spotify Car Thing + Android 14+.**

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-2CE3F5.svg?style=flat-square)](./LICENSE)
[![Platform: Car Thing + Android 14](https://img.shields.io/badge/Hardware-Car%20Thing%20%2B%20Android%2014%2B-C054FF.svg?style=flat-square)](#quick-start--zero-coding-installation)
[![Built on Nocturne](https://img.shields.io/badge/Base%20OS-Nocturne-10B981.svg?style=flat-square)](https://github.com/usenocturne/nocturne)

[Features](#features) · [Quick Start Install](#quick-start--zero-coding-installation) · [Android Setup](#step-3--install--pair-the-android-companion-app) · [Fast USB Updates](#updating-later-5-second-usb-update) · [Desktop Simulator](#running-the-desktop-simulator-locally) · [Architecture](./IMPLEMENTATION.md)

</div>

---

**MediaThang** transforms your Spotify Car Thing into a responsive touchscreen & rotary-dial dashboard paired wirelessly with your Android phone over Bluetooth SPP. Your phone keeps streaming high-quality audio directly to your car stereo (Bluetooth A2DP), while MediaThang mirrors **real-time playback, album art, live weather radar, overhead flights, live sports, news, and stocks** onto the Car Thing's `800×480` screen — **with zero cloud accounts, zero subscriptions, and a single-file flashable OS image.**

---

## Features

<table>
<tr>
<td width="50%" valign="top">

### Media & Playback
- **8 Media Apps + Auto-Switching**: Seamless live control and automatic provider detection across **YouTube Music**, **YouTube** (`±15s` / `±30s` skip), **Spotify**, **Pandora**, **Amazon Music**, **Tidal**, **Audible**, and **SoundCloud**.
- **Vinyl Player Mode**: Toggle between the crisp Now Playing screen and a spinning **Vinyl Record** alternate player view.
- **3-Tier Artwork & Cold-Start Wake**: Pulls album art reliably on Android 14/15 and wakes your last-played audio app when you tap Play after starting the car.
- **40 Curated Themes**: Launches in **MediaThang Signature** (obsidian gunmetal, ice cyan, neon purple), **Auto Album Art**, and 39 themes across *Movies & TV*, *Holidays*, *Sports*, and *Parks & Travel*.

</td>
<td width="50%" valign="top">

### Live Dashboard Applets
- **Weather & Rain Radar**: 6-hour forecast curve over local clock hours (`°F / °C`, GPS/city picker) plus a **full-screen local RainViewer precipitation radar**.
- **Overhead Flight Radar**: Live ADSB.lol sky tracker over an ESRI dark map with **10 aircraft-type silhouettes**, flight cycler, and **full-screen expandable map HUD**.
- **Live Sports Game Center**: ESPN scores for **NFL, NBA, MLB, NHL, MLS, Premier League, and NCAAF** — tap any live game for a full-screen scoreboard with **30s auto-refresh**.
- **News, Stocks & Productivity**: 16 built-in RSS feeds (Reuters, AP, NPR, NYT, WSJ, WaPo) + **Local City News**, Alpha Vantage **Stocks**, **Desk Clock + Screensaver**, theme-aware **Pomodoro Timer**, and **Home Assistant** actions.

</td>
</tr>
</table>

> **Built for Car Thing Hardware:** The standalone kiosk UI (`dist-device/`) is under **~800 KB** uncompressed with zero GPU blur filters, paired with a native ARM64 Go Bluetooth bridge (`mediathang-bridge`) and offline failover caching for dead zones and tunnels.

---

## Quick Start — Zero-Coding Installation

You do **not** need to download Nocturne separately, compile code, or run SSH commands. MediaThang publishes a single ready-to-flash OS image with the UI and Bluetooth bridge pre-installed.

### What You Need
| Requirement | Details |
| --- | --- |
| **Spotify Car Thing** | Plus a **USB-C data cable** *(avoid charge-only cables)* |
| **Computer or Android Phone** | Windows 10/11, macOS, or Linux with **Chrome/Edge** — **OR** an **Android phone** with **Google Chrome** and a USB-C data cable *(no drivers needed)* |
| **Android Phone** | Android 14+ *(also compatible with Android 12–15)* with Bluetooth enabled |
| **Alpha Vantage Key** *(Optional)* | Free key from [alphavantage.co](https://www.alphavantage.co/support/#api-key) for live stock quotes — entered inside the Android app |

---

### Step 1 — Download the Two Release Files

Open the **[Releases](../../releases)** page *(or open **Actions → MediaThang Build & Release**, click the latest green run, and scroll to **Artifacts**)* and download:

1. **`mediathang-carthing-os.zip`** — Complete Car Thing OS image (MediaThang UI + Bluetooth bridge pre-installed).
2. **`MediaThang.apk`** — Material 3 Android companion app *(located inside `MediaThang-APK.zip` if downloaded from Actions)*.

---

### Step 2 — Flash MediaThang onto Your Car Thing

#### Option A — Flash from a Computer (Windows / macOS / Linux)
1. Open **[terbium.app](https://terbium.app/)** in **Chrome** or **Edge**.
2. *(Windows first-time only)* Install the USB Burn driver by opening **PowerShell** and running:
   ```powershell
   irm https://driver.terbium.app/get | iex
   ```
   *(Alternatively, install the **WinUSB** driver for `GX-CHIP` using [Zadig](https://zadig.akeo.ie/).)*
3. Put your Car Thing into **USB Burn Mode**:
   - Unplug the Car Thing.
   - Press and hold **Preset Button 1 + Preset Button 4** on the top edge.
   - While still holding both buttons, plug the USB-C cable into your computer. The screen will remain black (`1b8e:c003`).
4. In Terbium, click **Connect**, select **`mediathang-carthing-os.zip`**, and click **Flash**.
5. Wait for flashing to finish (~60–90 seconds). Your Car Thing will reboot **straight into MediaThang**.

#### Option B — Alternate: Flash Directly from Your Android Phone (No PC or Drivers Needed)
> Works on **Android phones with Google Chrome** *(not supported on iPhone/iOS because iOS blocks WebUSB)*. This completely bypasses Windows WinUSB/Zadig driver issues.

1. Download **`mediathang-carthing-os.zip`** directly to your Android phone and open **[terbium.app](https://terbium.app/)** in **Google Chrome**.
2. Set your phone's screen timeout to **10+ minutes** (and keep at least **50% battery**) so Android doesn't sleep Chrome mid-flash.
3. Put your Car Thing into **USB Burn Mode** and plug it straight into your phone:
   - Unplug the Car Thing.
   - Press and hold **Preset Button 1 + Preset Button 4** on the top edge.
   - While holding both buttons, plug a **data-capable USB-C to USB-C cable** *(or USB-C OTG adapter + USB-A-to-C data cable)* directly into your Android phone.
4. In Terbium, tap **Connect**, pick **`GX-CHIP`**, and tap **OK** on Android's USB permission popup.
5. Select **`mediathang-carthing-os.zip`** and tap **Flash**.
6. **Stay watching your phone screen during the first minute:** After the bootloader uploads, the Car Thing briefly disconnects and reconnects, triggering a **second Android USB permission popup** — tap **OK** right away so the flash completes.
   - *Power tip:* If your phone drops USB power mid-write, place a small **powered USB-C hub** between the phone and Car Thing.

---

### Step 3 — Install & Pair the Android Companion App

1. Transfer **`MediaThang.apk`** to your Android phone and tap it to install *(allow **Install unknown apps** when prompted)*.
   > **Power-user tip:** Installing from a PC via `adb install MediaThang.apk` automatically bypasses Android's sideload Restricted Settings prompt below.
2. Pair your Car Thing in **Android Settings → Bluetooth**:
   - Keep your car stereo paired as usual.
   - Tap the gear icon next to **Car Thing** in Bluetooth settings and turn **Media audio OFF** so music stays routed to your car stereo while MediaThang uses Bluetooth data (SPP).
3. Open the **MediaThang** app on your phone and complete the guided setup cards:
   - **Step 1 — Permissions**: Tap **Grant Permissions** (Bluetooth, Notifications, and optional Location for GPS weather & overhead flights).
   - **Step 2 — Media Notification Access**: Tap **Enable Notification Access** and switch **MediaThang** ON.
     <details>
     <summary><strong>Android 13–15 shows "App was denied access / restricted permission"? Click here for the 15-second fix</strong></summary>

     Android blocks Notification Access for sideloaded APKs until you approve them once in App Info:
     1. Tap **Close** on the popup and return to the MediaThang app.
     2. Tap **Blocked by Android? Open App Info** *(or open **Settings → Apps → See all apps → MediaThang**)*.
     3. Tap the **three dots (`⋮`)** in the top-right corner and choose **Allow restricted settings** *(on some Android 15 devices, toggle **Allow restricted settings** directly inside App Info)*.
     4. Unlock with your PIN or fingerprint.
     5. Go back to **Enable Notification Access** and switch **MediaThang** ON.

     </details>
   - **Step 3 — Connect**: Tap your paired **Car Thing** in the device list. Live playback, artwork, and dashboard feeds begin syncing immediately — and reconnect automatically whenever your car starts!
4. **Customize Your Feeds in the Phone App**: Use the Material 3 cards inside **MediaThang** to configure your **Stock tickers & Alpha Vantage key**, **Flight callsign & radar radius**, **News RSS preset & auto-advance interval (`10s / 15s / 30s`)**, and **Sports league & favorite team**. Changes push live to your Car Thing immediately.

---

## Updating Later (5-Second USB Update)

Already flashed MediaThang and just want to update the Car Thing UI without reflashing the full OS?

1. Download **`mediathang-carthing-ui.zip`** from **[Releases](../../releases)** and unzip it.
2. Plug your Car Thing into your computer via USB-C and wait ~20 seconds for it to boot.
3. Run the included one-click updater:
   - **Windows**: Double-click **`install-mediathang-windows.bat`**
   - **macOS / Linux**:
     ```bash
     chmod +x ./install-mediathang-mac-linux.sh
     ./install-mediathang-mac-linux.sh
     ```
   - Need to revert? Run `./install-mediathang-mac-linux.sh --rollback` (or `-RollbackUi` on Windows).

---

## Running the Desktop Simulator Locally

Test every screen, theme, and live feed right in your browser — no Car Thing hardware required:

```bash
npm install
npm run dev          # Express feed proxy + interactive Car Thing simulator at http://localhost:3000
npm run lint         # TypeScript typecheck (tsc --noEmit)
npm run build        # Full web simulator bundle (dist/)
npm run build:device # Slim Car Thing hardware kiosk bundle (dist-device/)
```

### Simulator Controls
| Shortcut | Action |
| --- | --- |
| **`1` – `4`** | Hardware Preset Buttons 1–4 *(remappable in Settings → Presets)* |
| **`←` / `→`** or **Mouse Wheel** | Turn Rotary Dial |
| **`Enter`** | Press Rotary Dial |
| **`Escape`** | Hardware Back Button |
| **`Space`** | Play / Pause |
| **`P`** or click Top-Left Logo | Cycle through all 8 Media Providers |

---

## Technical Architecture & Contributing

For complete hardware/protocol diagrams (`mediathang-bridge` BlueZ D-Bus SPP + WebSocket `127.0.0.1:5055`), local Gradle APK compilation, automated GitHub Actions build/release + cleanup details, and troubleshooting, see **[IMPLEMENTATION.md](./IMPLEMENTATION.md)** and **[CHANGELOG.md](./CHANGELOG.md)**.

---

## License & Legal

- Licensed under the **GNU General Public License v3.0 (GPL-3.0)** — see [LICENSE](./LICENSE).
- Built on top of the open-source [Nocturne](https://github.com/usenocturne/nocturne) Car Thing firmware. Zero audio extraction and zero DRM bypassing — all playback remains inside official media apps.
- Not affiliated with or endorsed by Spotify AB, Google LLC, YouTube, Pandora, Amazon/Audible, Tidal, SoundCloud, Open-Meteo, RainViewer, ADSB.lol, ESPN, or Alpha Vantage.
