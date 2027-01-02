import React, { useState } from 'react';
import { Check, Copy, FileCode2, Scale, ShieldCheck, Smartphone, Terminal } from 'lucide-react';
import {
  DESKTHING_APPS_AUDIT,
  DESKTHING_BRIDGE_NOTES,
  RANKED_RISKS,
  VERIFIED_RECON_FACTS,
} from '../data/nocturneRecon';

import sharedProviderRs from '../../fork-patches/phase3/crates/shared/src/provider.rs?raw';
import daemonProviderRs from '../../fork-patches/phase3/crates/daemon/src/provider/mod.rs?raw';
import codegenInventoryPatchRs from '../../fork-patches/phase3/tools/codegen/provider_inventory_patch.rs?raw';
import uiMusicProviderTs from '../../fork-patches/phase3/packages/ui/src/hooks/useMusicProvider.ts?raw';
import applyPhase3Md from '../../fork-patches/phase3/APPLY_PHASE3.md?raw';

import ytmStageARs from '../../fork-patches/phase4/crates/daemon/src/provider/youtube_stage_a.rs?raw';
import bluezAvrcpRs from '../../fork-patches/phase4/crates/daemon/src/provider/bluez_avrcp.rs?raw';
import androidStageABridgeKt from '../../fork-patches/phase4/android-stage-a/NocturneYtmStageABridge.kt?raw';
import applyPhase4Md from '../../fork-patches/phase4/APPLY_PHASE4.md?raw';

import ytmStageBRs from '../../fork-patches/phase5/crates/daemon/src/provider/youtube_stage_b.rs?raw';
import feedsBridgeRs from '../../fork-patches/phase5/crates/daemon/src/provider/feeds_bridge.rs?raw';
import androidStageBAdapterKt from '../../fork-patches/phase5/android-stage-b/YtmCatalogAdapter.kt?raw';
import openMeteoFetcherKt from '../../fork-patches/phase5/android-stage-b/OpenMeteoWeatherFetcher.kt?raw';
import homeAssistantBridgeKt from '../../fork-patches/phase5/android-stage-b/HomeAssistantWebhookBridge.kt?raw';
import infoFeedsRelayKt from '../../fork-patches/phase5/android-stage-b/InfoFeedsRelay.kt?raw';
import androidCompanionCiYml from '../../fork-patches/phase5/android-stage-b/build-android-companion.yml?raw';
import applyPhase5Md from '../../fork-patches/phase5/APPLY_PHASE5.md?raw';

type PatchPhase = 'phase3' | 'phase4' | 'phase5';

interface ForkPatchFile {
  id: string;
  label: string;
  targetPath: string;
  note: string;
  content: string;
}

const PHASE3_PATCH_FILES: ForkPatchFile[] = [
  {
    id: 'shared',
    label: 'Shared Schema (Rust)',
    targetPath: 'crates/shared/src/provider.rs',
    note: 'Normalized Track, Album, Artist, Playlist, PlaybackState, and ProviderCapabilities with serde unit tests.',
    content: sharedProviderRs,
  },
  {
    id: 'daemon',
    label: 'Daemon Trait (Rust)',
    targetPath: 'crates/daemon/src/provider/mod.rs',
    note: 'MusicProvider trait, regression-safe SpotifyLegacyProvider, YouTubeMusicProvider shell, and ProviderRegistry.',
    content: daemonProviderRs,
  },
  {
    id: 'codegen',
    label: 'Codegen Inventory',
    targetPath: 'tools/codegen/src/dispatch/inventory.rs',
    note: 'Additive Family::Provider wire methods/events so `just codegen` regenerates Rust, TS, Swift, and Kotlin.',
    content: codegenInventoryPatchRs,
  },
  {
    id: 'ui',
    label: 'UI Hook (TypeScript)',
    targetPath: 'packages/ui/src/hooks/useMusicProvider.ts',
    note: 'Keeps Spotify on useSpotifyWebSocket untouched while routing normalized provider.* calls cleanly.',
    content: uiMusicProviderTs,
  },
  {
    id: 'guide3',
    label: 'Apply & Verify Guide',
    targetPath: 'fork-patches/phase3/APPLY_PHASE3.md',
    note: 'Exact GitHub Codespaces commands (`just codegen`, `just codegen-check`, `just lint`, `just test`).',
    content: applyPhase3Md,
  },
];

