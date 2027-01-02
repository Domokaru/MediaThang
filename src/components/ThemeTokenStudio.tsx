import React, { useMemo, useState } from 'react';
import { Check, Copy, RotateCcw } from 'lucide-react';
import { THEME_PRESETS } from '../data/catalog';
import { PERFORMANCE_BUDGET } from '../data/nocturneRecon';
import type { useMockNocturneDaemon } from '../hooks/useMockNocturneDaemon';
import type { ThemeCategory, ThemeTokens } from '../types/provider';

interface ThemeTokenStudioProps {
  daemon: ReturnType<typeof useMockNocturneDaemon>;
}

export function generateTokensCss(tokens: ThemeTokens): string {
  return `/* Drop into packages/ui/src/styles/nocturne-tokens.css */
/* Theme: ${tokens.themeName ?? 'Custom'} (${tokens.backdropMode ?? 'album_art'}) */
:root {
  --nocturne-bg: ${tokens.bg};
  --nocturne-backdrop-primary: ${tokens.backdropPrimary ?? '#122242'};
  --nocturne-backdrop-secondary: ${tokens.backdropSecondary ?? tokens.bg};
  --nocturne-accent-spotify: ${tokens.accentSpotify};
  --nocturne-accent-ytm: ${tokens.accentYtm};
  --nocturne-radius: ${tokens.radiusPx}px;
  --nocturne-art-radius: ${tokens.artRadiusPx}px;
  --nocturne-scrim-opacity: ${tokens.scrimOpacity};
  --nocturne-transition-ms: ${tokens.transitionMs}ms;
  --nocturne-title-scale: ${tokens.titleScale};
  --nocturne-font-display: "Plus Jakarta Sans", system-ui, -apple-system, sans-serif;
  --nocturne-font-body: "DM Sans", system-ui, -apple-system, sans-serif;
  --nocturne-font-mono: "JetBrains Mono", ui-monospace, monospace;
}

@media (prefers-reduced-motion: reduce) {
  :root {
    --nocturne-transition-ms: 0ms;
  }
}`;
}

