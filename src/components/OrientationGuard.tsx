import React from 'react';
import { RotateCw } from 'lucide-react';

interface OrientationGuardProps {
  onDismissPortrait?: () => void;
}

export const OrientationGuard: React.FC<OrientationGuardProps> = ({ onDismissPortrait }) => {
  const handleLockLandscape = async () => {
    try {
      const rootEl = document.documentElement;
      if (rootEl.requestFullscreen) {
        await rootEl.requestFullscreen();
      }
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (type: string) => Promise<void>;
      };
      if (orientation?.lock) {
        await orientation.lock('landscape');
      }
    } catch {
      // Browser/OS may block programmatic orientation lock; user rotates physically
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#090b0f] px-6 text-center text-slate-100">
      <div className="max-w-sm rounded-2xl border border-white/15 bg-[#10141d] p-7">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-400">
          <RotateCw className="h-7 w-7" />
        </div>
        <h2 className="mt-4 font-display text-2xl font-bold text-white text-balance">
          Rotate Device to Landscape
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-300">
          Operation Shadow Strike Mobile requires landscape orientation for dual-thumb virtual joystick movement, aiming, and tactical combat controls.
        </p>
        <div className="mt-6 flex flex-col gap-2.5">
          <button
            onClick={handleLockLandscape}
            className="min-h-[44px] w-full rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
          >
            Enter Fullscreen Landscape
          </button>
          {onDismissPortrait && (
            <button
              onClick={onDismissPortrait}
              className="min-h-[44px] w-full rounded-lg border border-white/15 bg-slate-900 px-4 py-2 text-xs font-medium text-slate-300 hover:text-white transition-colors cursor-pointer"
            >
              Continue Anyway
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
