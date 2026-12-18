import * as THREE from 'three';
import { ProceduralTextureSet } from './textures';

export type EnemyArchetype = 'rifleman' | 'heavy' | 'sniper' | 'boss' | 'ally' | 'player';

export interface SoldierAppearance {
  signature: string;
  skinTone: number;
  faceScaleX: number;
  faceScaleZ: number;
  hairStyle: 'buzz' | 'fade' | 'crop' | 'shaved';
  hairColor: number;
  facialHair: 'clean' | 'stubble' | 'full_beard' | 'goatee';
  heightScale: number;
  widthScale: number;
  camoVariant: number; // 0..2 per team
  helmetStyle: 'ops_core' | 'ballistic' | 'cap_headset' | 'boonie';
  eyeFaceGear: 'clear_goggles' | 'tinted_glasses' | 'half_mask' | 'armored_visor' | 'none';
  vestColor: number;
  gearAccentColor: number;
  gloveColor: number;
  bootColor: number;
  pouchCount: number;
  hasShoulderPads: boolean;
  hasShemagh: boolean;
  backpackStyle: 'assault' | 'radio' | 'hydration' | 'satchel' | 'none';
  weaponAccessory: 'suppressor' | 'acog' | 'holo' | 'laser_grip';
}

export interface CharacterModel {
  root: THREE.Group;
  headGroup: THREE.Group;
  headMesh: THREE.Mesh;
  bodyHitbox: THREE.Mesh;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  muzzlePoint: THREE.Object3D;
  appearance: SoldierAppearance;
  dispose: () => void;
}

const SKIN_TONES = [0xf0c7a4, 0xdda478, 0xc38457, 0x99623d, 0x704228, 0x4c2d1b];
const HAIR_COLORS = [0x171412, 0x35251a, 0x5c3c24, 0x8b6b46, 0x5e6268];

const ALPHA_VEST_COLORS = [0x6e6248, 0x4f5642, 0x4d5359];
const SHADOW_VEST_COLORS = [0x222621, 0x1c1e22, 0x2c2e28];

const ALPHA_GLOVE_BOOT = [0x4c4030, 0x3a3f32, 0x232528];
const SHADOW_GLOVE_BOOT = [0x16181b, 0x1e221d, 0x221f1c];

export class AppearanceGenerator {
  private usedSignatures = new Set<string>();
  private counter = 0;

  public next(team: 'alpha' | 'shadow', archetype: EnemyArchetype): SoldierAppearance {
    for (let attempt = 0; attempt < 64; attempt++) {
      const idx = this.counter++;
      const candidate = this.buildCandidate(team, archetype, idx);
      if (!this.usedSignatures.has(candidate.signature)) {
        this.usedSignatures.add(candidate.signature);
        return candidate;
      }
    }
    const fallback = this.buildCandidate(team, archetype, this.counter++);
    this.usedSignatures.add(fallback.signature + '_' + this.counter);
    return fallback;
  }

