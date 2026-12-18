import * as THREE from 'three';

export interface ProceduralTextureSet {
  concrete: THREE.CanvasTexture;
  asphalt: THREE.CanvasTexture;
  sand: THREE.CanvasTexture;
  forestGround: THREE.CanvasTexture;
  metalPlate: THREE.CanvasTexture;
  hazard: THREE.CanvasTexture;
  crateWood: THREE.CanvasTexture;
  bark: THREE.CanvasTexture;
  camoAlphaMulticam: THREE.CanvasTexture;
  camoAlphaSage: THREE.CanvasTexture;
  camoAlphaUrban: THREE.CanvasTexture;
  camoShadowOlive: THREE.CanvasTexture;
  camoShadowCharcoal: THREE.CanvasTexture;
  camoShadowNight: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function addNoise(ctx: CanvasRenderingContext2D, size: number, amount: number): void {
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * amount;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
}

function makeCamoTexture(
  baseColor: string,
  blotches: Array<{ color: string; count: number; minR: number; maxR: number }>,
  maxAniso: number,
  digital = false
): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, size, size);

  for (const layer of blotches) {
    ctx.fillStyle = layer.color;
    for (let i = 0; i < layer.count; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const w = layer.minR + Math.random() * (layer.maxR - layer.minR);
      const h = layer.minR + Math.random() * (layer.maxR - layer.minR);
      if (digital) {
        ctx.fillRect(Math.floor(x / 8) * 8, Math.floor(y / 8) * 8, Math.ceil(w), Math.ceil(h * 0.65));
      } else {
        ctx.beginPath();
        ctx.ellipse(x, y, w, h * 0.65, Math.random() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  addNoise(ctx, size, 16);
  return finalizeTexture(canvas, 2, 2, maxAniso);
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTextureSet {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const size = 256;

  // 1. Concrete
  const [cCanvas, cCtx] = makeCanvas(size);
  cCtx.fillStyle = '#6f7378';
  cCtx.fillRect(0, 0, size, size);
  addNoise(cCtx, size, 28);
  cCtx.strokeStyle = 'rgba(20, 22, 26, 0.38)';
  cCtx.lineWidth = 2;
  for (let i = 0; i <= size; i += 64) {
    cCtx.beginPath();
    cCtx.moveTo(i, 0);
    cCtx.lineTo(i, size);
    cCtx.stroke();
    cCtx.beginPath();
    cCtx.moveTo(0, i);
    cCtx.lineTo(size, i);
    cCtx.stroke();
  }
  const concrete = finalizeTexture(cCanvas, 4, 4, maxAniso);

  // 2. Asphalt / Tarmac
  const [aCanvas, aCtx] = makeCanvas(size);
  aCtx.fillStyle = '#2b2f36';
  aCtx.fillRect(0, 0, size, size);
  addNoise(aCtx, size, 24);
  aCtx.fillStyle = 'rgba(235, 190, 60, 0.22)';
  aCtx.fillRect(size / 2 - 4, 16, 8, 64);
  aCtx.fillRect(size / 2 - 4, 144, 8, 64);
  const asphalt = finalizeTexture(aCanvas, 18, 18, maxAniso);

  // 3. Desert Sand / Sandstone
  const [sCanvas, sCtx] = makeCanvas(size);
  sCtx.fillStyle = '#b98f5c';
  sCtx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 8) {
    sCtx.fillStyle = y % 16 === 0 ? 'rgba(145, 96, 52, 0.14)' : 'rgba(230, 195, 145, 0.12)';
    sCtx.fillRect(0, y, size, 4);
  }
  addNoise(sCtx, size, 26);
  const sand = finalizeTexture(sCanvas, 22, 22, maxAniso);

  // 4. Forest Ground
  const [fCanvas, fCtx] = makeCanvas(size);
  fCtx.fillStyle = '#33452a';
  fCtx.fillRect(0, 0, size, size);
  for (let i = 0; i < 160; i++) {
    fCtx.fillStyle = i % 2 === 0 ? 'rgba(72, 94, 46, 0.3)' : 'rgba(42, 34, 24, 0.35)';
    fCtx.beginPath();
    fCtx.arc(Math.random() * size, Math.random() * size, 3 + Math.random() * 9, 0, Math.PI * 2);
    fCtx.fill();
  }
  addNoise(fCtx, size, 22);
  const forestGround = finalizeTexture(fCanvas, 24, 24, maxAniso);

  // 5. Industrial Metal Plate
  const [mCanvas, mCtx] = makeCanvas(size);
  mCtx.fillStyle = '#3c434d';
  mCtx.fillRect(0, 0, size, size);
  addNoise(mCtx, size, 16);
  mCtx.strokeStyle = 'rgba(15, 18, 24, 0.55)';
  mCtx.lineWidth = 3;
  mCtx.strokeRect(2, 2, size - 4, size - 4);
  mCtx.beginPath();
  mCtx.moveTo(0, size / 2);
  mCtx.lineTo(size, size / 2);
  mCtx.stroke();
  mCtx.fillStyle = 'rgba(180, 195, 210, 0.45)';
  for (let x = 14; x < size; x += 32) {
    mCtx.fillRect(x, 10, 4, 4);
    mCtx.fillRect(x, size - 14, 4, 4);
  }
  const metalPlate = finalizeTexture(mCanvas, 2, 2, maxAniso);

  // 6. Caution Hazard Stripes
  const [hCanvas, hCtx] = makeCanvas(size);
  hCtx.fillStyle = '#d97706';
  hCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#18181b';
  for (let i = -size; i < size * 2; i += 48) {
    hCtx.beginPath();
    hCtx.moveTo(i, 0);
    hCtx.lineTo(i + 24, 0);
    hCtx.lineTo(i + 24 - size, size);
    hCtx.lineTo(i - size, size);
    hCtx.closePath();
    hCtx.fill();
  }
  addNoise(hCtx, size, 14);
  const hazard = finalizeTexture(hCanvas, 2, 1, maxAniso);

  // 7. Military Crate Wood/Polymer
  const [wCanvas, wCtx] = makeCanvas(size);
  wCtx.fillStyle = '#4e583b';
  wCtx.fillRect(0, 0, size, size);
  addNoise(wCtx, size, 20);
  wCtx.strokeStyle = '#24291c';
  wCtx.lineWidth = 8;
  wCtx.strokeRect(4, 4, size - 8, size - 8);
  wCtx.beginPath();
  wCtx.moveTo(12, 12);
  wCtx.lineTo(size - 12, size - 12);
  wCtx.stroke();
  const crateWood = finalizeTexture(wCanvas, 1, 1, maxAniso);

  // 8. Tree Bark
  const [bCanvas, bCtx] = makeCanvas(size);
  bCtx.fillStyle = '#4a3525';
  bCtx.fillRect(0, 0, size, size);
  for (let x = 0; x < size; x += 10) {
    bCtx.fillStyle = x % 20 === 0 ? 'rgba(30, 20, 12, 0.45)' : 'rgba(92, 68, 48, 0.3)';
    bCtx.fillRect(x, 0, 5, size);
  }
  addNoise(bCtx, size, 24);
  const bark = finalizeTexture(bCanvas, 2, 4, maxAniso);

  // 9-14. Soldier Camouflage Uniform Textures (Alpha Team vs Shadow Enemy)
  const camoAlphaMulticam = makeCamoTexture(
    '#8f8665',
    [
      { color: '#5c6642', count: 38, minR: 12, maxR: 28 },
      { color: '#6b533b', count: 28, minR: 10, maxR: 22 },
      { color: '#b5aa86', count: 32, minR: 8, maxR: 18 },
      { color: '#3b422d', count: 16, minR: 6, maxR: 14 },
    ],
    maxAniso
  );

  const camoAlphaSage = makeCamoTexture(
    '#667258',
    [
      { color: '#45513a', count: 38, minR: 12, maxR: 28 },
      { color: '#8d9679', count: 30, minR: 8, maxR: 20 },
      { color: '#3f3829', count: 20, minR: 8, maxR: 16 },
    ],
    maxAniso
  );

  const camoAlphaUrban = makeCamoTexture(
    '#7c8287',
    [
      { color: '#535a61', count: 36, minR: 10, maxR: 26 },
      { color: '#9ca3a8', count: 32, minR: 8, maxR: 20 },
      { color: '#373d42', count: 18, minR: 8, maxR: 15 },
    ],
    maxAniso,
    true
  );

  const camoShadowOlive = makeCamoTexture(
    '#2a3326',
    [
      { color: '#181c17', count: 44, minR: 12, maxR: 30 },
      { color: '#3b4734', count: 32, minR: 10, maxR: 22 },
      { color: '#111411', count: 24, minR: 8, maxR: 16 },
    ],
    maxAniso
  );

  const camoShadowCharcoal = makeCamoTexture(
    '#24282e',
    [
      { color: '#14171a', count: 48, minR: 10, maxR: 26 },
      { color: '#3a4047', count: 30, minR: 8, maxR: 20 },
      { color: '#2b3328', count: 22, minR: 8, maxR: 16 },
    ],
    maxAniso
  );

  const camoShadowNight = makeCamoTexture(
    '#1b2226',
    [
      { color: '#0f1316', count: 50, minR: 8, maxR: 22 },
      { color: '#2d393f', count: 36, minR: 8, maxR: 18 },
      { color: '#3d2a26', count: 14, minR: 6, maxR: 12 },
    ],
    maxAniso,
    true
  );

  return {
    concrete,
    asphalt,
    sand,
    forestGround,
    metalPlate,
    hazard,
    crateWood,
    bark,
    camoAlphaMulticam,
    camoAlphaSage,
    camoAlphaUrban,
    camoShadowOlive,
    camoShadowCharcoal,
    camoShadowNight,
    dispose: () => {
      concrete.dispose();
      asphalt.dispose();
      sand.dispose();
      forestGround.dispose();
      metalPlate.dispose();
      hazard.dispose();
      crateWood.dispose();
      bark.dispose();
      camoAlphaMulticam.dispose();
      camoAlphaSage.dispose();
      camoAlphaUrban.dispose();
      camoShadowOlive.dispose();
      camoShadowCharcoal.dispose();
      camoShadowNight.dispose();
    },
  };
}
