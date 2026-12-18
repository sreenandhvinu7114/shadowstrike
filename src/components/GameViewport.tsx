import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { GameSettings, HudState, MatchConfig } from '../game/types';
import { ShadowStrikeEngine } from '../game/three/ShadowStrikeEngine';
import { DesktopHud } from './DesktopHud';
import { MobileHud } from './MobileHud';
import { OrientationGuard } from './OrientationGuard';
import { SettingsModal } from './SettingsModal';
import { WEAPONS } from '../game/weapons';
import { resolveControlMode, useDeviceProfile } from '../game/deviceDetection';

interface GameViewportProps {
  config: MatchConfig;
  settings: GameSettings;
  onUpdateSettings: (next: GameSettings) => void;
  onMatchFinished: (hud: HudState, config: MatchConfig) => void;
  onExitToMenu: () => void;
  onNextMission?: () => void;
}

const INITIAL_HUD: HudState = {
  health: 100,
  maxHealth: 100,
  armor: 75,
  maxArmor: 100,
  weaponId: 'm4a1',
  weaponName: WEAPONS.m4a1.name,
  ammoInMag: 30,
  magSize: 30,
  reserveAmmo: 180,
  grenades: 3,
  isReloading: false,
  reloadProgress: 0,
  isAds: false,
  isSprinting: false,
  isCrouching: false,
  cameraMode: 'third',
  flashlightOn: false,
  crosshairSpread: 10,
  hitMarker: 'none',
  damageFlash: 0,
  damageDirectionAngle: null,
  score: 0,
  kills: 0,
  headshots: 0,
  deaths: 0,
  wave: 1,
  alphaScore: 0,
  shadowScore: 0,
  timeRemaining: -1,
  objectiveText: 'Loading Battlefield...',
  objectiveProgress: 0,
  objectiveTotal: 1,
  interactionPrompt: null,
  nearbyVehiclePrompt: null,
  vehicle: null,
  ctfState: null,
  conquestZones: [],
  raceState: null,
  killFeed: [],
  scoreboard: [],
  radarBlips: [],
  playerPos: { x: 0, z: 0, yaw: 0 },
  isPointerLocked: false,
  gamepadConnected: false,
  fps: 60,
  matchResult: 'playing',
  matchSummary: null,
};