export function ThemeTokenStudio({ daemon }: ThemeTokenStudioProps) {
  const [copied, setCopied] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<'All' | ThemeCategory>('All');
  const { themeTokens, setThemeTokens, applyThemePreset, resetThemeTokens } = daemon;

  const cssOutput = useMemo(() => generateTokensCss(themeTokens), [themeTokens]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(cssOutput);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const update = <K extends keyof ThemeTokens>(key: K, value: ThemeTokens[K]) => {
    setThemeTokens((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <div className="w-full max-w-[1280px] mx-auto flex flex-col gap-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#232B3B] pb-5">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Theme Token Studio &amp; Performance Budget
          </h1>
          <p className="text-sm text-slate-400 mt-1.5 max-w-2xl">
            Choose from {THEME_PRESETS.length} curated themes (also accessible directly inside the
            Car Thing Device Menu under Preset 4) or fine-tune CSS tokens below without editing
            components.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={resetThemeTokens}
            className="h-10 px-4 rounded-xl bg-[#131822] hover:bg-[#1B2231] border border-[#283246] text-xs font-medium text-slate-200 flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Defaults</span>
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="h-10 px-4 rounded-xl bg-white hover:bg-slate-200 text-slate-950 text-xs font-semibold flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied tokens.css' : 'Copy tokens.css'}</span>
          </button>
        </div>
      </div>

      {/* Category Filter Row */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            'All',
            'Movies & TV',
            'Holidays',
            'Sports',
            'Parks & Travel',
          ] as const
        ).map((cat) => {
          const active = selectedCategory === cat;
          const count =
            cat === 'All'
              ? THEME_PRESETS.length
              : THEME_PRESETS.filter((p) => p.category === cat).length;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`h-9 px-3.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-white text-slate-950'
                  : 'bg-[#131822] hover:bg-[#1B2231] text-slate-300 border border-[#232B3B]'
              }`}
            >
              {cat} ({count})
            </button>
          );
        })}
      </div>

      {/* Curated Theme Presets Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {THEME_PRESETS.filter(
          (p) => selectedCategory === 'All' || p.category === selectedCategory
        ).map((preset) => {
          const isSelected = (themeTokens.themeId ?? 'mediathang-signature') === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyThemePreset(preset)}
              className={`p-4 rounded-2xl bg-[#131822] hover:bg-[#181F2D] border text-left transition-colors cursor-pointer flex flex-col justify-between gap-3 ${
                isSelected ? 'border-white/70' : 'border-[#232B3B]'
              }`}
            >
              <div>
                <div
                  className="h-10 w-full rounded-xl mb-3 border border-white/10 flex items-end justify-end p-1.5 gap-1 relative overflow-hidden"
                  style={{
                    background: `linear-gradient(135deg, ${
                      preset.tokens.backdropPrimary ?? preset.tokens.bg
                    } 0%, ${preset.tokens.backdropSecondary ?? preset.tokens.bg} 65%, ${
                      preset.tokens.bg
                    } 100%)`,
                  }}
                >
                  {preset.tokens.specialEffect === 'slime' && (
                    <span
                      className="absolute top-0 inset-x-0 h-2.5 rounded-b-md"
                      style={{ backgroundColor: '#65F527' }}
                    />
                  )}
                  <span
                    className="w-2.5 h-2.5 rounded-full relative z-10"
                    style={{ backgroundColor: preset.tokens.accentYtm }}
                  />
                  <span
                    className="w-2.5 h-2.5 rounded-full relative z-10"
                    style={{ backgroundColor: preset.tokens.accentSpotify }}
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-semibold text-white truncate">
                    {preset.name}
                  </span>
                  {isSelected && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                </div>
                <div className="text-[11px] font-mono-tabular text-slate-400 mt-0.5 truncate">
                  {preset.inspiration}
                </div>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed line-clamp-2">
                  {preset.description}
                </p>
              </div>
              <div className="text-[11px] font-mono-tabular text-slate-500">
                R {preset.tokens.radiusPx}px · Scrim {Math.round(preset.tokens.scrimOpacity * 100)}%
              </div>
            </button>
          );
        })}
      </div>

      {/* Controls + Generated CSS Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-[#131822] border border-[#232B3B] rounded-2xl p-6 flex flex-col gap-5">
          <h2 className="font-display text-base font-semibold text-white">Live Token Controls</h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="flex flex-col gap-1.5 text-xs text-slate-300">
              <span>Base Background</span>
              <div className="flex items-center gap-2 bg-[#0B0E14] border border-[#232B3B] rounded-xl px-3 py-2">
                <input
                  type="color"
                  value={themeTokens.bg}
                  onChange={(e) => update('bg', e.target.value)}
                  className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                />
                <span className="font-mono-tabular text-slate-200">{themeTokens.bg}</span>
              </div>
            </label>

            <label className="flex flex-col gap-1.5 text-xs text-slate-300">
              <span>Primary Highlight Accent</span>
              <div className="flex items-center gap-2 bg-[#0B0E14] border border-[#232B3B] rounded-xl px-3 py-2">
                <input
                  type="color"
                  value={themeTokens.accentYtm}
                  onChange={(e) => update('accentYtm', e.target.value)}
                  className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                />
                <span className="font-mono-tabular text-slate-200">{themeTokens.accentYtm}</span>
              </div>
            </label>

            <label className="flex flex-col gap-1.5 text-xs text-slate-300">
              <span>Secondary Theme Accent</span>
              <div className="flex items-center gap-2 bg-[#0B0E14] border border-[#232B3B] rounded-xl px-3 py-2">
                <input
                  type="color"
                  value={themeTokens.accentSpotify}
                  onChange={(e) => update('accentSpotify', e.target.value)}
                  className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                />
                <span className="font-mono-tabular text-slate-200">{themeTokens.accentSpotify}</span>
              </div>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2 border-t border-[#232B3B]">
            <label className="flex flex-col gap-2 text-xs text-slate-300">
              <div className="flex justify-between">
                <span>Screen Corner Radius</span>
                <span className="font-mono-tabular text-slate-400">{themeTokens.radiusPx}px</span>
              </div>
              <input
                type="range"
                min={6}
                max={24}
                value={themeTokens.radiusPx}
                onChange={(e) => update('radiusPx', Number(e.target.value))}
                className="accent-white cursor-pointer"
              />
            </label>

            <label className="flex flex-col gap-2 text-xs text-slate-300">
              <div className="flex justify-between">
                <span>Album Artwork Radius</span>
                <span className="font-mono-tabular text-slate-400">{themeTokens.artRadiusPx}px</span>
              </div>
              <input
                type="range"
                min={4}
                max={22}
                value={themeTokens.artRadiusPx}
                onChange={(e) => update('artRadiusPx', Number(e.target.value))}
                className="accent-white cursor-pointer"
              />
            </label>

            <label className="flex flex-col gap-2 text-xs text-slate-300">
              <div className="flex justify-between">
                <span>Contrast Scrim Density</span>
                <span className="font-mono-tabular text-slate-400">
                  {Math.round(themeTokens.scrimOpacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.35}
                max={0.85}
                step={0.02}
                value={themeTokens.scrimOpacity}
                onChange={(e) => update('scrimOpacity', Number(e.target.value))}
                className="accent-white cursor-pointer"
              />
            </label>

            <label className="flex flex-col gap-2 text-xs text-slate-300">
              <div className="flex justify-between">
                <span>Crossfade Duration (Cap 250ms)</span>
                <span className="font-mono-tabular text-slate-400">
                  {themeTokens.transitionMs}ms
                </span>
              </div>
              <input
                type="range"
                min={100}
                max={250}
                step={10}
                value={themeTokens.transitionMs}
                onChange={(e) => update('transitionMs', Number(e.target.value))}
                className="accent-white cursor-pointer"
              />
            </label>

            <label className="flex flex-col gap-2 text-xs text-slate-300 sm:col-span-2">
              <div className="flex justify-between">
                <span>Track Title Glance Scale</span>
                <span className="font-mono-tabular text-slate-400">
                  {themeTokens.titleScale.toFixed(2)}x
                </span>
              </div>
              <input
                type="range"
                min={0.9}
                max={1.16}
                step={0.02}
                value={themeTokens.titleScale}
                onChange={(e) => update('titleScale', Number(e.target.value))}
                className="accent-white cursor-pointer"
              />
            </label>
          </div>
        </div>

        <div className="lg:col-span-5 bg-[#131822] border border-[#232B3B] rounded-2xl p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-white">
              Exportable CSS Variables
            </h2>
            <span className="text-xs font-mono-tabular text-slate-400">packages/ui</span>
          </div>
          <pre className="flex-1 overflow-auto rounded-xl bg-[#0B0E14] border border-[#1E2534] p-4 text-xs font-mono-tabular text-slate-300 leading-relaxed">
            {cssOutput}
          </pre>
        </div>
      </div>

      {/* Hardware Performance Budget Table */}
      <section className="bg-[#131822] border border-[#232B3B] rounded-2xl p-6">
        <div className="mb-4">
          <h2 className="font-display text-base font-semibold text-white">
            Car Thing (aarch64 Superbird) Performance Budget
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Hard constraints enforced across the redesigned UI so embedded Chromium stays responsive
            on limited ARM RAM and GPU fill-rate.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#232B3B] text-xs text-slate-400">
                <th className="py-2.5 pr-4 font-medium">Constraint</th>
                <th className="py-2.5 pr-4 font-medium">Target Budget</th>
                <th className="py-2.5 font-medium">Engineering Rationale</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E2534] text-xs">
              {PERFORMANCE_BUDGET.map((row) => (
                <tr key={row.metric}>
                  <td className="py-3 pr-4 font-medium text-white whitespace-nowrap">
                    {row.metric}
                  </td>
                  <td className="py-3 pr-4 font-mono-tabular text-emerald-400 whitespace-nowrap">
                    {row.target}
                  </td>
                  <td className="py-3 text-slate-300 leading-relaxed">{row.why}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
