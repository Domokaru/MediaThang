import React, { useState } from 'react';
import { ChevronLeft, Plus, X } from 'lucide-react';
import type { useMockNocturneDaemon } from '../hooks/useMockNocturneDaemon';
import { RSS_PRESET_OPTIONS, SPORTS_LEAGUE_OPTIONS } from '../hooks/useInfoFeeds';
import type { AccessiblePalette } from '../types/provider';

interface InfoSettingsSubpagesProps {
  subpage: 'stocks_cfg' | 'flights_cfg' | 'rss_cfg' | 'sports_cfg';
  daemon: ReturnType<typeof useMockNocturneDaemon>;
  palette: AccessiblePalette;
  activeAccent: string;
  onBack: () => void;
  onJumpWeather: () => void;
}

export function InfoSettingsSubpages({
  subpage,
  daemon,
  palette,
  activeAccent,
  onBack,
  onJumpWeather,
}: InfoSettingsSubpagesProps) {
  const { stocks, flights, rss, sports } = daemon.infoFeeds;
  const [tickerDraft, setTickerDraft] = useState('');
  const [callsignDraft, setCallsignDraft] = useState(flights.config.trackedCallsign);
  const [customUrlDraft, setCustomUrlDraft] = useState(rss.config.customFeedUrl);
  const [favTeamDraft, setFavTeamDraft] = useState(sports.config.favoriteTeam);

  if (subpage === 'stocks_cfg') {
    return (
      <div className="w-full h-full flex flex-col gap-2.5 overflow-y-auto pr-1 max-w-xl mx-auto">
        <div className="flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[38px] px-3 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            style={{ backgroundColor: palette.surfaceOverlay, color: palette.foreground }}
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Menu</span>
          </button>
          <div className="text-xs font-display font-semibold">
            Stock Ticker Settings
          </div>
          <button
            type="button"
            onClick={() => daemon.setActiveView('stocks')}
            className="min-h-[38px] px-3 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: activeAccent, color: '#FFFFFF' }}
          >
            Open Stocks
          </button>
        </div>

        {/* Watchlist Symbols */}
        <div
          className="rounded-xl p-3 flex flex-col gap-2"
          style={{
            backgroundColor: palette.surfaceOverlay,
            border: `1px solid ${palette.borderColor}`,
          }}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-display font-semibold">Watchlist Tickers (max 6)</span>
            <span className="text-[11px] font-mono-tabular" style={{ color: palette.mutedForeground }}>
              {stocks.configured ? 'Alpha Vantage Live Key Active' : 'Preview (Set Secret on Server)'}
            </span>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (stocks.addSymbol(tickerDraft)) setTickerDraft('');
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={tickerDraft}
              onChange={(e) => setTickerDraft(e.target.value.toUpperCase())}
              placeholder="Add symbol (e.g. TSLA, AMZN, QQQ)"
              className="flex-1 min-h-[38px] px-3 rounded-lg text-xs font-mono-tabular uppercase focus:outline-none"
              style={{
                backgroundColor: 'rgba(0,0,0,0.25)',
                color: palette.foreground,
                border: `1px solid ${palette.borderColor}`,
              }}
            />
            <button
              type="submit"
              className="min-h-[38px] px-3.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer"
              style={{ backgroundColor: activeAccent, color: '#FFFFFF' }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </form>

          <div className="flex flex-wrap gap-1.5">
            {stocks.config.symbols.map((sym) => (
              <span
                key={sym}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono-tabular font-semibold bg-black/25"
              >
                <span>{sym}</span>
                <button
                  type="button"
                  onClick={() => stocks.removeSymbol(sym)}
                  aria-label={`Remove ${sym}`}
                  className="opacity-75 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        </div>

        {/* Refresh Cadence & Market Hours */}
        <div
          className="rounded-xl p-3 flex flex-col gap-2.5"
          style={{
            backgroundColor: palette.surfaceOverlay,
            border: `1px solid ${palette.borderColor}`,
          }}
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <div className="text-xs font-display font-semibold">Refresh Cadence</div>
              <div className="text-[11px]" style={{ color: palette.mutedForeground }}>
                Preserves Alpha Vantage&apos;s free 25 req/day limit
              </div>
            </div>
            <div className="flex items-center gap-1">
              {([15, 30, 60] as const).map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() =>
                    stocks.updateConfig({ refreshMinutes: mins }, `Stocks refresh -> ${mins}m`)
                  }
                  className="min-h-[34px] px-2.5 rounded-lg text-xs font-mono-tabular font-semibold cursor-pointer"
                  style={{
                    backgroundColor:
                      stocks.config.refreshMinutes === mins ? activeAccent : 'rgba(0,0,0,0.22)',
                    color:
                      stocks.config.refreshMinutes === mins ? '#FFFFFF' : palette.foreground,
                  }}
                >
                  {mins}m
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-display font-semibold">Market Hours Only</div>
              <div className="text-[11px]" style={{ color: palette.mutedForeground }}>
                Only poll 9:30 AM – 4:00 PM ET on weekdays
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={stocks.config.marketHoursOnly}
              onClick={() =>
                stocks.updateConfig({ marketHoursOnly: !stocks.config.marketHoursOnly })
              }
              className="min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: stocks.config.marketHoursOnly ? activeAccent : 'rgba(0,0,0,0.25)',
                color: stocks.config.marketHoursOnly ? '#FFFFFF' : palette.foreground,
              }}
            >
              {stocks.config.marketHoursOnly ? 'On' : 'Off'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (subpage === 'flights_cfg') {
    return (
      <div className="w-full h-full flex flex-col gap-2.5 overflow-y-auto pr-1 max-w-xl mx-auto">
        <div className="flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[38px] px-3 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            style={{ backgroundColor: palette.surfaceOverlay, color: palette.foreground }}
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Menu</span>
          </button>
          <div className="text-xs font-display font-semibold">Flight Tracker Settings</div>
          <button
            type="button"
            onClick={() => daemon.setActiveView('flights')}
            className="min-h-[38px] px-3 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: activeAccent, color: '#FFFFFF' }}
          >
            Open Flights
          </button>
        </div>

        {/* Default View & Callsign */}
        <div
          className="rounded-xl p-3 flex flex-col gap-2.5"
          style={{
            backgroundColor: palette.surfaceOverlay,
            border: `1px solid ${palette.borderColor}`,
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-display font-semibold">Default Flight View</span>
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'nearby', label: 'Overhead Radar' },
                  { id: 'track', label: 'Track Callsign' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => flights.updateConfig({ defaultTab: tab.id })}
                  className="min-h-[34px] px-2.5 rounded-lg text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor:
                      flights.config.defaultTab === tab.id ? activeAccent : 'rgba(0,0,0,0.22)',
                    color: flights.config.defaultTab === tab.id ? '#FFFFFF' : palette.foreground,
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const clean = callsignDraft.trim().toUpperCase();
              if (!clean) return;
              flights.updateConfig({ trackedCallsign: clean }, `Tracked flight -> ${clean}`);
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={callsignDraft}
              onChange={(e) => setCallsignDraft(e.target.value.toUpperCase())}
              placeholder="Flight callsign (e.g. DAL402, UAL128)"
              className="flex-1 min-h-[38px] px-3 rounded-lg text-xs font-mono-tabular uppercase focus:outline-none"
              style={{
                backgroundColor: 'rgba(0,0,0,0.25)',
                color: palette.foreground,
                border: `1px solid ${palette.borderColor}`,
              }}
            />
            <button
              type="submit"
              className="min-h-[38px] px-3.5 rounded-lg text-xs font-semibold cursor-pointer"
              style={{ backgroundColor: activeAccent, color: '#FFFFFF' }}
            >
              Save
            </button>
          </form>
        </div>

        {/* Radar Radius & Location Sync */}
        <div
          className="rounded-xl p-3 flex flex-col gap-2"
          style={{
            backgroundColor: palette.surfaceOverlay,
            border: `1px solid ${palette.borderColor}`,
          }}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-display font-semibold">Overhead Radar Radius</span>
            <span className="font-mono-tabular">{flights.config.radiusNm} nm</span>
          </div>
          <input
            type="range"
            min={10}
            max={75}
            step={5}
            aria-label="Flight radar radius in nautical miles"
            value={flights.config.radiusNm}
            onChange={(e) => flights.updateConfig({ radiusNm: Number(e.target.value) })}
            className="w-full accent-white cursor-pointer"
          />
          <div className="flex items-center justify-between text-[11px]" style={{ color: palette.mutedForeground }}>
            <span>Center: {daemon.weather.location.name} (Synced with Weather GPS)</span>
            <button type="button" onClick={onJumpWeather} className="underline cursor-pointer">
              Change City
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (subpage === 'sports_cfg') {
    return (
      <div className="w-full h-full flex flex-col gap-2.5 overflow-y-auto pr-1 max-w-xl mx-auto">
        <div className="flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[38px] px-3 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            style={{ backgroundColor: palette.surfaceOverlay, color: palette.foreground }}
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Menu</span>
          </button>
          <div className="text-xs font-display font-semibold">Sports Scores Settings</div>
          <button
            type="button"
            onClick={() => daemon.setActiveView('sports')}
            className="min-h-[38px] px-3 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: activeAccent, color: '#FFFFFF' }}
          >
            Open Sports
          </button>
        </div>

        <div
          className="rounded-xl p-3 flex flex-col gap-2"
          style={{
            backgroundColor: palette.surfaceOverlay,
            border: `1px solid ${palette.borderColor}`,
          }}
        >
          <div className="text-xs font-display font-semibold">Default League</div>
          <div className="flex flex-wrap gap-1.5">
            {SPORTS_LEAGUE_OPTIONS.map((lg) => {
              const active = sports.config.league === lg.id;
              return (
                <button
                  key={lg.id}
                  type="button"
                  onClick={() =>
                    sports.updateConfig({ league: lg.id }, `Sports league -> ${lg.label}`)
                  }
                  className="min-h-[34px] px-3 rounded-lg text-xs font-mono-tabular font-semibold cursor-pointer"
                  style={{
                    backgroundColor: active ? activeAccent : 'rgba(0,0,0,0.22)',
                    color: active ? '#FFFFFF' : palette.foreground,
                  }}
                >
                  {lg.label}
                </button>
              );
            })}
          </div>
        </div>

        <div
          className="rounded-xl p-3 flex flex-col gap-2.5"
          style={{
            backgroundColor: palette.surfaceOverlay,
            border: `1px solid ${palette.borderColor}`,
          }}
        >
          <div>
            <div className="text-xs font-display font-semibold">Pin Favorite Team (Optional)</div>
            <div className="text-[11px]" style={{ color: palette.mutedForeground }}>
              Pins matching team to top of scoreboard (e.g. CLB, CLE, SEA, LAL)
            </div>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const clean = favTeamDraft.trim().toUpperCase().slice(0, 16);
              sports.updateConfig(
                { favoriteTeam: clean },
                clean ? `Favorite team -> ${clean}` : 'Favorite team cleared'
              );
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={favTeamDraft}
              onChange={(e) => setFavTeamDraft(e.target.value.toUpperCase())}
              placeholder="Team abbr or name (e.g. CLB, SEA, Crew)"
              className="flex-1 min-h-[38px] px-3 rounded-lg text-xs font-mono-tabular uppercase focus:outline-none"
              style={{
                backgroundColor: 'rgba(0,0,0,0.25)',
                color: palette.foreground,
                border: `1px solid ${palette.borderColor}`,
              }}
            />
            <button
              type="submit"
              className="min-h-[38px] px-3.5 rounded-lg text-xs font-semibold cursor-pointer"
              style={{ backgroundColor: activeAccent, color: '#FFFFFF' }}
            >
              Save
            </button>
          </form>

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-xs font-display font-semibold">Live Refresh Cadence</span>
            <div className="flex items-center gap-1">
              {([45, 60, 120] as const).map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => sports.updateConfig({ refreshSec: sec })}
                  className="min-h-[34px] px-2.5 rounded-lg text-xs font-mono-tabular font-semibold cursor-pointer"
                  style={{
                    backgroundColor:
                      sports.config.refreshSec === sec ? activeAccent : 'rgba(0,0,0,0.22)',
                    color: sports.config.refreshSec === sec ? '#FFFFFF' : palette.foreground,
                  }}
                >
                  {sec}s
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* RSS & HYPERLOCAL NEWS FEED SUB-SETTINGS */
  return (
    <div className="w-full h-full flex flex-col gap-2.5 overflow-y-auto pr-1 max-w-xl mx-auto">
      <div className="flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[38px] px-3 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          style={{ backgroundColor: palette.surfaceOverlay, color: palette.foreground }}
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Menu</span>
        </button>
        <div className="text-xs font-display font-semibold">News &amp; Hyperlocal Feed Settings</div>
        <button
          type="button"
          onClick={() => daemon.setActiveView('rss')}
          className="min-h-[38px] px-3 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
          style={{ backgroundColor: activeAccent, color: '#FFFFFF' }}
        >
          Open News
        </button>
      </div>

      {/* Hyperlocal Google News Geo Toggle */}
      <div
        className="rounded-xl p-3 flex items-center justify-between gap-2"
        style={{
          backgroundColor: palette.surfaceOverlay,
          border: `1px solid ${palette.borderColor}`,
        }}
      >
        <div className="min-w-0">
          <div className="text-xs font-display font-semibold">
            Hyperlocal City News ({daemon.weather.location.name})
          </div>
          <div className="text-[11px] flex items-center gap-2" style={{ color: palette.mutedForeground }}>
            <span>Google News Geo RSS synced to Weather city</span>
            <button type="button" onClick={onJumpWeather} className="underline cursor-pointer">
              Change City
            </button>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={rss.config.localMode}
          onClick={rss.toggleLocalMode}
          className="min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer shrink-0"
          style={{
            backgroundColor: rss.config.localMode ? activeAccent : 'rgba(0,0,0,0.25)',
            color: rss.config.localMode ? '#FFFFFF' : palette.foreground,
          }}
        >
          {rss.config.localMode ? 'Local On' : 'Off'}
        </button>
      </div>

      {/* Curated Feeds */}
      <div
        className="rounded-xl p-3 flex flex-col gap-2"
        style={{
          backgroundColor: palette.surfaceOverlay,
          border: `1px solid ${palette.borderColor}`,
        }}
      >
        <div className="text-xs font-display font-semibold">Select Built-In RSS Feed</div>
        <div className="flex flex-wrap gap-1.5">
          {RSS_PRESET_OPTIONS.map((opt) => {
            const active = !rss.config.localMode && rss.config.presetId === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  rss.updateConfig(
                    { presetId: opt.id, localMode: false },
                    `RSS feed -> ${opt.label}`
                  )
                }
                className="min-h-[34px] px-2.5 rounded-lg text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: active ? activeAccent : 'rgba(0,0,0,0.22)',
                  color: active ? '#FFFFFF' : palette.foreground,
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const clean = customUrlDraft.trim();
            if (!clean.startsWith('https://')) {
              return;
            }
            rss.updateConfig(
              { presetId: 'custom', customFeedUrl: clean },
              'Custom HTTPS RSS feed saved'
            );
          }}
          className="flex items-center gap-2 mt-1"
        >
          <input
            type="url"
            value={customUrlDraft}
            onChange={(e) => setCustomUrlDraft(e.target.value)}
            placeholder="Or custom HTTPS RSS URL (https://...)"
            className="flex-1 min-h-[38px] px-3 rounded-lg text-xs focus:outline-none"
            style={{
              backgroundColor: 'rgba(0,0,0,0.25)',
              color: palette.foreground,
              border: `1px solid ${palette.borderColor}`,
            }}
          />
          <button
            type="submit"
            className="min-h-[38px] px-3.5 rounded-lg text-xs font-semibold cursor-pointer"
            style={{ backgroundColor: activeAccent, color: '#FFFFFF' }}
          >
            Use URL
          </button>
        </form>
      </div>

      {/* Auto-Advance & Read Aloud */}
      <div
        className="rounded-xl p-3 flex flex-col gap-2.5"
        style={{
          backgroundColor: palette.surfaceOverlay,
          border: `1px solid ${palette.borderColor}`,
        }}
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-xs font-display font-semibold">Headline Auto-Advance</span>
          <div className="flex items-center gap-1">
            {([0, 6, 10, 15] as const).map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => rss.updateConfig({ autoAdvanceSec: sec })}
                className="min-h-[34px] px-2.5 rounded-lg text-xs font-mono-tabular font-semibold cursor-pointer"
                style={{
                  backgroundColor:
                    rss.config.autoAdvanceSec === sec ? activeAccent : 'rgba(0,0,0,0.22)',
                  color: rss.config.autoAdvanceSec === sec ? '#FFFFFF' : palette.foreground,
                }}
              >
                {sec === 0 ? 'Manual' : `${sec}s`}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-display font-semibold">Read Aloud Button (Phone TTS)</div>
            <div className="text-[11px]" style={{ color: palette.mutedForeground }}>
              Speaks active headline over car Bluetooth audio
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={rss.config.readAloudEnabled}
            onClick={() =>
              rss.updateConfig({ readAloudEnabled: !rss.config.readAloudEnabled })
            }
            className="min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: rss.config.readAloudEnabled ? activeAccent : 'rgba(0,0,0,0.25)',
              color: rss.config.readAloudEnabled ? '#FFFFFF' : palette.foreground,
            }}
          >
            {rss.config.readAloudEnabled ? 'On' : 'Off'}
          </button>
        </div>
      </div>
    </div>
  );
}