const PHASE4_PATCH_FILES: ForkPatchFile[] = [
  {
    id: 'ytm-stage-a',
    label: 'YTM Stage A Adapter (Rust)',
    targetPath: 'crates/daemon/src/provider/youtube_stage_a.rs',
    note: 'Parses MediaNowPlayingUpdateEvent for com.google.android.apps.youtube.music and maps transport to media.control.*.',
    content: ytmStageARs,
  },
  {
    id: 'bluez-avrcp',
    label: 'BlueZ AVRCP Helper (Rust)',
    targetPath: 'crates/daemon/src/provider/bluez_avrcp.rs',
    note: 'Optional org.bluez.MediaPlayer1 D-Bus adapter (existing dbus crate) for bench testing without SPP bridge.',
    content: bluezAvrcpRs,
  },
  {
    id: 'android-bridge',
    label: 'Android 14 SPP Bridge (Kotlin)',
    targetPath: 'android-stage-a/NocturneYtmStageABridge.kt',
    note: 'Minimal NotificationListenerService + MediaSessionManager over Bluetooth SPP UUID 00001101 (300x300 JPEG art).',
    content: androidStageABridgeKt,
  },
  {
    id: 'guide4',
    label: 'Apply & Verify Guide',
    targetPath: 'fork-patches/phase4/APPLY_PHASE4.md',
    note: 'Bluetooth transport audit, Android 14 car-stereo A2DP coexistence notes, and fast device deploy steps.',
    content: applyPhase4Md,
  },
];

const PHASE5_PATCH_FILES: ForkPatchFile[] = [
  {
    id: 'ytm-stage-b',
    label: 'YTM Stage B Router (Rust)',
    targetPath: 'crates/daemon/src/provider/youtube_stage_b.rs',
    note: 'Bounded catalog cache, strict https://music.youtube.com/ URI allowlist, and automatic fallback to Stage A.',
    content: ytmStageBRs,
  },
  {
    id: 'feeds-bridge',
    label: 'On-Device WS/SPP Bridge (Rust)',
    targetPath: 'crates/daemon/src/provider/feeds_bridge.rs',
    note: 'Relays feeds.* JSON-RPC from 127.0.0.1:5000/ws over Bluetooth SPP to Android 14 MediaThang Companion.',
    content: feedsBridgeRs,
  },
  {
    id: 'android-catalog',
    label: 'Catalog + Do Less (Kotlin)',
    targetPath: 'android-stage-b/YtmCatalogAdapter.kt',
    note: 'Swappable StaticPlaylistFallbackAdapter ("Do Less") + isolated InnerTubeCatalogAdapter + official app Intent launcher.',
    content: androidStageBAdapterKt,
  },
  {
    id: 'android-weather',
    label: 'Open-Meteo Weather (Kotlin)',
    targetPath: 'android-stage-b/OpenMeteoWeatherFetcher.kt',
    note: 'Zero-API-key Open-Meteo weather fetcher for Android 14 with 15-min offline cache over Bluetooth SPP.',
    content: openMeteoFetcherKt,
  },
  {
    id: 'android-ha',
    label: '8-App Map & HA Bridge (Kotlin)',
    targetPath: 'android-stage-b/HomeAssistantWebhookBridge.kt',
    note: 'Android 14 package map for all 8 audio & video providers (incl. YouTube) plus zero-token Home Assistant webhook relay.',
    content: homeAssistantBridgeKt,
  },
  {
    id: 'android-feeds',
    label: 'Stocks, Flights, Sports & RSS (Kotlin)',
    targetPath: 'android-companion/app/src/main/java/app/mediathang/companion/InfoFeedsRelay.kt',
    note: 'Full MediaThang Android 14 Companion APK source lives in /android-companion/ and builds via GitHub Actions.',
    content: infoFeedsRelayKt,
  },
  {
    id: 'android-ci',
    label: 'Cloud APK Workflow (YAML)',
    targetPath: '.github/workflows/build-mediathang-apk.yml',
    note: 'Zero-install GitHub Actions build that compiles MediaThang-Companion.apk from /android-companion/ without Android Studio.',
    content: androidCompanionCiYml,
  },
  {
    id: 'guide5',
    label: 'Feasibility & Apply Guide',
    targetPath: 'fork-patches/phase5/APPLY_PHASE5.md',
    note: 'Honest Android 14 feasibility audit, Option 1 vs Option 2 ("Do Less") trade-offs, and Codespaces commands.',
    content: applyPhase5Md,
  },
];

