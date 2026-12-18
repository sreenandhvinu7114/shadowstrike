import * as THREE from 'three';
import { VehicleKind } from '../types';

export interface VehicleStats {
  kind: VehicleKind;
  name: string;
  maxSpeed: number; // m/s
  reverseSpeed: number;
  accel: number;
  brakeDecel: number;
  turnRate: number; // rad/s
  maxHp: number;
  collisionRadius: number;
  hasWeapon: boolean;
  fireInterval: number;
  weaponDamage: number;
}

export const VEHICLE_STATS: Record<VehicleKind, VehicleStats> = {
  buggy: {
    kind: 'buggy',
    name: 'Recon Assault Buggy',
    maxSpeed: 28,
    reverseSpeed: 12,
    accel: 22,
    brakeDecel: 34,
    turnRate: 2.35,
    maxHp: 280,
    collisionRadius: 2.0,
    hasWeapon: true,
    fireInterval: 0.12,
    weaponDamage: 24,
  },
  interceptor: {
    kind: 'interceptor',
    name: 'Strike Interceptor',
    maxSpeed: 34,
    reverseSpeed: 14,
    accel: 26,
    brakeDecel: 40,
    turnRate: 2.6,
    maxHp: 240,
    collisionRadius: 2.1,
    hasWeapon: false,
    fireInterval: 0,
    weaponDamage: 0,
  },
  apc: {
    kind: 'apc',
    name: 'Valkyrie Armored APC',
    maxSpeed: 21,
    reverseSpeed: 10,
    accel: 15,
    brakeDecel: 30,
    turnRate: 1.75,
    maxHp: 520,
    collisionRadius: 2.55,
    hasWeapon: true,
    fireInterval: 0.24,
    weaponDamage: 42,
  },
};

export interface VehicleModel {
  root: THREE.Group;
  wheels: THREE.Mesh[];
  frontWheelPivots: THREE.Group[];
  turretGroup: THREE.Group | null;
  muzzlePoint: THREE.Object3D;
  hitMeshes: THREE.Mesh[];
  dispose: () => void;
}

