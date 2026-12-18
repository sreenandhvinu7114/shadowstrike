import React from 'react';
import { Crosshair, Flame, Shield, Heart, Flashlight, Gamepad2, Car, Flag } from 'lucide-react';
import { HudState, MatchConfig } from '../game/types';
import { TacticalRadarCanvas } from './TacticalRadarCanvas';
import { MatchOverlays, formatMatchTime } from './MatchOverlays';

interface DesktopHudProps {
  hud: HudState;
  config: MatchConfig;
  showScoreboard: boolean;
  isPaused: boolean;
  onPause: () => void;
  onLockPointer: () => void;
  onToggleCamera: () => void;
  onVehicleAction: () => void;
  onRetry: () => void;
  onReturnMenu: () => void;
  onNextMission?: () => void;
}

export const DesktopHud: React.FC<DesktopHudProps> = ({
  hud,
  config,
  showScoreboard,
  isPaused,
  onPause,
  onLockPointer,
  onToggleCamera,
  onVehicleAction,
  onRetry,
  onReturnMenu,
  onNextMission,
}) => {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none">
      <MatchOverlays
        hud={hud}
        config={config}
        showScoreboard={showScoreboard}
        isPaused={isPaused}
        isMobile={false}
        onRetry={onRetry}
        onReturnMenu={onReturnMenu}
        onNextMission={onNextMission}
      />

      {/* Top-Left: Live Tactical Mini-Map */}
      <div className="fixed top-4 left-4 z-20 flex items-start gap-3">
        <TacticalRadarCanvas playerPos={hud.playerPos} radarBlips={hud.radarBlips} size={136} />
        <div className="flex flex-col gap-1 pt-1 text-xs text-slate-300">
          <div className="font-mono-num text-[11px] text-slate-400">{hud.fps} FPS</div>
          {hud.gamepadConnected && (
            <div className="flex items-center gap-1.5 text-[11px] text-amber-400">
              <Gamepad2 className="h-3.5 w-3.5" />
              <span>Controller</span>
            </div>
          )}
        </div>
      </div>

      {/* Top-Center: Objective & Mode Score */}
      <div className="fixed top-4 left-1/2 z-20 -translate-x-1/2 flex flex-col items-center gap-2">
        {config.mode === 'tdm' || config.mode === 'conquest' ? (
          <div className="flex flex-col items-center gap-1.5 rounded-lg border border-white/10 bg-[#0b0f17]/90 px-5 py-2">
            <div className="flex items-center gap-6">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-sky-400">ALPHA</span>
                <span className="font-display text-2xl font-bold font-mono-num text-white">
                  {hud.alphaScore}
                </span>
              </div>
              <div className="font-mono-num text-sm font-semibold text-amber-400">
                {formatMatchTime(hud.timeRemaining)}
              </div>
              <div className="flex items-center gap-2">
                <span className="font-display text-2xl font-bold font-mono-num text-white">
                  {hud.shadowScore}
                </span>
                <span className="text-xs font-semibold text-red-400">SHADOW</span>
              </div>
            </div>
            {config.mode === 'conquest' && hud.conquestZones.length > 0 && (
              <div className="flex items-center gap-2">
                {hud.conquestZones.map((z) => (
                  <div
                    key={z.id}
                    className={`flex h-6 w-7 items-center justify-center rounded text-xs font-bold border ${
                      z.owner === 'alpha'
                        ? 'border-sky-400 bg-sky-500/30 text-sky-200'
                        : z.owner === 'shadow'
                          ? 'border-red-400 bg-red-500/30 text-red-200'
                          : 'border-white/20 bg-slate-800/80 text-slate-300'
                    }`}
                  >
                    {z.label}
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : config.mode === 'ctf' && hud.ctfState ? (
          <div className="flex flex-col items-center gap-1 rounded-lg border border-white/10 bg-[#0b0f17]/90 px-5 py-2">
            <div className="flex items-center gap-6">
              <div className="flex items-center gap-2 text-sky-400">
                <Flag className="h-4 w-4" />
                <span className="font-display text-2xl font-bold font-mono-num text-white">
                  {hud.ctfState.alphaCaps}
                </span>
              </div>
              <div className="font-mono-num text-sm font-semibold text-amber-400">
                {formatMatchTime(hud.timeRemaining)}
              </div>
              <div className="flex items-center gap-2 text-red-400">
                <span className="font-display text-2xl font-bold font-mono-num text-white">
                  {hud.ctfState.shadowCaps}
                </span>
                <Flag className="h-4 w-4" />
              </div>
            </div>
            <div className="text-[11px] font-medium text-amber-300">
              {hud.ctfState.playerCarryingFlag
                ? 'Carrying Shadow Flag — Return to South Base!'
                : hud.objectiveText}
            </div>
          </div>
        ) : config.mode === 'racing' && hud.raceState ? (
          <div className="flex items-center gap-6 rounded-lg border border-white/10 bg-[#0b0f17]/90 px-5 py-2 font-mono-num">
            <div>
              <div className="text-[10px] text-slate-400">POSITION</div>
              <div className="font-display text-2xl font-bold text-amber-400">
                #{hud.raceState.position} <span className="text-sm text-slate-400">/ {hud.raceState.totalRacers}</span>
              </div>
            </div>
            <div className="h-7 w-px bg-white/10" />
            <div>
              <div className="text-[10px] text-slate-400">LAP</div>
              <div className="font-display text-xl font-bold text-white">
                {hud.raceState.lap} / {hud.raceState.totalLaps}
              </div>
            </div>
            <div className="h-7 w-px bg-white/10" />
            <div>
              <div className="text-[10px] text-slate-400">GATE</div>
              <div className="font-display text-xl font-bold text-emerald-400">
                {hud.raceState.checkpoint} / {hud.raceState.totalCheckpoints}
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-white/10 bg-[#0b0f17]/90 px-4 py-2 text-center">
            <div className="text-xs font-medium text-amber-400">{hud.objectiveText}</div>
            <div className="mt-1 flex items-center justify-center gap-4 text-xs text-slate-300 font-mono-num">
              <span>Score {hud.score}</span>
              <span aria-hidden="true">·</span>
              <span>Kills {hud.kills}</span>
              {hud.timeRemaining >= 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-300">{formatMatchTime(hud.timeRemaining)}</span>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Top-Right: Ephemeral Kill Feed */}
      <div className="fixed top-4 right-4 z-20 flex flex-col items-end gap-1.5">
        {hud.killFeed.map((entry) => (
          <div
            key={entry.id}
            className="flex items-center gap-2 rounded bg-[#0b0f17]/85 border border-white/10 px-3 py-1 text-xs"
          >
            <span className={entry.isPlayerKill ? 'font-semibold text-amber-400' : 'text-slate-200'}>
              {entry.killer}
            </span>
            <span className="text-slate-500">[{entry.weapon}]</span>
            {entry.headshot && <Crosshair className="h-3 w-3 text-red-400" />}
            <span className="text-slate-300">{entry.victim}</span>
          </div>
        ))}
      </div>

      {/* Nearby Vehicle Enter Prompt */}
      {!hud.vehicle && hud.nearbyVehiclePrompt && !isPaused && hud.matchResult === 'playing' && (
        <button
          onClick={onVehicleAction}
          className="pointer-events-auto fixed bottom-28 left-1/2 z-20 -translate-x-1/2 flex items-center gap-2 rounded-lg border border-amber-500/50 bg-[#0b0f17]/92 px-4 py-2 text-xs font-semibold text-amber-300 hover:border-amber-400 cursor-pointer"
        >
          <Car className="h-4 w-4" />
          <span>Press E to Drive {hud.nearbyVehiclePrompt}</span>
        </button>
      )}

      {/* Bottom-Left: Health & Armor Vitals */}
      <div className="fixed bottom-5 left-5 z-20 flex flex-col gap-2.5 rounded-lg border border-white/10 bg-[#0b0f17]/90 px-4 py-3 min-w-[240px]">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-slate-200">
            <Heart className="h-4 w-4 text-emerald-400" />
            <span className="font-display text-2xl font-bold font-mono-num leading-none">
              {hud.health}
            </span>
          </div>
          <div className="h-2 flex-1 overflow-hidden rounded-sm bg-slate-800">
            <div
              className={`h-full transition-all duration-150 ${
                hud.health > 35 ? 'bg-emerald-500' : 'bg-red-500'
              }`}
              style={{ width: `${Math.max(0, (hud.health / hud.maxHealth) * 100)}%` }}
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-slate-200">
            <Shield className="h-4 w-4 text-sky-400" />
            <span className="font-display text-lg font-semibold font-mono-num leading-none">
              {hud.armor}
            </span>
          </div>
          <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-slate-800">
            <div
              className="h-full bg-sky-400 transition-all duration-150"
              style={{ width: `${Math.max(0, (hud.armor / hud.maxArmor) * 100)}%` }}
            />
          </div>
        </div>

        <div className="flex items-center gap-3 pt-0.5 text-[11px] text-slate-400">
          <span>
            {hud.vehicle ? 'Driving' : hud.isCrouching ? 'Crouched' : hud.isSprinting ? 'Sprinting' : 'Standing'}
          </span>
          <span aria-hidden="true">·</span>
          <button
            onClick={onToggleCamera}
            className="pointer-events-auto text-slate-300 hover:text-amber-400 transition-colors cursor-pointer"
          >
            {hud.cameraMode === 'third' ? '3rd Person' : '1st Person'} (V)
          </button>
          <span aria-hidden="true">·</span>
          <span className="flex items-center gap-1">
            <Flashlight className={`h-3 w-3 ${hud.flashlightOn ? 'text-amber-400' : 'text-slate-500'}`} />
            Light {hud.flashlightOn ? 'On' : 'Off'} (F)
          </span>
        </div>
      </div>

      {/* Bottom-Center: Pause / Scoreboard Shortcut */}
      {!isPaused && hud.matchResult === 'playing' && (
        <button
          onClick={onPause}
          className="pointer-events-auto fixed bottom-5 left-1/2 z-20 -translate-x-1/2 rounded-md border border-white/10 bg-[#0b0f17]/80 px-3 py-1.5 text-[11px] font-medium text-slate-300 hover:border-amber-400 hover:text-white cursor-pointer whitespace-nowrap"
        >
          Pause (P) · Scoreboard (Tab)
        </button>
      )}

      {/* Pointer Lock Prompt Banner */}
      {!hud.isPointerLocked && !isPaused && hud.matchResult === 'playing' && (
        <div className="pointer-events-auto fixed bottom-16 left-1/2 z-20 -translate-x-1/2">
          <button
            onClick={onLockPointer}
            className="rounded-lg border border-amber-500/40 bg-[#0b0f17]/95 px-5 py-2.5 text-xs font-medium text-slate-100 hover:border-amber-400 hover:bg-slate-900 transition-colors cursor-pointer whitespace-nowrap"
          >
            {hud.vehicle
              ? 'Click to steer & aim · WASD Drive · Shift Boost · Space Brake · E Exit Vehicle'
              : 'Click to lock mouse aim · WASD Move · Shift Sprint · Space Jump · E Drive Vehicle · Left-Click Shoot · R Reload'}
          </button>
        </div>
      )}

      {/* Bottom-Right: Vehicle Telemetry OR Weapon & Ammunition */}
      {hud.vehicle ? (
        <div className="fixed bottom-5 right-5 z-20 flex flex-col items-end gap-2 rounded-lg border border-amber-500/30 bg-[#0b0f17]/92 px-4 py-3 min-w-[245px]">
          <div className="flex w-full items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-amber-400">
              <Car className="h-4 w-4" />
              {hud.vehicle.name}
            </span>
          </div>

          <div className="flex items-baseline gap-1.5">
            <span className="font-display text-3xl font-bold font-mono-num leading-none text-white">
              {hud.vehicle.speedKmh}
            </span>
            <span className="text-xs font-semibold text-slate-400">KM/H</span>
          </div>

          <div className="w-full">
            <div className="flex justify-between text-[11px] text-slate-400 mb-1 font-mono-num">
              <span>Chassis Integrity</span>
              <span>
                {hud.vehicle.hp} / {hud.vehicle.maxHp}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-sm bg-slate-800">
              <div
                className={`h-full transition-all duration-150 ${
                  hud.vehicle.hp / hud.vehicle.maxHp > 0.38 ? 'bg-amber-400' : 'bg-red-500'
                }`}
                style={{ width: `${Math.max(0, (hud.vehicle.hp / hud.vehicle.maxHp) * 100)}%` }}
              />
            </div>
          </div>

          <div className="flex items-center gap-3 text-[11px] text-slate-400">
            {hud.vehicle.hasWeapon && (
              <>
                <span className="text-amber-300">Click Fire MG</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span>Space Brake</span>
            {config.mode !== 'racing' && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  onClick={onVehicleAction}
                  className="pointer-events-auto text-slate-200 hover:text-amber-400 cursor-pointer"
                >
                  Exit (E)
                </button>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="fixed bottom-5 right-5 z-20 flex flex-col items-end gap-2 rounded-lg border border-white/10 bg-[#0b0f17]/90 px-4 py-3 min-w-[230px]">
          <div className="text-xs font-semibold tracking-wide text-amber-400">{hud.weaponName}</div>

          {hud.isReloading ? (
            <div className="w-full py-1">
              <div className="flex justify-between text-xs text-slate-300 mb-1">
                <span>Reloading</span>
                <span className="font-mono-num">{Math.round(hud.reloadProgress * 100)}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-sm bg-slate-800">
                <div
                  className="h-full bg-amber-500"
                  style={{ width: `${Math.min(100, hud.reloadProgress * 100)}%` }}
                />
              </div>
            </div>
          ) : (
            <div className="flex items-baseline gap-2">
              <span
                className={`font-display text-3xl font-bold font-mono-num leading-none ${
                  hud.ammoInMag === 0 ? 'text-red-400' : 'text-white'
                }`}
              >
                {hud.ammoInMag}
              </span>
              <span className="text-sm text-slate-400 font-mono-num">/ {hud.reserveAmmo}</span>
            </div>
          )}

          <div className="flex items-center gap-4 text-[11px] text-slate-400">
            <span className="flex items-center gap-1">
              <Flame className="h-3.5 w-3.5 text-amber-400" />
              <span className="font-mono-num">{hud.grenades} Frag (G)</span>
            </span>
            <span aria-hidden="true">·</span>
            <span>Reload (R)</span>
            <span aria-hidden="true">·</span>
            <span>Swap (Q)</span>
          </div>
        </div>
      )}
    </div>
  );
};

