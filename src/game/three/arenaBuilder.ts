import * as THREE from 'three';
import {
  BiomeId,
  GameMode,
  MissionObjectiveType,
  TimeOfDay,
  VehicleKind,
  WeatherType,
} from '../types';
import { ProceduralTextureSet } from './textures';

export interface ColliderBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  mesh?: THREE.Object3D;
}

export interface ExplosiveBarrel {
  id: string;
  mesh: THREE.Group;
  hitbox: THREE.Mesh;
  position: THREE.Vector3;
  hp: number;
  exploded: boolean;
}

export interface DestructibleTarget {
  id: string;
  label: string;
  mesh: THREE.Group;
  hitbox: THREE.Mesh;
  position: THREE.Vector3;
  hp: number;
  maxHp: number;
  destroyed: boolean;
}

export interface SniperTarget {
  id: string;
  mesh: THREE.Group;
  hitbox: THREE.Mesh;
  basePos: THREE.Vector3;
  moveAmplitude: number;
  moveSpeed: number;
  phase: number;
  points: number;
  active: boolean;
  respawnTimer: number;
}

export interface PickupItem {
  id: string;
  kind: 'health' | 'armor' | 'ammo';
  mesh: THREE.Group;
  position: THREE.Vector3;
  active: boolean;
  respawnTimer: number;
}

export interface VehicleSpawnDef {
  x: number;
  z: number;
  rotY: number;
  kind: VehicleKind;
}

export interface CtfBasesArena {
  alphaBase: THREE.Vector3;
  shadowBase: THREE.Vector3;
  alphaFlagMesh: THREE.Group;
  shadowFlagMesh: THREE.Group;
}

export interface ConquestZoneArena {
  id: string;
  label: string;
  position: THREE.Vector3;
  ringMesh: THREE.Mesh;
  beaconMesh: THREE.Mesh;
  owner: 'neutral' | 'alpha' | 'shadow';
  progress: number; // -100 (shadow) .. +100 (alpha)
}

export interface BuiltArena {
  worldGroup: THREE.Group;
  colliders: ColliderBox[];
  raycastWorldMeshes: THREE.Object3D[];
  barrels: ExplosiveBarrel[];
  missionTargets: DestructibleTarget[];
  sniperTargets: SniperTarget[];
  pickups: PickupItem[];
  vehicleSpawns: VehicleSpawnDef[];
  raceCheckpoints: THREE.Vector3[];
  raceGates: THREE.Group[];
  ctfBases: CtfBasesArena | null;
  conquestZones: ConquestZoneArena[];
  secureZonePos: THREE.Vector3 | null;
  secureZoneRing: THREE.Mesh | null;
  enemySpawns: THREE.Vector3[];
  allySpawns: THREE.Vector3[];
  playerSpawn: THREE.Vector3;
  coverPoints: THREE.Vector3[];
  arenaRadius: number;
  groundHeightAt: (x: number, z: number) => number;
  updateAtmosphere: (time: number, dt: number) => void;
  dispose: () => void;
}

export interface ArenaBuildOptions {
  biome: BiomeId;
  timeOfDay: TimeOfDay;
  weather: WeatherType;
  mode: GameMode;
  objectiveType?: MissionObjectiveType;
  targetCount?: number;
  textures: ProceduralTextureSet;
  scene: THREE.Scene;
  isSoftwareGl: boolean;
  particleScale: number;
}

function makeGroundHeightFn(biome: BiomeId): (x: number, z: number) => number {
  return (x: number, z: number) => {
    const dist = Math.hypot(x, z);
    // Keep playable center & perimeter racing ring smooth for responsive driving & combat
    const outerRise = Math.max(0, dist - 74) * 0.28;
    const wave =
      biome === 'forest_outpost'
        ? Math.sin(x * 0.05) * Math.cos(z * 0.05) * 0.9 + outerRise
        : biome === 'desert_compound'
          ? Math.sin(x * 0.035 + 1) * Math.cos(z * 0.04) * 0.75 + outerRise * 1.35
          : outerRise * 0.85;
    if (dist > 45 && dist < 64) {
      return outerRise * 0.2;
    }
    return dist < 72 ? (biome === 'forest_outpost' || biome === 'desert_compound' ? wave * 0.45 : 0) : wave;
  };
}