export function buildVehicleModel(
  kind: VehicleKind,
  vehicleId: string,
  accentHex?: number
): VehicleModel {
  const root = new THREE.Group();
  const wheels: THREE.Mesh[] = [];
  const frontWheelPivots: THREE.Group[] = [];
  const hitMeshes: THREE.Mesh[] = [];

  const primaryColor =
    accentHex ??
    (kind === 'buggy' ? 0x8b7355 : kind === 'interceptor' ? 0x1e293b : 0x3f4a3c);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: primaryColor,
    roughness: kind === 'interceptor' ? 0.32 : 0.62,
    metalness: kind === 'interceptor' ? 0.65 : 0.35,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x181c24,
    roughness: 0.45,
    metalness: 0.72,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x121418,
    roughness: 0.9,
    metalness: 0.08,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.15,
    metalness: 0.85,
    transparent: true,
    opacity: 0.55,
  });
  const headlightMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
  const taillightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentHex ?? 0xf59e0b,
    roughness: 0.4,
    metalness: 0.5,
  });

  const registerHit = (mesh: THREE.Mesh) => {
    mesh.userData = { vehicleId };
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    hitMeshes.push(mesh);
  };

  const addWheel = (x: number, y: number, z: number, radius: number, width: number, isFront: boolean) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    const geo = new THREE.CylinderGeometry(radius, radius, width, 16);
    geo.rotateZ(Math.PI / 2);
    const tire = new THREE.Mesh(geo, tireMat);
    tire.castShadow = true;
    const hubGeo = new THREE.CylinderGeometry(radius * 0.52, radius * 0.52, width + 0.03, 10);
    hubGeo.rotateZ(Math.PI / 2);
    const hub = new THREE.Mesh(hubGeo, darkMetalMat);
    tire.add(hub);
    pivot.add(tire);
    root.add(pivot);
    wheels.push(tire);
    if (isFront) frontWheelPivots.push(pivot);
  };

  let turretGroup: THREE.Group | null = null;
  const muzzlePoint = new THREE.Object3D();

  if (kind === 'buggy') {
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.52, 3.8), bodyMat);
    chassis.position.set(0, 0.65, 0);
    registerHit(chassis);
    root.add(chassis);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.35, 1.3), bodyMat);
    hood.position.set(0, 0.98, 1.05);
    hood.rotation.x = 0.14;
    registerHit(hood);
    root.add(hood);

    // Roll cage pillars
    const cagePosts: Array<[number, number, number, number]> = [
      [-0.82, 1.4, 0.35, 0],
      [0.82, 1.4, 0.35, 0],
      [-0.82, 1.38, -0.95, 0],
      [0.82, 1.38, -0.95, 0],
    ];
    cagePosts.forEach(([px, py, pz]) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.1, 8), darkMetalMat);
      post.position.set(px, py, pz);
      root.add(post);
    });
    const roofRack = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.1, 1.45), darkMetalMat);
    roofRack.position.set(0, 1.92, -0.3);
    registerHit(roofRack);
    root.add(roofRack);

    // Roof MG Turret
    turretGroup = new THREE.Group();
    turretGroup.position.set(0, 2.02, -0.25);
    const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.2, 10), darkMetalMat);
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.72), darkMetalMat);
    receiver.position.set(0, 0.16, 0.12);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.85, 8), darkMetalMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.16, 0.78);
    muzzlePoint.position.set(0, 0.16, 1.25);
    turretGroup.add(mount, receiver, barrel, muzzlePoint);
    root.add(turretGroup);

    // Lights
    [-0.62, 0.62].forEach((lx) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.06), headlightMat);
      hl.position.set(lx, 0.74, 1.91);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.06), taillightMat);
      tl.position.set(lx, 0.76, -1.91);
      root.add(hl, tl);
    });

    addWheel(-1.05, 0.44, 1.25, 0.44, 0.34, true);
    addWheel(1.05, 0.44, 1.25, 0.44, 0.34, true);
    addWheel(-1.05, 0.44, -1.25, 0.44, 0.38, false);
    addWheel(1.05, 0.44, -1.25, 0.44, 0.38, false);
  } else if (kind === 'interceptor') {
    const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.56, 4.35), bodyMat);
    lowerHull.position.set(0, 0.56, 0);
    registerHit(lowerHull);
    root.add(lowerHull);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.58, 4.37), accentMat);
    stripe.position.set(0, 0.57, 0);
    root.add(stripe);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.54, 2.05), darkMetalMat);
    cabin.position.set(0, 1.06, -0.2);
    registerHit(cabin);
    root.add(cabin);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.42, 0.12), glassMat);
    windshield.position.set(0, 1.05, 0.85);
    windshield.rotation.x = -0.45;
    root.add(windshield);

    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.1, 0.38), accentMat);
    spoiler.position.set(0, 1.08, -1.96);
    root.add(spoiler);
    [-0.7, 0.7].forEach((sx) => {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.28, 0.2), darkMetalMat);
      strut.position.set(sx, 0.92, -1.96);
      root.add(strut);
    });

    [-0.72, 0.72].forEach((lx) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.06), headlightMat);
      hl.position.set(lx, 0.62, 2.18);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.06), taillightMat);
      tl.position.set(lx, 0.68, -2.18);
      root.add(hl, tl);
    });

    muzzlePoint.position.set(0, 1.0, 2.1);
    root.add(muzzlePoint);

    addWheel(-1.02, 0.38, 1.38, 0.38, 0.32, true);
    addWheel(1.02, 0.38, 1.38, 0.38, 0.32, true);
    addWheel(-1.02, 0.38, -1.38, 0.38, 0.34, false);
    addWheel(1.02, 0.38, -1.38, 0.38, 0.34, false);
  } else {
    // Armored Valkyrie APC
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.55, 1.15, 5.15), bodyMat);
    hull.position.set(0, 1.08, 0);
    registerHit(hull);
    root.add(hull);

    const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.45, 4.1), darkMetalMat);
    upperDeck.position.set(0, 1.82, -0.2);
    registerHit(upperDeck);
    root.add(upperDeck);

    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.62, 0.42, 0.4), darkMetalMat);
    bumper.position.set(0, 0.72, 2.65);
    registerHit(bumper);
    root.add(bumper);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.24, 0.12), glassMat);
    visor.position.set(0, 1.48, 2.58);
    root.add(visor);

    // Armored Autocannon Turret
    turretGroup = new THREE.Group();
    turretGroup.position.set(0, 2.08, 0.15);
    const turretBase = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.82, 0.48, 12), bodyMat);
    turretBase.position.y = 0.24;
    registerHit(turretBase);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 1.65, 10), darkMetalMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.28, 1.1);
    muzzlePoint.position.set(0, 0.28, 1.98);
    turretGroup.add(turretBase, barrel, muzzlePoint);
    root.add(turretGroup);

    [-0.9, 0.9].forEach((lx) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.06), headlightMat);
      hl.position.set(lx, 1.05, 2.6);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.06), taillightMat);
      tl.position.set(lx, 1.1, -2.59);
      root.add(hl, tl);
    });

    addWheel(-1.28, 0.52, 1.7, 0.52, 0.42, true);
    addWheel(1.28, 0.52, 1.7, 0.52, 0.42, true);
    addWheel(-1.28, 0.52, 0.0, 0.52, 0.42, false);
    addWheel(1.28, 0.52, 0.0, 0.52, 0.42, false);
    addWheel(-1.28, 0.52, -1.7, 0.52, 0.42, false);
    addWheel(1.28, 0.52, -1.7, 0.52, 0.42, false);
  }

  return {
    root,
    wheels,
    frontWheelPivots,
    turretGroup,
    muzzlePoint,
    hitMeshes,
    dispose: () => {
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material?.dispose();
        }
      });
    },
  };
}
