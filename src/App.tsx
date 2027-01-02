/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Check, Download } from 'lucide-react';
import { CarThingBezel } from './components/CarThingBezel';
import { ProviderArchitectureView } from './components/ProviderArchitectureView';
import { SimulatorSidePanel } from './components/SimulatorSidePanel';
import { generateTokensCss, ThemeTokenStudio } from './components/ThemeTokenStudio';
import { WindowsFlashPlaybook } from './components/WindowsFlashPlaybook';
import { PROVIDER_META } from './components/ProviderLogo';
import { useMockNocturneDaemon } from './hooks/useMockNocturneDaemon';
import mediathangIcon from './assets/mediathang-icon.png';

type StudioSection = 'simulator' | 'tokens' | 'architecture' | 'flash';

export default function App() {
  const daemon = useMockNocturneDaemon();
  const [section, setSection] = useState<StudioSection>('simulator');
  const [exported, setExported] = useState(false);

  const handleExportTokens = async () => {
    const css = generateTokensCss(daemon.themeTokens);
    try {
      await navigator.clipboard.writeText(css);
      setExported(true);
      window.setTimeout(() => setExported(false), 1800);
    } catch {
      setSection('tokens');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#0B0E14] text-slate-100">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-[#0B0E14]/95 border-b border-[#1E2534]">
        <div className="max-w-[1440px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark + MediaThang Icon */}
          <button
            type="button"
            onClick={() => setSection('simulator')}
            className="flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <img
              src={mediathangIcon}
              alt="MediaThang"
              className="w-8 h-8 rounded-lg object-cover shrink-0"
            />
            <span>MediaThang</span>
          </button>

          {/* Zone 2: 4 Clean Single-Line Text Navigation Links */}
          <nav
            aria-label="Workbench navigation"
            className="flex items-center gap-6 overflow-x-auto text-sm font-medium"
          >
            {(
              [
                { id: 'simulator', label: 'Simulator' },
                { id: 'tokens', label: 'Theme Tokens' },
                { id: 'architecture', label: 'Architecture' },
                { id: 'flash', label: 'Build & Flash' },
              ] as Array<{ id: StudioSection; label: string }>
            ).map((navItem) => {
              const active = section === navItem.id;
              return (
                <button
                  key={navItem.id}
                  type="button"
                  onClick={() => setSection(navItem.id)}
                  className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-white text-white'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {navItem.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handleExportTokens}
              className="h-9 px-4 rounded-lg bg-white hover:bg-slate-200 text-slate-950 text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {exported ? <Check className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
              <span>{exported ? 'Copied CSS' : 'Export Tokens'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Stage */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-6 py-8">
        {section === 'simulator' && (
          <div className="flex flex-col gap-6">
            {/* Concise Context Line (Unboxed, Zero Pills) */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
              <div>
                <h1 className="font-display text-2xl font-bold text-white tracking-tight">
                  MediaThang · Car Thing Kiosk &amp; Companion Simulator
                </h1>
                <p className="text-sm text-slate-400 mt-1">
                  Android 14 Companion APK · 127.0.0.1:5055 WS/SPP Bridge · Tap the top-left app
                  logo (or press P) to switch across all 8 audio &amp; video providers.
                </p>
              </div>
              <div className="text-xs font-mono-tabular text-slate-400">
                Active: {PROVIDER_META[daemon.provider].name} ·{' '}
                {daemon.orientation === 'landscape' ? '800×480' : '480×800'} ·{' '}
                {daemon.transportStatus.phoneConnected
                  ? 'Android BT Live'
                  : daemon.transportStatus.wsConnected
                    ? 'Bridge WS Ready'
                    : 'Sim HTTP'}
              </div>
            </div>

            {/* Simulator + Side Panel */}
            <div className="flex flex-col lg:flex-row items-start justify-center gap-7">
              <div className="flex-1 min-w-0 w-full flex justify-center">
                <CarThingBezel daemon={daemon} />
              </div>
              <SimulatorSidePanel daemon={daemon} />
            </div>
          </div>
        )}

        {section === 'tokens' && <ThemeTokenStudio daemon={daemon} />}
        {section === 'architecture' && <ProviderArchitectureView />}
        {section === 'flash' && <WindowsFlashPlaybook />}
      </main>

      {/* Quiet Legal, GPL-3.0 Attribution & Trademark Disclaimer Footer */}
      <footer className="border-t border-[#1E2534] mt-8">
        <div className="max-w-[1440px] mx-auto px-6 py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-slate-500">
          <div>
            GPL-3.0 fork workbench honoring the original{' '}
            <a
              href="https://github.com/usenocturne/nocturne"
              target="_blank"
              rel="noreferrer"
              className="text-slate-300 hover:text-white underline underline-offset-2"
            >
              Nocturne
            </a>{' '}
            project. No audio stream extraction; playback remains inside official mobile apps.
          </div>
          <div className="shrink-0">
            Not affiliated with or endorsed by Spotify, Google/YouTube, Pandora, Amazon/Audible,
            Tidal, or SoundCloud.
          </div>
        </div>
      </footer>
    </div>
  );
}