export function buildArena(opts: ArenaBuildOptions): BuiltArena {
  const {
    biome,
    timeOfDay,
    weather,
    mode,
    objectiveType,
    targetCount = 0,
    textures,
    scene,
    isSoftwareGl,
    particleScale,
  } = opts;

  const worldGroup = new THREE.Group();
  const colliders: ColliderBox[] = [];
  const raycastWorldMeshes: THREE.Object3D[] = [];
  const barrels: ExplosiveBarrel[] = [];
  const missionTargets: DestructibleTarget[] = [];
  const sniperTargets: SniperTarget[] = [];
  const pickups: PickupItem[] = [];
  const coverPoints: THREE.Vector3[] = [];
  const enemySpawns: THREE.Vector3[] = [];
  const allySpawns: THREE.Vector3[] = [];
  const vehicleSpawns: VehicleSpawnDef[] = [];
  const raceCheckpoints: THREE.Vector3[] = [];
  const raceGates: THREE.Group[] = [];
  const conquestZones: ConquestZoneArena[] = [];
  let ctfBases: CtfBasesArena | null = null;

  const arenaRadius = 70;
  const groundHeightAt = makeGroundHeightFn(biome);

  // Sky, Lighting & Fog Palette per Biome + TimeOfDay
  const isNight = timeOfDay === 'night';
  const skyColors: Record<BiomeId, { day: number; night: number; fogDay: number; fogNight: number }> = {
    abandoned_city: { day: 0x8ea2b3, night: 0x0b101b, fogDay: 0x8a9aa8, fogNight: 0x0c1220 },
    military_base: { day: 0x7da4c4, night: 0x08101c, fogDay: 0x829bb0, fogNight: 0x09111d },
    forest_outpost: { day: 0x839c93, night: 0x07120e, fogDay: 0x788e85, fogNight: 0x091510 },
    desert_compound: { day: 0xd9a86c, night: 0x151118, fogDay: 0xc9965c, fogNight: 0x18131b },
    industrial_refinery: { day: 0x76828e, night: 0x0b0d14, fogDay: 0x6f7a85, fogNight: 0x0e111a },
    training_grounds: { day: 0x85a9c7, night: 0x0a1019, fogDay: 0x7e9cb5, fogNight: 0x0c131f },
  };

  const palette = skyColors[biome];
  const bgHex = isNight ? palette.night : palette.day;
  const fogHex = isNight ? palette.fogNight : palette.fogDay;
  const fogDensity =
    weather === 'fog' ? 0.022 : weather === 'dust' ? 0.017 : weather === 'rain' ? 0.014 : isNight ? 0.012 : 0.0075;

  scene.background = new THREE.Color(bgHex);
  scene.fog = new THREE.FogExp2(fogHex, fogDensity);

  // 3-Point Outdoor Lighting Rig
  const hemiLight = new THREE.HemisphereLight(
    isNight ? 0x3b5378 : biome === 'desert_compound' ? 0xffe4b5 : 0xc7def5,
    isNight ? 0x11151c : biome === 'forest_outpost' ? 0x2f3b26 : 0x3d3832,
    isNight ? 0.55 : 0.85
  );
  worldGroup.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(
    isNight ? 0x7ea2d6 : biome === 'desert_compound' ? 0xfff0cc : 0xfff6e5,
    isNight ? 0.85 : 2.1
  );
  sunLight.position.set(isNight ? -45 : 65, isNight ? 70 : 95, isNight ? -40 : 45);
  sunLight.castShadow = !isSoftwareGl;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 5;
  sunLight.shadow.camera.far = 230;
  const d = 82;
  sunLight.shadow.camera.left = -d;
  sunLight.shadow.camera.right = d;
  sunLight.shadow.camera.top = d;
  sunLight.shadow.camera.bottom = -d;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.03;
  worldGroup.add(sunLight);

  const rimLight = new THREE.DirectionalLight(isNight ? 0xf59e0b : 0x9ec5f0, isNight ? 0.35 : 0.45);
  rimLight.position.set(-55, 45, -60);
  worldGroup.add(rimLight);

  // Terrain Mesh (300m x 300m)
  const terrainGeo = new THREE.PlaneGeometry(300, 300, 72, 72);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    posAttr.setY(i, groundHeightAt(vx, vz));
  }
  terrainGeo.computeVertexNormals();

  const groundTex =
    biome === 'desert_compound'
      ? textures.sand
      : biome === 'forest_outpost'
        ? textures.forestGround
        : biome === 'military_base' ||
            biome === 'industrial_refinery' ||
            biome === 'training_grounds'
          ? textures.asphalt
          : textures.concrete;

  const groundMat = new THREE.MeshStandardMaterial({
    map: groundTex,
    roughness: biome === 'military_base' ? 0.72 : 0.92,
    metalness: 0.05,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, groundMat);
  terrainMesh.receiveShadow = true;
  worldGroup.add(terrainMesh);
  raycastWorldMeshes.push(terrainMesh);

  // Shared Materials
  const concreteMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    color: biome === 'desert_compound' ? 0xc29b6c : 0x8f9499,
    roughness: 0.88,
    metalness: 0.06,
  });

  const darkConcreteMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    color: 0x4b5058,
    roughness: 0.85,
    metalness: 0.08,
  });

  const metalMat = new THREE.MeshStandardMaterial({
    map: textures.metalPlate,
    color: 0x626c7a,
    roughness: 0.38,
    metalness: 0.78,
  });

  const rustMetalMat = new THREE.MeshStandardMaterial({
    map: textures.metalPlate,
    color: 0x6f4330,
    roughness: 0.65,
    metalness: 0.55,
  });

  const hazardMat = new THREE.MeshStandardMaterial({
    map: textures.hazard,
    roughness: 0.55,
    metalness: 0.25,
  });

  const crateMat = new THREE.MeshStandardMaterial({
    map: textures.crateWood,
    roughness: 0.82,
    metalness: 0.05,
  });

  const sandbagMat = new THREE.MeshStandardMaterial({
    color: 0x9c8867,
    roughness: 0.95,
    metalness: 0.02,
  });

  // Helper to add solid collider + visual mesh
  const addBoxObstacle = (
    x: number,
    z: number,
    w: number,
    h: number,
    depth: number,
    mat: THREE.Material,
    baseY?: number,
    castShadow = true
  ): THREE.Mesh => {
    const gy = baseY ?? groundHeightAt(x, z);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, depth), mat);
    mesh.position.set(x, gy + h / 2, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    worldGroup.add(mesh);
    raycastWorldMeshes.push(mesh);
    colliders.push({
      minX: x - w / 2,
      maxX: x + w / 2,
      minY: gy,
      maxY: gy + h,
      minZ: z - depth / 2,
      maxZ: z + depth / 2,
      mesh,
    });
    return mesh;
  };

  // Helper: Multi-part Composite Tree (for Forest & Perimeter)
  const barkMat = new THREE.MeshStandardMaterial({ map: textures.bark, roughness: 0.9, metalness: 0.02 });
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x244229, roughness: 0.86, metalness: 0.02 });

  const addPineTree = (x: number, z: number, scale = 1, addCollider = true) => {
    const gy = groundHeightAt(x, z);
    const tree = new THREE.Group();
    tree.position.set(x, gy, z);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28 * scale, 0.42 * scale, 3.6 * scale, 7), barkMat);
    trunk.position.y = 1.8 * scale;
    trunk.castShadow = true;
    tree.add(trunk);

    for (let t = 0; t < 3; t++) {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry((2.4 - t * 0.55) * scale, (3.2 - t * 0.4) * scale, 8),
        pineMat
      );
      cone.position.y = (3.6 + t * 1.8) * scale;
      cone.castShadow = true;
      tree.add(cone);
    }
    worldGroup.add(tree);
    raycastWorldMeshes.push(trunk);

    if (addCollider) {
      colliders.push({
        minX: x - 0.55 * scale,
        maxX: x + 0.55 * scale,
        minY: gy,
        maxY: gy + 5 * scale,
        minZ: z - 0.55 * scale,
        maxZ: z + 0.55 * scale,
      });
    }
  };

  // Helper: Composite Watchtower / Streetlight
  const addLightTower = (x: number, z: number, height = 9, color = 0xffb347) => {
    const gy = groundHeightAt(x, z);
    const tower = new THREE.Group();
    tower.position.set(x, gy, z);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, height, 8), metalMat);
    pole.position.y = height / 2;
    pole.castShadow = true;
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.35, 0.6), darkConcreteMat);
    head.position.set(0, height, 0.2);
    const lampBulb = new THREE.Mesh(
      new THREE.PlaneGeometry(0.9, 0.4),
      new THREE.MeshBasicMaterial({ color })
    );
    lampBulb.rotation.x = Math.PI / 2;
    lampBulb.position.set(0, height - 0.19, 0.2);
    tower.add(pole, head, lampBulb);

    if (isNight) {
      const pt = new THREE.PointLight(color, 18, 28, 1.8);
      pt.position.set(0, height - 0.5, 0.4);
      tower.add(pt);
    }
    worldGroup.add(tower);
    colliders.push({
      minX: x - 0.35,
      maxX: x + 0.35,
      minY: gy,
      maxY: gy + height,
      minZ: z - 0.35,
      maxZ: z + 0.35,
    });
  };

  // Helper: Explosive Barrel
  const barrelBodyMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.42, metalness: 0.55 });
  const barrelBandMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5, metalness: 0.4 });
  const addExplosiveBarrel = (x: number, z: number, idx: number) => {
    const gy = groundHeightAt(x, z);
    const g = new THREE.Group();
    g.position.set(x, gy, z);
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.28, 14), barrelBodyMat);
    cyl.position.y = 0.64;
    cyl.castShadow = true;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.435, 0.435, 0.22, 14), barrelBandMat);
    band.position.y = 0.64;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.06, 14), metalMat);
    cap.position.y = 1.27;
    g.add(cyl, band, cap);

    const id = `barrel_${idx}`;
    cyl.userData = { barrelId: id };
    band.userData = { barrelId: id };
    worldGroup.add(g);
    raycastWorldMeshes.push(cyl);

    barrels.push({
      id,
      mesh: g,
      hitbox: cyl,
      position: new THREE.Vector3(x, gy + 0.64, z),
      hp: 45,
      exploded: false,
    });

    colliders.push({
      minX: x - 0.45,
      maxX: x + 0.45,
      minY: gy,
      maxY: gy + 1.3,
      minZ: z - 0.45,
      maxZ: z + 0.45,
      mesh: g,
    });
  };

  // Helper: Composite Military Truck / Armored Vehicle
  const addMilitaryVehicle = (x: number, z: number, rotY = 0) => {
    const gy = groundHeightAt(x, z);
    const veh = new THREE.Group();
    veh.position.set(x, gy, z);
    veh.rotation.y = rotY;

    const hullMat = biome === 'desert_compound' ? sandbagMat : rustMetalMat;
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.85, 5.2), hullMat);
    chassis.position.set(0, 0.85, 0);
    chassis.castShadow = true;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.15, 1.8), hullMat);
    cab.position.set(0, 1.75, 1.3);
    cab.castShadow = true;
    const bed = new THREE.Mesh(new THREE.BoxGeometry(2.25, 1.1, 3.0), crateMat);
    bed.position.set(0, 1.72, -1.0);
    bed.castShadow = true;

    const wheelGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.35, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.9, metalness: 0.05 });
    [
      [-1.15, 0.48, 1.6],
      [1.15, 0.48, 1.6],
      [-1.15, 0.48, -1.5],
      [1.15, 0.48, -1.5],
    ].forEach(([wx, wy, wz]) => {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.position.set(wx, wy, wz);
      w.castShadow = true;
      veh.add(w);
    });

    veh.add(chassis, cab, bed);
    worldGroup.add(veh);
    raycastWorldMeshes.push(chassis, cab, bed);

    const isRotated90 = Math.abs(Math.sin(rotY)) > 0.7;
    const hw = isRotated90 ? 2.65 : 1.25;
    const hd = isRotated90 ? 1.25 : 2.65;
    colliders.push({
      minX: x - hw,
      maxX: x + hw,
      minY: gy,
      maxY: gy + 2.4,
      minZ: z - hd,
      maxZ: z + hd,
    });
    coverPoints.push(new THREE.Vector3(x + 2.6, gy, z), new THREE.Vector3(x - 2.6, gy, z));
  };

  // Helper: Building with Doorways / Windows
  const addRuinedBuilding = (x: number, z: number, w: number, h: number, depth: number, mat: THREE.Material) => {
    const gy = groundHeightAt(x, z);
    const wallT = 0.65;
    // Left & Right walls
    addBoxObstacle(x - w / 2 + wallT / 2, z, wallT, h, depth, mat, gy);
    addBoxObstacle(x + w / 2 - wallT / 2, z, wallT, h, depth, mat, gy);
    // Back wall with doorway gap
    const segW = (w - 3.0) / 2;
    if (segW > 0.5) {
      addBoxObstacle(x - w / 2 + segW / 2, z - depth / 2 + wallT / 2, segW, h, wallT, mat, gy);
      addBoxObstacle(x + w / 2 - segW / 2, z - depth / 2 + wallT / 2, segW, h, wallT, mat, gy);
      addBoxObstacle(x - w / 2 + segW / 2, z + depth / 2 - wallT / 2, segW, h, wallT, mat, gy);
      addBoxObstacle(x + w / 2 - segW / 2, z + depth / 2 - wallT / 2, segW, h, wallT, mat, gy);
    }
    // Roof slab
    addBoxObstacle(x, z, w + 0.4, 0.45, depth + 0.4, darkConcreteMat, gy + h);

    coverPoints.push(
      new THREE.Vector3(x - w / 2 - 2.2, gy, z),
      new THREE.Vector3(x + w / 2 + 2.2, gy, z),
      new THREE.Vector3(x, gy, z - depth / 2 - 2.2),
      new THREE.Vector3(x, gy, z + depth / 2 + 2.2)
    );
  };

  // Natural Perimeter Frame (Rock cliffs + distant ridges/trees so world never feels boxed in a void)
  const rockMat = new THREE.MeshStandardMaterial({
    color: biome === 'desert_compound' ? 0x9e5b3b : 0x4b5158,
    roughness: 0.94,
    metalness: 0.04,
  });

  for (let i = 0; i < 40; i++) {
    const angle = (i / 40) * Math.PI * 2;
    const rad = 76 + (i % 3) * 6;
    const rx = Math.cos(angle) * rad;
    const rz = Math.sin(angle) * rad;
    if (biome === 'forest_outpost') {
      addPineTree(rx, rz, 1.5 + (i % 3) * 0.4, false);
      addPineTree(rx * 1.15, rz * 1.15, 1.9, false);
    } else {
      const rw = 8 + (i % 4) * 3;
      const rh = 9 + (i % 5) * 4;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rw * 0.7, 1), rockMat);
      rock.scale.set(1.2, rh / rw, 1.0);
      rock.position.set(rx, groundHeightAt(rx, rz) + rh * 0.35, rz);
      rock.rotation.y = angle;
      worldGroup.add(rock);
    }
  }

  // Biome-Specific Architecture
  if (biome === 'abandoned_city') {
    addRuinedBuilding(-22, -18, 12, 6.2, 10, concreteMat);
    addRuinedBuilding(24, -20, 14, 7.5, 11, concreteMat);
    addRuinedBuilding(-24, 22, 13, 6.0, 12, darkConcreteMat);
    addRuinedBuilding(22, 20, 11, 5.5, 10, concreteMat);
    // Concrete street barricades & rubble
    [
      [0, -10, 6, 1.35, 1.0],
      [-9, 4, 1.1, 1.4, 5.5],
      [9, -2, 1.1, 1.4, 5.5],
      [0, 14, 7, 1.35, 1.0],
      [-14, -36, 8, 2.2, 2.0],
      [14, 34, 8, 2.2, 2.0],
    ].forEach(([bx, bz, bw, bh, bd]) => addBoxObstacle(bx, bz, bw, bh, bd, concreteMat));

    addMilitaryVehicle(-5, 2, 0.45);
    addMilitaryVehicle(10, -24, -1.1);
    addLightTower(-12, 0, 8.5, 0xffaa44);
    addLightTower(12, 12, 8.5, 0xffaa44);
    addLightTower(0, -28, 8.5, 0xffaa44);
  } else if (biome === 'military_base') {
    // Two large aircraft hangars
    addRuinedBuilding(-24, -14, 16, 6.8, 18, metalMat);
    addRuinedBuilding(24, 14, 16, 6.8, 18, metalMat);
    // Blast walls & shipping containers
    [
      [-6, -18, 7, 2.8, 1.4],
      [8, -16, 7, 2.8, 1.4],
      [-8, 16, 7, 2.8, 1.4],
      [6, 18, 7, 2.8, 1.4],
      [0, 0, 3.0, 2.6, 7.2], // central cargo container
      [-14, 24, 6.5, 2.6, 2.6],
      [18, -26, 6.5, 2.6, 2.6],
    ].forEach(([bx, bz, bw, bh, bd], idx) =>
      addBoxObstacle(bx, bz, bw, bh, bd, idx === 4 ? rustMetalMat : concreteMat)
    );
    // Radar tower
    const radarGroup = new THREE.Group();
    const gy = groundHeightAt(0, -34);
    radarGroup.position.set(0, gy, -34);
    const base = new THREE.Mesh(new THREE.BoxGeometry(5, 4, 5), concreteMat);
    base.position.y = 2;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.9, 8, 8), metalMat);
    mast.position.y = 8;
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 0.5, 1.1, 14), metalMat);
    dish.rotation.x = Math.PI / 3;
    dish.position.set(0, 12.2, 0.8);
    radarGroup.add(base, mast, dish);
    worldGroup.add(radarGroup);
    colliders.push({ minX: -2.6, maxX: 2.6, minY: gy, maxY: gy + 5, minZ: -36.6, maxZ: -31.4 });

    addMilitaryVehicle(-10, -2, 0.15);
    addMilitaryVehicle(12, 4, -0.35);
    addLightTower(-14, -4, 10, 0x93c5fd);
    addLightTower(14, 4, 10, 0x93c5fd);
  } else if (biome === 'forest_outpost') {
    // Concrete Bunkers
    addRuinedBuilding(-18, -16, 10, 4.2, 9, darkConcreteMat);
    addRuinedBuilding(20, 18, 10, 4.2, 9, darkConcreteMat);
    // Pine trees across arena
    const treeCoords = [
      [-8, -22], [12, -24], [-28, -4], [26, -10], [-12, 18], [10, 26],
      [-32, 18], [32, -26], [-24, -34], [22, 34], [0, -14], [4, 15],
      [-15, 2], [16, -2], [-38, -20], [38, 14], [28, 30], [-30, 32],
    ];
    treeCoords.forEach(([tx, tz], i) => addPineTree(tx, tz, 0.95 + (i % 3) * 0.25, true));
    // Sandbag trenches & crates
    [
      [-3, 3, 5.2, 1.25, 1.1],
      [6, -6, 5.2, 1.25, 1.1],
      [-10, -8, 2.4, 1.6, 2.4],
      [14, 8, 2.4, 1.6, 2.4],
    ].forEach(([bx, bz, bw, bh, bd], idx) =>
      addBoxObstacle(bx, bz, bw, bh, bd, idx >= 2 ? crateMat : sandbagMat)
    );
    addLightTower(0, 0, 8.5, 0xfcd34d);
    addLightTower(-22, 12, 8.5, 0xfcd34d);
  } else if (biome === 'desert_compound') {
    addRuinedBuilding(-20, -16, 11, 4.8, 10, concreteMat);
    addRuinedBuilding(20, 16, 12, 5.0, 10, concreteMat);
    addRuinedBuilding(0, -32, 14, 5.2, 8, concreteMat);
    // Sandstone mesas & sandbag walls
    [
      [-8, -4, 5.5, 1.35, 1.2],
      [8, 4, 5.5, 1.35, 1.2],
      [-16, 16, 6.0, 3.6, 5.0],
      [18, -18, 6.0, 3.8, 5.0],
      [0, 16, 7.0, 1.4, 1.2],
      [-28, 2, 4.5, 2.8, 4.5],
      [28, -2, 4.5, 2.8, 4.5],
    ].forEach(([bx, bz, bw, bh, bd], idx) =>
      addBoxObstacle(bx, bz, bw, bh, bd, idx === 2 || idx === 3 ? rockMat : sandbagMat)
    );
    addMilitaryVehicle(10, -6, 0.9);
    addMilitaryVehicle(-12, 24, -0.5);
    addLightTower(-6, -24, 9, 0xffc266);
    addLightTower(12, 24, 9, 0xffc266);
  } else if (biome === 'industrial_refinery') {
    // Industrial Refinery
    const tankPositions = [
      [-20, -18, 4.4, 8.5],
      [-20, 16, 4.4, 8.5],
      [22, -16, 4.8, 9.5],
      [22, 18, 4.4, 8.5],
    ];
    tankPositions.forEach(([tx, tz, rad, th]) => {
      const gy = groundHeightAt(tx, tz);
      const tank = new THREE.Group();
      tank.position.set(tx, gy, tz);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, th, 18), metalMat);
      body.position.y = th / 2;
      body.castShadow = true;
      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(rad + 0.06, rad + 0.06, 0.7, 18), hazardMat);
      stripe.position.y = th * 0.75;
      const dome = new THREE.Mesh(new THREE.SphereGeometry(rad, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), rustMetalMat);
      dome.position.y = th;
      tank.add(body, stripe, dome);
      worldGroup.add(tank);
      raycastWorldMeshes.push(body);
      colliders.push({
        minX: tx - rad,
        maxX: tx + rad,
        minY: gy,
        maxY: gy + th,
        minZ: tz - rad,
        maxZ: tz + rad,
      });
      coverPoints.push(new THREE.Vector3(tx + rad + 2, gy, tz), new THREE.Vector3(tx - rad - 2, gy, tz));
    });

    // Steel warehouse & shipping containers
    addRuinedBuilding(0, -28, 16, 6.4, 10, metalMat);
    [
      [-6, 0, 2.8, 2.7, 7.2],
      [8, 4, 7.2, 2.7, 2.8],
      [-10, 24, 6.4, 2.7, 2.8],
      [10, -20, 3.0, 2.7, 6.4],
      [0, 14, 5.5, 1.4, 1.2],
    ].forEach(([bx, bz, bw, bh, bd], idx) =>
      addBoxObstacle(bx, bz, bw, bh, bd, idx % 2 === 0 ? rustMetalMat : hazardMat)
    );
    addLightTower(-10, -10, 10, 0xfbbf24);
    addLightTower(12, 12, 10, 0xfbbf24);
    addLightTower(0, 28, 10, 0xfbbf24);
  } else {
    // Training Grounds — Modular CQB Shoot-House, Firing Bays, Proving Track
    addRuinedBuilding(-16, -16, 10, 4.2, 10, concreteMat);
    addRuinedBuilding(16, -16, 10, 4.2, 10, concreteMat);
    // Firing bay dividers & CQB kill-house walls
    [
      [-10, 18, 5.0, 1.35, 1.0],
      [0, 18, 5.0, 1.35, 1.0],
      [10, 18, 5.0, 1.35, 1.0],
      [-7, -2, 1.0, 2.5, 7.0],
      [7, -2, 1.0, 2.5, 7.0],
      [0, -10, 8.0, 2.4, 1.0],
      [-18, 10, 3.0, 1.8, 3.0],
      [18, 10, 3.0, 1.8, 3.0],
    ].forEach(([bx, bz, bw, bh, bd], idx) =>
      addBoxObstacle(bx, bz, bw, bh, bd, idx < 3 ? sandbagMat : idx >= 6 ? crateMat : hazardMat)
    );
    // Central observation tower
    addBoxObstacle(0, -28, 5.2, 4.5, 5.2, darkConcreteMat);
    addLightTower(-18, -4, 9.5, 0x38bdf8);
    addLightTower(18, -4, 9.5, 0x38bdf8);
    addLightTower(0, 26, 9.5, 0xf59e0b);
  }

  // Explosive Fuel Barrels scattered tactically
  [
    [-7, -7],
    [7, 7],
    [-16, 4],
    [16, -6],
    [2, -20],
    [-4, 22],
  ].forEach(([bx, bz], i) => addExplosiveBarrel(bx, bz, i));

  // Mission Objective Targets (for destroy_targets)
  if (objectiveType === 'destroy_targets' && targetCount > 0) {
    const targetCoords = [
      [0, -24],
      [-22, 2],
      [22, 4],
      [0, 26],
    ];
    for (let i = 0; i < Math.min(targetCount, targetCoords.length); i++) {
      const [tx, tz] = targetCoords[i];
      const gy = groundHeightAt(tx, tz);
      const tg = new THREE.Group();
      tg.position.set(tx, gy, tz);
      const coreMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 0.75,
        roughness: 0.3,
        metalness: 0.7,
      });
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.5, 1.8), darkConcreteMat);
      base.position.y = 0.25;
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.75, 2.2, 12), coreMat);
      core.position.y = 1.6;
      core.castShadow = true;
      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 12, 10),
        new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
      );
      beacon.position.y = 3.0;
      tg.add(base, core, beacon);

      const id = `objective_${i}`;
      core.userData = { objectiveTargetId: id };
      base.userData = { objectiveTargetId: id };
      worldGroup.add(tg);
      raycastWorldMeshes.push(core);

      missionTargets.push({
        id,
        label: `Target Node 0${i + 1}`,
        mesh: tg,
        hitbox: core,
        position: new THREE.Vector3(tx, gy + 1.5, tz),
        hp: 160,
        maxHp: 160,
        destroyed: false,
      });

      colliders.push({
        minX: tx - 0.9,
        maxX: tx + 0.9,
        minY: gy,
        maxY: gy + 2.8,
        minZ: tz - 0.9,
        maxZ: tz + 0.9,
        mesh: tg,
      });
    }
  }

  // Secure Zone Ring (for secure_zone)
  let secureZonePos: THREE.Vector3 | null = null;
  let secureZoneRing: THREE.Mesh | null = null;
  if (objectiveType === 'secure_zone') {
    const sy = groundHeightAt(0, -14);
    secureZonePos = new THREE.Vector3(0, sy, -14);
    secureZoneRing = new THREE.Mesh(
      new THREE.RingGeometry(4.4, 5.0, 36),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
    );
    secureZoneRing.rotation.x = -Math.PI / 2;
    secureZoneRing.position.set(0, sy + 0.06, -14);
    worldGroup.add(secureZoneRing);
  }

  // Sniper Challenge / Range Targets
  if (mode === 'sniper_challenge' || mode === 'freeplay' || biome === 'training_grounds') {
    const tCoords = [
      { x: -18, z: -26, amp: 4, spd: 1.4, pts: 150 },
      { x: 0, z: -38, amp: 6, spd: 1.8, pts: 250 },
      { x: 20, z: -30, amp: 3.5, spd: 1.2, pts: 150 },
      { x: -28, z: -42, amp: 5, spd: 2.1, pts: 300 },
      { x: 28, z: -44, amp: 5, spd: 2.2, pts: 300 },
    ];
    tCoords.forEach((tc, idx) => {
      const gy = groundHeightAt(tc.x, tc.z);
      const grp = new THREE.Group();
      grp.position.set(tc.x, gy, tc.z);
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 1.4, 8), metalMat);
      stand.position.y = 0.7;
      const plate = new THREE.Mesh(
        new THREE.CylinderGeometry(0.75, 0.75, 0.14, 18),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4, metalness: 0.3 })
      );
      plate.rotation.x = Math.PI / 2;
      plate.position.y = 1.65;
      const bullseye = new THREE.Mesh(
        new THREE.CircleGeometry(0.32, 16),
        new THREE.MeshBasicMaterial({ color: 0xef4444 })
      );
      bullseye.position.set(0, 1.65, 0.08);
      grp.add(stand, plate, bullseye);

      const id = `sniper_target_${idx}`;
      plate.userData = { sniperTargetId: id };
      bullseye.userData = { sniperTargetId: id };
      worldGroup.add(grp);
      raycastWorldMeshes.push(plate, bullseye);

      sniperTargets.push({
        id,
        mesh: grp,
        hitbox: plate,
        basePos: new THREE.Vector3(tc.x, gy, tc.z),
        moveAmplitude: tc.amp,
        moveSpeed: tc.spd,
        phase: idx * 1.3,
        points: tc.pts,
        active: true,
        respawnTimer: 0,
      });
    });
  }

  // Supply Pickups (Health, Armor, Ammo)
  const pickupDefs: Array<{ x: number; z: number; kind: PickupItem['kind'] }> = [
    { x: -12, z: 12, kind: 'health' },
    { x: 12, z: -12, kind: 'armor' },
    { x: 0, z: 24, kind: 'ammo' },
    { x: -24, z: -4, kind: 'ammo' },
    { x: 24, z: 4, kind: 'health' },
  ];

  pickupDefs.forEach((p, idx) => {
    const gy = groundHeightAt(p.x, p.z);
    const grp = new THREE.Group();
    grp.position.set(p.x, gy + 0.55, p.z);
    const color = p.kind === 'health' ? 0x10b981 : p.kind === 'armor' ? 0x38bdf8 : 0xf59e0b;
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.42, 0.62),
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.35,
        roughness: 0.35,
        metalness: 0.4,
      })
    );
    grp.add(box);
    worldGroup.add(grp);
    pickups.push({
      id: `pickup_${idx}`,
      kind: p.kind,
      mesh: grp,
      position: new THREE.Vector3(p.x, gy + 0.55, p.z),
      active: true,
      respawnTimer: 0,
    });
  });

  // Perimeter Driving Track Markings (Training Grounds & Racing)
  if (mode === 'racing' || biome === 'training_grounds' || mode === 'freeplay') {
    const trackRing = new THREE.Mesh(
      new THREE.RingGeometry(47.5, 58.5, 64),
      new THREE.MeshStandardMaterial({
        color: 0x1f242d,
        roughness: 0.85,
        metalness: 0.05,
        side: THREE.DoubleSide,
      })
    );
    trackRing.rotation.x = -Math.PI / 2;
    trackRing.position.y = 0.03;
    trackRing.receiveShadow = true;
    worldGroup.add(trackRing);

    const innerStripe = new THREE.Mesh(
      new THREE.RingGeometry(47.2, 47.7, 64),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
    );
    innerStripe.rotation.x = -Math.PI / 2;
    innerStripe.position.y = 0.045;
    const outerStripe = new THREE.Mesh(
      new THREE.RingGeometry(58.3, 58.8, 64),
      new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide, transparent: true, opacity: 0.5 })
    );
    outerStripe.rotation.x = -Math.PI / 2;
    outerStripe.position.y = 0.045;
    worldGroup.add(innerStripe, outerStripe);
  }

  // Drivable Vehicle Spawns (Guaranteed clear around perimeter lanes & bases)
  if (mode === 'racing') {
    vehicleSpawns.push(
      { x: -3, z: 53, rotY: Math.PI / 2, kind: 'interceptor' },
      { x: -7, z: 50, rotY: Math.PI / 2, kind: 'buggy' },
      { x: -11, z: 53, rotY: Math.PI / 2, kind: 'interceptor' },
      { x: -15, z: 50, rotY: Math.PI / 2, kind: 'apc' }
    );
  } else {
    vehicleSpawns.push(
      { x: -9, z: 46, rotY: 0.35, kind: 'buggy' },
      { x: 10, z: 46, rotY: -0.35, kind: 'interceptor' },
      { x: -49, z: 0, rotY: Math.PI, kind: 'apc' },
      { x: 49, z: 0, rotY: 0, kind: 'buggy' }
    );
  }

  // Racing Checkpoints & Glowing Gates (8-point Perimeter Circuit)
  if (mode === 'racing') {
    const numGates = 8;
    const radius = 53;
    for (let i = 0; i < numGates; i++) {
      // Counter-clockwise starting at East-South (idx 0 at angle PI/2 - step)
      const angle = Math.PI / 2 - ((i + 1) / numGates) * Math.PI * 2;
      const gx = Math.cos(angle) * radius;
      const gz = Math.sin(angle) * radius;
      const gy = groundHeightAt(gx, gz);
      const cp = new THREE.Vector3(gx, gy, gz);
      raceCheckpoints.push(cp);

      const gate = new THREE.Group();
      gate.position.copy(cp);
      // Tangent angle facing direction of travel
      gate.rotation.y = -angle;
      const postColor = i === numGates - 1 ? 0x10b981 : 0xf59e0b;
      const postMat = new THREE.MeshBasicMaterial({ color: postColor });
      const leftPost = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.2, 0.45), postMat);
      leftPost.position.set(-5.5, 2.6, 0);
      const rightPost = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.2, 0.45), postMat);
      rightPost.position.set(5.5, 2.6, 0);
      const crossBar = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.55, 0.45), postMat);
      crossBar.position.set(0, 5.2, 0);
      const floorGlow = new THREE.Mesh(
        new THREE.PlaneGeometry(10.5, 2.2),
        new THREE.MeshBasicMaterial({
          color: postColor,
          transparent: true,
          opacity: 0.25,
          side: THREE.DoubleSide,
        })
      );
      floorGlow.rotation.x = -Math.PI / 2;
      floorGlow.position.y = 0.08;
      gate.add(leftPost, rightPost, crossBar, floorGlow);
      worldGroup.add(gate);
      raceGates.push(gate);
    }
  }

  // Capture the Flag Bases
  if (mode === 'ctf') {
    const buildFlagStand = (x: number, z: number, color: number) => {
      const gy = groundHeightAt(x, z);
      const stand = new THREE.Group();
      stand.position.set(x, gy, z);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(2.8, 3.3, 32),
        new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.06;
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 0.22, 16), darkConcreteMat);
      pad.position.y = 0.11;
      stand.add(ring, pad);
      worldGroup.add(stand);

      const flag = new THREE.Group();
      flag.position.set(x, gy + 0.2, z);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 3.4, 8), metalMat);
      pole.position.y = 1.7;
      const banner = new THREE.Mesh(
        new THREE.BoxGeometry(1.35, 0.82, 0.08),
        new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: 0.55,
          roughness: 0.4,
        })
      );
      banner.position.set(0.7, 2.85, 0);
      flag.add(pole, banner);
      worldGroup.add(flag);
      return { pos: new THREE.Vector3(x, gy, z), flag };
    };

    const alpha = buildFlagStand(0, 40, 0x38bdf8);
    const shadow = buildFlagStand(0, -40, 0xef4444);
    ctfBases = {
      alphaBase: alpha.pos,
      shadowBase: shadow.pos,
      alphaFlagMesh: alpha.flag,
      shadowFlagMesh: shadow.flag,
    };
  }

  // Conquest Capture Zones (A, B, C)
  if (mode === 'conquest') {
    const zoneDefs = [
      { id: 'zone_a', label: 'A', x: -24, z: 2 },
      { id: 'zone_b', label: 'B', x: 0, z: 7 },
      { id: 'zone_c', label: 'C', x: 24, z: -2 },
    ];
    zoneDefs.forEach((zd) => {
      const gy = groundHeightAt(zd.x, zd.z);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xe2e8f0,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.78,
      });
      const ringMesh = new THREE.Mesh(new THREE.RingGeometry(4.5, 5.2, 36), ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.set(zd.x, gy + 0.06, zd.z);

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 4.2, 8), metalMat);
      pole.position.set(zd.x, gy + 2.1, zd.z);
      const beaconMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.45, 12, 10),
        new THREE.MeshBasicMaterial({ color: 0xe2e8f0 })
      );
      beaconMesh.position.set(zd.x, gy + 4.4, zd.z);

      worldGroup.add(ringMesh, pole, beaconMesh);
      conquestZones.push({
        id: zd.id,
        label: zd.label,
        position: new THREE.Vector3(zd.x, gy, zd.z),
        ringMesh,
        beaconMesh,
        owner: 'neutral',
        progress: 0,
      });
    });
  }

  // Spawn Positions (Guaranteed clear of buildings)
  const playerSpawn =
    mode === 'racing'
      ? new THREE.Vector3(-3, groundHeightAt(-3, 53), 53)
      : new THREE.Vector3(0, groundHeightAt(0, 38), 38);
  allySpawns.push(
    new THREE.Vector3(-8, groundHeightAt(-8, 36), 36),
    new THREE.Vector3(8, groundHeightAt(8, 36), 36),
    new THREE.Vector3(0, groundHeightAt(0, 44), 44)
  );
  enemySpawns.push(
    new THREE.Vector3(-18, groundHeightAt(-18, -32), -32),
    new THREE.Vector3(18, groundHeightAt(18, -32), -32),
    new THREE.Vector3(0, groundHeightAt(0, -38), -38),
    new THREE.Vector3(-34, groundHeightAt(-34, -8), -8),
    new THREE.Vector3(34, groundHeightAt(34, -8), -8),
    new THREE.Vector3(-12, groundHeightAt(-12, 8), 8),
    new THREE.Vector3(12, groundHeightAt(12, 8), 8),
    new THREE.Vector3(0, groundHeightAt(0, -18), -18)
  );

  // Weather Particles (Rain / Dust / Ash)
  let weatherPoints: THREE.Points | null = null;
  if (weather === 'rain' || weather === 'dust') {
    const count = Math.floor((weather === 'rain' ? 1400 : 700) * particleScale);
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 140;
      positions[i * 3 + 1] = Math.random() * 34;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 140;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: weather === 'rain' ? 0xaec8e8 : 0xd9a86c,
      size: weather === 'rain' ? 0.22 : 0.36,
      transparent: true,
      opacity: weather === 'rain' ? 0.55 : 0.42,
      depthWrite: false,
    });
    weatherPoints = new THREE.Points(geo, mat);
    worldGroup.add(weatherPoints);
  }

  scene.add(worldGroup);

  const updateAtmosphere = (time: number, dt: number) => {
    // Animate pickups rotation & bob
    for (const p of pickups) {
      if (p.active) {
        p.mesh.visible = true;
        p.mesh.rotation.y += dt * 1.8;
        p.mesh.position.y = p.position.y + Math.sin(time * 2.6 + p.position.x) * 0.12;
      } else {
        p.mesh.visible = false;
      }
    }

    // Animate sniper challenge targets
    for (const st of sniperTargets) {
      if (st.active) {
        st.mesh.visible = true;
        st.mesh.position.x = st.basePos.x + Math.sin(time * st.moveSpeed + st.phase) * st.moveAmplitude;
      } else {
        st.mesh.visible = false;
        st.respawnTimer -= dt;
        if (st.respawnTimer <= 0) {
          st.active = true;
        }
      }
    }

    // Animate Weather Particles
    if (weatherPoints) {
      const attr = weatherPoints.geometry.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      const fallSpeed = weather === 'rain' ? 32 : 2.5;
      const driftX = weather === 'dust' ? 8 : 1.5;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] += driftX * dt;
        arr[i + 1] -= fallSpeed * dt;
        if (arr[i + 1] < 0) arr[i + 1] = 34;
        if (arr[i] > 70) arr[i] = -70;
      }
      attr.needsUpdate = true;
    }
  };

  return {
    worldGroup,
    colliders,
    raycastWorldMeshes,
    barrels,
    missionTargets,
    sniperTargets,
    pickups,
    vehicleSpawns,
    raceCheckpoints,
    raceGates,
    ctfBases,
    conquestZones,
    secureZonePos,
    secureZoneRing,
    enemySpawns,
    allySpawns,
    playerSpawn,
    coverPoints,
    arenaRadius,
    groundHeightAt,
    updateAtmosphere,
    dispose: () => {
      scene.remove(worldGroup);
      worldGroup.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh || (obj as THREE.Points).isPoints) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material?.dispose();
        }
      });
    },
  };
}
