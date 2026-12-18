import React, { useRef, useState } from 'react';
import {
  Crosshair,
  Eye,
  Flame,
  Flashlight,
  Heart,
  Pause,
  RotateCw,
  Shield,
  ArrowUp,
  ChevronDown,
  Repeat,
  Car,
  LogOut,
  OctagonX,
} from 'lucide-react';
import { HudState, MatchConfig } from '../game/types';
import { TacticalRadarCanvas } from './TacticalRadarCanvas';
import { MatchOverlays, formatMatchTime } from './MatchOverlays';

interface MobileHudProps {
  hud: HudState;
  config: MatchConfig;
  showScoreboard: boolean;
  isPaused: boolean;
  onToggleScoreboard: () => void;
  onPause: () => void;
  onToggleCamera: () => void;
  onMoveInput: (x: number, y: number, sprint: boolean) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onFireChange: (active: boolean) => void;
  onToggleAds: () => void;
  onJump: () => void;
  onCrouch: () => void;
  onReload: () => void;
  onGrenade: () => void;
  onSwapWeapon: () => void;
  onToggleFlashlight: () => void;
  onVehicleAction: () => void;
  onBrakeChange: (active: boolean) => void;
  onRetry: () => void;
  onReturnMenu: () => void;
  onNextMission?: () => void;
}

