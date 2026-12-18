import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { audioEngine } from '../audioEngine';
import {
  EffectiveControlMode,
  detectDeviceProfile,
  resolveControlMode,
} from '../deviceDetection';
import {
  DifficultyLevel,
  GameSettings,
  HudState,
  KillFeedEntry,
  MatchConfig,
  RadarBlip,
  ScoreboardEntry,
  VehicleKind,
  WeaponId,
} from '../types';
import { WEAPONS } from '../weapons';
import { BuiltArena, buildArena } from './arenaBuilder';
import {
  AppearanceGenerator,
  CharacterModel,
  EnemyArchetype,
  buildCharacterModel,
} from './characterModels';
import { ProceduralTextureSet, createProceduralTextures } from './textures';
import { VEHICLE_STATS, VehicleModel, buildVehicleModel } from './vehicleModels';
import { WeaponViewModel, buildWeaponViewModel } from './weaponModels';

interface AIActor {
  id: string;
  name: string;
  team: 'alpha' | 'shadow' | 'solo';
  archetype: EnemyArchetype;
  model: CharacterModel;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  yaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnTimer: number;
  state: 'patrol' | 'engage' | 'cover';
  targetPos: THREE.Vector3;
  fireCooldown: number;
  stateTimer: number;
  walkCycle: number;
  flinchTimer: number;
  kills: number;
  deaths: number;
  score: number;
}

interface VehicleEntity {
  id: string;
  kind: VehicleKind;
  name: string;
  model: VehicleModel;
  spawnPos: THREE.Vector3;
  spawnRotY: number;
  position: THREE.Vector3;
  yaw: number;
  speed: number;
  steerAngle: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnTimer: number;
  fireCooldown: number;
  smokeCooldown: number;
  driverType: 'none' | 'player' | 'racer';
  racerName?: string;
  raceLap: number;
  raceCheckpoint: number;
}

interface FlagState {
  pos: THREE.Vector3;
  basePos: THREE.Vector3;
  status: 'base' | 'dropped' | 'carried';
  carrierId: string | 'player' | null;
  dropTimer: number;
}

interface ThrownGrenade {
  mesh: THREE.Mesh;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  fuse: number;
}

interface TransientEffect {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
  scaleSpeed: number;
}

interface TracerLine {
  line: THREE.Line;
  life: number;
}

interface WeaponSlotState {
  id: WeaponId;
  inMag: number;
  reserve: number;
}

// Reusable math objects (Zero-GC in render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();

