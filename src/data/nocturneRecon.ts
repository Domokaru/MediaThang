export interface VerifiedReconFact {
  area: string;
  sourceFile: string;
  finding: string;
}

export interface RiskItem {
  rank: number;
  title: string;
  severity: 'High' | 'Medium' | 'Low';
  summary: string;
  mitigation: string;
}

export const VERIFIED_RECON_FACTS: VerifiedReconFact[] = [
  {
    area: 'Local UI & Daemon Ports',
    sourceFile: 'crates/shared/src/lib.rs · crates/daemon/src/main.rs',
    finding:
      'nocturned runs a local WebSocket server on 127.0.0.1:5000 (NOCTURNE_WS_CLIENT_PORT), serves the React UI over HTTP on port 8080 (NOCTURNE_WEBAPP_HTTP_PORT), and listens for gateway traffic on port 8892.',
  },
  {
    area: 'Spotify Wire Path',
    sourceFile: 'packages/ui/src/hooks/useSpotifyWebSocket.ts · useNocturned.ts',
    finding:
      'The React kiosk sends typed requests (SpotifyPlayerPlayRequest, SpotifyMePlaylistsRequest, etc.) over the shared WebSocket to nocturned, which relays them over Bluetooth RFCOMM/MessagePack (Android) or iAP2 (iOS) to the private mobile companion app.',
  },
  {
    area: 'Paid Entitlement Gate (Do Not Touch)',
    sourceFile: 'packages/ui/src/hooks/useSubscription.ts',
    finding:
      'hasStrictNocturnePlusAccess verifies entitlementsVerified, subscribed, status (active/past_due/trialing), isAdmin, and hasLifetime. We leave this completely untouched and isolate YouTube Music behind a separate provider path.',
  },
  {
    area: 'On-Device Artwork Cache',
    sourceFile: 'crates/daemon/src/hardware/image_cache.rs',
    finding:
      'nocturned already initializes an on-device ImageCache (with tmpfs fallback) to avoid redundant artwork fetches over Bluetooth. Pre-scaled 300x300 album covers fit cleanly inside this existing pipeline.',
  },
  {
    area: 'GitHub Actions Workflows',
    sourceFile: '.github/workflows/ui-build.yml · daemon-build.yml · image-lint.yml',
    finding:
      'Existing CI builds packages/ui with Bun (uploading the nocturne-ui artifact), builds the Rust daemon, and lints image scripts. No workflow currently builds a full Yocto SWU OS image in GitHub Actions.',
  },
  {
    area: 'Fast Update Paths on Device',
    sourceFile: 'Justfile · image/Justfile',
    finding:
      'You do not need a full Yocto build for UI or daemon tweaks: image/scripts/nocturne-push-webapp pushes a UI bundle over USB-CDC-NCM SSH, and just daemon-deploy-cross swaps /var/lib/bandaid/nocturne/daemon/nocturned.current while saving .previous.',
  },
  {
    area: 'Android 14 Companion Behavior',
    sourceFile: 'AGENTS.md (Launch Spotify preference)',
    finding:
      'Android communicates over MessagePack, keeps a companion connection service alive, and already knows how to control media playback via Android MediaSession or KEYCODE_MEDIA_PLAY broadcasts without Spotify Connect.',
  },
];