export const MobileHud: React.FC<MobileHudProps> = ({
  hud,
  config,
  showScoreboard,
  isPaused,
  onToggleScoreboard,
  onPause,
  onToggleCamera,
  onMoveInput,
  onLookDelta,
  onFireChange,
  onToggleAds,
  onJump,
  onCrouch,
  onReload,
  onGrenade,
  onSwapWeapon,
  onToggleFlashlight,
  onVehicleAction,
  onBrakeChange,
  onRetry,
  onReturnMenu,
  onNextMission,
}) => {
  // Virtual Joystick State
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyTouchIdRef = useRef<number | null>(null);
  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number; sprinting: boolean }>({
    x: 0,
    y: 0,
    sprinting: false,
  });

  // Free-Screen Touch-to-Aim State
  const aimTouchIdRef = useRef<number | null>(null);
  const aimLastPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Drag-to-Aim on Fire Button State
  const fireTouchIdRef = useRef<number | null>(null);
  const fireLastPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isFirePressed, setIsFirePressed] = useState(false);

  const findTouchById = (list: React.TouchList, id: number): React.Touch | null => {
    for (let i = 0; i < list.length; i++) {
      if (list[i].identifier === id) return list[i];
    }
    return null;
  };

  // --- Virtual Movement Joystick Handlers ---
  const updateJoystickFromTouch = (touch: React.Touch) => {
    const base = joyBaseRef.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = 44;

    const rawDx = touch.clientX - cx;
    const rawDy = touch.clientY - cy;
    const dist = Math.hypot(rawDx, rawDy);
    const clampedDist = Math.min(maxR, dist);
    const angle = Math.atan2(rawDy, rawDx);

    const kx = dist > 0.5 ? Math.cos(angle) * clampedDist : 0;
    const ky = dist > 0.5 ? Math.sin(angle) * clampedDist : 0;

    const normX = kx / maxR;
    const normY = -ky / maxR; // +1 forward (up), -1 backward (down)
    const ratio = dist / maxR;
    const sprinting = ratio >= 0.86 && normY > 0.25;

    setJoyKnob({ x: kx, y: ky, sprinting });
    onMoveInput(normX, normY, sprinting);
  };

  const handleJoyStart = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (joyTouchIdRef.current !== null) return;
    const t = e.changedTouches[0];
    if (!t) return;
    joyTouchIdRef.current = t.identifier;
    updateJoystickFromTouch(t);
  };

  const handleJoyMove = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (joyTouchIdRef.current === null) return;
    const t = findTouchById(e.touches, joyTouchIdRef.current);
    if (t) updateJoystickFromTouch(t);
  };

  const handleJoyEnd = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (joyTouchIdRef.current === null) return;
    const ended = findTouchById(e.changedTouches, joyTouchIdRef.current);
    if (ended) {
      joyTouchIdRef.current = null;
      setJoyKnob({ x: 0, y: 0, sprinting: false });
      onMoveInput(0, 0, false);
    }
  };

  // --- Fullscreen Touch-to-Aim Surface Handlers ---
  const handleAimStart = (e: React.TouchEvent) => {
    if (isPaused || hud.matchResult !== 'playing') return;
    if (aimTouchIdRef.current !== null) return;
    const t = e.changedTouches[0];
    if (!t) return;
    aimTouchIdRef.current = t.identifier;
    aimLastPosRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleAimMove = (e: React.TouchEvent) => {
    if (aimTouchIdRef.current === null) return;
    const t = findTouchById(e.touches, aimTouchIdRef.current);
    if (!t) return;
    const dx = t.clientX - aimLastPosRef.current.x;
    const dy = t.clientY - aimLastPosRef.current.y;
    aimLastPosRef.current = { x: t.clientX, y: t.clientY };
    onLookDelta(dx, dy);
  };

  const handleAimEnd = (e: React.TouchEvent) => {
    if (aimTouchIdRef.current === null) return;
    const ended = findTouchById(e.changedTouches, aimTouchIdRef.current);
    if (ended) {
      aimTouchIdRef.current = null;
    }
  };

  // --- Shoot + Drag-to-Aim Button Handlers ---
  const handleFireStart = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (fireTouchIdRef.current !== null) return;
    const t = e.changedTouches[0];
    if (!t) return;
    fireTouchIdRef.current = t.identifier;
    fireLastPosRef.current = { x: t.clientX, y: t.clientY };
    setIsFirePressed(true);
    onFireChange(true);
  };

  const handleFireMove = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (fireTouchIdRef.current === null) return;
    const t = findTouchById(e.touches, fireTouchIdRef.current);
    if (!t) return;
    const dx = t.clientX - fireLastPosRef.current.x;
    const dy = t.clientY - fireLastPosRef.current.y;
    fireLastPosRef.current = { x: t.clientX, y: t.clientY };
    onLookDelta(dx, dy);
  };

  const handleFireEnd = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (fireTouchIdRef.current === null) return;
    const ended = findTouchById(e.changedTouches, fireTouchIdRef.current);
    if (ended) {
      fireTouchIdRef.current = null;
      setIsFirePressed(false);
      onFireChange(false);
    }
  };

  return (
    <div className="touch-play-surface pointer-events-none fixed inset-0 z-20 select-none">
      <MatchOverlays
        hud={hud}
        config={config}
        showScoreboard={showScoreboard}
        isPaused={isPaused}
        isMobile={true}
        onCloseScoreboard={onToggleScoreboard}
        onRetry={onRetry}
        onReturnMenu={onReturnMenu}
        onNextMission={onNextMission}
      />

      {/* Fullscreen Touch-to-Aim Drag Surface */}
      {!isPaused && hud.matchResult === 'playing' && (
        <div
          className="touch-play-surface pointer-events-auto fixed inset-0 z-10"
          onTouchStart={handleAimStart}
          onTouchMove={handleAimMove}
          onTouchEnd={handleAimEnd}
          onTouchCancel={handleAimEnd}
        />
      )}

      {/* TOP-LEFT: Compact Radar & Utility Controls */}
      <div className="fixed top-2 left-2 z-20 flex items-start gap-2">
        <TacticalRadarCanvas playerPos={hud.playerPos} radarBlips={hud.radarBlips} size={76} />
        <div className="pointer-events-auto flex items-center gap-1.5 pt-0.5">
          <button
            onClick={onPause}
            aria-label="Pause game"
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/15 bg-[#0b0f17]/85 text-slate-100 active:scale-95 transition-transform cursor-pointer"
          >
            <Pause className="h-4 w-4" />
          </button>
          <button
            onClick={onToggleCamera}
            aria-label="Switch 1st or 3rd person view"
            className="flex h-11 min-w-[44px] items-center justify-center gap-1 rounded-lg border border-white/15 bg-[#0b0f17]/85 px-2 text-[11px] font-semibold text-slate-200 active:scale-95 transition-transform cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5 text-amber-400" />
            <span>{hud.cameraMode === 'third' ? '3P' : '1P'}</span>
          </button>
          <button
            onClick={onToggleFlashlight}
            aria-label="Toggle flashlight"
            className={`flex h-11 w-11 items-center justify-center rounded-lg border active:scale-95 transition-transform cursor-pointer ${
              hud.flashlightOn
                ? 'border-amber-500/60 bg-amber-500/20 text-amber-300'
                : 'border-white/15 bg-[#0b0f17]/85 text-slate-300'
            }`}
          >
            <Flashlight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* TOP-CENTER: Compact Objective / Mode Score (Tap for Scoreboard) */}
      <button
        onClick={onToggleScoreboard}
        className="pointer-events-auto fixed top-2 left-1/2 z-20 -translate-x-1/2 min-h-[44px] max-w-[235px] rounded-lg border border-white/15 bg-[#0b0f17]/88 px-3 py-1.5 text-center active:scale-95 transition-transform cursor-pointer"
      >
        {config.mode === 'tdm' || config.mode === 'conquest' ? (
          <div className="flex flex-col items-center gap-0.5">
            <div className="flex items-center justify-center gap-3 text-xs font-mono-num">
              <span className="font-bold text-sky-400">{hud.alphaScore}</span>
              <span className="text-amber-400 font-semibold">{formatMatchTime(hud.timeRemaining)}</span>
              <span className="font-bold text-red-400">{hud.shadowScore}</span>
            </div>
            {config.mode === 'conquest' && hud.conquestZones.length > 0 && (
              <div className="flex items-center gap-1">
                {hud.conquestZones.map((z) => (
                  <span
                    key={z.id}
                    className={`rounded px-1.5 text-[9px] font-bold ${
                      z.owner === 'alpha'
                        ? 'bg-sky-500/40 text-sky-200'
                        : z.owner === 'shadow'
                          ? 'bg-red-500/40 text-red-200'
                          : 'bg-slate-700 text-slate-300'
                    }`}
                  >
                    {z.label}
                  </span>
                ))}
              </div>
            )}
          </div>
        ) : config.mode === 'ctf' && hud.ctfState ? (
          <div className="flex flex-col items-center">
            <div className="flex items-center justify-center gap-3 text-xs font-mono-num">
              <span className="font-bold text-sky-400">{hud.ctfState.alphaCaps} CAP</span>
              <span className="text-amber-400 font-semibold">{formatMatchTime(hud.timeRemaining)}</span>
              <span className="font-bold text-red-400">{hud.ctfState.shadowCaps} CAP</span>
            </div>
            {hud.ctfState.playerCarryingFlag && (
              <div className="text-[10px] font-semibold text-amber-300">Return Flag to Base!</div>
            )}
          </div>
        ) : config.mode === 'racing' && hud.raceState ? (
          <div className="flex items-center justify-center gap-2.5 text-xs font-mono-num">
            <span className="font-bold text-amber-400">#{hud.raceState.position}/{hud.raceState.totalRacers}</span>
            <span aria-hidden="true">·</span>
            <span className="text-white">Lap {hud.raceState.lap}/{hud.raceState.totalLaps}</span>
            <span aria-hidden="true">·</span>
            <span className="text-emerald-400">G{hud.raceState.checkpoint}/{hud.raceState.totalCheckpoints}</span>
          </div>
        ) : (
          <>
            <div className="truncate text-[11px] font-medium text-amber-400">
              {hud.objectiveText}
            </div>
            <div className="flex items-center justify-center gap-2.5 text-[11px] text-slate-300 font-mono-num">
              <span>{hud.kills} K</span>
              <span aria-hidden="true">·</span>
              <span>{hud.score}</span>
              {hud.timeRemaining >= 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-300">{formatMatchTime(hud.timeRemaining)}</span>
                </>
              )}
            </div>
          </>
        )}
      </button>

      {/* TOP-RIGHT: Compact Vehicle OR Weapon Card & Kill Feed */}
      <div className="fixed top-2 right-2 z-20 flex flex-col items-end gap-1.5">
        {hud.vehicle ? (
          <div className="flex min-h-[46px] min-w-[144px] items-center justify-between gap-2.5 rounded-lg border border-amber-500/40 bg-[#0b0f17]/88 px-3 py-1.5 text-left">
            <div className="min-w-0">
              <div className="truncate text-[10px] font-semibold text-amber-400 max-w-[100px]">
                {hud.vehicle.name}
              </div>
              <div className="flex items-baseline gap-1 font-mono-num">
                <span className="text-lg font-bold leading-none text-white">
                  {hud.vehicle.speedKmh}
                </span>
                <span className="text-[10px] text-slate-400">KM/H</span>
              </div>
            </div>
            <span className="font-mono-num text-[10px] text-emerald-300">
              {Math.round((hud.vehicle.hp / hud.vehicle.maxHp) * 100)}%
            </span>
          </div>
        ) : (
          <button
            onClick={onSwapWeapon}
            className="pointer-events-auto flex min-h-[46px] min-w-[144px] items-center justify-between gap-2.5 rounded-lg border border-white/15 bg-[#0b0f17]/88 px-3 py-1.5 text-left active:scale-95 transition-transform cursor-pointer"
          >
            <div className="min-w-0">
              <div className="truncate text-[10px] font-semibold text-amber-400 max-w-[92px]">
                {hud.weaponName}
              </div>
              {hud.isReloading ? (
                <div className="text-[11px] font-mono-num text-slate-300">
                  Reload {Math.round(hud.reloadProgress * 100)}%
                </div>
              ) : (
                <div className="flex items-baseline gap-1 font-mono-num">
                  <span
                    className={`text-lg font-bold leading-none ${
                      hud.ammoInMag === 0 ? 'text-red-400' : 'text-white'
                    }`}
                  >
                    {hud.ammoInMag}
                  </span>
                  <span className="text-[11px] text-slate-400">/ {hud.reserveAmmo}</span>
                </div>
              )}
            </div>
            <Repeat className="h-4 w-4 shrink-0 text-slate-300" />
          </button>
        )}

        {hud.killFeed.slice(0, 2).map((entry) => (
          <div
            key={entry.id}
            className="flex items-center gap-1.5 rounded bg-[#0b0f17]/80 border border-white/10 px-2 py-0.5 text-[10px]"
          >
            <span className={entry.isPlayerKill ? 'font-semibold text-amber-400' : 'text-slate-200'}>
              {entry.killer}
            </span>
            <span className="text-slate-400">→ {entry.victim}</span>
          </div>
        ))}
      </div>

      {/* BOTTOM-LEFT: Virtual Movement Joystick */}
      {!isPaused && hud.matchResult === 'playing' && (
        <div
          ref={joyBaseRef}
          onTouchStart={handleJoyStart}
          onTouchMove={handleJoyMove}
          onTouchEnd={handleJoyEnd}
          onTouchCancel={handleJoyEnd}
          className={`touch-play-surface pointer-events-auto fixed bottom-3 left-3 z-20 flex h-[120px] w-[120px] items-center justify-center rounded-full border-2 transition-colors ${
            joyKnob.sprinting
              ? 'border-amber-400/80 bg-amber-500/10'
              : 'border-white/20 bg-slate-950/55'
          }`}
        >
          <div className="pointer-events-none absolute inset-3 rounded-full border border-white/10" />
          <div
            className={`pointer-events-none h-12 w-12 rounded-full border-2 shadow-lg transition-colors ${
              joyKnob.sprinting
                ? 'border-amber-300 bg-amber-500/80'
                : 'border-white/60 bg-slate-200/35'
            }`}
            style={{
              transform: `translate3d(${joyKnob.x}px, ${joyKnob.y}px, 0)`,
            }}
          />
          <span className="pointer-events-none absolute bottom-1.5 text-[9px] font-semibold tracking-wider text-slate-400">
            {joyKnob.sprinting ? 'SPRINT' : 'MOVE'}
          </span>
        </div>
      )}

      {/* BOTTOM-CENTER: Compact Health & Armor Vitals */}
      <div className="fixed bottom-3 left-1/2 z-20 -translate-x-1/2 flex w-[156px] sm:w-[196px] flex-col gap-1.5 rounded-lg border border-white/15 bg-[#0b0f17]/88 px-3 py-2">
        <div className="flex items-center gap-2">
          <Heart className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          <div className="h-2 flex-1 overflow-hidden rounded-sm bg-slate-800">
            <div
              className={`h-full transition-all duration-150 ${
                hud.health > 35 ? 'bg-emerald-500' : 'bg-red-500'
              }`}
              style={{ width: `${Math.max(0, (hud.health / hud.maxHealth) * 100)}%` }}
            />
          </div>
          <span className="w-7 text-right font-mono-num text-xs font-bold text-white">
            {hud.health}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Shield className="h-3.5 w-3.5 shrink-0 text-sky-400" />
          <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-slate-800">
            <div
              className="h-full bg-sky-400 transition-all duration-150"
              style={{ width: `${Math.max(0, (hud.armor / hud.maxArmor) * 100)}%` }}
            />
          </div>
          <span className="w-7 text-right font-mono-num text-xs font-semibold text-slate-200">
            {hud.armor}
          </span>
        </div>
      </div>

      {/* BOTTOM-RIGHT: Vehicle Action Cluster OR Infantry Action Cluster */}
      {!isPaused && hud.matchResult === 'playing' && hud.vehicle ? (
        <div className="touch-play-surface pointer-events-none fixed bottom-3 right-3 z-20 h-[170px] w-[190px]">
          {hud.vehicle.hasWeapon && (
            <button
              type="button"
              onTouchStart={handleFireStart}
              onTouchMove={handleFireMove}
              onTouchEnd={handleFireEnd}
              onTouchCancel={handleFireEnd}
              aria-label="Fire vehicle weapon"
              className={`touch-play-surface pointer-events-auto absolute right-1 bottom-1 flex h-[74px] w-[74px] flex-col items-center justify-center rounded-full border-2 transition-transform ${
                isFirePressed
                  ? 'scale-95 border-amber-300 bg-amber-500/80 text-slate-950'
                  : 'border-amber-400/70 bg-amber-500/30 text-white'
              }`}
            >
              <Crosshair className="h-7 w-7" />
              <span className="mt-0.5 text-[9px] font-bold tracking-wider">MG</span>
            </button>
          )}

          <button
            type="button"
            onTouchStart={(e) => {
              e.stopPropagation();
              onBrakeChange(true);
            }}
            onTouchEnd={(e) => {
              e.stopPropagation();
              onBrakeChange(false);
            }}
            onTouchCancel={(e) => {
              e.stopPropagation();
              onBrakeChange(false);
            }}
            aria-label="Brake vehicle"
            className="touch-play-surface pointer-events-auto absolute right-[88px] bottom-2 flex h-[56px] w-[56px] flex-col items-center justify-center rounded-full border border-red-400/60 bg-red-500/25 text-red-100 active:scale-90 transition-transform"
          >
            <OctagonX className="h-5 w-5" />
            <span className="text-[8px] font-bold">BRAKE</span>
          </button>

          {config.mode !== 'racing' && (
            <button
              type="button"
              onTouchStart={(e) => {
                e.stopPropagation();
                onVehicleAction();
              }}
              aria-label="Exit vehicle"
              className="touch-play-surface pointer-events-auto absolute right-2 bottom-[92px] flex h-[52px] w-[52px] flex-col items-center justify-center rounded-full border border-white/30 bg-slate-900/85 text-slate-100 active:scale-90 transition-transform"
            >
              <LogOut className="h-4 w-4 text-amber-400" />
              <span className="text-[8px] font-bold">EXIT</span>
            </button>
          )}
        </div>
      ) : (
        !isPaused &&
        hud.matchResult === 'playing' && (
          <div className="touch-play-surface pointer-events-none fixed bottom-3 right-3 z-20 h-[180px] w-[200px]">
            {/* Nearby Vehicle Enter Button */}
            {hud.nearbyVehiclePrompt && (
              <button
                type="button"
                onTouchStart={(e) => {
                  e.stopPropagation();
                  onVehicleAction();
                }}
                aria-label="Drive vehicle"
                className="touch-play-surface pointer-events-auto absolute right-[132px] bottom-[126px] flex h-[50px] w-[58px] flex-col items-center justify-center rounded-xl border border-amber-400 bg-amber-500/85 text-slate-950 shadow-lg active:scale-90 transition-transform"
              >
                <Car className="h-4 w-4" />
                <span className="text-[8px] font-extrabold">DRIVE</span>
              </button>
            )}

            {/* Primary Shoot + Drag-to-Aim Button */}
            <button
              type="button"
              onTouchStart={handleFireStart}
              onTouchMove={handleFireMove}
              onTouchEnd={handleFireEnd}
              onTouchCancel={handleFireEnd}
              aria-label="Shoot"
              className={`touch-play-surface pointer-events-auto absolute right-1 bottom-1 flex h-[74px] w-[74px] flex-col items-center justify-center rounded-full border-2 transition-transform ${
                isFirePressed
                  ? 'scale-95 border-amber-300 bg-amber-500/80 text-slate-950'
                  : 'border-amber-400/70 bg-amber-500/30 text-white'
              }`}
            >
              <Crosshair className="h-7 w-7" />
              <span className="mt-0.5 text-[9px] font-bold tracking-wider">FIRE</span>
            </button>

            {/* Jump Button */}
            <button
              type="button"
              onTouchStart={(e) => {
                e.stopPropagation();
                onJump();
              }}
              aria-label="Jump"
              className="touch-play-surface pointer-events-auto absolute right-2 bottom-[90px] flex h-[50px] w-[50px] flex-col items-center justify-center rounded-full border border-white/25 bg-slate-900/80 text-slate-100 active:scale-90 transition-transform"
            >
              <ArrowUp className="h-4 w-4" />
              <span className="text-[8px] font-semibold">JUMP</span>
            </button>

            {/* ADS / Scope Aim Toggle Button */}
            <button
              type="button"
              onTouchStart={(e) => {
                e.stopPropagation();
                onToggleAds();
              }}
              aria-label="Aim Down Sights"
              className={`touch-play-surface pointer-events-auto absolute right-[88px] bottom-[68px] flex h-[52px] w-[52px] flex-col items-center justify-center rounded-full border transition-transform active:scale-90 ${
                hud.isAds
                  ? 'border-amber-400 bg-amber-500/40 text-amber-200'
                  : 'border-white/25 bg-slate-900/80 text-slate-100'
              }`}
            >
              <Crosshair className="h-4 w-4" />
              <span className="text-[8px] font-semibold">AIM</span>
            </button>

            {/* Crouch Toggle Button */}
            <button
              type="button"
              onTouchStart={(e) => {
                e.stopPropagation();
                onCrouch();
              }}
              aria-label="Crouch"
              className={`touch-play-surface pointer-events-auto absolute right-[90px] bottom-2 flex h-[48px] w-[48px] flex-col items-center justify-center rounded-full border transition-transform active:scale-90 ${
                hud.isCrouching
                  ? 'border-sky-400 bg-sky-500/35 text-sky-200'
                  : 'border-white/25 bg-slate-900/80 text-slate-100'
              }`}
            >
              <ChevronDown className="h-4 w-4" />
              <span className="text-[8px] font-semibold">CROUCH</span>
            </button>

            {/* Reload Button */}
            <button
              type="button"
              onTouchStart={(e) => {
                e.stopPropagation();
                onReload();
              }}
              aria-label="Reload"
              className="touch-play-surface pointer-events-auto absolute right-[68px] bottom-[132px] flex h-[46px] w-[46px] flex-col items-center justify-center rounded-full border border-white/25 bg-slate-900/80 text-slate-100 active:scale-90 transition-transform"
            >
              <RotateCw className="h-4 w-4" />
              <span className="text-[8px] font-semibold">RLD</span>
            </button>

            {/* Frag Grenade Button */}
            <button
              type="button"
              onTouchStart={(e) => {
                e.stopPropagation();
                onGrenade();
              }}
              aria-label="Throw grenade"
              className="touch-play-surface pointer-events-auto absolute right-[148px] bottom-2.5 flex h-[46px] w-[46px] flex-col items-center justify-center rounded-full border border-white/25 bg-slate-900/80 text-slate-100 active:scale-90 transition-transform"
            >
              <Flame className="h-3.5 w-3.5 text-amber-400" />
              <span className="font-mono-num text-[9px] font-bold">{hud.grenades}</span>
            </button>
          </div>
        )
      )}
    </div>
  );
};
