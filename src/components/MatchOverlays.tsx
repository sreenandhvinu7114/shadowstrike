import React from 'react';
import { X } from 'lucide-react';
import { HudState, MatchConfig } from '../game/types';
import { WEAPONS } from '../game/weapons';

interface MatchOverlaysProps {
  hud: HudState;
  config: MatchConfig;
  showScoreboard: boolean;
  isPaused: boolean;
  isMobile: boolean;
  onCloseScoreboard?: () => void;
  onRetry: () => void;
  onReturnMenu: () => void;
  onNextMission?: () => void;
}

export const formatMatchTime = (sec: number): string => {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
};

export const MatchOverlays: React.FC<MatchOverlaysProps> = ({
  hud,
  config,
  showScoreboard,
  isPaused,
  isMobile,
  onCloseScoreboard,
  onRetry,
  onReturnMenu,
  onNextMission,
}) => {
  const spec = WEAPONS[hud.weaponId];
  const isScopedSniper = Boolean(spec.hasScopeOverlay && hud.isAds);

  return (
    <>
      {/* Damage Vignette */}
      {hud.damageFlash > 0.02 && (
        <div
          className="pointer-events-none fixed inset-0 z-10 transition-opacity duration-75"
          style={{
            opacity: Math.min(0.75, hud.damageFlash * 0.75),
            background:
              'radial-gradient(circle at center, transparent 48%, rgba(220, 38, 38, 0.55) 100%)',
          }}
        />
      )}

      {/* Sniper Scope Optic Overlay */}
      {isScopedSniper && (
        <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center">
          <div
            className="h-full w-full"
            style={{
              background:
                'radial-gradient(circle at center, transparent 27%, rgba(5, 7, 11, 0.98) 28.5%)',
            }}
          />
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="h-[1px] w-[54vh] bg-slate-900/90" />
            <div className="absolute h-[54vh] w-[1px] bg-slate-900/90" />
            <div className="absolute h-2 w-2 rounded-full bg-red-500" />
          </div>
        </div>
      )}

      {/* Dynamic Crosshair */}
      {!isScopedSniper && hud.matchResult === 'playing' && !isPaused && (
        <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center">
          <div className="relative h-16 w-16">
            <div className="absolute top-1/2 left-1/2 h-1 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/90" />
            <div
              className="absolute left-1/2 w-[2px] h-2.5 -translate-x-1/2 bg-white/90"
              style={{ top: `calc(50% - ${hud.crosshairSpread + 10}px)` }}
            />
            <div
              className="absolute left-1/2 w-[2px] h-2.5 -translate-x-1/2 bg-white/90"
              style={{ top: `calc(50% + ${hud.crosshairSpread}px)` }}
            />
            <div
              className="absolute top-1/2 h-[2px] w-2.5 -translate-y-1/2 bg-white/90"
              style={{ left: `calc(50% - ${hud.crosshairSpread + 10}px)` }}
            />
            <div
              className="absolute top-1/2 h-[2px] w-2.5 -translate-y-1/2 bg-white/90"
              style={{ left: `calc(50% + ${hud.crosshairSpread}px)` }}
            />

            {hud.hitMarker !== 'none' && (
              <div
                className={`absolute inset-0 flex items-center justify-center ${
                  hud.hitMarker === 'kill' || hud.hitMarker === 'headshot'
                    ? 'text-red-500'
                    : 'text-white'
                }`}
              >
                <div className="h-5 w-[2px] rotate-45 bg-current" />
                <div className="absolute h-5 w-[2px] -rotate-45 bg-current" />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Scoreboard Overlay */}
      {showScoreboard && hud.matchResult === 'playing' && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-black/65 p-4">
          <div className="w-full max-w-xl max-h-[85vh] overflow-y-auto rounded-lg border border-white/15 bg-[#0c1018] p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2">
              <h3 className="font-display text-base sm:text-lg font-bold text-white">
                Tactical Scoreboard
              </h3>
              <div className="flex items-center gap-3">
                <span className="text-xs text-slate-400 capitalize">
                  {config.biome.replace('_', ' ')}
                </span>
                {isMobile && onCloseScoreboard && (
                  <button
                    onClick={onCloseScoreboard}
                    className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md border border-white/15 text-slate-300 hover:text-white cursor-pointer"
                    aria-label="Close scoreboard"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-slate-400">
                  <th className="py-2 font-medium">Operator</th>
                  <th className="py-2 font-medium">Team</th>
                  <th className="py-2 text-right font-medium">Kills</th>
                  <th className="py-2 text-right font-medium">Deaths</th>
                  <th className="py-2 text-right font-medium">Score</th>
                </tr>
              </thead>
              <tbody>
                {hud.scoreboard.map((row) => (
                  <tr
                    key={row.id}
                    className={`border-b border-white/5 ${
                      row.isPlayer ? 'bg-amber-500/10 text-amber-300 font-semibold' : 'text-slate-200'
                    }`}
                  >
                    <td className="py-2">{row.name}</td>
                    <td className="py-2 capitalize text-slate-400">{row.team}</td>
                    <td className="py-2 text-right font-mono-num">{row.kills}</td>
                    <td className="py-2 text-right font-mono-num">{row.deaths}</td>
                    <td className="py-2 text-right font-mono-num">{row.score}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Victory / Defeat Debrief Modal */}
      {hud.matchResult !== 'playing' && hud.matchSummary && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl border border-white/15 bg-[#0d111a] p-5 sm:p-6">
            <div className="text-xs font-semibold tracking-wider text-amber-400">
              {hud.matchResult === 'victory' ? 'Mission Accomplished' : 'Operation Failed'}
            </div>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-white">
              {hud.matchResult === 'victory' ? 'Victory' : 'Defeat'}
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-300">{hud.matchSummary.reason}</p>

            <div className="mt-4 grid grid-cols-3 gap-3 border-y border-white/10 py-3.5 text-center">
              <div>
                <div className="text-xs text-slate-400">Eliminations</div>
                <div className="mt-1 font-display text-xl sm:text-2xl font-bold font-mono-num text-white">
                  {hud.kills}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Headshots</div>
                <div className="mt-1 font-display text-xl sm:text-2xl font-bold font-mono-num text-amber-400">
                  {hud.headshots}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Accuracy</div>
                <div className="mt-1 font-display text-xl sm:text-2xl font-bold font-mono-num text-white">
                  {hud.matchSummary.accuracy}%
                </div>
              </div>
            </div>

            <div className="mt-3.5 flex items-center justify-between text-xs text-slate-300 font-mono-num">
              <span>XP Earned: +{hud.matchSummary.xpEarned}</span>
              <span>Credits: +{hud.matchSummary.creditsEarned}</span>
              <span>Time: {formatMatchTime(hud.matchSummary.durationSec)}</span>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
              <button
                onClick={onReturnMenu}
                className="min-h-[44px] rounded-lg border border-white/15 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-white/5 transition-colors cursor-pointer"
              >
                Return to HQ
              </button>
              <button
                onClick={onRetry}
                className="min-h-[44px] rounded-lg border border-white/15 bg-slate-800 px-4 py-2 text-xs font-medium text-white hover:bg-slate-700 transition-colors cursor-pointer"
              >
                Replay
              </button>
              {hud.matchResult === 'victory' && onNextMission && (
                <button
                  onClick={onNextMission}
                  className="min-h-[44px] rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
                >
                  Next Mission
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