export const RANKED_RISKS: RiskItem[] = [
  {
    rank: 1,
    title: 'Private Mobile Companion App (Stage B Blocker)',
    severity: 'High',
    summary:
      'nocturne-app is closed source. Adding YouTube Music search, browse, and playlists requires writing and sideloading your own minimal Android 14 Kotlin companion app speaking crates/shared/generated/ bindings.',
    mitigation:
      'Ship Stage A first using standard Android 14 Bluetooth AVRCP / MediaSession metadata + transport. Evaluate Stage B only after Stage A and the UI redesign run reliably on hardware.',
  },
  {
    rank: 2,
    title: 'Unofficial YouTube Music API Fragility',
    severity: 'High',
    summary:
      'YouTube Music has no official public catalog/playback API. InnerTube-style clients (such as ytmusicapi patterns) break when Google rotates client headers, rate-limits requests, or changes response schemas.',
    mitigation:
      'Isolate all YouTube catalog queries behind a single replaceable adapter interface on Android. Never hardcode cookies or tokens, and surface a clean Provider Unavailable state with one-tap fallback to Spotify.',
  },
  {
    rank: 3,
    title: 'Car Thing aarch64 GPU & RAM Ceiling',
    severity: 'Medium',
    summary:
      'The Superbird SoC runs Chromium on limited RAM and a weak GPU. Full-screen CSS backdrop-filter blur, large unscaled images, or heavy JS bundles cause sluggish dial scrolling and audio-control lag.',
    mitigation:
      'Enforce pre-scaled 300px artwork, CSS dominant-color gradients instead of live blur, <= 250ms transform/opacity transitions only, and a lean Vite bundle with zero heavy chart or animation libraries.',
  },
  {
    rank: 4,
    title: 'Yocto Full Image Build Resource Limits',
    severity: 'Medium',
    summary:
      'Cold BitBake/kas Yocto builds require ~100GB+ disk space, 16GB+ RAM, and 1-3 hours, exceeding default free GitHub Codespaces storage (32GB).',
    mitigation:
      'Develop UI and daemon in Codespaces using the fast loop (just ui-dev, just daemon-deploy-cross, image/scripts/nocturne-push-webapp) on top of a pre-built Nocturne dev image. Only run full Yocto builds on a large cloud runner when OS recipes change.',
  },
  {
    rank: 5,
    title: 'Hardware Flashing & Bootloader Mistakes on Windows',
    severity: 'Medium',
    summary:
      'Incorrect USB driver assignment or writing a corrupted partition image during mask-rom mode can leave the device unbootable until reflashed.',
    mitigation:
      'Keep a verified stock or known-good nocturne-dev-image-superbird-flashthing.zip ready on Windows. Use Amlogic mask-rom (1b8e:c003) recovery only when needed, and rely on A/B OTA rollback and bandaid .previous backups for daily updates.',
  },
];

export const RUST_PROVIDER_TRAIT_TEMPLATE = `// Clean-room template for crates/daemon/src/provider/mod.rs
// Wire DTOs belong in crates/shared/src/ -> then run:
//   just codegen && just codegen-check && just lint && just test

use async_trait::async_trait;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ProviderId {
    Spotify,
    YouTubeMusic,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProviderCapabilities {
    pub transport: bool,
    pub search: bool,
    pub browse: bool,
    pub playlists: bool,
    pub queue: bool,
    pub artwork: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NormalizedTrack {
    pub id: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub duration_ms: u64,
    pub position_ms: u64,
    pub is_playing: bool,
    pub artwork_url: Option<String>,
    pub provider: ProviderId,
}

#[async_trait]
pub trait MusicProvider: Send + Sync {
    fn id(&self) -> ProviderId;
    fn capabilities(&self) -> ProviderCapabilities;
    async fn current_playback(&self) -> anyhow::Result<Option<NormalizedTrack>>;
    async fn play_pause(&self) -> anyhow::Result<()>;
    async fn next_track(&self) -> anyhow::Result<()>;
    async fn previous_track(&self) -> anyhow::Result<()>;
    async fn seek_ms(&self, position_ms: u64) -> anyhow::Result<()>;
}`;

export const PERFORMANCE_BUDGET = [
  {
    metric: 'Backdrop Rendering',
    target: '2-stop CSS gradient (0 blur filters)',
    why: 'Avoids full-screen GPU compositor overdraw on Superbird aarch64 Chromium.',
  },
  {
    metric: 'Track Crossfade Duration',
    target: '<= 250ms (default 210ms)',
    why: 'Compositor-only transform + opacity keeps transitions locked at smooth frame times.',
  },
  {
    metric: 'Album Artwork Dimension',
    target: '300 x 300 px JPEG/WebP cached locally',
    why: 'Fits inside nocturned ImageCache and prevents Bluetooth RFCOMM transfer stalls.',
  },
  {
    metric: 'Touch Target Hitbox',
    target: '>= 48 x 48 px (automotive minimum)',
    why: 'Reduces glance duration and missed taps on a 4-inch dashboard display.',
  },
  {
    metric: 'Contrast Ratio (Now Playing)',
    target: '>= 4.5:1 body / >= 3.0:1 display (WCAG AA)',
    why: 'Auto-calculated relative luminance switches light/dark ink for bright album covers.',
  },
  {
    metric: 'JS Bundle Delta',
    target: '< 45 KB gzipped over existing UI',
    why: 'Zero heavy animation runtimes or chart libraries inside packages/ui.',
  },
];

