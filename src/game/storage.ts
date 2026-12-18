import { detectDeviceProfile } from './deviceDetection';
import { GameSettings, PlayerProfile } from './types';

const PROFILE_KEY = 'oss_player_profile_v1';
const SETTINGS_KEY = 'oss_game_settings_v2';

export const DEFAULT_SETTINGS: GameSettings = {
  graphicsPreset: 'high',
  resolutionScale: 1,
  fpsLimit: 60,
  shadowQuality: 'medium',
  masterVolume: 0.75,
  sfxVolume: 0.85,
  musicVolume: 0.35,
  muted: false,
  mouseSensitivity: 1.0,
  touchSensitivity: 1.0,
  invertY: false,
  fov: 75,
  gamepadEnabled: true,
  controlMode: 'auto',
  autoSprintMobile: true,
};

export function getDefaultSettingsForDevice(): GameSettings {
  const device = detectDeviceProfile();
  if (device.category === 'mobile') {
    return {
      ...DEFAULT_SETTINGS,
      graphicsPreset: 'medium',
      resolutionScale: 0.75,
      shadowQuality: 'low',
      fov: 82,
      touchSensitivity: 1.05,
    };
  }
  if (device.category === 'tablet') {
    return {
      ...DEFAULT_SETTINGS,
      graphicsPreset: 'medium',
      resolutionScale: 1,
      shadowQuality: 'low',
      fov: 78,
      touchSensitivity: 1.0,
    };
  }
  return { ...DEFAULT_SETTINGS };
}

export const DEFAULT_PROFILE: PlayerProfile = {
  callsign: 'SPECTRE-01',
  xp: 0,
  credits: 500,
  unlockedMissionId: 10, // Keep campaign trackable while allowing immediate exploration or sequential progression
  completedMissions: [],
  totalKills: 0,
  totalHeadshots: 0,
  shotsFired: 0,
  shotsHit: 0,
  survivalBestWave: 0,
  sniperBestScore: 0,
  tdmWins: 0,
  brawlWins: 0,
  ctfWins: 0,
  conquestWins: 0,
  raceWins: 0,
  unlockedWeapons: ['m4a1', 'ak74', 'l96a1', 'm870', 'mp7', 'usp45', 'm249', 'm67'],
  selectedPrimary: 'm4a1',
  selectedSecondary: 'usp45',
};

export function loadSettings(): GameSettings {
  const fallback = getDefaultSettingsForDevice();
  try {
    const raw = localStorage.getItem(SETTINGS_KEY) ?? localStorage.getItem('oss_game_settings_v1');
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore quota errors
  }
}

export function loadProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return { ...DEFAULT_PROFILE };
    return { ...DEFAULT_PROFILE, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore quota errors
  }
}

export interface RankInfo {
  title: string;
  level: number;
  currentXp: number;
  nextLevelXp: number;
  progress: number;
}

const RANKS = [
  'Private',
  'Corporal',
  'Sergeant',
  'Staff Sergeant',
  'Lieutenant',
  'Captain',
  'Major',
  'Colonel',
  'Brigadier',
  'Shadow Commander',
];

export function getRankFromXp(xp: number): RankInfo {
  const xpPerLevel = 600;
  const level = Math.min(RANKS.length, Math.floor(xp / xpPerLevel) + 1);
  const title = RANKS[level - 1] ?? 'Shadow Commander';
  const baseLevelXp = (level - 1) * xpPerLevel;
  const nextLevelXp = level * xpPerLevel;
  const progress =
    level >= RANKS.length ? 1 : Math.min(1, (xp - baseLevelXp) / xpPerLevel);
  return {
    title,
    level,
    currentXp: xp,
    nextLevelXp,
    progress,
  };
}