function hasWebGlSupport(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class ShadowStrikeEngine {
  private container: HTMLElement;
  private config: MatchConfig;
  private settings: GameSettings;
  private onHudUpdate: (hud: HudState) => void;
  private onPauseRequested: () => void;
  private onReady?: () => void;
  private onFatalError?: (message: string) => void;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private textures: ProceduralTextureSet;
  private arena: BuiltArena;
  private contextLost = false;
  private readyReported = false;

  private frameId = 0;
  private disposed = false;
  private paused = false;
  private lastTime = performance.now();
  private elapsedTime = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private currentFps = 60;
  private lastHudPush = 0;

  // Player Physics & Camera
  private playerPos = new THREE.Vector3();
  private playerVel = new THREE.Vector3();
  private yaw = 0;
  private pitch = 0;
  private recoilPitch = 0;
  private recoilYaw = 0;
  private isGrounded = true;
  private coyoteTimer = 0;
  private isCrouching = false;
  private eyeHeight = 1.68;
  private bobTimer = 0;
  private footstepTimer = 0;
  private screenShake = 0;
  private playerBody!: CharacterModel;
  private playerBodyYaw = Math.PI;
  private playerWalkCycle = 0;
  private cameraMode: 'first' | 'third' = 'third';

  // Player Vitals & Match Stats
  private health = 100;
  private maxHealth = 100;
  private armor = 75;
  private maxArmor = 100;
  private score = 0;
  private kills = 0;
  private headshots = 0;
  private deaths = 0;
  private shotsFired = 0;
  private shotsHit = 0;
  private damageFlash = 0;
  private damageDirAngle: number | null = null;
  private hitMarkerType: HudState['hitMarker'] = 'none';
  private hitMarkerTimer = 0;
  private matchStartTime = performance.now();
  private matchResult: HudState['matchResult'] = 'playing';
  private matchSummary: HudState['matchSummary'] = null;

  // Weapons & Viewmodel
  private weaponSlots: WeaponSlotState[] = [];
  private currentSlotIdx = 0;
  private grenades = 3;
  private viewModel: WeaponViewModel | null = null;
  private viewModelPivot = new THREE.Group();
  private flashlight: THREE.SpotLight;
  private flashlightOn = false;
  private fireCooldown = 0;
  private isReloading = false;
  private reloadTimer = 0;
  private muzzleFlashTimer = 0;
  private isAds = false;
  private triggerReleased = true;
  private pendingFirePress = false;

  // AI & Gameplay State
  private actors: AIActor[] = [];
  private vehicles: VehicleEntity[] = [];
  private playerVehicle: VehicleEntity | null = null;
  private nearbyVehicle: VehicleEntity | null = null;
  private alphaFlag: FlagState | null = null;
  private shadowFlag: FlagState | null = null;
  private alphaCtfCaps = 0;
  private shadowCtfCaps = 0;
  private conquestTickTimer = 0;
  private racePosition = 1;
  private appearanceGen = new AppearanceGenerator();
  private nextActorSeq = 1;
  private wave = 1;
  private waveCooldown = 0;
  private alphaScore = 0;
  private shadowScore = 0;
  private timeRemaining = -1;
  private secureProgress = 0;
  private killFeed: KillFeedEntry[] = [];
  private nextKillFeedId = 1;

  // Projectiles & FX (shared reusable geometries to avoid per-shot allocations)
  private thrownGrenades: ThrownGrenade[] = [];
  private effects: TransientEffect[] = [];
  private tracers: TracerLine[] = [];
  private sharedGrenadeGeo = new THREE.SphereGeometry(0.11, 10, 8);
  private sharedSparkGeo = new THREE.BoxGeometry(0.06, 0.06, 0.06);
  private sharedFlashGeo = new THREE.SphereGeometry(0.9, 12, 10);
  private sharedSmokeGeo = new THREE.DodecahedronGeometry(0.55, 0);

  // Input State
  private effectiveControlMode: EffectiveControlMode = 'desktop';
  private keys: Record<string, boolean> = {};
  private mouseDownLeft = false;
  private mouseDownRight = false;
  private isPointerLocked = false;
  private gamepadConnected = false;
  private prevGamepadButtons: boolean[] = [];
  private mobileMoveX = 0;
  private mobileMoveY = 0;
  private mobileSprint = false;
  private mobileFiring = false;
  private mobileAds = false;
  private mobileBrake = false;

  constructor(
    container: HTMLElement,
    config: MatchConfig,
    settings: GameSettings,
    onHudUpdate: (hud: HudState) => void,
    onPauseRequested: () => void,
    onReady?: () => void,
    onFatalError?: (message: string) => void
  ) {
    this.container = container;
    this.config = config;
    this.settings = { ...settings };
    this.onHudUpdate = onHudUpdate;
    this.onPauseRequested = onPauseRequested;
    this.onReady = onReady;
    this.onFatalError = onFatalError;

    if (!hasWebGlSupport()) {
      throw new Error(
        'WebGL is disabled or unavailable in this browser. Enable hardware acceleration or try a WebGL-enabled browser.'
      );
    }

    this.isSoftwareGl = detectSoftwareGl();

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && settings.graphicsPreset !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = config.timeOfDay === 'night' ? 1.25 : 1.08;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setSize(width, height);
    container.replaceChildren(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(settings.fov, width / height, 0.08, 420);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    // Procedural studio environment reflections (disposed cleanly on unmount)
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const roomEnv = new RoomEnvironment();
      this.envRenderTarget = pmrem.fromScene(roomEnv, 0.04);
      this.scene.environment = this.envRenderTarget.texture;
      roomEnv.dispose();
      pmrem.dispose();
    } catch {
      this.envRenderTarget = null;
    }

    // Tactical Flashlight attached to camera
    this.flashlight = new THREE.SpotLight(0xfff4d6, 0, 38, Math.PI / 6, 0.45, 1.5);
    this.flashlight.position.set(0.18, -0.14, -0.2);
    this.flashlight.target.position.set(0, -0.1, -10);
    this.camera.add(this.flashlight);
    this.camera.add(this.flashlight.target);
    this.flashlightOn = config.timeOfDay === 'night';
    this.flashlight.intensity = this.flashlightOn ? 28 : 0;

    // Weapon Viewmodel pivot
    this.camera.add(this.viewModelPivot);

    // Build Procedural Textures & Arena
    this.textures = createProceduralTextures(this.renderer);
    const particleScale =
      settings.graphicsPreset === 'low'
        ? 0.35
        : settings.graphicsPreset === 'medium'
          ? 0.65
          : settings.graphicsPreset === 'high'
            ? 1.0
            : 1.35;

    this.arena = buildArena({
      biome: config.biome,
      timeOfDay: config.timeOfDay,
      weather: config.weather,
      mode: config.mode,
      objectiveType: config.mission?.objectiveType,
      targetCount: config.mission?.targetCount ?? 0,
      textures: this.textures,
      scene: this.scene,
      isSoftwareGl: this.isSoftwareGl,
      particleScale,
    });

    const playerAppearance = this.appearanceGen.next('alpha', 'player');
    this.playerBody = buildCharacterModel('player', 'player_self', this.textures, playerAppearance);
    this.scene.add(this.playerBody.root);

    this.applySettings(settings);
    this.initPlayerAndMode();
    this.bindEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.pushHud(true);
    this.tick();
  }

  private initPlayerAndMode(): void {
    this.playerPos.copy(this.arena.playerSpawn);
    this.yaw = 0; // Face north (-Z) toward battlefield
    this.pitch = 0;

    // Configure weapon loadout
    if (this.config.mode === 'sniper_challenge') {
      this.weaponSlots = [
        { id: 'l96a1', inMag: WEAPONS.l96a1.magSize, reserve: 60 },
        { id: 'usp45', inMag: WEAPONS.usp45.magSize, reserve: WEAPONS.usp45.reserveMax },
      ];
      this.timeRemaining = 90;
    } else if (this.config.mode === 'freeplay') {
      const allFirearms: WeaponId[] = ['m4a1', 'ak74', 'l96a1', 'm870', 'mp7', 'usp45', 'm249'];
      this.weaponSlots = allFirearms.map((id) => ({
        id,
        inMag: WEAPONS[id].magSize,
        reserve: WEAPONS[id].reserveMax,
      }));
      this.grenades = 9;
    } else {
      const pId = this.config.primaryWeapon;
      const sId = this.config.secondaryWeapon === pId ? 'usp45' : this.config.secondaryWeapon;
      this.weaponSlots = [
        { id: pId, inMag: WEAPONS[pId].magSize, reserve: WEAPONS[pId].reserveMax },
        { id: sId, inMag: WEAPONS[sId].magSize, reserve: WEAPONS[sId].reserveMax },
      ];
    }

    this.equipWeaponSlot(0);

    // Spawn Drivable Vehicles for Sandbox, Combat, and Racing Modes
    const shouldSpawnVehicles =
      this.config.mode === 'racing' ||
      (this.config.vehiclesEnabled !== false &&
        this.config.mode !== 'campaign' &&
        this.config.mode !== 'sniper_challenge');
    if (shouldSpawnVehicles) {
      const racerNames = ['YOU (SPECTRE-01)', 'VIPER-GT', 'KESTREL-X', 'NOMAD-6'];
      const racerColors = [0xf59e0b, 0xef4444, 0x38bdf8, 0x10b981];
      this.arena.vehicleSpawns.forEach((vs, idx) => {
        const stats = VEHICLE_STATS[vs.kind];
        const vId = `veh_${idx}`;
        const model = buildVehicleModel(
          vs.kind,
          vId,
          this.config.mode === 'racing' ? racerColors[idx % racerColors.length] : undefined
        );
        const pos = new THREE.Vector3(vs.x, this.arena.groundHeightAt(vs.x, vs.z), vs.z);
        model.root.position.copy(pos);
        model.root.rotation.y = vs.rotY;
        this.scene.add(model.root);

        const entity: VehicleEntity = {
          id: vId,
          kind: vs.kind,
          name: stats.name,
          model,
          spawnPos: pos.clone(),
          spawnRotY: vs.rotY,
          position: pos,
          yaw: vs.rotY,
          speed: 0,
          steerAngle: 0,
          hp: stats.maxHp,
          maxHp: stats.maxHp,
          alive: true,
          respawnTimer: 0,
          fireCooldown: 0,
          smokeCooldown: 0,
          driverType: this.config.mode === 'racing' ? (idx === 0 ? 'player' : 'racer') : 'none',
          racerName: this.config.mode === 'racing' ? racerNames[idx % racerNames.length] : undefined,
          raceLap: 1,
          raceCheckpoint: 0,
        };
        this.vehicles.push(entity);
      });

      if (this.config.mode === 'racing' && this.vehicles.length > 0) {
        this.playerVehicle = this.vehicles[0];
        this.playerBody.root.visible = false;
        this.viewModelPivot.visible = false;
        this.yaw = -Math.PI / 2;
      }
    }

    // Spawn Mode-Specific Entities
    const botTotal = Math.max(2, Math.min(12, this.config.botCount ?? 8));
    if (this.config.mode === 'campaign') {
      const m = this.config.mission;
      const count = m?.enemyCount ?? 8;
      for (let i = 0; i < count; i++) {
        let arch: EnemyArchetype = 'rifleman';
        if (m?.hasBoss && i === count - 1) arch = 'boss';
        else if (m?.hasSnipers && i % 4 === 2) arch = 'sniper';
        else if (m?.hasHeavyEnemies && i % 3 === 1) arch = 'heavy';
        const spawn = this.arena.enemySpawns[i % this.arena.enemySpawns.length].clone();
        spawn.x += ((i % 3) - 1) * 3.2;
        spawn.z += Math.floor(i / 3) * 2.5;
        this.spawnActor('shadow', arch, spawn);
      }
    } else if (this.config.mode === 'survival') {
      this.wave = 1;
      this.spawnSurvivalWave(1);
    } else if (this.config.mode === 'tdm' || this.config.mode === 'ctf' || this.config.mode === 'conquest') {
      this.timeRemaining = this.config.mode === 'ctf' || this.config.mode === 'conquest' ? 240 : 210;
      const allies = Math.max(1, Math.floor(botTotal / 2) - 1);
      const enemies = Math.max(2, botTotal - allies);
      for (let i = 0; i < allies; i++) {
        const sp = this.arena.allySpawns[i % this.arena.allySpawns.length].clone();
        sp.x += (i - 1) * 2.4;
        this.spawnActor('alpha', 'ally', sp);
      }
      for (let i = 0; i < enemies; i++) {
        const arch: EnemyArchetype = i === 0 ? 'heavy' : i % 4 === 3 ? 'sniper' : 'rifleman';
        const sp = this.arena.enemySpawns[i % this.arena.enemySpawns.length].clone();
        sp.x += ((i % 3) - 1) * 2.2;
        this.spawnActor('shadow', arch, sp);
      }
      if (this.config.mode === 'ctf' && this.arena.ctfBases) {
        this.alphaFlag = {
          pos: this.arena.ctfBases.alphaBase.clone(),
          basePos: this.arena.ctfBases.alphaBase.clone(),
          status: 'base',
          carrierId: null,
          dropTimer: 0,
        };
        this.shadowFlag = {
          pos: this.arena.ctfBases.shadowBase.clone(),
          basePos: this.arena.ctfBases.shadowBase.clone(),
          status: 'base',
          carrierId: null,
          dropTimer: 0,
        };
      }
    } else if (this.config.mode === 'brawl') {
      this.timeRemaining = 210;
      const allSpawns = [...this.arena.enemySpawns, ...this.arena.allySpawns];
      for (let i = 0; i < botTotal; i++) {
        const arch: EnemyArchetype = i % 4 === 0 ? 'heavy' : i % 5 === 3 ? 'sniper' : 'rifleman';
        const sp = allSpawns[i % allSpawns.length].clone();
        sp.x += ((i % 3) - 1) * 3.0;
        this.spawnActor('solo', arch, sp);
      }
    } else if (this.config.mode === 'freeplay') {
      const patrolCount = Math.min(8, Math.max(2, this.config.botCount ?? 4));
      for (let i = 0; i < patrolCount; i++) {
        this.spawnActor('shadow', i % 3 === 1 ? 'heavy' : 'rifleman', this.arena.enemySpawns[i % this.arena.enemySpawns.length].clone());
      }
    } else if (this.config.mode === 'sniper_challenge') {
      for (let i = 0; i < 3; i++) {
        this.spawnActor('shadow', 'sniper', this.arena.enemySpawns[i % 3].clone());
      }
    }
  }

  private spawnSurvivalWave(waveNum: number): void {
    const count = 4 + waveNum * 3;
    for (let i = 0; i < count; i++) {
      let arch: EnemyArchetype = 'rifleman';
      if (waveNum >= 3 && i % 4 === 1) arch = 'heavy';
      if (waveNum >= 4 && i % 5 === 3) arch = 'sniper';
      if (waveNum % 5 === 0 && i === count - 1) arch = 'boss';
      const base = this.arena.enemySpawns[i % this.arena.enemySpawns.length];
      const pos = new THREE.Vector3(
        base.x + (Math.random() - 0.5) * 6,
        0,
        base.z + (Math.random() - 0.5) * 6
      );
      pos.y = this.arena.groundHeightAt(pos.x, pos.z);
      this.spawnActor('shadow', arch, pos);
    }
  }

  private spawnActor(
    team: 'alpha' | 'shadow' | 'solo',
    archetype: EnemyArchetype,
    pos: THREE.Vector3
  ): void {
    const id = `actor_${this.nextActorSeq++}`;
    const visualFaction = team === 'solo' ? (this.nextActorSeq % 2 === 0 ? 'alpha' : 'shadow') : team;
    const appearance = this.appearanceGen.next(visualFaction, archetype);
    const model = buildCharacterModel(archetype, id, this.textures, appearance);
    pos.y = this.arena.groundHeightAt(pos.x, pos.z);
    model.root.position.copy(pos);
    this.scene.add(model.root);

    const diffMult: Record<DifficultyLevel, number> = {
      easy: 0.75,
      normal: 1.0,
      hard: 1.3,
      extreme: 1.65,
    };
    const mult = diffMult[this.config.difficulty];
    const baseHp =
      archetype === 'boss' ? 420 : archetype === 'heavy' ? 185 : archetype === 'sniper' ? 95 : 110;
    const maxHp = Math.round(baseHp * (team === 'alpha' ? 1.15 : mult));

    const namesAlpha = ['ALPHA-BRAVO', 'ALPHA-CHARLIE', 'ALPHA-DELTA', 'ALPHA-ECHO'];
    const namesShadow = ['VIPER', 'KESTREL', 'REAPER', 'TALON', 'JACKAL', 'SPECTER', 'WARDEN'];
    const namesSolo = ['NOMAD', 'STRIKER', 'VULCAN', 'HAVOC', 'BLITZ', 'RAIDER', 'PHANTOM', 'ROGUE'];
    const label =
      archetype === 'boss'
        ? this.config.mission?.id === 8
          ? 'CMD. VIPER'
          : 'WARLORD KESTREL'
        : team === 'alpha'
          ? namesAlpha[(this.nextActorSeq - 1) % namesAlpha.length]
          : team === 'solo'
            ? `${namesSolo[(this.nextActorSeq - 1) % namesSolo.length]}-${this.nextActorSeq}`
            : `${namesShadow[(this.nextActorSeq - 1) % namesShadow.length]}-${this.nextActorSeq}`;

    this.actors.push({
      id,
      name: label,
      team,
      archetype,
      model,
      position: pos.clone(),
      velocity: new THREE.Vector3(),
      yaw: team === 'shadow' ? Math.PI : 0,
      hp: maxHp,
      maxHp,
      alive: true,
      respawnTimer: 0,
      state: 'patrol',
      targetPos: this.pickPatrolPoint(pos),
      fireCooldown: 0.5 + Math.random(),
      stateTimer: 2 + Math.random() * 2,
      walkCycle: Math.random() * 6,
      flinchTimer: 0,
      kills: 0,
      deaths: 0,
      score: 0,
    });
  }

  private pickPatrolPoint(near: THREE.Vector3): THREE.Vector3 {
    const p = new THREE.Vector3(
      THREE.MathUtils.clamp(near.x + (Math.random() - 0.5) * 26, -55, 55),
      0,
      THREE.MathUtils.clamp(near.z + (Math.random() - 0.5) * 26, -55, 55)
    );
    p.y = this.arena.groundHeightAt(p.x, p.z);
    return p;
  }

  private equipWeaponSlot(idx: number): void {
    if (idx < 0 || idx >= this.weaponSlots.length) return;
    this.currentSlotIdx = idx;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.isAds = false;

    if (this.viewModel) {
      this.viewModelPivot.remove(this.viewModel.root);
      this.viewModel.dispose();
    }

    const wId = this.weaponSlots[idx].id;
    this.viewModel = buildWeaponViewModel(wId);
    this.viewModelPivot.add(this.viewModel.root);
    this.viewModel.root.position.set(0.24, -0.22, -0.36);
  }

  public applySettings(next: GameSettings): void {
    this.settings = { ...next };
    audioEngine.applySettings(next);

    const device = detectDeviceProfile();
    this.effectiveControlMode = resolveControlMode(next.controlMode, device);

    if (this.effectiveControlMode === 'mobile' && document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }

    const maxDpr = this.effectiveControlMode === 'mobile' ? 1.5 : 2;
    const dpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, maxDpr);
    this.renderer.setPixelRatio(Math.max(0.5, dpr * next.resolutionScale));

    const shadowsOn = !this.isSoftwareGl && next.shadowQuality !== 'off';
    this.renderer.shadowMap.enabled = shadowsOn;
    if (shadowsOn) {
      this.renderer.shadowMap.needsUpdate = true;
    }

    const effectiveFov =
      this.effectiveControlMode === 'mobile' ? Math.min(105, next.fov + 6) : next.fov;
    this.camera.fov = effectiveFov;
    this.camera.updateProjectionMatrix();
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.keys = {};
      this.mouseDownLeft = false;
      this.mouseDownRight = false;
      this.mobileMoveX = 0;
      this.mobileMoveY = 0;
      this.mobileSprint = false;
      this.mobileFiring = false;
      this.mobileAds = false;
      this.mobileBrake = false;
      this.isAds = false;
      this.pendingFirePress = false;
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock();
      }
    }
  }

  public toggleCameraMode(): void {
    this.cameraMode = this.cameraMode === 'third' ? 'first' : 'third';
    audioEngine.playUiClick();
    this.pushHud(true);
  }

  public setMobileMove(x: number, y: number, sprint = false): void {
    this.mobileMoveX = THREE.MathUtils.clamp(x, -1, 1);
    this.mobileMoveY = THREE.MathUtils.clamp(y, -1, 1);
    this.mobileSprint = sprint && this.settings.autoSprintMobile;
  }

  public setMobileBrake(active: boolean): void {
    this.mobileBrake = active;
  }

  public triggerMobileVehicleAction(): void {
    if (this.paused || this.matchResult !== 'playing') return;
    this.tryEnterOrExitVehicle();
  }

  public tryEnterOrExitVehicle(): void {
    if (this.paused || this.matchResult !== 'playing') return;
    if (this.config.mode === 'racing' && this.playerVehicle) return; // Stay seated in Racing mode

    if (this.playerVehicle) {
      const v = this.playerVehicle;
      const exitRight = new THREE.Vector3(Math.cos(v.yaw), 0, -Math.sin(v.yaw));
      const candidate = v.position.clone().addScaledVector(exitRight, 3.0);
      candidate.y = this.arena.groundHeightAt(candidate.x, candidate.z);
      this.resolveHorizontalCollisions(candidate, 0.5, 1.8);
      this.playerPos.copy(candidate);
      this.playerVel.set(0, 0, 0);
      v.driverType = 'none';
      this.playerVehicle = null;
      this.playerBody.root.visible = true;
      audioEngine.playUiClick();
      this.pushHud(true);
      return;
    }

    if (this.nearbyVehicle && this.nearbyVehicle.alive && this.nearbyVehicle.driverType === 'none') {
      this.playerVehicle = this.nearbyVehicle;
      this.playerVehicle.driverType = 'player';
      this.playerBody.root.visible = false;
      this.viewModelPivot.visible = false;
      this.isAds = false;
      this.isReloading = false;
      this.isCrouching = false;
      audioEngine.playUiClick();
      this.pushHud(true);
    }
  }

  public addMobileLookDelta(dx: number, dy: number): void {
    if (this.paused || this.matchResult !== 'playing') return;
    const sens = 0.0042 * this.settings.touchSensitivity * (this.isAds ? 0.55 : 1);
    const ySign = this.settings.invertY ? 1 : -1;
    this.yaw -= dx * sens;
    this.pitch = THREE.MathUtils.clamp(
      this.pitch + dy * sens * ySign,
      -Math.PI * 0.47,
      Math.PI * 0.47
    );
  }

  public setMobileFire(active: boolean): void {
    if (this.paused || this.matchResult !== 'playing') {
      this.mobileFiring = false;
      return;
    }
    audioEngine.init();
    this.mobileFiring = active;
    if (active) {
      this.pendingFirePress = true;
    } else {
      this.triggerReleased = true;
    }
  }

  public setMobileAds(active: boolean): void {
    this.mobileAds = active;
    if (!this.isReloading) {
      this.isAds = active;
    }
  }

  public toggleMobileAds(): void {
    this.setMobileAds(!this.mobileAds);
  }

  public triggerMobileJump(): void {
    if (this.paused || this.matchResult !== 'playing' || this.playerVehicle) return;
    if (this.isGrounded || this.coyoteTimer > 0) {
      this.playerVel.y = 7.4;
      this.isGrounded = false;
      this.coyoteTimer = 0;
      this.isCrouching = false;
    }
  }

  public triggerMobileReload(): void {
    if (this.paused || this.matchResult !== 'playing' || this.playerVehicle) return;
    this.startReload();
  }

  public triggerMobileCrouch(): void {
    if (this.paused || this.matchResult !== 'playing' || this.playerVehicle) return;
    this.isCrouching = !this.isCrouching;
  }

  public triggerMobileSwapWeapon(): void {
    if (
      this.paused ||
      this.matchResult !== 'playing' ||
      this.playerVehicle ||
      this.weaponSlots.length <= 1
    ) {
      return;
    }
    const nextIdx = (this.currentSlotIdx + 1) % this.weaponSlots.length;
    this.equipWeaponSlot(nextIdx);
  }

  public triggerMobileGrenade(): void {
    if (this.paused || this.matchResult !== 'playing' || this.playerVehicle) return;
    this.throwGrenade();
  }

  public triggerMobileFlashlight(): void {
    if (this.paused || this.matchResult !== 'playing') return;
    this.flashlightOn = !this.flashlightOn;
    this.flashlight.intensity = this.flashlightOn ? 28 : 0;
    audioEngine.playUiClick();
  }

  public requestPointerLock(): void {
    if (this.paused || this.matchResult !== 'playing') return;
    audioEngine.init();
    if (this.effectiveControlMode === 'mobile') return;
    try {
      this.renderer.domElement.requestPointerLock?.();
    } catch {
      // Graceful fallback if iframe blocks pointer lock
    }
  }

  private bindEvents(): void {
    const canvas = this.renderer.domElement;

    const onResize = () => {
      if (this.disposed) return;
      const w = Math.max(1, this.container.clientWidth || window.innerWidth);
      const h = Math.max(1, this.container.clientHeight || window.innerHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (this.disposed) return;
      this.keys[e.code] = true;

      if (
        e.code === 'Space' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'Tab'
      ) {
        e.preventDefault();
      }

      if (e.code === 'KeyP' || (e.code === 'Escape' && !this.isPointerLocked)) {
        if (this.matchResult === 'playing') {
          this.onPauseRequested();
        }
      }

      if (this.paused || this.matchResult !== 'playing') return;

      if (e.code === 'KeyE') this.tryEnterOrExitVehicle();
      if (e.code === 'KeyF') {
        this.flashlightOn = !this.flashlightOn;
        this.flashlight.intensity = this.flashlightOn ? 28 : 0;
        audioEngine.playUiClick();
      }
      if (e.code === 'KeyV') {
        this.toggleCameraMode();
      }

      if (this.playerVehicle) return;

      if (e.code === 'KeyR') this.startReload();
      if (e.code === 'KeyC' || e.code === 'ControlLeft') {
        this.isCrouching = !this.isCrouching;
      }
      if (e.code === 'KeyQ') {
        const nextIdx = (this.currentSlotIdx + 1) % this.weaponSlots.length;
        this.equipWeaponSlot(nextIdx);
      }
      if (e.code === 'KeyG') {
        this.throwGrenade();
      }
      if (e.code.startsWith('Digit')) {
        const num = parseInt(e.code.replace('Digit', ''), 10);
        if (num >= 1 && num <= this.weaponSlots.length) {
          this.equipWeaponSlot(num - 1);
        }
      }
      if (e.code === 'Space' && (this.isGrounded || this.coyoteTimer > 0)) {
        this.playerVel.y = 7.4;
        this.isGrounded = false;
        this.coyoteTimer = 0;
        this.isCrouching = false;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      this.keys[e.code] = false;
    };

    const onWindowBlur = () => {
      this.keys = {};
      this.mouseDownLeft = false;
      this.mouseDownRight = false;
      this.mobileMoveX = 0;
      this.mobileMoveY = 0;
      this.mobileSprint = false;
      this.mobileFiring = false;
      this.mobileAds = false;
      this.isAds = false;
      this.pendingFirePress = false;
    };

    const onMouseMove = (e: MouseEvent) => {
      if (this.paused || this.matchResult !== 'playing') return;
      if (this.effectiveControlMode === 'mobile') return;
      if (document.pointerLockElement === canvas || this.mouseDownRight || this.mouseDownLeft) {
        const sens = 0.0021 * this.settings.mouseSensitivity * (this.isAds ? 0.55 : 1);
        const ySign = this.settings.invertY ? 1 : -1;
        this.yaw -= e.movementX * sens;
        this.pitch = THREE.MathUtils.clamp(
          this.pitch + e.movementY * sens * ySign,
          -Math.PI * 0.47,
          Math.PI * 0.47
        );
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      if (this.paused || this.matchResult !== 'playing') return;
      if (this.effectiveControlMode === 'mobile') return;
      (document.activeElement as HTMLElement | null)?.blur?.();
      if (e.button === 0) {
        this.mouseDownLeft = true;
        this.pendingFirePress = true;
        if (document.pointerLockElement !== canvas) {
          this.requestPointerLock();
        }
      } else if (e.button === 2) {
        this.mouseDownRight = true;
        this.isAds = true;
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (this.effectiveControlMode === 'mobile') return;
      if (e.button === 0) {
        this.mouseDownLeft = false;
        this.triggerReleased = true;
      } else if (e.button === 2) {
        this.mouseDownRight = false;
        this.isAds = false;
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (this.paused || this.matchResult !== 'playing') return;
      if (this.weaponSlots.length <= 1) return;
      const dir = e.deltaY > 0 ? 1 : -1;
      const next = (this.currentSlotIdx + dir + this.weaponSlots.length) % this.weaponSlots.length;
      this.equipWeaponSlot(next);
    };

    const onPointerLockChange = () => {
      this.isPointerLocked = document.pointerLockElement === canvas;
      if (!this.isPointerLocked && !this.paused && this.matchResult === 'playing') {
        // Notify HUD immediately
        this.pushHud(true);
      }
    };

    const onContextMenu = (e: Event) => e.preventDefault();

    const onGamepadConnect = () => {
      this.gamepadConnected = true;
    };
    const onGamepadDisconnect = () => {
      this.gamepadConnected = false;
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      this.contextLost = true;
      this.setPaused(true);
    };

    const onContextRestored = () => {
      if (this.disposed) return;
      this.contextLost = false;
      this.renderer.shadowMap.needsUpdate = true;
      this.lastTime = performance.now();
    };

    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('wheel', onWheel);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    canvas.addEventListener('contextmenu', onContextMenu);
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);
    window.addEventListener('gamepadconnected', onGamepadConnect);
    window.addEventListener('gamepaddisconnected', onGamepadDisconnect);

    this.unbindEvents = () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('wheel', onWheel);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      canvas.removeEventListener('contextmenu', onContextMenu);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      window.removeEventListener('gamepadconnected', onGamepadConnect);
      window.removeEventListener('gamepaddisconnected', onGamepadDisconnect);
    };
  }

  private unbindEvents: () => void = () => {};

  private startReload(): void {
    const slot = this.weaponSlots[this.currentSlotIdx];
    const spec = WEAPONS[slot.id];
    if (this.isReloading || slot.inMag >= spec.magSize || slot.reserve <= 0) return;
    this.isReloading = true;
    this.reloadTimer = spec.reloadTime;
    this.isAds = false;
    audioEngine.playReload();
  }

  private finishReload(): void {
    const slot = this.weaponSlots[this.currentSlotIdx];
    const spec = WEAPONS[slot.id];
    const needed = spec.magSize - slot.inMag;
    const loaded = Math.min(needed, slot.reserve);
    slot.inMag += loaded;
    slot.reserve -= loaded;
    this.isReloading = false;
    this.reloadTimer = 0;
  }

  private throwGrenade(): void {
    if (this.grenades <= 0) return;
    this.grenades--;
    audioEngine.playUiClick();

    const gMesh = new THREE.Mesh(
      this.sharedGrenadeGeo,
      new THREE.MeshStandardMaterial({ color: 0x3f4f38, roughness: 0.5, metalness: 0.4 })
    );
    const dir = new THREE.Vector3(0, 0, -1).applyEuler(this.camera.rotation).normalize();
    const startPos = this.camera.position.clone().addScaledVector(dir, 0.7);
    gMesh.position.copy(startPos);
    this.scene.add(gMesh);

    const vel = dir.multiplyScalar(19);
    vel.y += 4.5;

    this.thrownGrenades.push({
      mesh: gMesh,
      position: startPos,
      velocity: vel,
      fuse: 2.1,
    });
  }

  private detonateExplosion(center: THREE.Vector3, radius: number, maxDamage: number, killerName: string): void {
    audioEngine.playExplosion(Math.max(0.25, 1 - center.distanceTo(this.playerPos) / 70));
    const distToPlayer = center.distanceTo(this.playerPos);
    if (distToPlayer < 26) {
      this.screenShake = Math.max(this.screenShake, (1 - distToPlayer / 26) * 0.45);
    }

    // Fireball flash + smoke plume particles (reusing cached geometries)
    const flash = new THREE.Mesh(
      this.sharedFlashGeo,
      new THREE.MeshBasicMaterial({ color: 0xff8c24, transparent: true, opacity: 0.9 })
    );
    flash.position.copy(center);
    this.scene.add(flash);
    this.effects.push({
      mesh: flash,
      velocity: new THREE.Vector3(0, 2, 0),
      life: 0.35,
      maxLife: 0.35,
      scaleSpeed: 12,
    });

    const smokeCount = this.isSoftwareGl ? 5 : 9;
    for (let i = 0; i < smokeCount; i++) {
      const smoke = new THREE.Mesh(
        this.sharedSmokeGeo,
        new THREE.MeshStandardMaterial({
          color: i % 2 === 0 ? 0x262626 : 0x4b5563,
          transparent: true,
          opacity: 0.8,
          roughness: 1,
        })
      );
      smoke.position.copy(center);
      this.scene.add(smoke);
      this.effects.push({
        mesh: smoke,
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 7,
          3 + Math.random() * 5,
          (Math.random() - 0.5) * 7
        ),
        life: 1.1 + Math.random() * 0.6,
        maxLife: 1.5,
        scaleSpeed: 2.2,
      });
    }

    // Damage nearby actors
    for (const actor of this.actors) {
      if (!actor.alive) continue;
      const d = actor.position.distanceTo(center);
      if (d < radius) {
        const dmg = maxDamage * (1 - d / radius);
        this.damageActor(actor, dmg, false, killerName, 'Explosion');
      }
    }

    // Damage mission targets
    for (const t of this.arena.missionTargets) {
      if (t.destroyed) continue;
      const d = t.position.distanceTo(center);
      if (d < radius) {
        this.damageMissionTarget(t, maxDamage * (1 - d / radius));
      }
    }

    // Damage player if in blast radius
    if (distToPlayer < radius) {
      const dmg = maxDamage * 0.65 * (1 - distToPlayer / radius);
      this.damagePlayer(dmg, center);
    }
  }

  private firePlayerWeapon(): void {
    const slot = this.weaponSlots[this.currentSlotIdx];
    const spec = WEAPONS[slot.id];

    if (this.isReloading) return;
    if (slot.inMag <= 0) {
      audioEngine.playEmptyClick();
      this.startReload();
      this.triggerReleased = false;
      return;
    }

    if (!spec.automatic && !this.triggerReleased) return;
    this.triggerReleased = false;

    slot.inMag--;
    this.fireCooldown = 60 / spec.fireRateRpm;
    this.shotsFired++;

    audioEngine.playGunshot(spec.soundProfile, 1);

    // Muzzle flash & recoil
    this.muzzleFlashTimer = 0.055;
    if (this.viewModel) {
      this.viewModel.muzzleFlash.visible = true;
      this.viewModel.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
      this.viewModel.muzzleLight.intensity = 6;
    }

    const adsMult = this.isAds ? 0.65 : 1.0;
    const crouchMult = this.isCrouching ? 0.72 : 1.0;
    this.recoilPitch += spec.recoilVertical * adsMult * crouchMult;
    this.recoilYaw += (Math.random() - 0.5) * spec.recoilHorizontal * 2 * adsMult;
    this.screenShake = Math.max(this.screenShake, spec.recoilVertical * 0.45);

    // Gather raycast targets
    const rayTargets: THREE.Object3D[] = [...this.arena.raycastWorldMeshes];
    for (const a of this.actors) {
      if (a.alive) rayTargets.push(a.model.root);
    }
    for (const v of this.vehicles) {
      if (v.alive && v !== this.playerVehicle) {
        rayTargets.push(...v.model.hitMeshes);
      }
    }

    const spread = (this.isAds ? spec.adsSpread : spec.baseSpread) * crouchMult;

    for (let p = 0; p < spec.pellets; p++) {
      _v1.set(
        (Math.random() - 0.5) * spread * 2,
        (Math.random() - 0.5) * spread * 2,
        -1
      ).normalize();
      _v1.applyEuler(this.camera.rotation);

      _raycaster.set(this.camera.position, _v1);
      _raycaster.far = spec.range;

      const hits = _raycaster.intersectObjects(rayTargets, true);
      let endPoint = this.camera.position.clone().addScaledVector(_v1, spec.range * 0.55);

      if (hits.length > 0) {
        const hit = hits[0];
        endPoint = hit.point;
        const ud = hit.object.userData;

        if (ud?.actorId) {
          const actor = this.actors.find((a) => a.id === ud.actorId);
          if (actor && actor.alive && actor.team !== 'alpha') {
            const isHead = ud.hitZone === 'head';
            const dmg = spec.damage * (isHead ? spec.headshotMultiplier : 1);
            this.shotsHit++;
            this.damageActor(actor, dmg, isHead, 'YOU', spec.name);
          }
        } else if (ud?.vehicleId) {
          const veh = this.vehicles.find((v) => v.id === ud.vehicleId);
          if (veh && veh.alive) {
            this.shotsHit++;
            this.damageVehicle(veh, spec.damage, 'YOU');
            this.spawnImpactSparks(hit.point, 0xf59e0b);
          }
        } else if (ud?.barrelId) {
          const barrel = this.arena.barrels.find((b) => b.id === ud.barrelId);
          if (barrel && !barrel.exploded) {
            barrel.hp -= spec.damage;
            this.spawnImpactSparks(hit.point, 0xffaa33);
            if (barrel.hp <= 0) {
              barrel.exploded = true;
              barrel.mesh.visible = false;
              this.detonateExplosion(barrel.position, 11, 180, 'YOU');
            }
          }
        } else if (ud?.objectiveTargetId) {
          const target = this.arena.missionTargets.find((t) => t.id === ud.objectiveTargetId);
          if (target && !target.destroyed) {
            this.shotsHit++;
            this.damageMissionTarget(target, spec.damage);
            this.spawnImpactSparks(hit.point, 0x38bdf8);
          }
        } else if (ud?.sniperTargetId) {
          const st = this.arena.sniperTargets.find((t) => t.id === ud.sniperTargetId);
          if (st && st.active) {
            st.active = false;
            st.respawnTimer = 2.6;
            const distBonus = Math.round(hit.distance * 2);
            this.score += st.points + distBonus;
            this.kills++;
            this.shotsHit++;
            this.triggerHitMarker('headshot');
            this.spawnImpactSparks(hit.point, 0xef4444);
          }
        } else {
          this.spawnImpactSparks(hit.point, 0xd1d5db);
        }
      }

      // Tracer line from gun muzzle area
      const isScopedSniper = Boolean(spec.hasScopeOverlay && this.isAds);
      if (this.cameraMode === 'third' && !isScopedSniper) {
        this.playerBody.muzzlePoint.getWorldPosition(_v2);
      } else {
        _v2.set(0.14, -0.1, -0.4).applyEuler(this.camera.rotation).add(this.camera.position);
      }
      this.spawnTracer(_v2, endPoint, 0xffd27d);
    }

    if (slot.inMag === 0 && slot.reserve > 0) {
      this.startReload();
    }
  }

  private damageMissionTarget(target: BuiltArena['missionTargets'][number], dmg: number): void {
    target.hp -= dmg;
    this.triggerHitMarker('hit');
    if (target.hp <= 0 && !target.destroyed) {
      target.destroyed = true;
      target.mesh.visible = false;
      this.score += 300;
      this.detonateExplosion(target.position, 8, 120, 'YOU');
      this.pushKillFeed('YOU', target.label, 'Sabotage', false, true);
    }
  }

  private damageVehicle(veh: VehicleEntity, dmg: number, attackerName: string): void {
    if (!veh.alive) return;
    veh.hp -= dmg;
    if (attackerName === 'YOU') {
      this.triggerHitMarker(veh.hp <= 0 ? 'kill' : 'hit');
    }
    if (veh.hp <= 0) {
      veh.hp = 0;
      veh.alive = false;
      veh.speed = 0;
      veh.respawnTimer = 12;
      veh.model.root.visible = false;

      if (veh === this.playerVehicle) {
        this.playerVehicle = null;
        veh.driverType = 'none';
        this.playerBody.root.visible = true;
        this.playerPos.copy(veh.position).add(new THREE.Vector3(2.4, 0, 0));
        this.damagePlayer(35, veh.position);
      }

      this.detonateExplosion(veh.position, 9, 130, attackerName);
      this.pushKillFeed(attackerName, veh.name, 'Destroyed', false, attackerName === 'YOU');
    }
  }

  private damageActor(
    actor: AIActor,
    dmg: number,
    headshot: boolean,
    killerName: string,
    weaponName: string
  ): void {
    if (!actor.alive) return;
    actor.hp -= dmg;
    actor.flinchTimer = 0.14;
    actor.state = 'engage';

    if (killerName === 'YOU') {
      this.triggerHitMarker(actor.hp <= 0 ? 'kill' : headshot ? 'headshot' : 'hit');
    }

    if (actor.hp <= 0) {
      actor.alive = false;
      actor.deaths++;
      const respawnMode =
        this.config.mode === 'tdm' ||
        this.config.mode === 'brawl' ||
        this.config.mode === 'ctf' ||
        this.config.mode === 'conquest' ||
        this.config.mode === 'freeplay';
      actor.respawnTimer = respawnMode ? 3.5 : 9999;
      actor.model.root.rotation.x = -Math.PI / 2;
      actor.model.root.position.y = this.arena.groundHeightAt(actor.position.x, actor.position.z) + 0.18;

      // Drop carried CTF flag if killed while carrying
      if (this.alphaFlag && this.alphaFlag.carrierId === actor.id) {
        this.alphaFlag.status = 'dropped';
        this.alphaFlag.carrierId = null;
        this.alphaFlag.pos.copy(actor.position);
        this.alphaFlag.dropTimer = 12;
      }
      if (this.shadowFlag && this.shadowFlag.carrierId === actor.id) {
        this.shadowFlag.status = 'dropped';
        this.shadowFlag.carrierId = null;
        this.shadowFlag.pos.copy(actor.position);
        this.shadowFlag.dropTimer = 12;
      }

      if (killerName === 'YOU') {
        this.kills++;
        if (headshot) this.headshots++;
        const pts = (actor.archetype === 'boss' ? 500 : actor.archetype === 'heavy' ? 180 : 100) + (headshot ? 50 : 0);
        this.score += pts;
        if (this.config.mode === 'tdm') this.alphaScore++;
        if (this.config.mode === 'conquest') this.alphaScore += 2;
      } else {
        const killerActor = this.actors.find((a) => a.name === killerName);
        if (killerActor) {
          killerActor.kills++;
          killerActor.score += 100;
        }
        if (this.config.mode === 'tdm') {
          if (actor.team === 'shadow') this.alphaScore++;
          else this.shadowScore++;
        } else if (this.config.mode === 'conquest') {
          if (actor.team === 'shadow') this.alphaScore += 2;
          else this.shadowScore += 2;
        }
      }

      this.pushKillFeed(killerName, actor.name, weaponName, headshot, killerName === 'YOU');
    }
  }

  private damagePlayer(dmg: number, sourcePos?: THREE.Vector3): void {
    if (this.matchResult !== 'playing') return;

    // Vehicles absorb 60% of incoming gunfire when seated
    if (this.playerVehicle && this.playerVehicle.alive) {
      this.damageVehicle(this.playerVehicle, dmg * 0.75, 'Hostile');
      dmg *= 0.35;
    }

    // Armor absorbs 65% first
    if (this.armor > 0) {
      const absorbed = Math.min(this.armor, dmg * 0.65);
      this.armor -= absorbed;
      this.health -= dmg - absorbed;
    } else {
      this.health -= dmg;
    }

    this.damageFlash = 1.0;
    this.screenShake = Math.max(this.screenShake, 0.15);

    if (sourcePos) {
      const dx = sourcePos.x - this.playerPos.x;
      const dz = sourcePos.z - this.playerPos.z;
      this.damageDirAngle = Math.atan2(dx, dz) + this.yaw;
    }

    if (this.health <= 0) {
      this.health = 0;
      this.deaths++;
      const respawnModes =
        this.config.mode === 'tdm' ||
        this.config.mode === 'brawl' ||
        this.config.mode === 'ctf' ||
        this.config.mode === 'conquest' ||
        this.config.mode === 'freeplay';
      if (respawnModes) {
        if (this.config.mode === 'tdm') this.shadowScore++;
        if (this.config.mode === 'conquest') this.shadowScore += 2;
        if (this.shadowFlag && this.shadowFlag.carrierId === 'player') {
          this.shadowFlag.status = 'dropped';
          this.shadowFlag.carrierId = null;
          this.shadowFlag.pos.copy(this.playerPos);
          this.shadowFlag.dropTimer = 12;
        }
        this.pushKillFeed('Opposition', 'YOU', 'Combat', false, false);
        this.health = this.maxHealth;
        this.armor = 50;
        if (this.playerVehicle) {
          this.playerVehicle.driverType = 'none';
          this.playerVehicle = null;
          this.playerBody.root.visible = true;
        }
        this.playerPos.copy(this.arena.playerSpawn);
      } else {
        this.endMatch('defeat', 'Operator incapacitated in combat.');
      }
    }
  }

  private triggerHitMarker(type: HudState['hitMarker']): void {
    this.hitMarkerType = type;
    this.hitMarkerTimer = 0.18;
    audioEngine.playHitMarker(type === 'headshot' || type === 'kill');
  }

  private pushKillFeed(killer: string, victim: string, weapon: string, headshot: boolean, isPlayerKill: boolean): void {
    this.killFeed.unshift({
      id: this.nextKillFeedId++,
      killer,
      victim,
      weapon,
      headshot,
      isPlayerKill,
      timestamp: performance.now(),
    });
    if (this.killFeed.length > 5) this.killFeed.pop();
  }

  private spawnImpactSparks(pos: THREE.Vector3, colorHex: number): void {
    const count = this.effects.length > 60 ? 2 : 4;
    for (let i = 0; i < count; i++) {
      if (this.effects.length >= 72) {
        const oldest = this.effects.shift()!;
        this.scene.remove(oldest.mesh);
        (oldest.mesh.material as THREE.Material).dispose();
      }
      const m = new THREE.Mesh(
        this.sharedSparkGeo,
        new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 })
      );
      m.position.copy(pos);
      this.scene.add(m);
      this.effects.push({
        mesh: m,
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 6,
          1.5 + Math.random() * 4,
          (Math.random() - 0.5) * 6
        ),
        life: 0.25,
        maxLife: 0.25,
        scaleSpeed: -1,
      });
    }
  }

  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3, colorHex: number): void {
    if (this.tracers.length >= 36) {
      const oldest = this.tracers.shift()!;
      this.scene.remove(oldest.line);
      oldest.line.geometry.dispose();
      (oldest.line.material as THREE.Material).dispose();
    }
    const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
    const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.65 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.055 });
  }

  private resolveHorizontalCollisions(pos: THREE.Vector3, radius: number, height: number): void {
    // Keep within playable arena perimeter
    pos.x = THREE.MathUtils.clamp(pos.x, -this.arena.arenaRadius, this.arena.arenaRadius);
    pos.z = THREE.MathUtils.clamp(pos.z, -this.arena.arenaRadius, this.arena.arenaRadius);

    for (const box of this.arena.colliders) {
      if (box.mesh && !box.mesh.visible) continue;
      if (pos.y + height < box.minY || pos.y >= box.maxY - 0.25) continue;

      const closestX = THREE.MathUtils.clamp(pos.x, box.minX, box.maxX);
      const closestZ = THREE.MathUtils.clamp(pos.z, box.minZ, box.maxZ);
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        if (distSq > 0.00001) {
          const d = Math.sqrt(distSq);
          const overlap = radius - d;
          pos.x += (dx / d) * overlap;
          pos.z += (dz / d) * overlap;
        } else {
          // Inside box fallback: push out along shallowest axis
          const penLeft = Math.abs(pos.x - box.minX);
          const penRight = Math.abs(box.maxX - pos.x);
          const penFront = Math.abs(pos.z - box.minZ);
          const penBack = Math.abs(box.maxZ - pos.z);
          const m = Math.min(penLeft, penRight, penFront, penBack);
          if (m === penLeft) pos.x = box.minX - radius;
          else if (m === penRight) pos.x = box.maxX + radius;
          else if (m === penFront) pos.z = box.minZ - radius;
          else pos.z = box.maxZ + radius;
        }
      }
    }
  }

  private getSupportHeight(x: number, z: number, currentY: number, radius = 0.4): number {
    let supportY = this.arena.groundHeightAt(x, z);
    for (const box of this.arena.colliders) {
      if (box.mesh && !box.mesh.visible) continue;
      if (
        x + radius > box.minX &&
        x - radius < box.maxX &&
        z + radius > box.minZ &&
        z - radius < box.maxZ &&
        currentY >= box.maxY - 0.35
      ) {
        if (box.maxY > supportY) supportY = box.maxY;
      }
    }
    return supportY;
  }

  private pollGamepad(dt: number): { moveX: number; moveZ: number; sprint: boolean; ads: boolean; fire: boolean } {
    const result = { moveX: 0, moveZ: 0, sprint: false, ads: false, fire: false };
    if (!this.settings.gamepadEnabled || !navigator.getGamepads) return result;
    const pads = navigator.getGamepads();
    const gp = pads?.[0];
    if (!gp) return result;

    this.gamepadConnected = true;
    const deadzone = 0.16;
    const lx = Math.abs(gp.axes[0] ?? 0) > deadzone ? gp.axes[0] : 0;
    const ly = Math.abs(gp.axes[1] ?? 0) > deadzone ? gp.axes[1] : 0;
    const rx = Math.abs(gp.axes[2] ?? 0) > deadzone ? gp.axes[2] : 0;
    const ry = Math.abs(gp.axes[3] ?? 0) > deadzone ? gp.axes[3] : 0;

    result.moveX = lx;
    result.moveZ = ly;

    const lookSpeed = 2.4 * this.settings.mouseSensitivity * (this.isAds ? 0.55 : 1);
    const ySign = this.settings.invertY ? 1 : -1;
    this.yaw -= rx * lookSpeed * dt;
    this.pitch = THREE.MathUtils.clamp(this.pitch + ry * lookSpeed * dt * ySign, -Math.PI * 0.47, Math.PI * 0.47);

    const btn = (idx: number) => Boolean(gp.buttons[idx]?.pressed);
    const justPressed = (idx: number) => btn(idx) && !this.prevGamepadButtons[idx];

    result.fire = (gp.buttons[7]?.value ?? 0) > 0.35; // RT
    result.ads = (gp.buttons[6]?.value ?? 0) > 0.35; // LT
    result.sprint = btn(10); // L3

    if (justPressed(0) && !this.playerVehicle && this.isGrounded) {
      this.playerVel.y = 6.9;
      this.isGrounded = false;
    }
    if (justPressed(1) && !this.playerVehicle) this.isCrouching = !this.isCrouching;
    if (justPressed(2) && !this.playerVehicle) this.startReload();
    if (justPressed(3)) {
      if (this.playerVehicle || this.nearbyVehicle) {
        this.tryEnterOrExitVehicle();
      } else {
        this.equipWeaponSlot((this.currentSlotIdx + 1) % this.weaponSlots.length);
      }
    }
    if (justPressed(4) && !this.playerVehicle) this.throwGrenade();
    if (justPressed(9)) this.onPauseRequested();

    this.prevGamepadButtons = gp.buttons.map((b) => b.pressed);
    return result;
  }

  private updatePlayer(dt: number): void {
    const gp = this.pollGamepad(dt);

    // Find nearest enterable vehicle when on foot
    this.nearbyVehicle = null;
    if (!this.playerVehicle) {
      let bestDist = 4.8;
      for (const v of this.vehicles) {
        if (!v.alive || v.driverType !== 'none') continue;
        const d = v.position.distanceTo(this.playerPos);
        if (d < bestDist) {
          bestDist = d;
          this.nearbyVehicle = v;
        }
      }
    }

    if (this.playerVehicle) {
      this.updatePlayerInVehicle(dt, gp);
      return;
    }

    const slot = this.weaponSlots[this.currentSlotIdx];
    const spec = WEAPONS[slot.id];

    // Omnidirectional movement via WASD + Arrow keys + Gamepad + Mobile Virtual Joystick
    const moveForward = THREE.MathUtils.clamp(
      (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0) -
        (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0) -
        gp.moveZ +
        this.mobileMoveY,
      -1,
      1
    );
    const moveRight = THREE.MathUtils.clamp(
      (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0) -
        (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0) +
        gp.moveX +
        this.mobileMoveX,
      -1,
      1
    );
    const moveMagnitude = Math.hypot(moveForward, moveRight);
    const sprinting =
      (this.keys['ShiftLeft'] || this.keys['ShiftRight'] || gp.sprint || this.mobileSprint) &&
      moveMagnitude > 0.1 &&
      !this.isAds &&
      !this.isCrouching;

    const baseSpeed = this.isCrouching ? 4.2 : sprinting ? 10.6 : 7.0;
    const speed = baseSpeed * spec.moveSpeedMultiplier * (this.isAds ? 0.72 : 1.0);

    _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
    _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).normalize();

    _v1.set(0, 0, 0).addScaledVector(_forward, moveForward).addScaledVector(_right, moveRight);
    if (_v1.lengthSq() > 1) _v1.normalize();

    this.playerVel.x = THREE.MathUtils.damp(this.playerVel.x, _v1.x * speed, 14, dt);
    this.playerVel.z = THREE.MathUtils.damp(this.playerVel.z, _v1.z * speed, 14, dt);
    this.playerVel.y -= 19.5 * dt;

    this.playerPos.addScaledVector(this.playerVel, dt);
    this.resolveHorizontalCollisions(this.playerPos, 0.48, this.isCrouching ? 1.15 : 1.75);

    const supportY = this.getSupportHeight(this.playerPos.x, this.playerPos.z, this.playerPos.y);
    if (this.playerPos.y <= supportY + 0.04 && this.playerVel.y <= 0) {
      this.playerPos.y = supportY;
      this.playerVel.y = 0;
      this.isGrounded = true;
      this.coyoteTimer = 0.12;
    } else {
      this.isGrounded = false;
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    // Smooth Crouch Eye Height + Headbob
    const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    if (this.isGrounded && horizSpeed > 0.8) {
      this.bobTimer += dt * (sprinting ? 12.5 : 8.5);
      this.playerWalkCycle += dt * horizSpeed * 1.9;
      this.footstepTimer -= dt;
      if (this.footstepTimer <= 0) {
        audioEngine.playFootstep(sprinting);
        this.footstepTimer = sprinting ? 0.34 : 0.48;
      }
    } else {
      this.bobTimer = 0;
    }

    const targetEye = this.isCrouching ? 1.12 : 1.68;
    this.eyeHeight = THREE.MathUtils.damp(this.eyeHeight, targetEye, 12, dt);
    const bobOffsetY = this.isGrounded && horizSpeed > 0.8 ? Math.sin(this.bobTimer) * (this.isAds ? 0.012 : 0.04) : 0;

    // Recoil recovery
    this.recoilPitch = THREE.MathUtils.damp(this.recoilPitch, 0, 10, dt);
    this.recoilYaw = THREE.MathUtils.damp(this.recoilYaw, 0, 10, dt);
    this.screenShake = THREE.MathUtils.damp(this.screenShake, 0, 12, dt);

    const shakeX = (Math.random() - 0.5) * this.screenShake * 0.04;
    const shakeY = (Math.random() - 0.5) * this.screenShake * 0.04;

    // ADS State & FOV (adapt base FOV for mobile landscape screens)
    this.isAds = (this.mouseDownRight || gp.ads || this.mobileAds) && !this.isReloading;
    const baseFov =
      this.effectiveControlMode === 'mobile' ? Math.min(105, this.settings.fov + 6) : this.settings.fov;
    const targetFov = this.isAds ? spec.adsFov : sprinting ? baseFov + 5 : baseFov;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 14, dt);
      this.camera.updateProjectionMatrix();
    }

    const isScopedSniper = Boolean(spec.hasScopeOverlay && this.isAds);
    const effectiveThirdPerson = this.cameraMode === 'third' && !isScopedSniper;

    const playerHeightScale = this.playerBody.appearance.heightScale;

    // Update Visible Player Body (First-Person legs/torso OR full Third-Person soldier)
    if (effectiveThirdPerson) {
      this.playerBody.headGroup.visible = true;
      this.playerBody.rightArmPivot.visible = true;
      this.playerBody.leftArmPivot.visible = true;
      this.viewModelPivot.visible = false;

      // Turn body toward movement direction when moving freely, or toward aim when shooting/ADS
      let targetBodyYaw = Math.PI + this.yaw;
      if (!this.isAds && !this.mouseDownLeft && horizSpeed > 0.6) {
        targetBodyYaw = Math.atan2(this.playerVel.x, this.playerVel.z);
      }
      let angleDiff = targetBodyYaw - this.playerBodyYaw;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
      this.playerBodyYaw += angleDiff * Math.min(1, dt * 12);

      this.playerBody.root.position.set(this.playerPos.x, this.playerPos.y, this.playerPos.z);
      this.playerBody.root.rotation.y = this.playerBodyYaw;
      this.playerBody.root.scale.set(1, (this.isCrouching ? 0.72 : 1) * playerHeightScale, 1);
      this.playerBody.rightArmPivot.rotation.x = -this.pitch * 0.75;
    } else {
      // First-person: hide head & arms so camera doesn't clip, keep torso & legs visible when looking down
      this.playerBody.headGroup.visible = false;
      this.playerBody.rightArmPivot.visible = false;
      this.playerBody.leftArmPivot.visible = false;
      this.viewModelPivot.visible = true;

      const fpBodyYaw = Math.PI + this.yaw;
      this.playerBodyYaw = fpBodyYaw;
      this.playerBody.root.position.set(
        this.playerPos.x - _forward.x * 0.14,
        this.playerPos.y,
        this.playerPos.z - _forward.z * 0.14
      );
      this.playerBody.root.rotation.y = fpBodyYaw;
      this.playerBody.root.scale.set(1, (this.isCrouching ? 0.72 : 1) * playerHeightScale, 1);
    }

    // Leg & Arm Stride Animation
    if (!this.isGrounded) {
      this.playerBody.leftLegPivot.rotation.x = THREE.MathUtils.damp(this.playerBody.leftLegPivot.rotation.x, 0.35, 10, dt);
      this.playerBody.rightLegPivot.rotation.x = THREE.MathUtils.damp(this.playerBody.rightLegPivot.rotation.x, -0.35, 10, dt);
    } else if (horizSpeed > 0.6) {
      const swing = Math.sin(this.playerWalkCycle) * (sprinting ? 0.72 : 0.5);
      this.playerBody.leftLegPivot.rotation.x = swing;
      this.playerBody.rightLegPivot.rotation.x = -swing;
    } else {
      this.playerBody.leftLegPivot.rotation.x = THREE.MathUtils.damp(this.playerBody.leftLegPivot.rotation.x, 0, 12, dt);
      this.playerBody.rightLegPivot.rotation.x = THREE.MathUtils.damp(this.playerBody.rightLegPivot.rotation.x, 0, 12, dt);
    }

    this.camera.rotation.set(this.pitch + this.recoilPitch, this.yaw + this.recoilYaw, 0, 'YXZ');

    if (effectiveThirdPerson) {
      const pivot = _v2.set(
        this.playerPos.x,
        this.playerPos.y + this.eyeHeight * 0.94 + bobOffsetY * 0.35,
        this.playerPos.z
      );
      const lookDir = _v3.set(0, 0, -1).applyEuler(this.camera.rotation).normalize();
      const backDist = this.isAds
        ? 1.85
        : this.effectiveControlMode === 'mobile'
          ? 2.85
          : 3.3;
      const rightOffset = this.isAds
        ? 0.54
        : this.effectiveControlMode === 'mobile'
          ? 0.58
          : 0.68;

      const desiredCam = pivot
        .clone()
        .addScaledVector(lookDir, -backDist)
        .addScaledVector(_right, rightOffset);
      desiredCam.y += 0.22;

      // Prevent camera from clipping into walls/ground
      const toCam = desiredCam.clone().sub(pivot);
      const maxCamDist = toCam.length();
      toCam.divideScalar(maxCamDist || 1);
      _raycaster.set(pivot, toCam);
      _raycaster.far = maxCamDist;
      const camHits = _raycaster.intersectObjects(this.arena.raycastWorldMeshes, false);
      if (camHits.length > 0) {
        desiredCam.copy(pivot).addScaledVector(toCam, Math.max(0.45, camHits[0].distance - 0.22));
      }
      const camGround = this.arena.groundHeightAt(desiredCam.x, desiredCam.z) + 0.35;
      if (desiredCam.y < camGround) desiredCam.y = camGround;

      this.camera.position.set(desiredCam.x + shakeX, desiredCam.y + shakeY, desiredCam.z);
    } else {
      this.camera.position.set(
        this.playerPos.x + _forward.x * 0.08 + shakeX,
        this.playerPos.y + this.eyeHeight + bobOffsetY + shakeY,
        this.playerPos.z + _forward.z * 0.08
      );
    }

    // Weapon Firing & Reloading
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.isReloading) {
      this.pendingFirePress = false;
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) this.finishReload();
    } else if (
      (this.mouseDownLeft || this.pendingFirePress || gp.fire || this.mobileFiring) &&
      this.fireCooldown <= 0
    ) {
      this.pendingFirePress = false;
      this.firePlayerWeapon();
    }

    // Animate 3D Viewmodel (sway, ADS centering, reload dip, recoil kick)
    if (this.viewModel) {
      const vm = this.viewModel.root;
      vm.visible = !isScopedSniper && !effectiveThirdPerson;

      const targetX = this.isAds ? 0 : 0.24 + Math.cos(this.bobTimer * 0.5) * 0.012;
      const targetY = this.isReloading ? -0.38 : this.isAds ? -0.11 : -0.22 + Math.abs(bobOffsetY) * 0.4;
      const targetZ = this.isAds ? -0.26 : -0.36;

      vm.position.x = THREE.MathUtils.damp(vm.position.x, targetX, 16, dt);
      vm.position.y = THREE.MathUtils.damp(vm.position.y, targetY, 16, dt);
      vm.position.z = THREE.MathUtils.damp(vm.position.z, targetZ + Math.min(0.08, this.recoilPitch * 1.4), 20, dt);
      vm.rotation.x = THREE.MathUtils.damp(
        vm.rotation.x,
        this.isReloading ? -0.45 : this.recoilPitch * 2.2,
        16,
        dt
      );

      if (this.muzzleFlashTimer > 0) {
        this.muzzleFlashTimer -= dt;
        if (this.muzzleFlashTimer <= 0) {
          this.viewModel.muzzleFlash.visible = false;
          this.viewModel.muzzleLight.intensity = 0;
        }
      }
    }

    // Pickups collection
    for (const p of this.arena.pickups) {
      if (!p.active) {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) p.active = true;
        continue;
      }
      if (p.position.distanceTo(this.playerPos) < 1.8) {
        let used = false;
        if (p.kind === 'health' && this.health < this.maxHealth) {
          this.health = Math.min(this.maxHealth, this.health + 40);
          used = true;
        } else if (p.kind === 'armor' && this.armor < this.maxArmor) {
          this.armor = Math.min(this.maxArmor, this.armor + 45);
          used = true;
        } else if (p.kind === 'ammo') {
          this.weaponSlots.forEach((ws) => {
            ws.reserve = Math.min(WEAPONS[ws.id].reserveMax, ws.reserve + WEAPONS[ws.id].magSize * 2);
          });
          this.grenades = Math.min(3, this.grenades + 1);
          used = true;
        }
        if (used) {
          p.active = false;
          p.respawnTimer = 18;
          audioEngine.playPickup();
        }
      }
    }
  }

  private updatePlayerInVehicle(
    dt: number,
    gp: { moveX: number; moveZ: number; sprint: boolean; ads: boolean; fire: boolean }
  ): void {
    const v = this.playerVehicle;
    if (!v || !v.alive) return;

    const stats = VEHICLE_STATS[v.kind];
    const throttle = THREE.MathUtils.clamp(
      (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0) -
        (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0) -
        gp.moveZ +
        this.mobileMoveY,
      -1,
      1
    );
    const steer = THREE.MathUtils.clamp(
      (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0) -
        (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0) -
        gp.moveX -
        this.mobileMoveX,
      -1,
      1
    );
    const braking = Boolean(this.keys['Space'] || this.mobileBrake || gp.ads);
    const boost = Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight'] || gp.sprint || this.mobileSprint);
    const maxForward = stats.maxSpeed * (boost ? 1.2 : 1.0);

    if (braking) {
      v.speed = THREE.MathUtils.damp(v.speed, 0, 7.5, dt);
    } else if (throttle > 0.08) {
      v.speed = Math.min(maxForward, v.speed + stats.accel * throttle * (boost ? 1.25 : 1.0) * dt);
    } else if (throttle < -0.08) {
      const decel = v.speed > 0 ? stats.brakeDecel : stats.accel * 0.75;
      v.speed = Math.max(-stats.reverseSpeed, v.speed + decel * throttle * dt);
    } else {
      v.speed = THREE.MathUtils.damp(v.speed, 0, 2.8, dt);
    }

    const speedRatio = Math.min(1, Math.abs(v.speed) / 6);
    const dirSign = v.speed >= -0.4 ? 1 : -1;
    v.steerAngle = THREE.MathUtils.damp(v.steerAngle, steer * 0.45, 10, dt);
    if (Math.abs(v.speed) > 0.45) {
      v.yaw += steer * stats.turnRate * speedRatio * dirSign * dt;
    }

    // Gentle chase-camera alignment when accelerating straight ahead
    if (Math.abs(v.speed) > 3 && !this.mouseDownRight) {
      const desiredCamYaw = Math.PI + v.yaw;
      let diff = desiredCamYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * Math.min(1, dt * 1.9);
    }

    // Aim mounted turret toward camera look direction
    if (v.model.turretGroup) {
      v.model.turretGroup.rotation.y = this.yaw + Math.PI - v.yaw;
    }

    // Fire vehicle mounted weapon
    if (v.fireCooldown > 0) v.fireCooldown -= dt;
    if (
      stats.hasWeapon &&
      (this.mouseDownLeft || this.pendingFirePress || gp.fire || this.mobileFiring) &&
      v.fireCooldown <= 0
    ) {
      this.pendingFirePress = false;
      this.fireVehicleWeapon(v);
    }

    // Sync player position to vehicle & position Chase Camera
    this.playerPos.copy(v.position);
    this.recoilPitch = THREE.MathUtils.damp(this.recoilPitch, 0, 10, dt);
    this.recoilYaw = THREE.MathUtils.damp(this.recoilYaw, 0, 10, dt);
    this.screenShake = THREE.MathUtils.damp(this.screenShake, 0, 12, dt);

    const baseFov =
      this.effectiveControlMode === 'mobile' ? Math.min(105, this.settings.fov + 6) : this.settings.fov;
    const targetFov = baseFov + Math.min(12, Math.abs(v.speed) * 0.35);
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 10, dt);
      this.camera.updateProjectionMatrix();
    }

    const chasePitch = THREE.MathUtils.clamp(this.pitch, -0.45, 0.35);
    this.camera.rotation.set(chasePitch, this.yaw, 0, 'YXZ');

    const pivot = _v2.set(v.position.x, v.position.y + 1.85, v.position.z);
    const lookDir = _v3.set(0, 0, -1).applyEuler(this.camera.rotation).normalize();
    const desiredCam = pivot.clone().addScaledVector(lookDir, -7.2);
    desiredCam.y += 1.05;

    const toCam = desiredCam.clone().sub(pivot);
    const maxCamDist = toCam.length();
    toCam.divideScalar(maxCamDist || 1);
    _raycaster.set(pivot, toCam);
    _raycaster.far = maxCamDist;
    const camHits = _raycaster.intersectObjects(this.arena.raycastWorldMeshes, false);
    if (camHits.length > 0) {
      desiredCam.copy(pivot).addScaledVector(toCam, Math.max(1.2, camHits[0].distance - 0.3));
    }
    const camGround = this.arena.groundHeightAt(desiredCam.x, desiredCam.z) + 0.6;
    if (desiredCam.y < camGround) desiredCam.y = camGround;
    this.camera.position.copy(desiredCam);
  }

  private fireVehicleWeapon(v: VehicleEntity): void {
    const stats = VEHICLE_STATS[v.kind];
    v.fireCooldown = stats.fireInterval;
    audioEngine.playGunshot(v.kind === 'apc' ? 'heavy_ar' : 'lmg', 1);
    this.screenShake = Math.max(this.screenShake, 0.09);

    const rayTargets: THREE.Object3D[] = [...this.arena.raycastWorldMeshes];
    for (const a of this.actors) {
      if (a.alive) rayTargets.push(a.model.root);
    }
    for (const other of this.vehicles) {
      if (other.alive && other !== v) rayTargets.push(...other.model.hitMeshes);
    }

    _v1.set((Math.random() - 0.5) * 0.025, (Math.random() - 0.5) * 0.025, -1).normalize();
    _v1.applyEuler(this.camera.rotation);
    _raycaster.set(this.camera.position, _v1);
    _raycaster.far = 160;
    const hits = _raycaster.intersectObjects(rayTargets, true);
    let endPoint = this.camera.position.clone().addScaledVector(_v1, 90);

    if (hits.length > 0) {
      const hit = hits[0];
      endPoint = hit.point;
      const ud = hit.object.userData;
      if (ud?.actorId) {
        const actor = this.actors.find((a) => a.id === ud.actorId);
        if (actor && actor.alive && actor.team !== 'alpha') {
          this.damageActor(actor, stats.weaponDamage, false, 'YOU', `${v.name} MG`);
        }
      } else if (ud?.vehicleId) {
        const other = this.vehicles.find((ov) => ov.id === ud.vehicleId);
        if (other && other.alive) this.damageVehicle(other, stats.weaponDamage, 'YOU');
      } else if (ud?.barrelId) {
        const barrel = this.arena.barrels.find((b) => b.id === ud.barrelId);
        if (barrel && !barrel.exploded) {
          barrel.hp -= stats.weaponDamage;
          if (barrel.hp <= 0) {
            barrel.exploded = true;
            barrel.mesh.visible = false;
            this.detonateExplosion(barrel.position, 11, 180, 'YOU');
          }
        }
      } else {
        this.spawnImpactSparks(hit.point, 0xfbbf24);
      }
    }

    const muzzlePos = new THREE.Vector3();
    v.model.muzzlePoint.getWorldPosition(muzzlePos);
    this.spawnTracer(muzzlePos, endPoint, 0xffaa33);
  }

  private updateVehicles(dt: number): void {
    const racerDiffMult: Record<DifficultyLevel, number> = {
      easy: 0.72,
      normal: 0.86,
      hard: 0.98,
      extreme: 1.07,
    };

    for (const v of this.vehicles) {
      if (!v.alive) {
        v.respawnTimer -= dt;
        if (v.respawnTimer <= 0) {
          v.alive = true;
          v.hp = v.maxHp;
          v.speed = 0;
          v.position.copy(v.spawnPos);
          v.yaw = v.spawnRotY;
          v.model.root.position.copy(v.position);
          v.model.root.rotation.y = v.yaw;
          v.model.root.visible = true;
        }
        continue;
      }

      const stats = VEHICLE_STATS[v.kind];

      // AI Rival Racer steering
      if (v.driverType === 'racer' && this.arena.raceCheckpoints.length > 0) {
        const targetCp = this.arena.raceCheckpoints[v.raceCheckpoint];
        const dx = targetCp.x - v.position.x;
        const dz = targetCp.z - v.position.z;
        const desiredYaw = Math.atan2(dx, dz);
        let diff = desiredYaw - v.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const steerCmd = THREE.MathUtils.clamp(diff * 2.2, -1, 1);
        v.steerAngle = steerCmd * 0.4;
        v.yaw += steerCmd * stats.turnRate * 0.95 * dt;

        const cornerBrake = Math.abs(diff) > 0.65 ? 0.72 : 1.0;
        const targetSpeed = stats.maxSpeed * racerDiffMult[this.config.difficulty] * cornerBrake;
        v.speed = THREE.MathUtils.damp(v.speed, targetSpeed, 3.2, dt);
      } else if (v.driverType === 'none') {
        v.speed = THREE.MathUtils.damp(v.speed, 0, 4.0, dt);
      }

      // Move vehicle forward along heading
      const prevX = v.position.x;
      const prevZ = v.position.z;
      v.position.x += Math.sin(v.yaw) * v.speed * dt;
      v.position.z += Math.cos(v.yaw) * v.speed * dt;
      this.resolveHorizontalCollisions(v.position, stats.collisionRadius, 2.0);

      // Damp speed if collided into obstacle
      const actualDist = Math.hypot(v.position.x - prevX, v.position.z - prevZ);
      const expectedDist = Math.abs(v.speed) * dt;
      if (expectedDist > 0.05 && actualDist < expectedDist * 0.55) {
        v.speed *= 0.45;
      }

      // Vehicle-to-vehicle bump separation
      for (const other of this.vehicles) {
        if (!other.alive || other === v) continue;
        const minSep = stats.collisionRadius + VEHICLE_STATS[other.kind].collisionRadius;
        const dx = v.position.x - other.position.x;
        const dz = v.position.z - other.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.001 && dist < minSep) {
          const push = (minSep - dist) * 0.5;
          v.position.x += (dx / dist) * push;
          v.position.z += (dz / dist) * push;
          other.position.x -= (dx / dist) * push;
          other.position.z -= (dz / dist) * push;
        }
      }

      v.position.y = this.arena.groundHeightAt(v.position.x, v.position.z);
      v.model.root.position.copy(v.position);
      v.model.root.rotation.y = v.yaw;

      // Wheel rotation & front wheel steering visuals
      const wheelSpin = (v.speed * dt) / 0.42;
      for (const w of v.model.wheels) {
        w.rotation.x += wheelSpin;
      }
      for (const fp of v.model.frontWheelPivots) {
        fp.rotation.y = v.steerAngle;
      }

      // Ramming / Roadkill damage on AI actors
      if (Math.abs(v.speed) > 7.5 && v.driverType === 'player') {
        for (const actor of this.actors) {
          if (!actor.alive || actor.team === 'alpha') continue;
          const dist = Math.hypot(actor.position.x - v.position.x, actor.position.z - v.position.z);
          if (dist < stats.collisionRadius + 0.75) {
            const dmg = Math.min(200, Math.abs(v.speed) * 7.5);
            this.damageActor(actor, dmg, false, 'YOU', 'Vehicle Impact');
            actor.position.x += Math.sin(v.yaw) * 2.5;
            actor.position.z += Math.cos(v.yaw) * 2.5;
          }
        }
      }

      // Damage smoke emitter when below 40% HP
      if (v.hp < v.maxHp * 0.4) {
        v.smokeCooldown -= dt;
        if (v.smokeCooldown <= 0) {
          v.smokeCooldown = 0.22;
          const smoke = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.42, 0),
            new THREE.MeshBasicMaterial({ color: 0x374151, transparent: true, opacity: 0.7 })
          );
          smoke.position.set(v.position.x, v.position.y + 1.5, v.position.z);
          this.scene.add(smoke);
          this.effects.push({
            mesh: smoke,
            velocity: new THREE.Vector3((Math.random() - 0.5) * 1.2, 2.8, (Math.random() - 0.5) * 1.2),
            life: 0.7,
            maxLife: 0.7,
            scaleSpeed: 1.5,
          });
        }
      }

      // Racing Checkpoint Progression
      if (this.config.mode === 'racing' && this.arena.raceCheckpoints.length > 0 && v.driverType !== 'none') {
        const cpPos = this.arena.raceCheckpoints[v.raceCheckpoint];
        const dist = Math.hypot(v.position.x - cpPos.x, v.position.z - cpPos.z);
        if (dist < 7.5) {
          v.raceCheckpoint++;
          if (v.driverType === 'player') {
            audioEngine.playPickup();
          }
          if (v.raceCheckpoint >= this.arena.raceCheckpoints.length) {
            v.raceCheckpoint = 0;
            v.raceLap++;
            const totalLaps = this.config.targetScore ?? 2;
            if (v.raceLap > totalLaps) {
              v.raceLap = totalLaps;
              if (v.driverType === 'player') {
                this.endMatch(
                  this.racePosition === 1 ? 'victory' : 'defeat',
                  `Finished Race in #${this.racePosition} place!`
                );
              } else {
                this.endMatch('defeat', `${v.racerName ?? 'Rival Racer'} crossed the finish line first!`);
              }
            }
          }
        }
      }
    }

    // Update live player Race Ranking
    if (this.config.mode === 'racing' && this.playerVehicle && this.arena.raceCheckpoints.length > 0) {
      const totalCp = this.arena.raceCheckpoints.length;
      const progressMetric = (ve: VehicleEntity) => {
        const cp = this.arena.raceCheckpoints[ve.raceCheckpoint];
        const distToNext = Math.hypot(ve.position.x - cp.x, ve.position.z - cp.z);
        return ve.raceLap * totalCp * 1000 + ve.raceCheckpoint * 1000 - distToNext;
      };
      const sorted = [...this.vehicles].sort((a, b) => progressMetric(b) - progressMetric(a));
      this.racePosition = Math.max(1, sorted.indexOf(this.playerVehicle) + 1);
    }
  }

  private hasLineOfSight(from: THREE.Vector3, to: THREE.Vector3): boolean {
    _v2.subVectors(to, from);
    const dist = _v2.length();
    if (dist < 0.5) return true;
    _v2.divideScalar(dist);
    _raycaster.set(from, _v2);
    _raycaster.far = dist - 0.3;
    const hits = _raycaster.intersectObjects(this.arena.raycastWorldMeshes, false);
    return hits.length === 0;
  }

  private updateAI(dt: number): void {
    const diffConfig: Record<DifficultyLevel, { detect: number; acc: number; rate: number; dmg: number }> = {
      easy: { detect: 38, acc: 0.25, rate: 1.45, dmg: 7 },
      normal: { detect: 52, acc: 0.42, rate: 1.05, dmg: 10 },
      hard: { detect: 68, acc: 0.6, rate: 0.78, dmg: 14 },
      extreme: { detect: 85, acc: 0.78, rate: 0.58, dmg: 18 },
    };
    const dc = diffConfig[this.config.difficulty];
    const respawnEnabled =
      this.config.mode === 'tdm' ||
      this.config.mode === 'brawl' ||
      this.config.mode === 'ctf' ||
      this.config.mode === 'conquest' ||
      this.config.mode === 'freeplay';

    for (const actor of this.actors) {
      if (!actor.alive) {
        if (respawnEnabled) {
          actor.respawnTimer -= dt;
          if (actor.respawnTimer <= 0) {
            const spawns = actor.team === 'alpha' ? this.arena.allySpawns : this.arena.enemySpawns;
            const sp = spawns[Math.floor(Math.random() * spawns.length)].clone();
            this.scene.remove(actor.model.root);
            actor.model.dispose();
            const visualFaction = actor.team === 'solo' ? (this.nextActorSeq % 2 === 0 ? 'alpha' : 'shadow') : actor.team;
            const nextAppearance = this.appearanceGen.next(visualFaction, actor.archetype);
            actor.model = buildCharacterModel(actor.archetype, actor.id, this.textures, nextAppearance);
            actor.position.copy(sp);
            actor.hp = actor.maxHp;
            actor.alive = true;
            actor.model.root.rotation.x = 0;
            actor.model.root.position.copy(sp);
            this.scene.add(actor.model.root);
          }
        }
        continue;
      }

      if (actor.flinchTimer > 0) actor.flinchTimer -= dt;

      // Determine nearest opposing target (player or opposing team actor)
      let targetPos: THREE.Vector3 | null = null;
      let targetActor: AIActor | null = null;
      let targetIsPlayer = false;
      let bestDist = Infinity;

      if (actor.team === 'shadow' || actor.team === 'solo') {
        const dPlayer = actor.position.distanceTo(this.playerPos);
        if (dPlayer < dc.detect) {
          bestDist = dPlayer;
          targetPos = this.playerPos;
          targetIsPlayer = true;
        }
      }

      for (const other of this.actors) {
        if (!other.alive || other === actor) continue;
        if (actor.team !== 'solo' && other.team === actor.team) continue;
        const d = actor.position.distanceTo(other.position);
        if (d < bestDist && d < dc.detect) {
          bestDist = d;
          targetPos = other.position;
          targetActor = other;
          targetIsPlayer = false;
        }
      }

      // Check Line of Sight
      const eyeOrigin = _v3.set(actor.position.x, actor.position.y + 1.5, actor.position.z);
      let canSee = false;
      if (targetPos) {
        const tEye = new THREE.Vector3(targetPos.x, targetPos.y + 1.4, targetPos.z);
        canSee = this.hasLineOfSight(eyeOrigin, tEye);
      }

      actor.stateTimer -= dt;
      if (canSee && targetPos) {
        actor.state = actor.hp < actor.maxHp * 0.32 && actor.stateTimer > 0 ? 'cover' : 'engage';
      } else if (actor.stateTimer <= 0) {
        actor.state = 'patrol';
        if (this.config.mode === 'ctf' && this.alphaFlag && this.shadowFlag) {
          const carrying =
            (actor.team === 'alpha' && this.shadowFlag.carrierId === actor.id) ||
            (actor.team === 'shadow' && this.alphaFlag.carrierId === actor.id);
          if (carrying) {
            actor.targetPos = (actor.team === 'alpha' ? this.alphaFlag.basePos : this.shadowFlag.basePos).clone();
          } else {
            actor.targetPos = (actor.team === 'alpha' ? this.shadowFlag.pos : this.alphaFlag.pos).clone();
          }
        } else if (this.config.mode === 'conquest' && this.arena.conquestZones.length > 0) {
          const contested = this.arena.conquestZones.filter((z) => z.owner !== actor.team);
          const pick = contested.length > 0
            ? contested[Math.floor(Math.random() * contested.length)]
            : this.arena.conquestZones[Math.floor(Math.random() * this.arena.conquestZones.length)];
          actor.targetPos = pick.position.clone();
        } else {
          actor.targetPos = this.pickPatrolPoint(actor.position);
        }
        actor.stateTimer = 3.5 + Math.random() * 3;
      }

      // Movement
      let moveDirX = 0;
      let moveDirZ = 0;
      let moveSpeed = 3.4;

      if (actor.state === 'engage' && targetPos) {
        const dx = targetPos.x - actor.position.x;
        const dz = targetPos.z - actor.position.z;
        const targetYaw = Math.atan2(dx, dz);
        actor.yaw = targetYaw;

        const idealDist = actor.archetype === 'sniper' ? 32 : actor.archetype === 'heavy' ? 14 : 18;
        if (bestDist > idealDist + 3) {
          moveDirX = Math.sin(targetYaw);
          moveDirZ = Math.cos(targetYaw);
        } else if (bestDist < idealDist - 4) {
          moveDirX = -Math.sin(targetYaw);
          moveDirZ = -Math.cos(targetYaw);
        } else {
          // Tactical strafe
          const strafeSign = Math.sin(this.elapsedTime * 0.9 + actor.walkCycle) > 0 ? 1 : -1;
          moveDirX = Math.cos(targetYaw) * strafeSign * 0.7;
          moveDirZ = -Math.sin(targetYaw) * strafeSign * 0.7;
        }
        moveSpeed = actor.archetype === 'heavy' ? 2.8 : 4.2;
      } else if (actor.state === 'cover' && this.arena.coverPoints.length > 0) {
        // Move toward nearest cover point
        let bestCover = this.arena.coverPoints[0];
        let bestC = Infinity;
        for (const cp of this.arena.coverPoints) {
          const d = cp.distanceToSquared(actor.position);
          if (d < bestC) {
            bestC = d;
            bestCover = cp;
          }
        }
        const dx = bestCover.x - actor.position.x;
        const dz = bestCover.z - actor.position.z;
        const len = Math.hypot(dx, dz);
        if (len > 1.2) {
          moveDirX = dx / len;
          moveDirZ = dz / len;
          actor.yaw = Math.atan2(dx, dz);
          moveSpeed = 5.0;
        }
      } else {
        // Patrol
        const dx = actor.targetPos.x - actor.position.x;
        const dz = actor.targetPos.z - actor.position.z;
        const len = Math.hypot(dx, dz);
        if (len > 1.2) {
          moveDirX = dx / len;
          moveDirZ = dz / len;
          actor.yaw = Math.atan2(dx, dz);
        } else {
          actor.targetPos = this.pickPatrolPoint(actor.position);
        }
      }

      actor.position.x += moveDirX * moveSpeed * dt;
      actor.position.z += moveDirZ * moveSpeed * dt;
      this.resolveHorizontalCollisions(actor.position, 0.52, 1.8);
      actor.position.y = this.arena.groundHeightAt(actor.position.x, actor.position.z);

      // Update Articulated Pose
      actor.model.root.position.copy(actor.position);
      actor.model.root.rotation.y = actor.yaw;
      const moving = Math.abs(moveDirX) + Math.abs(moveDirZ) > 0.1;
      if (moving) {
        actor.walkCycle += dt * moveSpeed * 2.1;
        const swing = Math.sin(actor.walkCycle) * 0.55;
        actor.model.leftLegPivot.rotation.x = swing;
        actor.model.rightLegPivot.rotation.x = -swing;
      } else {
        actor.model.leftLegPivot.rotation.x = THREE.MathUtils.damp(actor.model.leftLegPivot.rotation.x, 0, 10, dt);
        actor.model.rightLegPivot.rotation.x = THREE.MathUtils.damp(actor.model.rightLegPivot.rotation.x, 0, 10, dt);
      }
      actor.model.rightArmPivot.rotation.x = actor.flinchTimer > 0 ? -0.35 : 0;

      // Firing logic
      actor.fireCooldown -= dt;
      if (canSee && targetPos && actor.fireCooldown <= 0) {
        const cadence =
          actor.archetype === 'sniper'
            ? 2.1 * dc.rate
            : actor.archetype === 'heavy'
              ? 0.25 * dc.rate
              : 0.45 * dc.rate;
        actor.fireCooldown = cadence + Math.random() * 0.35;

        actor.model.muzzlePoint.getWorldPosition(_v1);
        _v2.set(
          targetPos.x + (Math.random() - 0.5) * 1.4,
          targetPos.y + 1.25 + (Math.random() - 0.5) * 0.8,
          targetPos.z + (Math.random() - 0.5) * 1.4
        );
        this.spawnTracer(_v1, _v2, actor.team === 'alpha' ? 0x38bdf8 : 0xef4444);

        const distAudio = Math.max(0.12, 1 - actor.position.distanceTo(this.playerPos) / 75);
        audioEngine.playGunshot(actor.archetype === 'sniper' ? 'sniper' : 'ar', distAudio * 0.55);

        const hitRoll = Math.random();
        const hitChance = dc.acc * Math.max(0.25, 1 - bestDist / 85);
        if (hitRoll < hitChance) {
          const dmg =
            (actor.archetype === 'boss' ? dc.dmg * 1.45 : actor.archetype === 'sniper' ? dc.dmg * 1.8 : dc.dmg);
          if (targetIsPlayer) {
            this.damagePlayer(dmg, actor.position);
          } else if (targetActor) {
            this.damageActor(targetActor, dmg * 1.4, false, actor.name, 'Rifle');
          }
        }
      }
    }
  }

  private updateProjectilesAndFX(dt: number): void {
    // Grenades
    for (let i = this.thrownGrenades.length - 1; i >= 0; i--) {
      const g = this.thrownGrenades[i];
      g.fuse -= dt;
      g.velocity.y -= 18 * dt;
      g.position.addScaledVector(g.velocity, dt);
      const gy = this.arena.groundHeightAt(g.position.x, g.position.z);
      if (g.position.y <= gy + 0.12) {
        g.position.y = gy + 0.12;
        g.velocity.y *= -0.42;
        g.velocity.x *= 0.68;
        g.velocity.z *= 0.68;
      }
      g.mesh.position.copy(g.position);
      g.mesh.rotation.x += dt * 7;

      if (g.fuse <= 0) {
        this.scene.remove(g.mesh);
        (g.mesh.material as THREE.Material).dispose();
        this.thrownGrenades.splice(i, 1);
        this.detonateExplosion(g.position, 12, 165, 'YOU');
      }
    }

    // Transient particles (shared geometry, per-instance material)
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.life -= dt;
      fx.mesh.position.addScaledVector(fx.velocity, dt);
      fx.mesh.scale.addScalar(fx.scaleSpeed * dt);
      const mat = fx.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, fx.life / fx.maxLife);
      if (fx.life <= 0) {
        this.scene.remove(fx.mesh);
        mat.dispose();
        this.effects.splice(i, 1);
      }
    }

    // Bullet tracers
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.life -= dt;
      if (tr.life <= 0) {
        this.scene.remove(tr.line);
        tr.line.geometry.dispose();
        (tr.line.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      }
    }
  }

  private updateModeProgression(dt: number): void {
    if (this.matchResult !== 'playing') return;

    const aliveEnemies = this.actors.filter((a) => a.team === 'shadow' && a.alive);

    if (this.config.mode === 'campaign') {
      const m = this.config.mission;
      if (m?.objectiveType === 'destroy_targets') {
        const destroyed = this.arena.missionTargets.filter((t) => t.destroyed).length;
        const bossDead = !m.hasBoss || aliveEnemies.every((a) => a.archetype !== 'boss');
        if (destroyed >= m.targetCount && bossDead) {
          this.endMatch('victory', `${m.title} objectives neutralized.`);
        }
      } else if (m?.objectiveType === 'secure_zone' && this.arena.secureZonePos) {
        const dist = Math.hypot(
          this.playerPos.x - this.arena.secureZonePos.x,
          this.playerPos.z - this.arena.secureZonePos.z
        );
        if (dist < 5.2) {
          this.secureProgress = Math.min(100, this.secureProgress + dt * 11);
        }
        if (this.secureProgress >= 100 && aliveEnemies.length === 0) {
          this.endMatch('victory', 'Intel zone secured and sector cleared.');
        }
      } else if (m?.objectiveType === 'assassinate_hvt') {
        const hvtAlive = aliveEnemies.some((a) => a.archetype === 'boss');
        if (!hvtAlive && aliveEnemies.length === 0) {
          this.endMatch('victory', 'HVT eliminated and escort neutralized.');
        }
      } else if (aliveEnemies.length === 0) {
        this.endMatch('victory', 'All hostile forces eliminated.');
      }
    } else if (this.config.mode === 'survival') {
      if (aliveEnemies.length === 0) {
        if (this.waveCooldown <= 0) {
          this.waveCooldown = 3.5;
          this.score += this.wave * 250;
          this.health = Math.min(this.maxHealth, this.health + 25);
          this.armor = Math.min(this.maxArmor, this.armor + 25);
          audioEngine.playPickup();
        } else {
          this.waveCooldown -= dt;
          if (this.waveCooldown <= 0) {
            this.wave++;
            this.spawnSurvivalWave(this.wave);
          }
        }
      }
    } else if (this.config.mode === 'tdm') {
      const targetKills = this.config.targetScore ?? 25;
      this.timeRemaining -= dt;
      if (this.alphaScore >= targetKills) {
        this.endMatch('victory', `Alpha Squad reached ${targetKills} eliminations.`);
      } else if (this.shadowScore >= targetKills) {
        this.endMatch('defeat', `Shadow Syndicate reached ${targetKills} eliminations.`);
      } else if (this.timeRemaining <= 0) {
        this.timeRemaining = 0;
        if (this.alphaScore >= this.shadowScore) {
          this.endMatch('victory', 'Alpha Squad won on points at time limit.');
        } else {
          this.endMatch('defeat', 'Shadow Syndicate led on points at time limit.');
        }
      }
    } else if (this.config.mode === 'brawl') {
      const targetKills = this.config.targetScore ?? 15;
      this.timeRemaining -= dt;
      const topBot = this.actors.reduce<AIActor | null>(
        (best, a) => (!best || a.kills > best.kills ? a : best),
        null
      );
      if (this.kills >= targetKills) {
        this.endMatch('victory', `You dominated the Brawl with ${this.kills} eliminations!`);
      } else if (topBot && topBot.kills >= targetKills) {
        this.endMatch('defeat', `${topBot.name} reached ${targetKills} eliminations first.`);
      } else if (this.timeRemaining <= 0) {
        this.timeRemaining = 0;
        const playerWon = !topBot || this.kills >= topBot.kills;
        this.endMatch(
          playerWon ? 'victory' : 'defeat',
          playerWon ? `Brawl Winner with ${this.kills} kills!` : `${topBot?.name} won the Brawl.`
        );
      }
    } else if (this.config.mode === 'ctf' && this.alphaFlag && this.shadowFlag && this.arena.ctfBases) {
      this.updateCtfState(dt);
      const targetCaps = this.config.targetScore ?? 3;
      this.timeRemaining -= dt;
      if (this.alphaCtfCaps >= targetCaps) {
        this.endMatch('victory', `Alpha Squad captured ${targetCaps} flags!`);
      } else if (this.shadowCtfCaps >= targetCaps) {
        this.endMatch('defeat', `Shadow Syndicate captured ${targetCaps} flags.`);
      } else if (this.timeRemaining <= 0) {
        this.timeRemaining = 0;
        this.endMatch(
          this.alphaCtfCaps >= this.shadowCtfCaps ? 'victory' : 'defeat',
          `Final Captures: Alpha ${this.alphaCtfCaps} — Shadow ${this.shadowCtfCaps}`
        );
      }
    } else if (this.config.mode === 'conquest' && this.arena.conquestZones.length > 0) {
      this.updateConquestZones(dt);
      const targetPts = this.config.targetScore ?? 200;
      this.timeRemaining -= dt;
      if (this.alphaScore >= targetPts) {
        this.endMatch('victory', `Alpha Squad secured ${targetPts} Conquest points!`);
      } else if (this.shadowScore >= targetPts) {
        this.endMatch('defeat', `Shadow Syndicate reached ${targetPts} Conquest points.`);
      } else if (this.timeRemaining <= 0) {
        this.timeRemaining = 0;
        this.endMatch(
          this.alphaScore >= this.shadowScore ? 'victory' : 'defeat',
          `Final Conquest Score: ${this.alphaScore} — ${this.shadowScore}`
        );
      }
    } else if (this.config.mode === 'sniper_challenge') {
      this.timeRemaining -= dt;
      if (this.timeRemaining <= 0) {
        this.timeRemaining = 0;
        this.endMatch('victory', `Sniper Challenge complete — Final Score ${this.score}`);
      }
    }
  }

  private updateCtfState(dt: number): void {
    if (!this.alphaFlag || !this.shadowFlag || !this.arena.ctfBases) return;

    const updateFlag = (
      flag: FlagState,
      enemyFlag: FlagState,
      ownerTeam: 'alpha' | 'shadow',
      mesh: THREE.Group
    ) => {
      if (flag.status === 'dropped') {
        flag.dropTimer -= dt;
        if (flag.dropTimer <= 0) {
          flag.status = 'base';
          flag.pos.copy(flag.basePos);
        }
      }

      if (flag.status === 'carried') {
        if (flag.carrierId === 'player') {
          flag.pos.set(this.playerPos.x, this.playerPos.y + 0.6, this.playerPos.z);
          if (flag.pos.distanceTo(enemyFlag.basePos) < 4.0) {
            this.alphaCtfCaps++;
            this.score += 400;
            flag.status = 'base';
            flag.carrierId = null;
            flag.pos.copy(flag.basePos);
            audioEngine.playPickup();
            this.pushKillFeed('YOU', 'Shadow Flag', 'Captured!', false, true);
          }
        } else {
          const carrier = this.actors.find((a) => a.id === flag.carrierId && a.alive);
          if (carrier) {
            flag.pos.set(carrier.position.x, carrier.position.y + 0.5, carrier.position.z);
            if (flag.pos.distanceTo(enemyFlag.basePos) < 4.0) {
              if (ownerTeam === 'shadow') this.alphaCtfCaps++;
              else this.shadowCtfCaps++;
              carrier.score += 300;
              flag.status = 'base';
              flag.carrierId = null;
              flag.pos.copy(flag.basePos);
              this.pushKillFeed(carrier.name, `${ownerTeam} Flag`, 'Captured!', false, false);
            }
          } else {
            flag.status = 'dropped';
            flag.carrierId = null;
            flag.dropTimer = 12;
          }
        }
      } else {
        // Pickup / Return checks
        if (ownerTeam === 'shadow') {
          // Player picks up Shadow flag
          if (this.playerPos.distanceTo(flag.pos) < 3.0) {
            flag.status = 'carried';
            flag.carrierId = 'player';
            audioEngine.playPickup();
            this.pushKillFeed('YOU', 'Shadow Flag', 'Taken', false, true);
          }
        } else if (flag.status === 'dropped' && this.playerPos.distanceTo(flag.pos) < 3.0) {
          flag.status = 'base';
          flag.pos.copy(flag.basePos);
          this.score += 100;
          audioEngine.playPickup();
        }

        // AI pickup / return
        if (flag.status !== 'carried') {
          for (const actor of this.actors) {
            if (!actor.alive) continue;
            if (actor.position.distanceTo(flag.pos) < 2.6) {
              if (actor.team !== ownerTeam) {
                flag.status = 'carried';
                flag.carrierId = actor.id;
                break;
              } else if (flag.status === 'dropped') {
                flag.status = 'base';
                flag.pos.copy(flag.basePos);
                break;
              }
            }
          }
        }
      }

      mesh.position.set(flag.pos.x, this.arena.groundHeightAt(flag.pos.x, flag.pos.z) + (flag.status === 'carried' ? 1.5 : 0.2), flag.pos.z);
    };

    updateFlag(this.alphaFlag, this.shadowFlag, 'alpha', this.arena.ctfBases.alphaFlagMesh);
    updateFlag(this.shadowFlag, this.alphaFlag, 'shadow', this.arena.ctfBases.shadowFlagMesh);
  }

  private updateConquestZones(dt: number): void {
    this.conquestTickTimer += dt;
    let alphaHeld = 0;
    let shadowHeld = 0;

    for (const z of this.arena.conquestZones) {
      let alphaCount = this.playerPos.distanceTo(z.position) < 6.2 ? 1 : 0;
      let shadowCount = 0;
      for (const a of this.actors) {
        if (!a.alive) continue;
        if (a.position.distanceTo(z.position) < 6.2) {
          if (a.team === 'alpha') alphaCount++;
          else if (a.team === 'shadow') shadowCount++;
        }
      }

      const net = alphaCount - shadowCount;
      if (net !== 0) {
        z.progress = THREE.MathUtils.clamp(z.progress + net * 28 * dt, -100, 100);
        if (z.progress >= 60 && z.owner !== 'alpha') {
          z.owner = 'alpha';
          if (alphaCount > 0 && this.playerPos.distanceTo(z.position) < 6.2) {
            this.score += 150;
            audioEngine.playPickup();
          }
        } else if (z.progress <= -60 && z.owner !== 'shadow') {
          z.owner = 'shadow';
        } else if (Math.abs(z.progress) < 20) {
          z.owner = 'neutral';
        }
      }

      const col = z.owner === 'alpha' ? 0x38bdf8 : z.owner === 'shadow' ? 0xef4444 : 0xe2e8f0;
      (z.ringMesh.material as THREE.MeshBasicMaterial).color.setHex(col);
      (z.beaconMesh.material as THREE.MeshBasicMaterial).color.setHex(col);

      if (z.owner === 'alpha') alphaHeld++;
      else if (z.owner === 'shadow') shadowHeld++;
    }

    if (this.conquestTickTimer >= 1.0) {
      this.conquestTickTimer -= 1.0;
      this.alphaScore += alphaHeld * 2;
      this.shadowScore += shadowHeld * 2;
    }
  }

  private endMatch(result: 'victory' | 'defeat', reason: string): void {
    if (this.matchResult !== 'playing') return;
    this.matchResult = result;
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }

    const durationSec = Math.max(1, Math.round((performance.now() - this.matchStartTime) / 1000));
    const accuracy = this.shotsFired > 0 ? Math.round((this.shotsHit / this.shotsFired) * 100) : 0;
    const baseXp = result === 'victory' ? (this.config.mission?.rewardXp ?? 300) : 80;
    const xpEarned = baseXp + this.kills * 25 + this.headshots * 15;
    const creditsEarned =
      result === 'victory' ? (this.config.mission?.rewardCredits ?? 450) + this.kills * 15 : 100;

    this.matchSummary = {
      xpEarned,
      creditsEarned,
      accuracy,
      durationSec,
      reason,
    };
    this.pushHud(true);
  }

  private pushHud(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastHudPush < 50) return;
    this.lastHudPush = now;

    const slot = this.weaponSlots[this.currentSlotIdx];
    const spec = WEAPONS[slot.id];

    // Objective Status
    let objectiveText = 'Eliminate Hostiles';
    let objectiveProgress = 0;
    let objectiveTotal = 1;

    const aliveEnemies = this.actors.filter((a) => a.team !== 'alpha' && a.alive).length;

    if (this.config.mode === 'campaign' && this.config.mission) {
      const m = this.config.mission;
      if (m.objectiveType === 'destroy_targets') {
        const done = this.arena.missionTargets.filter((t) => t.destroyed).length;
        objectiveText = m.objectiveSummary;
        objectiveProgress = done;
        objectiveTotal = m.targetCount;
      } else if (m.objectiveType === 'secure_zone') {
        objectiveText = `${m.objectiveSummary} (${Math.round(this.secureProgress)}%)`;
        objectiveProgress = Math.round(this.secureProgress);
        objectiveTotal = 100;
      } else {
        objectiveText = m.objectiveSummary;
        objectiveProgress = m.enemyCount - aliveEnemies;
        objectiveTotal = m.enemyCount;
      }
    } else if (this.config.mode === 'survival') {
      objectiveText = `Wave ${this.wave} — Hostiles Remaining: ${aliveEnemies}`;
      objectiveProgress = aliveEnemies;
      objectiveTotal = 4 + this.wave * 3;
    } else if (this.config.mode === 'tdm') {
      const target = this.config.targetScore ?? 25;
      objectiveText = `Team Deathmatch — First to ${target}`;
      objectiveProgress = this.alphaScore;
      objectiveTotal = target;
    } else if (this.config.mode === 'brawl') {
      const target = this.config.targetScore ?? 15;
      objectiveText = `Brawl FFA — First to ${target} Kills`;
      objectiveProgress = this.kills;
      objectiveTotal = target;
    } else if (this.config.mode === 'ctf') {
      const target = this.config.targetScore ?? 3;
      objectiveText = `Capture the Flag — First to ${target}`;
      objectiveProgress = this.alphaCtfCaps;
      objectiveTotal = target;
    } else if (this.config.mode === 'conquest') {
      const target = this.config.targetScore ?? 200;
      objectiveText = `Conquest — Hold A, B, C (${target} pts)`;
      objectiveProgress = this.alphaScore;
      objectiveTotal = target;
    } else if (this.config.mode === 'racing') {
      const totalLaps = this.config.targetScore ?? 2;
      objectiveText = `Lap ${this.playerVehicle?.raceLap ?? 1}/${totalLaps} — Pos #${this.racePosition}`;
      objectiveProgress = this.playerVehicle?.raceCheckpoint ?? 0;
      objectiveTotal = Math.max(1, this.arena.raceCheckpoints.length);
    } else if (this.config.mode === 'sniper_challenge') {
      objectiveText = `Hit Moving Targets & Scouts`;
      objectiveProgress = this.kills;
      objectiveTotal = 20;
    } else {
      objectiveText = 'Free Roam Sandbox — Combat & Vehicles';
    }

    const radarBlips: RadarBlip[] = [];
    for (const a of this.actors) {
      if (!a.alive) continue;
      radarBlips.push({
        x: a.position.x,
        z: a.position.z,
        type: a.team === 'alpha' ? 'ally' : 'enemy',
      });
    }
    for (const v of this.vehicles) {
      if (v.alive && v !== this.playerVehicle) {
        radarBlips.push({ x: v.position.x, z: v.position.z, type: 'vehicle' });
      }
    }
    if (this.alphaFlag) {
      radarBlips.push({ x: this.alphaFlag.pos.x, z: this.alphaFlag.pos.z, type: 'flag_alpha' });
    }
    if (this.shadowFlag) {
      radarBlips.push({ x: this.shadowFlag.pos.x, z: this.shadowFlag.pos.z, type: 'flag_shadow' });
    }
    if (this.config.mode === 'racing' && this.playerVehicle && this.arena.raceCheckpoints.length > 0) {
      const nextCp = this.arena.raceCheckpoints[this.playerVehicle.raceCheckpoint];
      radarBlips.push({ x: nextCp.x, z: nextCp.z, type: 'checkpoint' });
    }
    for (const t of this.arena.missionTargets) {
      if (!t.destroyed) radarBlips.push({ x: t.position.x, z: t.position.z, type: 'objective' });
    }
    if (this.arena.secureZonePos) {
      radarBlips.push({ x: this.arena.secureZonePos.x, z: this.arena.secureZonePos.z, type: 'objective' });
    }
    for (const z of this.arena.conquestZones) {
      radarBlips.push({ x: z.position.x, z: z.position.z, type: 'objective' });
    }
    for (const p of this.arena.pickups) {
      if (p.active) radarBlips.push({ x: p.position.x, z: p.position.z, type: 'pickup' });
    }

    const scoreboard: ScoreboardEntry[] = [
      {
        id: 'player',
        name: 'YOU (SPECTRE-01)',
        team: this.config.mode === 'brawl' ? ('solo' as const) : ('alpha' as const),
        kills: this.kills,
        deaths: this.deaths,
        score: this.score,
        isPlayer: true,
      },
      ...this.actors.map((a) => ({
        id: a.id,
        name: a.name,
        team: a.team,
        kills: a.kills,
        deaths: a.deaths,
        score: a.score,
        isPlayer: false,
      })),
    ].sort((a, b) => b.score - a.score || b.kills - a.kills);

    // Prune killfeed older than 5s
    this.killFeed = this.killFeed.filter((k) => now - k.timestamp < 5000);

    const speedRatio = Math.min(1, Math.hypot(this.playerVel.x, this.playerVel.z) / 10);
    const crosshairSpread =
      (this.isAds ? 4 : 10 + speedRatio * 14 + this.recoilPitch * 220) * (this.isCrouching ? 0.75 : 1);

    this.onHudUpdate({
      health: Math.ceil(this.health),
      maxHealth: this.maxHealth,
      armor: Math.ceil(this.armor),
      maxArmor: this.maxArmor,
      weaponId: slot.id,
      weaponName: spec.name,
      ammoInMag: slot.inMag,
      magSize: spec.magSize,
      reserveAmmo: slot.reserve,
      grenades: this.grenades,
      isReloading: this.isReloading,
      reloadProgress: this.isReloading ? 1 - this.reloadTimer / spec.reloadTime : 0,
      isAds: this.isAds,
      isSprinting: (this.keys['ShiftLeft'] || this.keys['ShiftRight'] || this.mobileSprint) && !this.isAds,
      isCrouching: this.isCrouching,
      cameraMode: this.cameraMode,
      flashlightOn: this.flashlightOn,
      crosshairSpread,
      hitMarker: this.hitMarkerTimer > 0 ? this.hitMarkerType : 'none',
      damageFlash: this.damageFlash,
      damageDirectionAngle: this.damageDirAngle,
      score: this.score,
      kills: this.kills,
      headshots: this.headshots,
      deaths: this.deaths,
      wave: this.wave,
      alphaScore: this.alphaScore,
      shadowScore: this.shadowScore,
      timeRemaining: this.timeRemaining,
      objectiveText,
      objectiveProgress,
      objectiveTotal,
      interactionPrompt: null,
      nearbyVehiclePrompt: this.nearbyVehicle ? this.nearbyVehicle.name : null,
      vehicle: this.playerVehicle
        ? {
            kind: this.playerVehicle.kind,
            name: this.playerVehicle.name,
            speedKmh: Math.round(Math.abs(this.playerVehicle.speed) * 3.6),
            hp: Math.ceil(this.playerVehicle.hp),
            maxHp: this.playerVehicle.maxHp,
            hasWeapon: VEHICLE_STATS[this.playerVehicle.kind].hasWeapon,
          }
        : null,
      ctfState:
        this.config.mode === 'ctf' && this.alphaFlag && this.shadowFlag
          ? {
              alphaCaps: this.alphaCtfCaps,
              shadowCaps: this.shadowCtfCaps,
              alphaFlagStatus: this.alphaFlag.status,
              shadowFlagStatus: this.shadowFlag.status,
              playerCarryingFlag: this.shadowFlag.carrierId === 'player',
            }
          : null,
      conquestZones: this.arena.conquestZones.map((z) => ({
        id: z.id,
        label: z.label,
        owner: z.owner,
        progress: Math.round(z.progress),
      })),
      raceState:
        this.config.mode === 'racing' && this.playerVehicle
          ? {
              lap: this.playerVehicle.raceLap,
              totalLaps: this.config.targetScore ?? 2,
              checkpoint: this.playerVehicle.raceCheckpoint + 1,
              totalCheckpoints: Math.max(1, this.arena.raceCheckpoints.length),
              position: this.racePosition,
              totalRacers: Math.max(1, this.vehicles.length),
            }
          : null,
      killFeed: [...this.killFeed],
      scoreboard,
      radarBlips,
      playerPos: { x: this.playerPos.x, z: this.playerPos.z, yaw: this.yaw },
      isPointerLocked: this.isPointerLocked,
      gamepadConnected: this.gamepadConnected,
      fps: this.currentFps,
      matchResult: this.matchResult,
      matchSummary: this.matchSummary,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    if (this.contextLost) {
      this.frameId = requestAnimationFrame(this.tick);
      return;
    }

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;

    // Optional FPS limit pacing
    if (!this.isSoftwareGl && this.settings.fpsLimit > 0) {
      const minInterval = 1 / this.settings.fpsLimit;
      if (rawDt < minInterval * 0.92) {
        this.frameId = requestAnimationFrame(this.tick);
        return;
      }
    }

    this.lastTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    this.fpsAccum += rawDt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.5) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    try {
      if (!this.paused && this.matchResult === 'playing') {
        this.elapsedTime += dt;
        if (this.damageFlash > 0) this.damageFlash = Math.max(0, this.damageFlash - dt * 2.4);
        if (this.hitMarkerTimer > 0) this.hitMarkerTimer -= dt;

        this.updatePlayer(dt);
        this.updateVehicles(dt);
        this.updateAI(dt);
        this.updateProjectilesAndFX(dt);
        this.arena.updateAtmosphere(this.elapsedTime, dt);
        this.updateModeProgression(dt);
        this.pushHud(false);
      }

      this.renderer.render(this.scene, this.camera);

      if (!this.readyReported) {
        this.readyReported = true;
        this.onReady?.();
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unexpected WebGL rendering error occurred.';
      this.dispose();
      this.onFatalError?.(message);
      return;
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.unbindEvents();

    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }

    for (const g of this.thrownGrenades) {
      this.scene.remove(g.mesh);
      (g.mesh.material as THREE.Material).dispose();
    }
    this.thrownGrenades = [];

    for (const fx of this.effects) {
      this.scene.remove(fx.mesh);
      (fx.mesh.material as THREE.Material).dispose();
    }
    this.effects = [];

    for (const tr of this.tracers) {
      this.scene.remove(tr.line);
      tr.line.geometry.dispose();
      (tr.line.material as THREE.Material).dispose();
    }
    this.tracers = [];

    this.sharedGrenadeGeo.dispose();
    this.sharedSparkGeo.dispose();
    this.sharedFlashGeo.dispose();
    this.sharedSmokeGeo.dispose();

    this.actors.forEach((a) => {
      this.scene.remove(a.model.root);
      a.model.dispose();
    });
    this.vehicles.forEach((v) => {
      this.scene.remove(v.model.root);
      v.model.dispose();
    });
    this.scene.remove(this.playerBody.root);
    this.playerBody.dispose();
    this.viewModel?.dispose();
    this.arena.dispose();
    this.textures.dispose();
    this.scene.environment = null;
    this.envRenderTarget?.dispose();
    this.envRenderTarget = null;
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
