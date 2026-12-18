export type BiomeId =
  | 'abandoned_city'
  | 'military_base'
  | 'forest_outpost'
  | 'desert_compound'
  | 'industrial_refinery'
  | 'training_grounds';

export type TimeOfDay = 'day' | 'night';

export type WeatherType = 'clear' | 'rain' | 'dust' | 'fog';

export type DifficultyLevel = 'easy' | 'normal' | 'hard' | 'extreme';

export type GameMode =
  | 'campaign'
  | 'freeplay'
  | 'tdm'
  | 'brawl'
  | 'ctf'
  | 'conquest'
  | 'survival'
  | 'racing'
  | 'sniper_challenge';

export type VehicleKind = 'buggy' | 'interceptor' | 'apc';

export type WeaponCategory =
  | 'assault_rifle'
  | 'sniper'
  | 'shotgun'
  | 'smg'
  | 'pistol'
  | 'lmg'
  | 'grenade';

export type WeaponId =
  | 'm4a1'
  | 'ak74'
  | 'l96a1'
  | 'm870'
  | 'mp7'
  | 'usp45'
  | 'm249'
  | 'm67';

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  category: WeaponCategory;
  categoryLabel: string;
  description: string;
  damage: number;
  headshotMultiplier: number;
  fireRateRpm: number;
  automatic: boolean;
  pellets: number;
  magSize: number;
  reserveMax: number;
  reloadTime: number; // seconds
  baseSpread: number;
  adsSpread: number;
  recoilVertical: number;
  recoilHorizontal: number;
  adsFov: number;
  moveSpeedMultiplier: number;
  range: number;
  colorPrimary: number;
  colorAccent: number;
  soundProfile: 'ar' | 'heavy_ar' | 'sniper' | 'shotgun' | 'smg' | 'pistol' | 'lmg' | 'grenade';
  hasScopeOverlay?: boolean;
}

export type MissionObjectiveType =
  | 'eliminate'
  | 'destroy_targets'
  | 'secure_zone'
  | 'assassinate_hvt';

export interface MissionSpec {
  id: number;
  code: string;
  title: string;
  biome: BiomeId;
  timeOfDay: TimeOfDay;
  weather: WeatherType;
  briefing: string;
  objectiveType: MissionObjectiveType;
  objectiveSummary: string;
  enemyCount: number;
  targetCount: number; // e.g., radar relays, fuel tanks, or HVT
  hasHeavyEnemies: boolean;
  hasSnipers: boolean;
  hasBoss: boolean;
  recommendedWeapon: WeaponId;
  rewardXp: number;
  rewardCredits: number;
}

export type GraphicsPreset = 'low' | 'medium' | 'high' | 'ultra';
export type ShadowQuality = 'off' | 'low' | 'medium' | 'high';
export type FpsLimit = 30 | 60 | 120 | 0; // 0 = unlimited
export type ControlSchemePreference = 'auto' | 'desktop' | 'mobile';

export interface GameSettings {
  graphicsPreset: GraphicsPreset;
  resolutionScale: number; // 0.5, 0.75, 1, 1.25
  fpsLimit: FpsLimit;
  shadowQuality: ShadowQuality;
  masterVolume: number; // 0..1
  sfxVolume: number; // 0..1
  musicVolume: number; // 0..1
  muted: boolean;
  mouseSensitivity: number; // 0.2..2.5
  touchSensitivity: number; // 0.3..2.5
  invertY: boolean;
  fov: number; // 65..105
  gamepadEnabled: boolean;
  controlMode: ControlSchemePreference;
  autoSprintMobile: boolean;
}

export interface PlayerProfile {
  callsign: string;
  xp: number;
  credits: number;
  unlockedMissionId: number;
  completedMissions: number[];
  totalKills: number;
  totalHeadshots: number;
  shotsFired: number;
  shotsHit: number;
  survivalBestWave: number;
  sniperBestScore: number;
  tdmWins: number;
  brawlWins: number;
  ctfWins: number;
  conquestWins: number;
  raceWins: number;
  unlockedWeapons: WeaponId[];
  selectedPrimary: WeaponId;
  selectedSecondary: WeaponId;
}

export interface KillFeedEntry {
  id: number;
  killer: string;
  victim: string;
  weapon: string;
  headshot: boolean;
  isPlayerKill: boolean;
  timestamp: number;
}

export interface ScoreboardEntry {
  id: string;
  name: string;
  team: 'alpha' | 'shadow' | 'solo';
  kills: number;
  deaths: number;
  score: number;
  isPlayer: boolean;
}

export interface RadarBlip {
  x: number;
  z: number;
  type:
    | 'enemy'
    | 'ally'
    | 'objective'
    | 'pickup'
    | 'vehicle'
    | 'flag_alpha'
    | 'flag_shadow'
    | 'checkpoint';
}

export interface HudVehicleState {
  kind: VehicleKind;
  name: string;
  speedKmh: number;
  hp: number;
  maxHp: number;
  hasWeapon: boolean;
}

export interface HudCtfState {
  alphaCaps: number;
  shadowCaps: number;
  alphaFlagStatus: 'base' | 'dropped' | 'carried';
  shadowFlagStatus: 'base' | 'dropped' | 'carried';
  playerCarryingFlag: boolean;
}

export interface HudConquestZone {
  id: string;
  label: string;
  owner: 'neutral' | 'alpha' | 'shadow';
  progress: number;
}

export interface HudRaceState {
  lap: number;
  totalLaps: number;
  checkpoint: number;
  totalCheckpoints: number;
  position: number;
  totalRacers: number;
}

export interface HudState {
  health: number;
  maxHealth: number;
  armor: number;
  maxArmor: number;
  weaponId: WeaponId;
  weaponName: string;
  ammoInMag: number;
  magSize: number;
  reserveAmmo: number;
  grenades: number;
  isReloading: boolean;
  reloadProgress: number;
  isAds: boolean;
  isSprinting: boolean;
  isCrouching: boolean;
  cameraMode: 'first' | 'third';
  flashlightOn: boolean;
  crosshairSpread: number;
  hitMarker: 'none' | 'hit' | 'headshot' | 'kill';
  damageFlash: number;
  damageDirectionAngle: number | null;
  score: number;
  kills: number;
  headshots: number;
  deaths: number;
  wave: number;
  alphaScore: number;
  shadowScore: number;
  timeRemaining: number; // seconds, -1 if untimed
  objectiveText: string;
  objectiveProgress: number;
  objectiveTotal: number;
  interactionPrompt: string | null;
  nearbyVehiclePrompt: string | null;
  vehicle: HudVehicleState | null;
  ctfState: HudCtfState | null;
  conquestZones: HudConquestZone[];
  raceState: HudRaceState | null;
  killFeed: KillFeedEntry[];
  scoreboard: ScoreboardEntry[];
  radarBlips: RadarBlip[];
  playerPos: { x: number; z: number; yaw: number };
  isPointerLocked: boolean;
  gamepadConnected: boolean;
  fps: number;
  matchResult: 'playing' | 'victory' | 'defeat';
  matchSummary: {
    xpEarned: number;
    creditsEarned: number;
    accuracy: number;
    durationSec: number;
    reason: string;
  } | null;
}

export interface MatchConfig {
  mode: GameMode;
  biome: BiomeId;
  timeOfDay: TimeOfDay;
  weather: WeatherType;
  difficulty: DifficultyLevel;
  mission?: MissionSpec;
  primaryWeapon: WeaponId;
  secondaryWeapon: WeaponId;
  botCount?: number;
  targetScore?: number;
  vehiclesEnabled?: boolean;
  isCustomMatch?: boolean;
}