export const WINDOWS_FLASH_STEPS = [
  {
    step: '01',
    title: 'Fork on GitHub & Launch Codespaces (Zero Local Install)',
    risk: 'Safe',
    commands: [
      'Fork https://github.com/usenocturne/nocturne to your GitHub account',
      'Click Code -> Codespaces -> Create codespace on main (4-core recommended)',
      'just ui-dev        # Preview packages/ui in browser via forwarded port',
      'just ui-build      # Build static dist/ bundle with Bun',
      'just codegen-check && just lint && just test',
    ],
    notes:
      'Keep your GPL-3.0 license intact and add attribution to the original Nocturne project plus Spotify/Google/YouTube trademark disclaimers in your fork README.',
  },
  {
    step: '02',
    title: 'Install Windows USB Driver (or Skip Drivers with an Android Phone)',
    risk: 'Caution',
    commands: [
      '# Option A (Windows PC):',
      'Hold Car Thing buttons 1 + 4 while plugging USB-C into Windows to enter USB Burn Mode (1b8e:c003)',
      'Use Terbium Installer (https://terbium.app) or Zadig to bind WinUSB driver to GX-CHIP / Amlogic device',
      'Verify device appears cleanly in Windows Device Manager under Universal Serial Bus devices',
      '# Option B (Android Phone — Zero Drivers Needed):',
      'Open https://terbium.app in Google Chrome on Android (screen timeout 10+ min, 50%+ battery)',
      'Hold buttons 1 + 4 and plug Car Thing directly into phone via USB-C data cable (or OTG adapter)',
    ],
    notes:
      'Windows needs the WinUSB/Terbium driver before browser WebUSB installers can detect the Car Thing. Android Chrome supports WebUSB natively with zero driver setup (not supported on iPhone/iOS).',
  },
  {
    step: '03',
    title: 'Flash MediaThang / Nocturne OS Image (PC or Android Phone)',
    risk: 'Brick Risk Warning',
    commands: [
      'Download mediathang-carthing-os.zip (or verified nocturne-dev-image-superbird-flashthing.zip)',
      'Flash via Terbium Web Installer (https://terbium.app) in Chrome/Edge on PC or Chrome on Android',
      '# Android direct-plug note: Tap OK on BOTH Android USB permission popups (initial GX-CHIP + post-bootloader reconnect)',
      '# Command-line PC alternative: flashthing-cli mediathang-carthing-os.zip',
      'Wait until flashing finishes 100% — DO NOT unplug USB while bootloader/env partitions write',
    ],
    notes:
      'WARNING: Interrupting bootloader or GPT partition writes can leave the device unbootable until recovered via Amlogic mask-rom mode (buttons 1 + 4). If flashing directly from an Android phone and USB power dips mid-write, use a small powered USB-C hub.',
  },
  {
    step: '04',
    title: 'Fast Iteration Loop (Push UI & Daemon Without Yocto)',
    risk: 'Safe',
    commands: [
      '# Connect Car Thing over USB-CDC-NCM (nocturne.local)',
      'just -f image/Justfile push-webapp packages/ui/dist nocturne',
      'just daemon-deploy-cross nocturne.local',
      '# Daemon swap automatically preserves /var/lib/bandaid/nocturne/daemon/nocturned.previous',
    ],
    notes:
      'Use GitHub Actions (ui-build.yml) or Codespaces to download packages/ui/dist and push over SSH instead of compiling a 100GB Yocto OS image on Windows.',
  },
  {
    step: '05',
    title: 'Recovery & A/B OTA Slot Rollback Plan',
    risk: 'Recovery',
    commands: [
      '# If a daemon binary crashes, restore previous binary over SSH:',
      'ssh root@nocturne.local "mv /var/lib/bandaid/nocturne/daemon/nocturned.previous /var/lib/bandaid/nocturne/daemon/nocturned.current && systemctl restart nocturned"',
      '# For OS-level OTA updates, SWUpdate writes to the inactive A/B slot; failed boot rolls back',
      '# Full bare-metal recovery: hold buttons 1 + 4 on plug-in -> reflash known-good zip via flashthing',
    ],
    notes:
      'Keep both the stock Spotify firmware backup and your last known-good Nocturne dev installer zip saved locally on Windows before flashing experiments.',
  },
];

