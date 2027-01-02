import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CloudDownload,
  Copy,
  FileCode2,
  HardDrive,
  RotateCcw,
  Smartphone,
  Terminal,
} from 'lucide-react';
import { WINDOWS_FLASH_STEPS } from '../data/nocturneRecon';

import phase6GuideMd from '../../fork-patches/phase6/PHASE6_BUILD_AND_FLASH_WINDOWS.md?raw';
import windowsFastDeployPs1 from '../../fork-patches/phase6/windows-fast-deploy.ps1?raw';

interface Phase6Asset {
  id: string;
  label: string;
  targetPath: string;
  note: string;
  content: string;
}

const PHASE6_ASSETS: Phase6Asset[] = [
  {
    id: 'ps1',
    label: 'Windows Fast-Deploy Script (.ps1)',
    targetPath: 'fork-patches/phase6/windows-fast-deploy.ps1',
    note: 'Uses built-in Windows 10/11 ssh/scp over nocturne.local with automatic nocturned.previous backup and -Rollback.',
    content: windowsFastDeployPs1,
  },
  {
    id: 'guide6',
    label: 'Phase 6 Full Windows Guide (.md)',
    targetPath: 'fork-patches/phase6/PHASE6_BUILD_AND_FLASH_WINDOWS.md',
    note: 'Verified upstream CI audit, Terbium / flashthing-cli steps, unsigned Yocto build command, and recovery table.',
    content: phase6GuideMd,
  },
];

const UPSTREAM_CI_MATRIX = [
  {
    workflow: '.github/workflows/build-mediathang.yml (carthing-os & carthing-ui)',
    artifact: 'mediathang-carthing-os.zip & mediathang-carthing-ui.zip',
    flashable: 'Terbium 1-File Ready',
    notes: 'Builds slim Car Thing kiosk UI + ARM64 mediathang-bridge (ws://127.0.0.1:5055/ws) injected into bandaid.ext4.',
  },
  {
    workflow: '.github/workflows/build-mediathang.yml (android-apk)',
    artifact: 'MediaThang.apk (Android 14+ Release)',
    flashable: 'Phone Sideload',
    notes: 'Compiles /android-companion/ with Gradle on ubuntu-latest with persistent signing key & auto-incremented versionCode.',
  },
  {
    workflow: '.github/workflows/daemon-build.yml (Nocturne Fork)',
    artifact: 'nocturned (aarch64-unknown-linux-gnu)',
    flashable: 'Fast-Deploy Ready',
    notes: 'Cross-compiles --release --features device -p nocturned with feeds_bridge.rs on ubuntu-latest.',
  },
  {
    workflow: '.github/workflows/image-lint.yml (Nocturne Fork)',
    artifact: 'None (shellcheck / yamllint only)',
    flashable: 'No Full OS Image',
    notes: 'Full Yocto .swu / flashthing.zip requires 100+ GB disk and 16+ GB RAM Linux VM.',
  },
];