export const GameViewport: React.FC<GameViewportProps> = ({
  config,
  settings,
  onUpdateSettings,
  onMatchFinished,
  onExitToMenu,
  onNextMission,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ShadowStrikeEngine | null>(null);
  const settingsRef = useRef(settings);
  const onMatchFinishedRef = useRef(onMatchFinished);
  const reportedResultRef = useRef(false);
  const skipInitialApplyRef = useRef(true);

  const deviceProfile = useDeviceProfile();
  const effectiveMode = resolveControlMode(settings.controlMode, deviceProfile);

  const [hud, setHud] = useState<HudState>(INITIAL_HUD);
  const [engineStatus, setEngineStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [engineError, setEngineError] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showScoreboard, setShowScoreboard] = useState(false);
  const [allowPortraitPlay, setAllowPortraitPlay] = useState(false);
  const [sessionSeed, setSessionSeed] = useState(1);

  settingsRef.current = settings;
  onMatchFinishedRef.current = onMatchFinished;

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    let cancelled = false;
    reportedResultRef.current = false;
    skipInitialApplyRef.current = true;
    setPaused(false);
    setShowSettings(false);
    setShowScoreboard(false);
    setEngineStatus('loading');
    setEngineError(null);
    setHud(INITIAL_HUD);

    // Defer instantiation by 1 animation frame so the Loading Screen paints immediately
    const bootRaf = requestAnimationFrame(() => {
      if (cancelled || !mountRef.current) return;
      try {
        const engine = new ShadowStrikeEngine(
          el,
          config,
          settingsRef.current,
          (nextHud) => {
            if (cancelled) return;
            setHud(nextHud);
            if (nextHud.matchResult !== 'playing' && !reportedResultRef.current) {
              reportedResultRef.current = true;
              onMatchFinishedRef.current(nextHud, config);
            }
          },
          () => {
            if (cancelled) return;
            setPaused((prev) => {
              const next = !prev;
              engine.setPaused(next);
              return next;
            });
          },
          () => {
            if (!cancelled) {
              setEngineStatus('ready');
            }
          },
          (message) => {
            if (!cancelled) {
              setEngineError(message);
              setEngineStatus('error');
            }
          }
        );
        if (cancelled) {
          engine.dispose();
          return;
        }
        engineRef.current = engine;
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Failed to initialize 3D WebGL battlefield.';
        setEngineError(message);
        setEngineStatus('error');
      }
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(bootRaf);
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, [config, sessionSeed]);

  // Sync runtime settings and viewport orientation mode into engine without recreating WebGL scene
  useEffect(() => {
    if (skipInitialApplyRef.current) {
      skipInitialApplyRef.current = false;
      return;
    }
    engineRef.current?.applySettings(settings);
  }, [settings, deviceProfile.category]);

  // Auto-pause if mobile device rotates into portrait while active
  const showPortraitPrompt =
    effectiveMode === 'mobile' && deviceProfile.isPortrait && !allowPortraitPlay;

  useEffect(() => {
    if (showPortraitPrompt && !paused) {
      engineRef.current?.setPaused(true);
    } else if (!showPortraitPrompt && !paused) {
      engineRef.current?.setPaused(false);
    }
  }, [showPortraitPrompt, paused]);

  // TAB Scoreboard listener (Desktop)
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Tab') {
        e.preventDefault();
        setShowScoreboard(true);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Tab') {
        e.preventDefault();
        setShowScoreboard(false);
      }
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  const handlePause = () => {
    setPaused(true);
    engineRef.current?.setPaused(true);
  };

  const handleResume = () => {
    setPaused(false);
    setShowSettings(false);
    engineRef.current?.setPaused(false);
    if (effectiveMode === 'desktop') {
      engineRef.current?.requestPointerLock();
    }
  };

  const handleRetry = () => {
    setSessionSeed((s) => s + 1);
  };

  return (
    <div className="touch-play-surface relative h-screen w-screen overflow-hidden bg-[#090b0f]">
      {/* Isolated WebGL Mount Container */}
      <div ref={mountRef} className="h-full w-full" />

      {/* Battlefield Loading Screen */}
      {engineStatus === 'loading' && (
        <div className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#090b0f] px-6 text-center">
          <div className="text-xs font-semibold uppercase tracking-widest text-amber-400">
            Deploying Tactical Sector
          </div>
          <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-white">
            {config.mission ? config.mission.title : config.biome.replace(/_/g, ' ').toUpperCase()}
          </h2>
          <p className="mt-2 max-w-md text-xs text-slate-400">
            Generating 3D battlefield geometry, lighting, vehicles, and squad AI...
          </p>
          <div className="mt-5 h-1.5 w-56 overflow-hidden rounded-full bg-slate-800">
            <div className="h-full w-2/3 rounded-full bg-amber-500 transition-all duration-300" />
          </div>
        </div>
      )}

      {/* WebGL / Rendering Error Recovery Screen */}
      {engineStatus === 'error' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#090b0f] p-6">
          <div className="w-full max-w-md rounded-xl border border-red-500/30 bg-[#10141d] p-6 text-left">
            <div className="flex items-center gap-2.5 text-red-400">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <h2 className="font-display text-lg font-bold text-white">
                3D Battlefield Renderer Unavailable
              </h2>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-300">
              {engineError ?? 'Unable to initialize the 3D WebGL viewport on this device.'}
            </p>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <button
                onClick={handleRetry}
                className="flex min-h-[44px] items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Retry Deployment</span>
              </button>
              <button
                onClick={onExitToMenu}
                className="min-h-[44px] rounded-lg border border-white/15 bg-slate-900 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
              >
                Return to HQ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dedicated Device-Tailored HUD */}
      {engineStatus === 'ready' && effectiveMode === 'mobile' && (
        <MobileHud
          hud={hud}
          config={config}
          showScoreboard={showScoreboard}
          isPaused={paused || showPortraitPrompt}
          onToggleScoreboard={() => setShowScoreboard((v) => !v)}
          onPause={handlePause}
          onToggleCamera={() => engineRef.current?.toggleCameraMode()}
          onMoveInput={(x, y, sprint) => engineRef.current?.setMobileMove(x, y, sprint)}
          onLookDelta={(dx, dy) => engineRef.current?.addMobileLookDelta(dx, dy)}
          onFireChange={(active) => engineRef.current?.setMobileFire(active)}
          onToggleAds={() => engineRef.current?.toggleMobileAds()}
          onJump={() => engineRef.current?.triggerMobileJump()}
          onCrouch={() => engineRef.current?.triggerMobileCrouch()}
          onReload={() => engineRef.current?.triggerMobileReload()}
          onGrenade={() => engineRef.current?.triggerMobileGrenade()}
          onSwapWeapon={() => engineRef.current?.triggerMobileSwapWeapon()}
          onToggleFlashlight={() => engineRef.current?.triggerMobileFlashlight()}
          onVehicleAction={() => engineRef.current?.triggerMobileVehicleAction()}
          onBrakeChange={(active) => engineRef.current?.setMobileBrake(active)}
          onRetry={handleRetry}
          onReturnMenu={onExitToMenu}
          onNextMission={onNextMission}
        />
      )}

      {engineStatus === 'ready' && effectiveMode !== 'mobile' && (
        <DesktopHud
          hud={hud}
          config={config}
          showScoreboard={showScoreboard}
          isPaused={paused}
          onPause={handlePause}
          onLockPointer={() => engineRef.current?.requestPointerLock()}
          onToggleCamera={() => engineRef.current?.toggleCameraMode()}
          onVehicleAction={() => engineRef.current?.tryEnterOrExitVehicle()}
          onRetry={handleRetry}
          onReturnMenu={onExitToMenu}
          onNextMission={onNextMission}
        />
      )}

      {/* Mobile Landscape Orientation Guard */}
      {engineStatus === 'ready' && showPortraitPrompt && hud.matchResult === 'playing' && (
        <OrientationGuard onDismissPortrait={() => setAllowPortraitPlay(true)} />
      )}

      {/* Pause Menu Overlay */}
      {paused && hud.matchResult === 'playing' && !showSettings && !showPortraitPrompt && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm max-h-[90vh] overflow-y-auto rounded-xl border border-white/15 bg-[#0d111a] p-5 sm:p-6">
            <div className="text-xs font-medium text-amber-400">Operation Paused</div>
            <h2 className="mt-1 font-display text-xl sm:text-2xl font-bold text-white">
              {config.mission ? `${config.mission.code}: ${config.mission.title}` : 'Combat Deployment'}
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {effectiveMode === 'mobile'
                ? 'Left thumbstick Move & Drive · Drag screen or Fire to Aim · Tap DRIVE/EXIT near vehicles · Tap top bar for Scoreboard'
                : 'WASD Move/Drive · Shift Sprint/Boost · Space Jump/Brake · E Enter/Exit Vehicle · V 1st/3rd View · Click Shoot · R Reload · G Frag'}
            </p>

            <div className="mt-4 flex flex-col gap-2.5">
              <button
                onClick={handleResume}
                className="min-h-[44px] w-full rounded-lg bg-amber-500 py-2.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
              >
                Resume Combat
              </button>
              <button
                onClick={() => setShowSettings(true)}
                className="min-h-[44px] w-full rounded-lg border border-white/15 bg-slate-900 py-2.5 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Settings
              </button>
              <button
                onClick={handleRetry}
                className="min-h-[44px] w-full rounded-lg border border-white/15 bg-slate-900 py-2.5 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Restart Mission
              </button>
              <button
                onClick={onExitToMenu}
                className="min-h-[44px] w-full rounded-lg border border-red-500/30 bg-red-500/10 py-2.5 text-xs font-medium text-red-300 hover:bg-red-500/20 transition-colors cursor-pointer"
              >
                Abort to HQ
              </button>
            </div>
          </div>
        </div>
      )}

      {showSettings && (
        <SettingsModal
          settings={settings}
          onChange={onUpdateSettings}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
};
