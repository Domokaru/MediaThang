import React, { useState } from 'react';
import {
  ExternalLink,
  Keyboard,
  RefreshCw,
  Search,
  ShieldAlert,
  Smartphone,
} from 'lucide-react';
import type { useMockNocturneDaemon } from '../hooks/useMockNocturneDaemon';
import type { DaemonConnectionState } from '../types/provider';
import { ALL_PROVIDERS, PROVIDER_META, ProviderLogo } from './ProviderLogo';

interface SimulatorSidePanelProps {
  daemon: ReturnType<typeof useMockNocturneDaemon>;
}

export function SimulatorSidePanel({ daemon }: SimulatorSidePanelProps) {
  const [tab, setTab] = useState<'companion' | 'states' | 'inputs'>('companion');

  return (
    <aside className="w-full lg:w-[340px] xl:w-[360px] shrink-0 bg-[#131822] border border-[#232B3B] rounded-2xl p-5 flex flex-col gap-5">
      {/* Segmented Control Tabs */}
      <div className="grid grid-cols-3 gap-1 p-1 bg-[#0B0E14] rounded-xl border border-[#1E2534]">
        {(
          [
            { id: 'companion', label: 'Android 14' },
            { id: 'states', label: 'States' },
            { id: 'inputs', label: 'Controls' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`py-2 px-2 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              tab === item.id
                ? 'bg-[#1D2536] text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'companion' && (
        <div className="flex flex-col gap-5">
          <div>
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-white flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-slate-300" />
                <span>Android 14 Companion Bridge</span>
              </h3>
            </div>
            <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
              Media plays exclusively on your Android 14 phone inside the active official app
              (YouTube Music, YouTube, Spotify, Pandora, Amazon Music, Tidal, Audible, or
              SoundCloud). The Car Thing acts strictly as display and controller.
            </p>
          </div>

          {/* 8-Provider Quick Switcher Strip (2x4 Grid) */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-300">Active Media App (8)</span>
              <span className="text-[11px] font-mono-tabular text-slate-400">
                {PROVIDER_META[daemon.provider].name}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {ALL_PROVIDERS.map((pid) => {
                const meta = PROVIDER_META[pid];
                const active = daemon.provider === pid;
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => daemon.switchProvider(pid)}
                    title={meta.name}
                    aria-label={`Switch to ${meta.name}`}
                    className={`h-10 rounded-xl flex items-center justify-center border transition-transform active:scale-95 cursor-pointer ${
                      active
                        ? 'bg-[#1D2536] border-white/60'
                        : 'bg-[#0E121B] border-[#232B3B] opacity-75 hover:opacity-100'
                    }`}
                  >
                    <ProviderLogo provider={pid} size={22} />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Playback Mode Switcher */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-slate-300">YouTube Music Control Mode</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  daemon.switchProvider('youtube_music');
                  daemon.setYtmStage('stage_a');
                }}
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  daemon.provider === 'youtube_music' && daemon.ytmStage === 'stage_a'
                    ? 'bg-[#1B2231] border-rose-500/70 text-white'
                    : 'bg-[#0E121B] border-[#232B3B] text-slate-400 hover:text-slate-200'
                }`}
              >
                <div className="text-xs font-semibold">Basic Controls</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Now Playing &amp; Transport only
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  daemon.switchProvider('youtube_music');
                  daemon.setYtmStage('stage_b');
                }}
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  daemon.provider === 'youtube_music' && daemon.ytmStage === 'stage_b'
                    ? 'bg-[#1B2231] border-rose-500/70 text-white'
                    : 'bg-[#0E121B] border-[#232B3B] text-slate-400 hover:text-slate-200'
                }`}
              >
                <div className="text-xs font-semibold">Full Companion</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Search, Browse &amp; App Launch
                </div>
              </button>
            </div>
          </div>

          {/* Live Phone-to-Car-Thing Search Handoff */}
          <div className="flex flex-col gap-2 pt-3 border-t border-[#232B3B]">
            <label htmlFor="android-search-input" className="text-xs font-medium text-slate-300">
              Companion Search Handoff (Recommended)
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="android-search-input"
                type="text"
                value={daemon.searchQuery}
                onFocus={() => {
                  daemon.setActiveView('search');
                  daemon.setSearchMode('companion');
                }}
                onChange={(e) => {
                  daemon.setSearchQuery(e.target.value);
                  if (daemon.activeView !== 'search') {
                    daemon.setActiveView('search');
                    daemon.setSearchMode('companion');
                  }
                }}
                placeholder="Type artist, album, or song..."
                className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#0B0E14] border border-[#283246] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-slate-400"
              />
            </div>
            <p className="text-[11px] text-slate-400">
              Typing here streams results directly to the Car Thing display so you avoid cramped
              dashboard typing.
            </p>
          </div>

          {/* Official App Intent Handoff Readout */}
          <div className="pt-3 border-t border-[#232B3B]">
            <div className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
              <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
              <span>Last Android Playback Handoff</span>
            </div>
            <p className="mt-1.5 text-[11px] font-mono-tabular text-slate-400 break-all bg-[#0B0E14] border border-[#1E2534] rounded-lg p-2.5">
              {daemon.lastHandoffIntent ??
                'Select any track on the Car Thing to observe official app Intent dispatch (zero audio ripping).'}
            </p>
          </div>

          {/* Recent Mock Daemon Event Feed */}
          <div className="pt-3 border-t border-[#232B3B]">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-slate-300">
                MediaThang Bus (127.0.0.1:5055)
              </span>
              <span className="text-[10px] font-mono-tabular text-slate-400">
                {daemon.transportStatus.wsConnected ? 'WS Live' : 'Sim HTTP'}
              </span>
            </div>
            <div className="flex flex-col gap-1.5 max-h-[140px] overflow-y-auto pr-1">
              {daemon.events.slice(0, 6).map((evt) => (
                <div
                  key={evt.id}
                  className="text-[11px] leading-snug text-slate-400 flex items-start gap-2"
                >
                  <span className="font-mono-tabular text-slate-500 shrink-0">{evt.timestamp}</span>
                  <span className="text-slate-300 break-words">{evt.message}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'states' && (
        <div className="flex flex-col gap-5">
          <div>
            <h3 className="font-display text-sm font-semibold text-white flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-slate-300" />
              <span>Resilience &amp; Edge-Case Simulator</span>
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Verify how the Car Thing handles Bluetooth drops, unofficial YouTube API rate limits,
              and loading states without losing the provider switch.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            {(
              [
                { id: 'connected', label: 'Connected & Playing', desc: 'Normal active session' },
                { id: 'loading', label: 'Loading Session', desc: 'WebSocket sync spinner' },
                { id: 'empty', label: 'Empty Queue', desc: 'No active track reported' },
                {
                  id: 'disconnected',
                  label: 'Phone Disconnected',
                  desc: 'Bluetooth RFCOMM dropped',
                },
                {
                  id: 'provider_unavailable',
                  label: 'Provider Unavailable',
                  desc: 'InnerTube rate-limit / auth fault',
                },
              ] as Array<{ id: DaemonConnectionState; label: string; desc: string }>
            ).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => daemon.setConnectionState(st.id)}
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  daemon.connectionState === st.id
                    ? 'bg-[#1D2536] border-slate-400 text-white'
                    : 'bg-[#0E121B] border-[#232B3B] text-slate-300 hover:border-slate-600'
                }`}
              >
                <div className="text-xs font-semibold">{st.label}</div>
                <div className="text-[11px] text-slate-400 mt-0.5">{st.desc}</div>
              </button>
            ))}
          </div>

          <div className="pt-3 border-t border-[#232B3B] flex flex-col gap-2">
            <span className="text-xs font-medium text-slate-300">Panel Orientation Verification</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => daemon.setOrientation('landscape')}
                className={`py-2.5 px-3 rounded-xl border text-xs font-medium cursor-pointer ${
                  daemon.orientation === 'landscape'
                    ? 'bg-[#1D2536] border-slate-400 text-white'
                    : 'bg-[#0E121B] border-[#232B3B] text-slate-400'
                }`}
              >
                800×480 Landscape
              </button>
              <button
                type="button"
                onClick={() => daemon.setOrientation('portrait')}
                className={`py-2.5 px-3 rounded-xl border text-xs font-medium cursor-pointer ${
                  daemon.orientation === 'portrait'
                    ? 'bg-[#1D2536] border-slate-400 text-white'
                    : 'bg-[#0E121B] border-[#232B3B] text-slate-400'
                }`}
              >
                480×800 Raw Panel
              </button>
            </div>
            <p className="text-[11px] text-slate-400">
              Nocturne README notes the raw 480×800 display rotated to 800×480 landscape by
              superbird-weston.
            </p>
          </div>
        </div>
      )}

      {tab === 'inputs' && (
        <div className="flex flex-col gap-4">
          <div>
            <h3 className="font-display text-sm font-semibold text-white flex items-center gap-2">
              <Keyboard className="w-4 h-4 text-slate-300" />
              <span>Preserved Hardware Bindings</span>
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Matches Nocturne&apos;s existing dial, preset, and back handlers so muscle memory
              stays unbroken while driving.
            </p>
          </div>

          <div className="divide-y divide-[#232B3B] text-xs">
            {[
              { key: '← / → or Wheel', action: 'Dial (Vol, ±1m Pomo, Clock -15/+30s, Flights, Sports, Search)' },
              { key: 'Enter', action: 'Dial press (Play/Pause, open game, or play search item)' },
              { key: 'M (Menu Button)', action: 'Toggle Playing / Apps (hold > 8s to reboot)' },
              { key: 'Escape', action: 'Back button (Apps / Now Playing / Browse)' },
              { key: 'Preset 1–4 (Keys 1–4)', action: 'Remappable in Settings -> Preset Buttons' },
              { key: 'P or Tap Logo', action: 'Switch across all 8 audio & video providers' },
              { key: 'Space', action: 'Quick Play / Pause toggle' },
            ].map((row) => (
              <div key={row.key} className="py-2.5 flex items-center justify-between gap-3">
                <span className="font-mono-tabular text-slate-200 shrink-0">{row.key}</span>
                <span className="text-slate-400 text-right">{row.action}</span>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() => daemon.switchProvider()}
            className="mt-1 w-full min-h-[42px] rounded-xl bg-[#1D2536] hover:bg-[#273248] text-white text-xs font-medium flex items-center justify-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Cycle Media Provider ({PROVIDER_META[daemon.provider].shortName})</span>
          </button>
        </div>
      )}
    </aside>
  );
}