export function WindowsFlashPlaybook() {
  const [copiedIdx, setCopiedIdx] = useState<string | null>(null);
  const [selectedAssetId, setSelectedAssetId] = useState<string>('ps1');

  const activeAsset = PHASE6_ASSETS.find((a) => a.id === selectedAssetId) ?? PHASE6_ASSETS[0];

  const copyRaw = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(id);
      window.setTimeout(() => setCopiedIdx(null), 1800);
    } catch {
      setCopiedIdx(null);
    }
  };

  return (
    <div className="w-full max-w-[1280px] mx-auto flex flex-col gap-8">
      {/* Header */}
      <div className="border-b border-[#232B3B] pb-5">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
          MediaThang: Windows Zero-Install Build, APK &amp; Flash Playbook
        </h1>
        <p className="text-sm text-slate-400 mt-1.5 max-w-3xl">
          Push this repository to GitHub to automatically build both the slim Car Thing kiosk UI (
          <span className="font-mono-tabular text-slate-200">dist-device/</span>) and the Android 14{' '}
          <span className="font-mono-tabular text-slate-200">MediaThang-Companion.apk</span> with
          zero local installs, then fast-deploy to your Car Thing over Windows built-in OpenSSH.
        </p>
      </div>

      {/* Honest Codespaces vs Yocto Reality Check */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-[#131822] border border-[#232B3B] rounded-2xl p-5">
          <div className="flex items-center gap-2 text-xs font-medium text-emerald-400 mb-2">
            <Terminal className="w-4 h-4" />
            <span>GitHub Actions + Codespaces</span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            Upstream <span className="font-mono-tabular text-white">ui-build.yml</span> and{' '}
            <span className="font-mono-tabular text-white">daemon-build.yml</span> already compile
            flashable <span className="font-mono-tabular text-white">nocturne-ui</span> and aarch64{' '}
            <span className="font-mono-tabular text-white">nocturned</span> artifacts for free. Zero
            Windows toolchains needed.
          </p>
        </div>

        <div className="bg-[#131822] border border-[#232B3B] rounded-2xl p-5">
          <div className="flex items-center gap-2 text-xs font-medium text-amber-400 mb-2">
            <HardDrive className="w-4 h-4" />
            <span>Honest Yocto / kas Limit</span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            Cold <span className="font-mono-tabular text-white">just -f image/Justfile build nocturne-local</span>{' '}
            needs <strong className="text-white">100 GB+ disk</strong>,{' '}
            <strong className="text-white">16 GB+ RAM</strong>, 1–3 hours, and{' '}
            <span className="font-mono-tabular text-white">
              NOCTURNE_SWUPDATE_SIGNING_MODE=development-unsigned
            </span>
            . Free 32 GB Codespaces will run out of disk.
          </p>
        </div>

        <div className="bg-[#131822] border border-rose-500/40 rounded-2xl p-5">
          <div className="flex items-center gap-2 text-xs font-medium text-rose-400 mb-2">
            <AlertTriangle className="w-4 h-4" />
            <span>Brick Risk Boundary</span>
          </div>
          <p className="text-xs text-slate-300 leading-relaxed">
            Pushing UI bundles or swapping{' '}
            <span className="font-mono-tabular text-white">nocturned.current</span> has zero brick
            risk. Full flashing writes GPT/bootloader partitions—never unplug USB mid-flash, and
            keep Amlogic mask-rom (Preset 1+4,{' '}
            <span className="font-mono-tabular text-white">1b8e:c003</span>) recovery zip saved on
            Windows.
          </p>
        </div>
      </div>

      {/* Alternate: Flash Directly from Your Android Phone */}
      <section className="bg-[#131822] border border-cyan-500/40 rounded-2xl p-6 flex flex-col gap-4">
        <div className="flex items-center gap-2.5">
          <Smartphone className="w-5 h-5 text-cyan-400 shrink-0" />
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Alternate: Flash Directly from Your Android Phone (No PC or Drivers Needed)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Android Chrome supports WebUSB natively — ideal if Windows WinUSB / Zadig gives you Access Denied errors. (Not supported on iPhone/iOS.)
            </p>
          </div>
        </div>
        <ol className="list-decimal list-inside space-y-2 text-xs text-slate-200 leading-relaxed">
          <li>
            Download <span className="font-mono-tabular text-cyan-300">mediathang-carthing-os.zip</span> directly onto your Android phone and open{' '}
            <span className="font-mono-tabular text-white">https://terbium.app</span> in <strong className="text-white">Google Chrome</strong>.
          </li>
          <li>
            Set your phone&apos;s screen timeout to <strong className="text-white">10+ minutes</strong> (with 50%+ battery) so Android does not pause Chrome mid-flash.
          </li>
          <li>
            Hold <strong className="text-white">Preset Button 1 + Preset Button 4</strong> on the unplugged Car Thing, then plug it directly into your phone using a{' '}
            <strong className="text-white">data-capable USB-C to USB-C cable</strong> (or USB-C OTG adapter + USB-A-to-C data cable).
          </li>
          <li>
            In Terbium, tap <strong className="text-white">Connect</strong>, select <span className="font-mono-tabular text-white">GX-CHIP</span>, and tap <strong className="text-white">OK</strong> on Android&apos;s USB permission popup, then choose <span className="font-mono-tabular text-cyan-300">mediathang-carthing-os.zip</span> and tap <strong className="text-white">Flash</strong>.
          </li>
          <li>
            <strong className="text-amber-300">Watch for the second popup:</strong> After the bootloader uploads, the Car Thing briefly reconnects and triggers a second Android USB permission dialog — tap <strong className="text-white">OK</strong> promptly to finish flashing. If your phone drops USB power mid-write, insert a small powered USB-C hub between the phone and Car Thing.
          </li>
        </ol>
      </section>

      {/* Verified Upstream CI Workflows Table */}
      <section className="bg-[#131822] border border-[#232B3B] rounded-2xl p-6 flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <CloudDownload className="w-5 h-5 text-sky-400" />
          <h2 className="font-display text-base font-semibold text-white">
            Verified Upstream GitHub Actions Audit
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#232B3B] text-slate-400">
                <th className="py-2.5 pr-4 font-medium">Workflow File</th>
                <th className="py-2.5 pr-4 font-medium">Downloadable Artifact</th>
                <th className="py-2.5 pr-4 font-medium">Status</th>
                <th className="py-2.5 font-medium">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E2534]">
              {UPSTREAM_CI_MATRIX.map((row) => (
                <tr key={row.workflow}>
                  <td className="py-3 pr-4 font-mono-tabular text-white whitespace-nowrap">
                    {row.workflow}
                  </td>
                  <td className="py-3 pr-4 font-mono-tabular text-slate-300">{row.artifact}</td>
                  <td
                    className={`py-3 pr-4 font-medium whitespace-nowrap ${
                      row.flashable === 'Fast-Deploy Ready' ? 'text-emerald-400' : 'text-amber-300'
                    }`}
                  >
                    {row.flashable}
                  </td>
                  <td className="py-3 text-slate-300">{row.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Phase 6 Interactive Windows Fast-Deploy Script & Full Guide */}
      <section className="bg-[#131822] border border-[#232B3B] rounded-2xl p-6 flex flex-col gap-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-white flex items-center gap-2">
              <FileCode2 className="w-5 h-5 text-emerald-400" />
              <span>Phase 6 Windows Fast-Deploy Script &amp; Recovery Guide</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Stored under <span className="font-mono-tabular text-slate-200">fork-patches/phase6/</span>.
              Uses built-in Windows OpenSSH—no WSL, Rust, Docker, or Bun needed on your PC.
            </p>
          </div>
          <button
            type="button"
            onClick={() => copyRaw(`asset-${activeAsset.id}`, activeAsset.content)}
            className="h-9 px-4 rounded-xl bg-white hover:bg-slate-200 text-slate-950 text-xs font-semibold flex items-center gap-2 self-start md:self-auto cursor-pointer whitespace-nowrap shrink-0"
          >
            {copiedIdx === `asset-${activeAsset.id}` ? (
              <Check className="w-3.5 h-3.5" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copiedIdx === `asset-${activeAsset.id}` ? 'Copied File' : 'Copy Complete File'}</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {PHASE6_ASSETS.map((asset) => {
            const active = asset.id === activeAsset.id;
            return (
              <button
                key={asset.id}
                type="button"
                onClick={() => setSelectedAssetId(asset.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#222B3E] text-white border border-slate-500/60'
                    : 'bg-[#0B0E14] text-slate-400 hover:text-slate-200 border border-[#1E2534]'
                }`}
              >
                {asset.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs bg-[#0B0E14] border border-[#1E2534] rounded-xl px-4 py-3">
          <span className="font-mono-tabular text-emerald-400 break-all">
            Path: {activeAsset.targetPath}
          </span>
          <span className="text-slate-400">{activeAsset.note}</span>
        </div>

        <pre className="max-h-[420px] overflow-auto rounded-xl bg-[#0B0E14] border border-[#1E2534] p-4 text-xs font-mono-tabular text-slate-200 leading-relaxed">
          {activeAsset.content}
        </pre>
      </section>

      {/* Step-by-step Playbook */}
      <div className="flex flex-col gap-5">
        {WINDOWS_FLASH_STEPS.map((item) => {
          const isHighRisk = item.risk === 'Brick Risk Warning';
          return (
            <section
              key={item.step}
              className={`bg-[#131822] border rounded-2xl p-6 flex flex-col gap-4 ${
                isHighRisk ? 'border-rose-500/50' : 'border-[#232B3B]'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-mono-tabular text-slate-400">
                    Step {item.step} ·{' '}
                    <span
                      className={
                        isHighRisk
                          ? 'text-rose-400 font-semibold'
                          : item.risk === 'Caution'
                            ? 'text-amber-400'
                            : item.risk === 'Recovery'
                              ? 'text-sky-400'
                              : 'text-emerald-400'
                      }
                    >
                      {item.risk}
                    </span>
                  </div>
                  <h2 className="font-display text-lg font-semibold text-white mt-0.5">
                    {item.title}
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => copyRaw(item.step, item.commands.join('\n'))}
                  className="h-9 px-3.5 rounded-lg bg-[#1B2231] hover:bg-[#252E42] text-xs text-slate-200 flex items-center gap-1.5 self-start sm:self-auto cursor-pointer whitespace-nowrap shrink-0"
                >
                  {copiedIdx === item.step ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedIdx === item.step ? 'Copied' : 'Copy Commands'}</span>
                </button>
              </div>

              <pre className="overflow-x-auto rounded-xl bg-[#0B0E14] border border-[#1E2534] p-4 text-xs font-mono-tabular text-slate-200 leading-relaxed">
                {item.commands.join('\n')}
              </pre>

              <p className="text-xs text-slate-300 leading-relaxed">{item.notes}</p>
            </section>
          );
        })}
      </div>

      {/* Recovery & A/B Rollback Summary Footer Box */}
      <div className="bg-[#131822] border border-[#232B3B] rounded-2xl p-6 flex items-start gap-3.5">
        <RotateCcw className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
        <div className="text-xs text-slate-300 leading-relaxed">
          <h3 className="font-display text-sm font-semibold text-white mb-1">
            Dev vs. Prod Image &amp; Verified 3-Boot A/B Rollback
          </h3>
          Always develop on <span className="font-mono-tabular text-white">nocturne-dev-image</span>{' '}
          (VNC, Chromium DevTools via{' '}
          <span className="font-mono-tabular text-white">just -f image/Justfile cdp</span>, and
          USB-CDC-NCM SSH). Full <span className="font-mono-tabular text-white">libswupdate</span>{' '}
          OTAs write to the inactive root partition and flip{' '}
          <span className="font-mono-tabular text-white">slot_active</span> in U-Boot env; if the
          new slot fails to boot <strong className="text-white">3 times</strong>, U-Boot
          automatically rolls back to the previous slot. Switch to{' '}
          <span className="font-mono-tabular text-white">nocturne-prod-image</span> only once stable
          in your car.
        </div>
      </div>
    </div>
  );
}
