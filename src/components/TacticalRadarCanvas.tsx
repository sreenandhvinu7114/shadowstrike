import React, { useEffect, useRef } from 'react';
import { RadarBlip } from '../game/types';

interface TacticalRadarCanvasProps {
  playerPos: { x: number; z: number; yaw: number };
  radarBlips: RadarBlip[];
  size: number;
}

export const TacticalRadarCanvas: React.FC<TacticalRadarCanvasProps> = ({
  playerPos,
  radarBlips,
  size,
}) => {
  const radarCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = radarCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cx = size / 2;
    const cy = size / 2;
    const scale = (size / 136) * 1.15;

    ctx.clearRect(0, 0, size, size);

    ctx.fillStyle = 'rgba(10, 14, 22, 0.86)';
    ctx.beginPath();
    ctx.arc(cx, cy, cx - 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 1;
    [0.32, 0.64, 0.94].forEach((ratio) => {
      ctx.beginPath();
      ctx.arc(cx, cy, (cx - 2) * ratio, 0, Math.PI * 2);
      ctx.stroke();
    });

    ctx.fillStyle = 'rgba(245, 158, 11, 0.14)';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, cx * 0.72, -Math.PI / 2 - 0.45, -Math.PI / 2 + 0.45);
    ctx.closePath();
    ctx.fill();

    const cosY = Math.cos(playerPos.yaw);
    const sinY = Math.sin(playerPos.yaw);

    for (const blip of radarBlips) {
      const dx = blip.x - playerPos.x;
      const dz = blip.z - playerPos.z;
      const rx = (dx * cosY - dz * sinY) * scale;
      const ry = (dx * sinY + dz * cosY) * scale;
      const dist = Math.hypot(rx, ry);
      const maxR = cx - 6;
      const clampedX = dist > maxR ? (rx / dist) * maxR : rx;
      const clampedY = dist > maxR ? (ry / dist) * maxR : ry;

      const dotScale = size < 100 ? 0.78 : 1;
      ctx.beginPath();
      if (blip.type === 'enemy') {
        ctx.fillStyle = '#ef4444';
        ctx.arc(cx + clampedX, cy + clampedY, 3.2 * dotScale, 0, Math.PI * 2);
        ctx.fill();
      } else if (blip.type === 'ally') {
        ctx.fillStyle = '#38bdf8';
        ctx.arc(cx + clampedX, cy + clampedY, 3.2 * dotScale, 0, Math.PI * 2);
        ctx.fill();
      } else if (blip.type === 'vehicle') {
        ctx.fillStyle = '#cbd5e1';
        const w = 6 * dotScale;
        const h = 4 * dotScale;
        ctx.fillRect(cx + clampedX - w / 2, cy + clampedY - h / 2, w, h);
      } else if (blip.type === 'flag_alpha' || blip.type === 'flag_shadow') {
        ctx.fillStyle = blip.type === 'flag_alpha' ? '#38bdf8' : '#ef4444';
        const r = 4.2 * dotScale;
        ctx.moveTo(cx + clampedX, cy + clampedY - r);
        ctx.lineTo(cx + clampedX + r, cy + clampedY);
        ctx.lineTo(cx + clampedX, cy + clampedY + r);
        ctx.lineTo(cx + clampedX - r, cy + clampedY);
        ctx.closePath();
        ctx.fill();
      } else if (blip.type === 'checkpoint' || blip.type === 'objective') {
        ctx.fillStyle = blip.type === 'checkpoint' ? '#22c55e' : '#f59e0b';
        const s = (blip.type === 'checkpoint' ? 8 : 7) * dotScale;
        ctx.rect(cx + clampedX - s / 2, cy + clampedY - s / 2, s, s);
        ctx.fill();
      } else {
        ctx.fillStyle = '#10b981';
        ctx.arc(cx + clampedX, cy + clampedY, 2.3 * dotScale, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 4.5);
    ctx.lineTo(cx - 3.5, cy + 3.5);
    ctx.lineTo(cx + 3.5, cy + 3.5);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, cx - 2, 0, Math.PI * 2);
    ctx.stroke();
  }, [playerPos, radarBlips, size]);

  return (
    <div
      className="relative rounded-full border border-white/10 bg-[#090d14]/85 p-0.5"
      style={{ width: size + 4, height: size + 4 }}
    >
      <canvas ref={radarCanvasRef} width={size} height={size} className="block" />
      <span className="absolute top-0.5 left-1/2 -translate-x-1/2 text-[9px] font-bold tracking-wider text-amber-400">
        N
      </span>
    </div>
  );
};
