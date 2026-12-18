import React from 'react';
import { Volume2, VolumeX, X, Monitor, Sliders, Gamepad2, Smartphone } from 'lucide-react';
import {
  ControlSchemePreference,
  FpsLimit,
  GameSettings,
  GraphicsPreset,
  ShadowQuality,
} from '../game/types';
import { getDefaultSettingsForDevice } from '../game/storage';
import { resolveControlMode, useDeviceProfile } from '../game/deviceDetection';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ settings, onChange, onClose }) => {
  const device = useDeviceProfile();
  const activeMode = resolveControlMode(settings.controlMode, device);

  const applyPreset = (preset: GraphicsPreset) => {
    const map: Record<
      GraphicsPreset,
      { resolutionScale: number; shadowQuality: ShadowQuality }
    > = {
      low: { resolutionScale: 0.75, shadowQuality: 'off' },
      medium: { resolutionScale: 1, shadowQuality: 'low' },
      high: { resolutionScale: 1, shadowQuality: 'medium' },
      ultra: { resolutionScale: 1.25, shadowQuality: 'high' },
    };
    onChange({
      ...settings,
      graphicsPreset: preset,
      ...map[preset],
    });
  };

  const detectedLabel =
    device.category === 'mobile'
      ? 'Mobile Smartphone'
      : device.category === 'tablet'
        ? 'Tablet Touch Device'
        : 'Laptop / Desktop PC';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-white/15 bg-[#0d111a] p-4 sm:p-6">
        <div className="flex items-center justify-between border-b border-white/10 pb-3.5 sm:pb-4">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white">Game Settings</h2>
            <p className="text-xs text-slate-400">
              Device interface, graphics, display resolution, audio, and sensitivity
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close settings"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-white/10 text-slate-300 hover:bg-white/5 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 sm:mt-5 space-y-5 sm:space-y-6">
          {/* Device & Interface Mode */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-amber-400">
                <Smartphone className="h-4 w-4" />
                <span>Device &amp; Control Layout</span>
              </div>
              <span className="text-xs text-slate-400">
                Detected: {detectedLabel} · Active: {activeMode === 'mobile' ? 'Mobile Touch' : 'PC Keyboard & Mouse'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-900 p-1">
              {(
                [
                  { id: 'auto', label: 'Auto-Detect' },
                  { id: 'desktop', label: 'PC Mode' },
                  { id: 'mobile', label: 'Mobile Touch' },
                ] as Array<{ id: ControlSchemePreference; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => onChange({ ...settings, controlMode: opt.id })}
                  className={`min-h-[40px] rounded-md px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    settings.controlMode === opt.id
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </section>

          {/* Graphics Section */}
          <section className="space-y-4 border-t border-white/10 pt-4 sm:pt-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-400">
              <Monitor className="h-4 w-4" />
              <span>Graphics &amp; Performance</span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-2">
                  Graphics Preset
                </label>
                <div className="grid grid-cols-4 gap-1 rounded-lg bg-slate-900 p-1">
                  {(['low', 'medium', 'high', 'ultra'] as GraphicsPreset[]).map((p) => (
                    <button
                      key={p}
                      onClick={() => applyPreset(p)}
                      className={`min-h-[40px] rounded-md py-1.5 text-xs font-medium capitalize transition-colors cursor-pointer ${
                        settings.graphicsPreset === p
                          ? 'bg-amber-500 text-slate-950 font-semibold'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-2">
                  Shadow Quality
                </label>
                <div className="grid grid-cols-4 gap-1 rounded-lg bg-slate-900 p-1">
                  {(['off', 'low', 'medium', 'high'] as ShadowQuality[]).map((sq) => (
                    <button
                      key={sq}
                      onClick={() => onChange({ ...settings, shadowQuality: sq })}
                      className={`min-h-[40px] rounded-md py-1.5 text-xs font-medium capitalize transition-colors cursor-pointer ${
                        settings.shadowQuality === sq
                          ? 'bg-amber-500 text-slate-950 font-semibold'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {sq}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-2">
                  Render Resolution Scale
                </label>
                <div className="grid grid-cols-4 gap-1 rounded-lg bg-slate-900 p-1">
                  {[0.5, 0.75, 1, 1.25].map((scale) => (
                    <button
                      key={scale}
                      onClick={() => onChange({ ...settings, resolutionScale: scale })}
                      className={`min-h-[40px] rounded-md py-1.5 text-xs font-mono-num font-medium transition-colors cursor-pointer ${
                        settings.resolutionScale === scale
                          ? 'bg-amber-500 text-slate-950 font-semibold'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {Math.round(scale * 100)}%
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-2">
                  Frame Rate Limit (FPS)
                </label>
                <div className="grid grid-cols-4 gap-1 rounded-lg bg-slate-900 p-1">
                  {([30, 60, 120, 0] as FpsLimit[]).map((fps) => (
                    <button
                      key={fps}
                      onClick={() => onChange({ ...settings, fpsLimit: fps })}
                      className={`min-h-[40px] rounded-md py-1.5 text-xs font-mono-num font-medium transition-colors cursor-pointer ${
                        settings.fpsLimit === fps
                          ? 'bg-amber-500 text-slate-950 font-semibold'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {fps === 0 ? 'Max' : fps}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Audio Section */}
          <section className="space-y-4 border-t border-white/10 pt-4 sm:pt-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-amber-400">
                {settings.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                <span>Audio Controls</span>
              </div>
              <button
                onClick={() => onChange({ ...settings, muted: !settings.muted })}
                className={`min-h-[38px] rounded-md px-3 py-1 text-xs font-medium border cursor-pointer ${
                  settings.muted
                    ? 'border-red-500/40 bg-red-500/15 text-red-300'
                    : 'border-white/15 bg-slate-900 text-slate-300'
                }`}
              >
                {settings.muted ? 'Audio Muted' : 'Mute All'}
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {[
                { key: 'masterVolume' as const, label: 'Master Volume' },
                { key: 'sfxVolume' as const, label: 'Combat SFX' },
                { key: 'musicVolume' as const, label: 'Music Bed' },
              ].map((item) => (
                <div key={item.key}>
                  <div className="flex justify-between text-xs text-slate-300 mb-1.5">
                    <span>{item.label}</span>
                    <span className="font-mono-num">{Math.round(settings[item.key] * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings[item.key]}
                    onChange={(e) =>
                      onChange({ ...settings, [item.key]: parseFloat(e.target.value) })
                    }
                    className="w-full h-6 accent-amber-500 cursor-pointer"
                  />
                </div>
              ))}
            </div>
          </section>

          {/* Controls & Camera */}
          <section className="space-y-4 border-t border-white/10 pt-4 sm:pt-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-400">
              <Sliders className="h-4 w-4" />
              <span>Camera &amp; Sensitivity Calibration</span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1.5">
                  <span>Mouse / Stick Aim</span>
                  <span className="font-mono-num">{settings.mouseSensitivity.toFixed(1)}x</span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={2.5}
                  step={0.1}
                  value={settings.mouseSensitivity}
                  onChange={(e) =>
                    onChange({ ...settings, mouseSensitivity: parseFloat(e.target.value) })
                  }
                  className="w-full h-6 accent-amber-500 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1.5">
                  <span>Touch Aim Sensitivity</span>
                  <span className="font-mono-num">{settings.touchSensitivity.toFixed(1)}x</span>
                </div>
                <input
                  type="range"
                  min={0.3}
                  max={2.5}
                  step={0.1}
                  value={settings.touchSensitivity}
                  onChange={(e) =>
                    onChange({ ...settings, touchSensitivity: parseFloat(e.target.value) })
                  }
                  className="w-full h-6 accent-amber-500 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs text-slate-300 mb-1.5">
                  <span>Field of View (FOV)</span>
                  <span className="font-mono-num">{settings.fov}°</span>
                </div>
                <input
                  type="range"
                  min={65}
                  max={105}
                  step={1}
                  value={settings.fov}
                  onChange={(e) => onChange({ ...settings, fov: parseInt(e.target.value, 10) })}
                  className="w-full h-6 accent-amber-500 cursor-pointer"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                onClick={() => onChange({ ...settings, invertY: !settings.invertY })}
                className={`min-h-[40px] rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer ${
                  settings.invertY
                    ? 'border-amber-500 bg-amber-500/15 text-amber-300'
                    : 'border-white/10 bg-slate-900 text-slate-300'
                }`}
              >
                Invert Y-Axis: {settings.invertY ? 'On' : 'Off'}
              </button>

              <button
                onClick={() =>
                  onChange({ ...settings, autoSprintMobile: !settings.autoSprintMobile })
                }
                className={`min-h-[40px] rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer ${
                  settings.autoSprintMobile
                    ? 'border-amber-500 bg-amber-500/15 text-amber-300'
                    : 'border-white/10 bg-slate-900 text-slate-300'
                }`}
              >
                Mobile Stick Auto-Sprint: {settings.autoSprintMobile ? 'On' : 'Off'}
              </button>

              <button
                onClick={() =>
                  onChange({ ...settings, gamepadEnabled: !settings.gamepadEnabled })
                }
                className={`min-h-[40px] flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer ${
                  settings.gamepadEnabled
                    ? 'border-amber-500 bg-amber-500/15 text-amber-300'
                    : 'border-white/10 bg-slate-900 text-slate-300'
                }`}
              >
                <Gamepad2 className="h-3.5 w-3.5" />
                <span>Controller: {settings.gamepadEnabled ? 'Enabled' : 'Disabled'}</span>
              </button>
            </div>
          </section>
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4">
          <button
            onClick={() => onChange(getDefaultSettingsForDevice())}
            className="min-h-[44px] rounded-lg border border-white/10 px-3.5 py-2 text-xs text-slate-300 hover:bg-white/5 cursor-pointer"
          >
            Reset Device Defaults
          </button>
          <button
            onClick={onClose}
            className="min-h-[44px] rounded-lg bg-amber-500 px-5 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 cursor-pointer"
          >
            Save &amp; Apply
          </button>
        </div>
      </div>
    </div>
  );
};