  private buildCandidate(
    team: 'alpha' | 'shadow',
    archetype: EnemyArchetype,
    seed: number
  ): SoldierAppearance {
    // Player gets the signature iconic Alpha look from asset 1, while teammates & enemies vary uniquely
    const isPlayer = archetype === 'player';

    const r = (offset: number) => {
      const x = Math.sin(seed * 12.9898 + offset * 78.233) * 43758.5453;
      return x - Math.floor(x);
    };

    const pick = <T,>(arr: T[], offset: number): T => arr[Math.floor(r(offset) * arr.length) % arr.length];

    const skinTone = isPlayer ? SKIN_TONES[1] : pick(SKIN_TONES, 1);
    const faceScaleX = isPlayer ? 1.0 : 0.92 + r(2) * 0.16;
    const faceScaleZ = isPlayer ? 1.0 : 0.92 + r(3) * 0.16;
    const hairStyle = isPlayer ? 'buzz' : pick(['buzz', 'fade', 'crop', 'shaved'] as const, 4);
    const hairColor = isPlayer ? HAIR_COLORS[1] : pick(HAIR_COLORS, 5);
    const facialHair = isPlayer ? 'stubble' : pick(['clean', 'stubble', 'full_beard', 'goatee'] as const, 6);

    const baseHeight = archetype === 'boss' ? 1.12 : archetype === 'heavy' ? 1.06 : 1.0;
    const heightScale = isPlayer ? 1.02 : baseHeight * (0.95 + r(7) * 0.11);
    const baseWidth = archetype === 'boss' ? 1.15 : archetype === 'heavy' ? 1.12 : 1.0;
    const widthScale = isPlayer ? 1.04 : baseWidth * (0.93 + r(8) * 0.14);

    const camoVariant = isPlayer ? 0 : Math.floor(r(9) * 3);

    const helmetChoices: SoldierAppearance['helmetStyle'][] =
      team === 'alpha'
        ? ['ops_core', 'cap_headset', 'boonie', 'ballistic']
        : ['ballistic', 'ops_core', 'cap_headset', 'boonie'];
    const helmetStyle = isPlayer
      ? 'ops_core'
      : archetype === 'sniper'
        ? 'boonie'
        : archetype === 'heavy' || archetype === 'boss'
          ? 'ballistic'
          : pick(helmetChoices, 10);

    const eyeChoices: SoldierAppearance['eyeFaceGear'][] =
      team === 'alpha'
        ? ['clear_goggles', 'tinted_glasses', 'none', 'clear_goggles']
        : ['half_mask', 'armored_visor', 'tinted_glasses', 'half_mask'];
    const eyeFaceGear = isPlayer
      ? 'clear_goggles'
      : archetype === 'boss'
        ? 'armored_visor'
        : pick(eyeChoices, 11);

    const vestColor = isPlayer
      ? ALPHA_VEST_COLORS[0]
      : pick(team === 'alpha' ? ALPHA_VEST_COLORS : SHADOW_VEST_COLORS, 12);
    const gearAccentColor = team === 'alpha' ? 0x7c6f52 : 0x1a1d21;
    const gloveColor = isPlayer
      ? ALPHA_GLOVE_BOOT[0]
      : pick(team === 'alpha' ? ALPHA_GLOVE_BOOT : SHADOW_GLOVE_BOOT, 13);
    const bootColor = isPlayer
      ? ALPHA_GLOVE_BOOT[0]
      : pick(team === 'alpha' ? ALPHA_GLOVE_BOOT : SHADOW_GLOVE_BOOT, 14);

    const pouchCount = isPlayer ? 3 : 2 + Math.floor(r(15) * 3);
    const hasShoulderPads = archetype === 'heavy' || archetype === 'boss' || r(16) > 0.65;
    const hasShemagh = !isPlayer && r(17) > 0.55;
    const backpackStyle = isPlayer
      ? 'radio'
      : pick(['assault', 'radio', 'hydration', 'satchel', 'none'] as const, 18);
    const weaponAccessory = isPlayer
      ? 'holo'
      : archetype === 'sniper'
        ? 'acog'
        : pick(['suppressor', 'acog', 'holo', 'laser_grip'] as const, 19);

    const signature = [
      team,
      skinTone,
      hairStyle,
      facialHair,
      camoVariant,
      helmetStyle,
      eyeFaceGear,
      vestColor,
      backpackStyle,
      weaponAccessory,
    ].join('|');

    return {
      signature,
      skinTone,
      faceScaleX,
      faceScaleZ,
      hairStyle,
      hairColor,
      facialHair,
      heightScale,
      widthScale,
      camoVariant,
      helmetStyle,
      eyeFaceGear,
      vestColor,
      gearAccentColor,
      gloveColor,
      bootColor,
      pouchCount,
      hasShoulderPads,
      hasShemagh,
      backpackStyle,
      weaponAccessory,
    };
  }
}

