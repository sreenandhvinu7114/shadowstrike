import * as THREE from 'three';
import { WEAPONS } from '../weapons';
import { WeaponId } from '../types';

export interface WeaponViewModel {
  root: THREE.Group;
  muzzleFlash: THREE.Mesh;
  muzzleLight: THREE.PointLight;
  magazine: THREE.Object3D | null;
  dispose: () => void;
}

export function buildWeaponViewModel(weaponId: WeaponId): WeaponViewModel {
  const spec = WEAPONS[weaponId];
  const root = new THREE.Group();

  const gunMetal = new THREE.MeshStandardMaterial({
    color: spec.colorPrimary,
    roughness: 0.32,
    metalness: 0.85,
  });

  const polymerMat = new THREE.MeshStandardMaterial({
    color: spec.colorAccent,
    roughness: 0.78,
    metalness: 0.12,
  });

  const darkSteel = new THREE.MeshStandardMaterial({
    color: 0x15181d,
    roughness: 0.25,
    metalness: 0.92,
  });

  const opticLens = new THREE.MeshPhysicalMaterial({
    color: 0x1e3a5f,
    emissive: 0x0a2e46,
    emissiveIntensity: 0.5,
    roughness: 0.08,
    metalness: 0.1,
    clearcoat: 1.0,
  });

  const reticleGlow = new THREE.MeshBasicMaterial({
    color: 0xef4444,
  });

  let magazine: THREE.Object3D | null = null;
  let muzzleZ = -0.62;
  let muzzleY = 0.025;

  if (weaponId === 'm67') {
    // Composite M67 Frag Grenade
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 14), polymerMat);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.028, 12), darkSteel);
    collar.position.y = 0.058;
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.075, 0.01), gunMetal);
    lever.position.set(0.024, 0.032, 0);
    lever.rotation.z = -0.25;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.003, 8, 16), darkSteel);
    ring.position.set(-0.022, 0.068, 0);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.012, 16), new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.4,
      metalness: 0.3,
    }));
    root.add(body, collar, lever, ring, band);
    muzzleZ = -0.15;
    muzzleY = 0.02;
  } else if (weaponId === 'usp45') {
    // Tactical Pistol (6 composite parts)
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.042, 0.24), gunMetal);
    slide.position.set(0, 0.025, -0.04);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.024, 0.22), polymerMat);
    frame.position.set(0, -0.005, -0.035);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.11, 0.052), polymerMat);
    grip.position.set(0, -0.065, 0.04);
    grip.rotation.x = 0.22;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.08, 10), darkSteel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.024, -0.18);
    const suppressor = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.13, 12), darkSteel);
    suppressor.rotation.x = Math.PI / 2;
    suppressor.position.set(0, 0.024, -0.25);
    const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.012, 0.01), reticleGlow);
    frontSight.position.set(0, 0.05, -0.145);

    const magGroup = new THREE.Group();
    const magMesh = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.095, 0.042), darkSteel);
    magMesh.position.set(0, -0.075, 0.042);
    magMesh.rotation.x = 0.22;
    magGroup.add(magMesh);
    magazine = magGroup;

    root.add(slide, frame, grip, barrel, suppressor, frontSight, magGroup);
    muzzleZ = -0.33;
    muzzleY = 0.024;
  } else {
    // Long guns (AR, Heavy AR, Sniper, Shotgun, SMG, LMG)
    const isSniper = weaponId === 'l96a1';
    const isShotgun = weaponId === 'm870';
    const isSmg = weaponId === 'mp7';
    const isLmg = weaponId === 'm249';
    const isAk = weaponId === 'ak74';

    const receiverLen = isSmg ? 0.24 : isLmg ? 0.36 : 0.32;
    const barrelLen = isSniper ? 0.62 : isSmg ? 0.2 : isLmg ? 0.48 : 0.42;

    // 1. Upper & Lower Receiver
    const receiver = new THREE.Mesh(
      new THREE.BoxGeometry(isLmg ? 0.068 : 0.048, isLmg ? 0.078 : 0.058, receiverLen),
      gunMetal
    );
    receiver.position.set(0, 0.01, -0.05);
    root.add(receiver);

    // 2. Handguard / Rail
    const handguard = new THREE.Mesh(
      new THREE.BoxGeometry(isLmg ? 0.062 : 0.046, 0.046, barrelLen * 0.62),
      polymerMat
    );
    handguard.position.set(0, 0.012, -receiverLen * 0.5 - barrelLen * 0.28);
    root.add(handguard);

    // 3. Barrel + Muzzle Device
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.011, 0.013, barrelLen, 12),
      darkSteel
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.022, -receiverLen * 0.5 - barrelLen * 0.48);
    root.add(barrel);

    if (isShotgun) {
      const underTube = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, barrelLen * 0.85, 10), darkSteel);
      underTube.rotation.x = Math.PI / 2;
      underTube.position.set(0, -0.002, -receiverLen * 0.5 - barrelLen * 0.4);
      root.add(underTube);
    }

    const muzzleBrake = new THREE.Mesh(
      new THREE.CylinderGeometry(isSmg ? 0.018 : 0.015, isSmg ? 0.018 : 0.015, isSmg ? 0.14 : 0.065, 12),
      darkSteel
    );
    muzzleBrake.rotation.x = Math.PI / 2;
    muzzleBrake.position.set(0, 0.022, -receiverLen * 0.5 - barrelLen - 0.02);
    root.add(muzzleBrake);

    // 4. Pistol Grip & Stock
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.1, 0.045), polymerMat);
    grip.position.set(0, -0.055, 0.045);
    grip.rotation.x = 0.28;
    root.add(grip);

    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.065, 0.19), polymerMat);
    stock.position.set(0, -0.005, 0.18);
    root.add(stock);

    // 5. Magazine / Belt Box
    const magGroup = new THREE.Group();
    if (isLmg) {
      const boxMag = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.095), polymerMat);
      boxMag.position.set(0.02, -0.075, -0.07);
      magGroup.add(boxMag);
    } else if (!isShotgun) {
      const magH = isSniper ? 0.07 : 0.14;
      const mag = new THREE.Mesh(new THREE.BoxGeometry(0.028, magH, 0.052), darkSteel);
      mag.position.set(0, -0.08, -0.08);
      mag.rotation.x = isAk ? -0.25 : -0.1;
      magGroup.add(mag);
    }
    magazine = magGroup;
    root.add(magGroup);

    // 6. Optic / Scope
    if (isSniper) {
      const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.02, 0.24, 14), darkSteel);
      scopeTube.rotation.x = Math.PI / 2;
      scopeTube.position.set(0, 0.068, -0.06);
      const scopeBell = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.022, 0.06, 14), darkSteel);
      scopeBell.rotation.x = Math.PI / 2;
      scopeBell.position.set(0, 0.068, -0.19);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.024, 14), opticLens);
      lens.position.set(0, 0.068, 0.061);
      root.add(scopeTube, scopeBell, lens);
    } else if (!isShotgun) {
      const opticHousing = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.036, 0.075), darkSteel);
      opticHousing.position.set(0, 0.056, -0.03);
      const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.026, 0.022), opticLens);
      lens.position.set(0, 0.058, 0.008);
      const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0022, 8), reticleGlow);
      dot.position.set(0, 0.058, 0.009);
      root.add(opticHousing, lens, dot);
    }

    muzzleZ = -receiverLen * 0.5 - barrelLen - 0.07;
    muzzleY = 0.022;
  }

  // Muzzle Flash Star + PointLight
  const flashGeo = new THREE.ConeGeometry(0.06, 0.16, 6);
  flashGeo.rotateX(-Math.PI / 2);
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffb84d,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const muzzleFlash = new THREE.Mesh(flashGeo, flashMat);
  muzzleFlash.position.set(0, muzzleY, muzzleZ);
  muzzleFlash.visible = false;
  root.add(muzzleFlash);

  const muzzleLight = new THREE.PointLight(0xffa940, 0, 8, 2);
  muzzleLight.position.set(0, muzzleY, muzzleZ);
  root.add(muzzleLight);

  return {
    root,
    muzzleFlash,
    muzzleLight,
    magazine,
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