export interface DeskthingAppAuditItem {
  app: string;
  upstreamDeps: string;
  verdict: 'Port to Nocturne' | 'Partial / Later' | 'Desktop PC Only';
  strategy: string;
}

export const DESKTHING_BRIDGE_NOTES = {
  repo: 'ItsRiprod/Deskthing-Apps (branch: master)',
  licenseNote:
    'Root package.json declares ISC (GPL-3.0 compatible with attribution), but there is no root LICENSE file and sub-app package.json files omit a license field. Build clean-room Nocturne applets inspired by these apps rather than copy-pasting raw source without author confirmation.',
  architectureDelta:
    'DeskThing apps pair a React @deskthing/client frontend with a Node.js @deskthing/server running on a tethered Windows/macOS PC. Nocturne runs standalone on-device (nocturned in Rust + Chromium) over Bluetooth to Android 14—so desktop Node.js backends (node-wmi, discord-rpc, loudness) cannot run in a car. Instead, car-safe concepts port cleanly into packages/ui or separate webapps pushed via image/scripts/nocturne-push-webapp.',
};

export const DESKTHING_APPS_AUDIT: DeskthingAppAuditItem[] = [
  {
    app: 'vinylplayer',
    upstreamDeps: '@deskthing/client, zustand',
    verdict: 'Port to Nocturne',
    strategy:
      'Live in Simulator: Clean-room Vinyl Player view bound to our normalized MusicProvider (Spotify + YouTube Music) using GPU-only CSS transform rotation.',
  },
  {
    app: 'ultimateclock',
    upstreamDeps: '@deskthing/client, zustand',
    verdict: 'Port to Nocturne',
    strategy:
      'Live in Simulator: Glanceable car dashboard clock synced with nocturned system/clock.rs plus a compact Now Playing footer strip.',
  },
  {
    app: 'weather / weatherwaves',
    upstreamDeps: 'openmeteo, recharts, @deskthing/server',
    verdict: 'Port to Nocturne',
    strategy:
      'Live in Simulator: Replace desktop Node server + heavy recharts with Android companion Open-Meteo JSON fetch and a lightweight inline SVG wave.',
  },
  {
    app: 'pomodoro-thing (v0.10.1)',
    upstreamDeps: 'deskthing-client, deskthing-server, play-sound (no LICENSE file)',
    verdict: 'Port to Nocturne',
    strategy:
      'Live in Simulator: Clean-room GPL-3.0 port with focus/short/long blocks, rotary dial ±1m adjust, and Android 14 chime handoff (since Car Thing has no speaker).',
  },
  {
    app: 'utility',
    upstreamDeps: 'deskthing-client, deskthing-server',
    verdict: 'Partial / Later',
    strategy:
      'Removed from active Apps grid per your configuration; device settings remain directly reachable via Hardware Preset 4.',
  },
  {
    app: 'image',
    upstreamDeps: '@deskthing/client, @deskthing/server',
    verdict: 'Port to Nocturne',
    strategy:
      'Serve pre-scaled local wallpaper frames directly from /opt/nocturne/webapps/ without needing a desktop server.',
  },
  {
    app: 'recorder',
    upstreamDeps: '@deskthing/microphone, @deskthing/server',
    verdict: 'Partial / Later',
    strategy:
      'nocturned already captures the 4-channel mic (audio/capture.rs), but saving/syncing voice notes requires a new Rust daemon endpoint.',
  },
  {
    app: 'spotify',
    upstreamDeps: '@deskthing/client, zustand',
    verdict: 'Partial / Later',
    strategy:
      'Redundant: Nocturne already ships a deeper native Spotify WebSocket path (useSpotifyWebSocket.ts). Keep Nocturne native Spotify untouched.',
  },
  {
    app: 'system / discord / audio',
    upstreamDeps: 'node-wmi, systeminformation, discord-rpc, loudness',
    verdict: 'Desktop PC Only',
    strategy:
      'Requires a tethered Windows/macOS desktop running DeskThing Server. Audio control is replaced by our Android 14 Stage A/B MusicProvider.',
  },
  {
    app: 'gamething / link',
    upstreamDeps: '@deskthing/client, @deskthing/server',
    verdict: 'Desktop PC Only',
    strategy:
      'Skipped for car safety (distracting while driving) and desktop relay dependency.',
  },
];