export function buildCharacterModel(
  archetype: EnemyArchetype,
  actorId: string,
  textures?: ProceduralTextureSet,
  appearanceOverride?: SoldierAppearance
): CharacterModel {
  const team: 'alpha' | 'shadow' = archetype === 'ally' || archetype === 'player' ? 'alpha' : 'shadow';
  const appearance =
    appearanceOverride ?? new AppearanceGenerator().next(team, archetype);

  const root = new THREE.Group();

  const camoMap = textures
    ? team === 'alpha'
      ? [textures.camoAlphaMulticam, textures.camoAlphaSage, textures.camoAlphaUrban][
          appearance.camoVariant % 3
        ]
      : [textures.camoShadowOlive, textures.camoShadowCharcoal, textures.camoShadowNight][
          appearance.camoVariant % 3
        ]
    : null;

  const uniformMat = new THREE.MeshStandardMaterial({
    color: camoMap ? 0xffffff : team === 'alpha' ? 0x7d7657 : 0x262d24,
    map: camoMap ?? undefined,
    roughness: 0.86,
    metalness: 0.04,
  });

  const vestMat = new THREE.MeshStandardMaterial({
    color: appearance.vestColor,
    roughness: 0.72,
    metalness: 0.14,
  });

  const padMat = new THREE.MeshStandardMaterial({
    color: appearance.gearAccentColor,
    roughness: 0.52,
    metalness: 0.35,
  });

  const gloveMat = new THREE.MeshStandardMaterial({
    color: appearance.gloveColor,
    roughness: 0.75,
    metalness: 0.08,
  });

  const bootMat = new THREE.MeshStandardMaterial({
    color: appearance.bootColor,
    roughness: 0.65,
    metalness: 0.12,
  });

  const skinMat = new THREE.MeshStandardMaterial({
    color: appearance.skinTone,
    roughness: 0.68,
    metalness: 0.02,
  });

  const hairMat = new THREE.MeshStandardMaterial({
    color: appearance.hairColor,
    roughness: 0.92,
    metalness: 0.02,
  });

  const visorMat = new THREE.MeshPhysicalMaterial({
    color: team === 'alpha' ? 0x9bd1f2 : archetype === 'boss' ? 0x991b1b : 0x181c24,
    emissive: team === 'alpha' ? 0x112a3d : archetype === 'boss' ? 0x450a0a : 0x05070a,
    emissiveIntensity: 0.35,
    roughness: 0.12,
    metalness: 0.45,
    clearcoat: 1.0,
    transparent: appearance.eyeFaceGear === 'clear_goggles',
    opacity: appearance.eyeFaceGear === 'clear_goggles' ? 0.68 : 1.0,
  });

  const gunMat = new THREE.MeshStandardMaterial({
    color: 0x181b20,
    roughness: 0.28,
    metalness: 0.88,
  });

  const wScale = appearance.widthScale;

  // --- LEGS (Anatomical Thighs, Knee Pads, Shins, Lugged Combat Boots) ---
  const makeLeg = (xOffset: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOffset * wScale, 0.86, 0);

    const thigh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.105 * wScale, 0.088 * wScale, 0.44, 10),
      uniformMat
    );
    thigh.position.y = -0.21;
    thigh.castShadow = true;

    const cargoPocket = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.16, 0.13),
      uniformMat
    );
    cargoPocket.position.set(xOffset < 0 ? -0.09 * wScale : 0.09 * wScale, -0.24, 0);

    const kneePad = new THREE.Mesh(
      new THREE.CylinderGeometry(0.078 * wScale, 0.078 * wScale, 0.11, 10),
      padMat
    );
    kneePad.position.set(0, -0.44, 0.03);
    kneePad.castShadow = true;

    const shin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.084 * wScale, 0.068 * wScale, 0.38, 10),
      uniformMat
    );
    shin.position.y = -0.62;
    shin.castShadow = true;

    const bootShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.074 * wScale, 0.076 * wScale, 0.16, 10),
      bootMat
    );
    bootShaft.position.set(0, -0.76, 0.01);

    const bootFoot = new THREE.Mesh(
      new THREE.BoxGeometry(0.145 * wScale, 0.1, 0.27),
      bootMat
    );
    bootFoot.position.set(0, -0.82, 0.05);
    bootFoot.castShadow = true;

    pivot.add(thigh, cargoPocket, kneePad, shin, bootShaft, bootFoot);
    return pivot;
  };

  const leftLegPivot = makeLeg(-0.125);
  const rightLegPivot = makeLeg(0.125);
  root.add(leftLegPivot, rightLegPivot);

  // --- PELVIS, WAIST BELT & HOLSTER ---
  const pelvis = new THREE.Mesh(
    new THREE.CylinderGeometry(0.19 * wScale, 0.175 * wScale, 0.22, 12),
    uniformMat
  );
  pelvis.position.set(0, 0.9, 0);
  pelvis.castShadow = true;

  const belt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.205 * wScale, 0.205 * wScale, 0.075, 12),
    padMat
  );
  belt.position.set(0, 0.98, 0);

  const dropHolster = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.18, 0.11), padMat);
  dropHolster.position.set(0.19 * wScale, 0.72, 0.02);
  root.add(pelvis, belt, dropHolster);

  // --- TORSO, BULLETPROOF VEST & MAG POUCHES ---
  const chest = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22 * wScale, 0.185 * wScale, 0.5, 12),
    uniformMat
  );
  chest.scale.set(1, 1, 0.68);
  chest.position.set(0, 1.21, 0);
  chest.castShadow = true;
  root.add(chest);

  const plateCarrier = new THREE.Mesh(
    new THREE.BoxGeometry(0.39 * wScale, 0.41, 0.26 * wScale),
    vestMat
  );
  plateCarrier.position.set(0, 1.22, 0);
  plateCarrier.castShadow = true;
  root.add(plateCarrier);

  // Front Ammo Pouches
  const pouchW = 0.075;
  const startX = -((appearance.pouchCount - 1) * 0.095) / 2;
  for (let i = 0; i < appearance.pouchCount; i++) {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(pouchW, 0.13, 0.065), padMat);
    pouch.position.set(startX + i * 0.095, 1.13, 0.145 * wScale);
    root.add(pouch);
  }

  // Team Shoulder / Chest Patch for instant visual identification
  const patchMat = new THREE.MeshStandardMaterial({
    color: team === 'alpha' ? 0xd97706 : 0x7f1d1d,
    roughness: 0.6,
    metalness: 0.1,
  });
  const chestPatch = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.055, 0.02), patchMat);
  chestPatch.position.set(0, 1.33, 0.135 * wScale);
  root.add(chestPatch);

  if (appearance.hasShoulderPads) {
    [-1, 1].forEach((side) => {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.18), vestMat);
      sp.position.set(side * 0.25 * wScale, 1.39, 0);
      root.add(sp);
    });
  }

  if (appearance.hasShemagh) {
    const scarf = new THREE.Mesh(
      new THREE.TorusGeometry(0.125, 0.042, 8, 14),
      padMat
    );
    scarf.rotation.x = Math.PI / 2;
    scarf.position.set(0, 1.47, 0);
    root.add(scarf);
  }

  // --- VARIED BACKPACK ---
  if (appearance.backpackStyle !== 'none') {
    const bpW = appearance.backpackStyle === 'satchel' ? 0.24 : 0.29;
    const bpH = appearance.backpackStyle === 'hydration' ? 0.38 : 0.34;
    const bpD = appearance.backpackStyle === 'assault' ? 0.16 : 0.12;
    const pack = new THREE.Mesh(new THREE.BoxGeometry(bpW, bpH, bpD), vestMat);
    pack.position.set(0, 1.22, -0.17 * wScale);
    pack.castShadow = true;
    root.add(pack);

    if (appearance.backpackStyle === 'radio') {
      const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.36, 6), gunMat);
      antenna.position.set(-0.1, 1.54, -0.18 * wScale);
      root.add(antenna);
    }
  }

  // --- NECK, REALISTIC ANATOMICAL HEAD, FACE, HAIR & HELMET ---
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.12, 10), skinMat);
  neck.position.set(0, 1.49, 0);
  root.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.63, 0);

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.122, 16, 14), skinMat);
  headMesh.scale.set(0.88 * appearance.faceScaleX, 1.08, 0.96 * appearance.faceScaleZ);
  headMesh.castShadow = true;

  // Jaw & Nose Bridge for realistic human facial silhouette
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.13 * appearance.faceScaleX, 0.09, 0.12), skinMat);
  jaw.position.set(0, -0.055, 0.025);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.048, 0.036), skinMat);
  nose.position.set(0, -0.005, 0.115 * appearance.faceScaleZ);
  const earsL = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.055, 0.038), skinMat);
  earsL.position.set(-0.112 * appearance.faceScaleX, 0, -0.01);
  const earsR = earsL.clone();
  earsR.position.x = 0.112 * appearance.faceScaleX;

  // Subtle eyes & eyebrows
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1e1b18, roughness: 0.3 });
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), eyeMat);
  eyeL.position.set(-0.042, 0.022, 0.104 * appearance.faceScaleZ);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.042;

  headGroup.add(headMesh, jaw, nose, earsL, earsR, eyeL, eyeR);

  // Hairstyle
  if (appearance.hairStyle !== 'shaved') {
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.125, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat
    );
    hairCap.scale.set(0.89 * appearance.faceScaleX, appearance.hairStyle === 'crop' ? 1.12 : 1.05, 0.98 * appearance.faceScaleZ);
    hairCap.position.y = 0.012;
    headGroup.add(hairCap);
  }

  // Facial Hair
  if (appearance.facialHair === 'full_beard' || appearance.facialHair === 'stubble') {
    const beard = new THREE.Mesh(
      new THREE.BoxGeometry(0.145 * appearance.faceScaleX, 0.085, 0.11),
      hairMat
    );
    beard.position.set(0, -0.068, 0.032);
    headGroup.add(beard);
  } else if (appearance.facialHair === 'goatee') {
    const goatee = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.06, 0.05), hairMat);
    goatee.position.set(0, -0.075, 0.075);
    headGroup.add(goatee);
  }

  // Helmet / Headwear Style
  if (appearance.helmetStyle === 'ops_core' || appearance.helmetStyle === 'ballistic') {
    const isFull = appearance.helmetStyle === 'ballistic';
    const helmetMat = isFull ? padMat : uniformMat;
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(isFull ? 0.148 : 0.14, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
      helmetMat
    );
    shell.position.y = 0.025;
    shell.castShadow = true;
    const nvgMount = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.03), gunMat);
    nvgMount.position.set(0, 0.095, 0.125);
    const headsetL = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.035, 10), padMat);
    headsetL.rotation.z = Math.PI / 2;
    headsetL.position.set(-0.132, 0.01, 0);
    const headsetR = headsetL.clone();
    headsetR.position.x = 0.132;
    headGroup.add(shell, nvgMount, headsetL, headsetR);
  } else if (appearance.helmetStyle === 'cap_headset') {
    const capCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
      uniformMat
    );
    capCrown.position.y = 0.032;
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.016, 0.11), uniformMat);
    brim.position.set(0, 0.055, 0.12);
    const headsetL = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.035, 10), padMat);
    headsetL.rotation.z = Math.PI / 2;
    headsetL.position.set(-0.126, 0.005, 0);
    const headsetR = headsetL.clone();
    headsetR.position.x = 0.126;
    headGroup.add(capCrown, brim, headsetL, headsetR);
  } else {
    // Boonie Recon Hat
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.125, 0.09, 14), uniformMat);
    crown.position.y = 0.095;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.22, 0.015, 16), uniformMat);
    brim.position.y = 0.055;
    headGroup.add(crown, brim);
  }

  // Eye & Face Protection
  if (appearance.eyeFaceGear === 'clear_goggles' || appearance.eyeFaceGear === 'tinted_glasses') {
    const goggle = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.052, 0.045), visorMat);
    goggle.position.set(0, 0.028, 0.11);
    headGroup.add(goggle);
  } else if (appearance.eyeFaceGear === 'half_mask') {
    const mask = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.095, 0.095), padMat);
    mask.position.set(0, -0.05, 0.068);
    const goggle = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.052, 0.045), visorMat);
    goggle.position.set(0, 0.028, 0.11);
    headGroup.add(mask, goggle);
  } else if (appearance.eyeFaceGear === 'armored_visor') {
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.075, 0.055), visorMat);
    visor.position.set(0, 0.022, 0.115);
    const respirator = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.09, 10), gunMat);
    respirator.rotation.x = Math.PI / 2;
    respirator.position.set(0, -0.055, 0.095);
    headGroup.add(visor, respirator);
  }

  // Tag all head meshes as headshot hitbox
  headGroup.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.userData = { actorId, hitZone: 'head' };
    }
  });
  root.add(headGroup);

  // --- ARMS, TACTICAL GLOVES & ASSAULT RIFLE ---
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.26 * wScale, 1.38, 0);
  const lUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.06, 0.24, 9), uniformMat);
  lUpper.position.set(0, -0.11, 0.05);
  lUpper.rotation.x = -0.6;
  const lFore = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.24, 9), uniformMat);
  lFore.position.set(0.06, -0.22, 0.2);
  lFore.rotation.x = -1.2;
  const lGlove = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.075, 0.09), gloveMat);
  lGlove.position.set(0.11, -0.25, 0.34);
  leftArmPivot.add(lUpper, lFore, lGlove);
  root.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.26 * wScale, 1.38, 0);
  const rUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.06, 0.24, 9), uniformMat);
  rUpper.position.set(0, -0.11, 0.06);
  rUpper.rotation.x = -0.75;
  const rFore = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.24, 9), uniformMat);
  rFore.position.set(-0.04, -0.22, 0.22);
  rFore.rotation.x = -1.25;
  const rGlove = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.075, 0.09), gloveMat);
  rGlove.position.set(-0.07, -0.23, 0.33);

  // Modern Assault Rifle with varied accessories
  const gunLen = archetype === 'sniper' ? 0.94 : archetype === 'heavy' ? 0.8 : 0.68;
  const rifleReceiver = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.085, 0.34), gunMat);
  rifleReceiver.position.set(-0.08, -0.2, 0.42);
  rifleReceiver.castShadow = true;

  const rifleBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.018, gunLen * 0.56, 10),
    gunMat
  );
  rifleBarrel.rotation.x = Math.PI / 2;
  rifleBarrel.position.set(-0.08, -0.19, 0.42 + gunLen * 0.45);

  const rifleStock = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.09, 0.19), padMat);
  rifleStock.position.set(-0.08, -0.21, 0.2);

  const rifleMag = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.14, 0.06), padMat);
  rifleMag.position.set(-0.08, -0.29, 0.45);
  rifleMag.rotation.x = 0.18;

  const optic = new THREE.Mesh(
    new THREE.BoxGeometry(0.042, 0.042, appearance.weaponAccessory === 'acog' ? 0.14 : 0.075),
    gunMat
  );
  optic.position.set(-0.08, -0.135, 0.41);

  rightArmPivot.add(rUpper, rFore, rGlove, rifleReceiver, rifleBarrel, rifleStock, rifleMag, optic);

  if (appearance.weaponAccessory === 'suppressor') {
    const supp = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 10), padMat);
    supp.rotation.x = Math.PI / 2;
    supp.position.set(-0.08, -0.19, 0.42 + gunLen * 0.72);
    rightArmPivot.add(supp);
  }

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(-0.08, -0.19, 0.42 + gunLen * 0.75);
  rightArmPivot.add(muzzlePoint);
  root.add(rightArmPivot);

  // Body Hitbox for reliable raycasting
  const bodyHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(0.58 * wScale, 1.44, 0.42 * wScale),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  bodyHitbox.position.set(0, 0.73, 0);
  root.add(bodyHitbox);

  [pelvis, belt, chest, plateCarrier, neck, bodyHitbox].forEach((m) => {
    m.userData = { actorId, hitZone: 'body' };
  });

  root.scale.set(1, appearance.heightScale, 1);

  return {
    root,
    headGroup,
    headMesh,
    bodyHitbox,
    leftLegPivot,
    rightLegPivot,
    rightArmPivot,
    leftArmPivot,
    muzzlePoint,
    appearance,
    dispose: () => {
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material.dispose();
        }
      });
    },
  };
}