const PHASE3_VERIFY_COMMANDS = `git checkout -b feat/phase3-provider-abstraction
just codegen
just codegen-check
just lint
just test
just ui-lint
just ui-build`;

const PHASE4_VERIFY_COMMANDS = `git checkout -b feat/phase4-ytm-stage-a
just lint
just test
# Fast daemon-only deploy over USB/network (auto-backs up nocturned.previous):
just daemon-deploy-cross nocturne.local`;

const PHASE5_VERIFY_COMMANDS = `git checkout -b feat/phase5-ytm-stage-b
just lint
just test
# Trigger Android 14 Companion APK build in GitHub Actions (zero local installs):
# Actions -> "Android 14 YTM Companion APK" -> Run workflow -> download APK to phone`;

export function ProviderArchitectureView() {
  const [activePhase, setActivePhase] = useState<PatchPhase>('phase5');
  const [selectedPatchId, setSelectedPatchId] = useState<string>('ytm-stage-b');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const patchFiles =
    activePhase === 'phase5'
      ? PHASE5_PATCH_FILES
      : activePhase === 'phase4'
        ? PHASE4_PATCH_FILES
        : PHASE3_PATCH_FILES;
  const activePatch = patchFiles.find((f) => f.id === selectedPatchId) ?? patchFiles[0];
  const verifyCommands =
    activePhase === 'phase5'
      ? PHASE5_VERIFY_COMMANDS
      : activePhase === 'phase4'
        ? PHASE4_VERIFY_COMMANDS
        : PHASE3_VERIFY_COMMANDS;

  const handlePhaseSwitch = (phase: PatchPhase) => {
    setActivePhase(phase);
    const nextList =
      phase === 'phase5'
        ? PHASE5_PATCH_FILES
        : phase === 'phase4'
          ? PHASE4_PATCH_FILES
          : PHASE3_PATCH_FILES;
    setSelectedPatchId(nextList[0].id);
  };

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setCopiedId(null);
    }
  };

  return (
    <div className="w-full max-w-[1280px] mx-auto flex flex-col gap-8">
      {/* Header */}
      <div className="border-b border-[#232B3B] pb-5">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
          Phases 3–5 Provider Architecture, Stage A/B &amp; Verified Recon
        </h1>
        <p className="text-sm text-slate-400 mt-1.5 max-w-3xl">
          Verified directly against{' '}
          <span className="font-mono-tabular text-slate-200">usenocturne/nocturne</span>. Browse
          and copy complete fork files across Phase 3 (provider schema &amp; codegen), Phase 4
          (Stage A Android 14 MediaSession/SPP), and Phase 5 (Stage B catalog + &ldquo;Do
          Less&rdquo; static playlist fallback &amp; cloud APK build). Zero new Rust crates, zero
          audio ripping, and zero changes to Spotify or{' '}
          <span className="font-mono-tabular text-slate-200">useSubscription.ts</span>.
        </p>
      </div>

      {/* Phase 3 / 4 / 5 Interactive Drop-In Fork Patch Explorer */}
      <section className="bg-[#131822] border border-[#232B3B] rounded-2xl p-6 flex flex-col gap-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-white flex items-center gap-2">
              <FileCode2 className="w-5 h-5 text-emerald-400" />
              <span>Drop-In Fork Files (Ready for GitHub Codespaces &amp; Actions)</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Complete files stored under{' '}
              <span className="font-mono-tabular text-slate-200">
                fork-patches/{activePhase}/
              </span>{' '}
              in this repo. Zero <span className="font-mono-tabular">as any</span>, zero{' '}
              <span className="font-mono-tabular">#[allow(dead_code)]</span>, zero new Cargo
              dependencies.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Phase Switcher */}
            <div className="flex items-center rounded-xl bg-[#0B0E14] border border-[#232B3B] p-1">
              <button
                type="button"
                onClick={() => handlePhaseSwitch('phase3')}
                className={`h-7 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activePhase === 'phase3'
                    ? 'bg-[#222B3E] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Phase 3 · Schema
              </button>
              <button
                type="button"
                onClick={() => handlePhaseSwitch('phase4')}
                className={`h-7 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activePhase === 'phase4'
                    ? 'bg-[#222B3E] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Phase 4 · Stage A
              </button>
              <button
                type="button"
                onClick={() => handlePhaseSwitch('phase5')}
                className={`h-7 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activePhase === 'phase5'
                    ? 'bg-[#222B3E] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Phase 5 · Stage B
              </button>
            </div>

            <button
              type="button"
              onClick={() => copyText(activePatch.id, activePatch.content)}
              className="h-9 px-4 rounded-xl bg-white hover:bg-slate-200 text-slate-950 text-xs font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              {copiedId === activePatch.id ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedId === activePatch.id ? 'Copied File' : 'Copy Complete File'}</span>
            </button>
          </div>
        </div>

        {/* Phase 4 Android 14 Car-Audio Coexistence Finding */}
        {activePhase === 'phase4' && (
          <div className="rounded-xl bg-[#0B0E14] border border-emerald-500/30 p-4 text-xs text-slate-300 leading-relaxed">
            <span className="text-emerald-400 font-semibold">
              Verified Bluetooth Transport Finding:{' '}
            </span>
            <span className="font-mono-tabular text-slate-200">
              crates/daemon/src/bluetooth/mod.rs
            </span>{' '}
            already registers iAP2 (iOS/MFi only) and Bluetooth SPP (
            <span className="font-mono-tabular text-slate-200">
              00001101-0000-1000-8000-00805f9b34fb
            </span>
            ), and does not subscribe to BlueZ AVRCP. Because Car Thing has no speaker, Android 14
            routes A2DP audio and AVRCP to your car stereo—so the minimal Android 14{' '}
            <span className="font-mono-tabular text-slate-200">NotificationListenerService</span> +
            SPP bridge is the reliable in-car path, while{' '}
            <span className="font-mono-tabular text-slate-200">bluez_avrcp.rs</span> is included as
            an optional bench-testing fallback.
          </div>
        )}

        {/* Phase 5 Honest Feasibility & Do Less Fallback Callout */}
        {activePhase === 'phase5' && (
          <div className="rounded-xl bg-[#0B0E14] border border-amber-500/35 p-4 text-xs text-slate-300 leading-relaxed">
            <span className="text-amber-300 font-semibold">
              Honest Android 14 Stage B Assessment:{' '}
            </span>
            Sideloading a Kotlin companion APK on Android 14 is free (no Play Store account needed)
            and builds in GitHub Actions via{' '}
            <span className="font-mono-tabular text-slate-200">build-android-companion.yml</span>{' '}
            using Nocturne&apos;s generated{' '}
            <span className="font-mono-tabular text-slate-200">dev.nocturne.schema</span> bindings.
            However, unofficial InnerTube catalog endpoints break periodically and can rate-limit.
            Both options are shipped behind{' '}
            <span className="font-mono-tabular text-slate-200">YtmCatalogAdapter</span>: start with{' '}
            <span className="text-white font-medium">StaticPlaylistFallbackAdapter</span> (the
            zero-scraping &ldquo;Do Less&rdquo; fallback), and enable{' '}
            <span className="font-mono-tabular text-slate-200">InnerTubeCatalogAdapter</span> only
            when you want live search—if it hits HTTP 429 or schema changes,{' '}
            <span className="font-mono-tabular text-slate-200">youtube_stage_b.rs</span>{' '}
            automatically falls back to Stage A transport.
          </div>
        )}

        {/* File Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {patchFiles.map((file) => {
            const active = file.id === activePatch.id;
            return (
              <button
                key={file.id}
                type="button"
                onClick={() => setSelectedPatchId(file.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#222B3E] text-white border border-slate-500/60'
                    : 'bg-[#0B0E14] text-slate-400 hover:text-slate-200 border border-[#1E2534]'
                }`}
              >
                {file.label}
              </button>
            );
          })}
        </div>

        {/* Target Path & Description */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs bg-[#0B0E14] border border-[#1E2534] rounded-xl px-4 py-3">
          <span className="font-mono-tabular text-emerald-400 break-all">
            Target: {activePatch.targetPath}
          </span>
          <span className="text-slate-400">{activePatch.note}</span>
        </div>

        {/* Complete File Code Viewer */}
        <pre className="max-h-[440px] overflow-auto rounded-xl bg-[#0B0E14] border border-[#1E2534] p-4 text-xs font-mono-tabular text-slate-200 leading-relaxed">
          {activePatch.content}
        </pre>

        {/* Mandatory Verification Gate Commands */}
        <div className="rounded-xl bg-[#0B0E14] border border-[#232B3B] p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-white flex items-center gap-2">
              <Terminal className="w-4 h-4 text-slate-300" />
              <span>
                {activePhase === 'phase5'
                  ? 'Phase 5 Verification & Cloud APK Build (Codespaces + GitHub Actions)'
                  : activePhase === 'phase4'
                    ? 'Phase 4 Verification & Fast Deploy (Run in GitHub Codespaces)'
                    : 'Phase 3 Verification Gate (Run in GitHub Codespaces)'}
              </span>
            </span>
            <button
              type="button"
              onClick={() => copyText(`verify-${activePhase}`, verifyCommands)}
              className="h-7 px-3 rounded-lg bg-[#1B2231] hover:bg-[#263046] text-xs text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              {copiedId === `verify-${activePhase}` ? (
                <Check className="w-3 h-3" />
              ) : (
                <Copy className="w-3 h-3" />
              )}
              <span>{copiedId === `verify-${activePhase}` ? 'Copied' : 'Copy Commands'}</span>
            </button>
          </div>
          <pre className="text-xs font-mono-tabular text-slate-300 overflow-x-auto leading-relaxed">
            {verifyCommands}
          </pre>
        </div>
      </section>

      {/* Capabilities Matrix + Android 14 Strategy */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="bg-[#131822] border border-emerald-500/35 rounded-2xl p-6 flex flex-col gap-3">
          <div className="flex items-center justify-between text-xs text-emerald-400 font-medium">
            <span>Stage A · Phase 4 Ready</span>
            <span className="font-mono-tabular">Lowest Risk</span>
          </div>
          <h3 className="font-display text-lg font-semibold text-white">
            Android 14 MediaSession &amp; SPP
          </h3>
          <p className="text-xs text-slate-300 leading-relaxed">
            Uses Nocturne&apos;s existing{' '}
            <span className="font-mono-tabular text-slate-200">MediaNowPlayingUpdateEvent</span>,{' '}
            <span className="font-mono-tabular text-slate-200">media.control.*</span>, and Bluetooth
            SPP UUID <span className="font-mono-tabular text-slate-200">00001101</span> for zero-API
            YouTube Music Now Playing + transport while A2DP audio stays on your car stereo.
          </p>
        </div>

        <div className="bg-[#131822] border border-amber-500/35 rounded-2xl p-6 flex flex-col gap-3">
          <div className="flex items-center justify-between text-xs text-amber-400 font-medium">
            <span>Stage B · Phase 5 Ready</span>
            <span className="font-mono-tabular">Isolated &amp; Fragile</span>
          </div>
          <h3 className="font-display text-lg font-semibold text-white">
            Sideloaded Android 14 Companion APK
          </h3>
          <p className="text-xs text-slate-300 leading-relaxed">
            Built in GitHub Actions with{' '}
            <span className="font-mono-tabular text-slate-200">dev.nocturne.schema</span> bindings,
            isolates unofficial InnerTube behind{' '}
            <span className="font-mono-tabular text-slate-200">YtmCatalogAdapter</span>, enforces an
            official <span className="font-mono-tabular text-slate-200">music.youtube.com</span>{' '}
            allowlist, and launches playback via{' '}
            <span className="font-mono-tabular text-slate-200">Intent.ACTION_VIEW</span>.
          </p>
        </div>

        <div className="bg-[#131822] border border-sky-500/35 rounded-2xl p-6 flex flex-col gap-3">
          <div className="flex items-center justify-between text-xs text-sky-400 font-medium">
            <span>Phase 5 · Included Fallback</span>
            <span className="font-mono-tabular">Recommended First</span>
          </div>
          <h3 className="font-display text-lg font-semibold text-white">
            The &ldquo;Do Less&rdquo; Fallback
          </h3>
          <p className="text-xs text-slate-300 leading-relaxed">
            <span className="font-mono-tabular text-slate-200">StaticPlaylistFallbackAdapter</span>{' '}
            pairs Stage A Now Playing + transport with your saved YouTube Music playlist URLs
            launched via Android Intents—zero InnerTube parsing or cookie maintenance.
          </p>
          <div className="pt-2 border-t border-[#1E2534] text-xs text-slate-400 flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-sky-400 shrink-0" />
            <span>Best reliability-to-effort ratio on Android 14.</span>
          </div>
        </div>
      </section>

      {/* Verified Recon Grid */}
      <section className="bg-[#131822] border border-[#232B3B] rounded-2xl p-6">
        <h2 className="font-display text-base font-semibold text-white mb-4">
          01. Verified Nocturne Repository Findings
        </h2>
        <div className="divide-y divide-[#1E2534]">
          {VERIFIED_RECON_FACTS.map((fact) => (
            <div
              key={fact.area}
              className="py-3.5 grid grid-cols-1 lg:grid-cols-12 gap-2 lg:gap-4 items-baseline"
            >
              <div className="lg:col-span-3 font-medium text-sm text-white">{fact.area}</div>
              <div className="lg:col-span-3 font-mono-tabular text-xs text-slate-400 break-words">
                {fact.sourceFile}
              </div>
              <div className="lg:col-span-6 text-xs text-slate-300 leading-relaxed">
                {fact.finding}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Ranked Risk Register */}
      <section className="bg-[#131822] border border-[#232B3B] rounded-2xl p-6">
        <h2 className="font-display text-base font-semibold text-white mb-4">
          02. Ranked Risk Register
        </h2>
        <div className="divide-y divide-[#1E2534]">
          {RANKED_RISKS.map((risk) => (
            <div key={risk.rank} className="py-4 grid grid-cols-1 lg:grid-cols-12 gap-3">
              <div className="lg:col-span-4">
                <div className="text-xs font-mono-tabular text-slate-400">
                  Risk 0{risk.rank} · {risk.severity}
                </div>
                <div className="font-display text-sm font-semibold text-white mt-0.5">
                  {risk.title}
                </div>
              </div>
              <div className="lg:col-span-4 text-xs text-slate-300 leading-relaxed">
                {risk.summary}
              </div>
              <div className="lg:col-span-4 text-xs text-slate-400 leading-relaxed">
                <span className="text-slate-200 font-medium">Mitigation: </span>
                {risk.mitigation}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* DeskThing Apps Compatibility & Porting Matrix */}
      <section className="bg-[#131822] border border-[#232B3B] rounded-2xl p-6 flex flex-col gap-5">
        <div>
          <h2 className="font-display text-base font-semibold text-white">
            03. DeskThing &amp; Pomodoro Apps Compatibility Matrix
          </h2>
          <p className="text-xs text-slate-400 mt-1 leading-relaxed">
            Verified against{' '}
            <span className="font-mono-tabular text-slate-200">{DESKTHING_BRIDGE_NOTES.repo}</span>
            . {DESKTHING_BRIDGE_NOTES.architectureDelta}
          </p>
        </div>

        <div className="rounded-xl bg-[#0B0E14] border border-amber-500/35 p-4 text-xs text-slate-300 leading-relaxed">
          <span className="text-amber-300 font-semibold">License Check: </span>
          {DESKTHING_BRIDGE_NOTES.licenseNote}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#232B3B] text-slate-400">
                <th className="py-2.5 pr-4 font-medium">Community App</th>
                <th className="py-2.5 pr-4 font-medium">Upstream Dependencies</th>
                <th className="py-2.5 pr-4 font-medium">Nocturne Verdict</th>
                <th className="py-2.5 font-medium">In-Car Porting Strategy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E2534]">
              {DESKTHING_APPS_AUDIT.map((item) => (
                <tr key={item.app}>
                  <td className="py-3 pr-4 font-mono-tabular text-white whitespace-nowrap">
                    {item.app}
                  </td>
                  <td className="py-3 pr-4 font-mono-tabular text-slate-400">
                    {item.upstreamDeps}
                  </td>
                  <td
                    className={`py-3 pr-4 font-medium whitespace-nowrap ${
                      item.verdict === 'Port to Nocturne'
                        ? 'text-emerald-400'
                        : item.verdict === 'Partial / Later'
                          ? 'text-amber-300'
                          : 'text-slate-400'
                    }`}
                  >
                    {item.verdict}
                  </td>
                  <td className="py-3 text-slate-300 leading-relaxed">{item.strategy}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Legal & Licensing Guardrails */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="bg-[#131822] border border-[#232B3B] rounded-2xl p-5 flex items-start gap-3.5">
          <Scale className="w-5 h-5 text-slate-300 shrink-0 mt-0.5" />
          <div className="text-xs text-slate-300 leading-relaxed">
            <h3 className="font-display text-sm font-semibold text-white mb-1">
              GPL-3.0, Attribution &amp; Trademarks
            </h3>
            Retain GPL-3.0 on your fork, credit the original Nocturne project and its contributors
            in your README, and keep explicit disclaimers stating the fork is not affiliated with
            or endorsed by Spotify AB, Google LLC, or YouTube.
          </div>
        </div>

        <div className="bg-[#131822] border border-[#232B3B] rounded-2xl p-5 flex items-start gap-3.5">
          <ShieldCheck className="w-5 h-5 text-slate-300 shrink-0 mt-0.5" />
          <div className="text-xs text-slate-300 leading-relaxed">
            <h3 className="font-display text-sm font-semibold text-white mb-1">
              Zero Entitlement Bypass &amp; Zero Audio Extraction
            </h3>
            Do not modify, spoof, or remove{' '}
            <span className="font-mono-tabular">useSubscription.ts</span> or Nocturne API checks.
            Never rip, download, or cache audio streams (no yt-dlp); all playback stays inside the
            official YouTube Music app on Android 14.
          </div>
        </div>
      </section>
    </div>
  );
}
