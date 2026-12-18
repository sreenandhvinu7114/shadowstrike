import React, { useState } from 'react';
import {
  Play,
  Settings,
  Shield,
  Sun,
  Moon,
  Check,
  Target,
  Users,
  Compass,
  Award,
  Swords,
  Flag,
  MapPin,
  Car,
  Server,
} from 'lucide-react';
import {
  BiomeId,
  DifficultyLevel,
  GameMode,
  MatchConfig,
  MissionSpec,
  PlayerProfile,
  TimeOfDay,
  WeaponId,
  WeatherType,
} from '../game/types';
import {
  BIOMES,
  CAMPAIGN_MISSIONS,
  ENEMY_SOLDIER_ART,
  HERO_KEY_ART,
  PLAYER_SOLDIER_ART,
} from '../game/missions';
import { ALL_WEAPON_LIST, PRIMARY_WEAPON_IDS, SECONDARY_WEAPON_IDS, WEAPONS } from '../game/weapons';
import { getRankFromXp } from '../game/storage';
import { audioEngine } from '../game/audioEngine';
import { resolveControlMode, useDeviceProfile } from '../game/deviceDetection';
import { ControlSchemePreference } from '../game/types';

type MenuTab = 'campaign' | 'modes' | 'armory' | 'profile';

interface MainMenuProps {
  profile: PlayerProfile;
  controlPreference: ControlSchemePreference;
  onUpdateProfile: (next: PlayerProfile) => void;
  onOpenSettings: () => void;
  onDeploy: (config: MatchConfig) => void;
}

const WeaponSilhouette: React.FC<{ weaponId: WeaponId }> = ({ weaponId }) => {
  if (weaponId === 'm67') {
    return (
      <svg viewBox="0 0 180 70" className="h-14 w-full text-slate-300" fill="none">
        <circle cx="90" cy="40" r="18" fill="currentColor" opacity="0.85" />
        <rect x="84" y="14" width="12" height="10" rx="2" fill="currentColor" />
        <path d="M96 16 L112 24 L109 38" stroke="#f59e0b" strokeWidth="3" strokeLinecap="round" />
        <circle cx="78" cy="18" r="5" stroke="currentColor" strokeWidth="2.5" />
      </svg>
    );
  }
  if (weaponId === 'usp45') {
    return (
      <svg viewBox="0 0 180 70" className="h-14 w-full text-slate-300" fill="none">
        <rect x="45" y="18" width="76" height="14" rx="2" fill="currentColor" />
        <rect x="121" y="21" width="28" height="8" rx="1.5" fill="#94a3b8" />
        <path d="M52 32 L68 32 L62 56 L45 56 Z" fill="currentColor" opacity="0.85" />
        <rect x="75" y="32" width="14" height="9" stroke="currentColor" strokeWidth="2" />
      </svg>
    );
  }
  if (weaponId === 'l96a1') {
    return (
      <svg viewBox="0 0 220 70" className="h-14 w-full text-slate-300" fill="none">
        <rect x="20" y="28" width="110" height="12" rx="2" fill="currentColor" />
        <rect x="130" y="30" width="75" height="5" fill="#cbd5e1" />
        <rect x="195" y="28" width="14" height="9" rx="1" fill="#f59e0b" />
        <rect x="68" y="15" width="46" height="9" rx="2" fill="#94a3b8" />
        <path d="M20 34 L50 34 L42 50 L18 50 Z" fill="currentColor" opacity="0.8" />
        <rect x="85" y="40" width="16" height="12" fill="currentColor" />
      </svg>
    );
  }
  if (weaponId === 'm870') {
    return (
      <svg viewBox="0 0 220 70" className="h-14 w-full text-slate-300" fill="none">
        <rect x="52" y="24" width="65" height="13" rx="2" fill="currentColor" />
        <rect x="117" y="25" width="78" height="6" fill="#cbd5e1" />
        <rect x="117" y="33" width="62" height="5" fill="#94a3b8" />
        <rect x="128" y="32" width="28" height="9" rx="2" fill="#f59e0b" opacity="0.8" />
        <path d="M22 36 L54 27 L54 38 L25 49 Z" fill="currentColor" opacity="0.85" />
      </svg>
    );
  }
  // Rifles / SMG / LMG
  const isLmg = weaponId === 'm249';
  const isSmg = weaponId === 'mp7';
  return (
    <svg viewBox="0 0 220 70" className="h-14 w-full text-slate-300" fill="none">
      <rect x={isSmg ? 60 : 48} y="24" width={isSmg ? 68 : 88} height={isLmg ? 18 : 13} rx="2" fill="currentColor" />
      <rect x={isSmg ? 128 : 136} y="27" width={isSmg ? 34 : 52} height="5" fill="#cbd5e1" />
      <rect x="76" y="14" width="22" height="8" rx="1.5" fill="#f59e0b" />
      <path d="M24 27 L50 27 L50 38 L24 44 Z" fill="currentColor" opacity="0.8" />
      <path d="M62 38 L74 38 L70 55 L58 55 Z" fill="currentColor" opacity="0.85" />
      {isLmg ? (
        <rect x="86" y="42" width="26" height="20" rx="2" fill="#64748b" />
      ) : (
        <path d="M92 38 L104 38 L108 58 L95 58 Z" fill="#94a3b8" />
      )}
    </svg>
  );
};

export const MainMenu: React.FC<MainMenuProps> = ({
  profile,
  controlPreference,
  onUpdateProfile,
  onOpenSettings,
  onDeploy,
}) => {
  const deviceProfile = useDeviceProfile();
  const effectiveMode = resolveControlMode(controlPreference, deviceProfile);
  const [activeTab, setActiveTab] = useState<MenuTab>('campaign');
  const [selectedMission, setSelectedMission] = useState<MissionSpec>(CAMPAIGN_MISSIONS[0]);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('normal');

  // Custom Mode state
  const [customMode, setCustomMode] = useState<GameMode>('freeplay');
  const [customBiome, setCustomBiome] = useState<BiomeId>('abandoned_city');
  const [customTime, setCustomTime] = useState<TimeOfDay>('day');
  const [customWeather, setCustomWeather] = useState<WeatherType>('clear');
  const [customBots, setCustomBots] = useState<number>(8);
  const [customVehicles, setCustomVehicles] = useState<boolean>(true);
  const [customTarget, setCustomTarget] = useState<number | undefined>(undefined);
  const [editingCallsign, setEditingCallsign] = useState(profile.callsign);
  const [inspectedWeapon, setInspectedWeapon] = useState<WeaponId>(profile.selectedPrimary);

  const rank = getRankFromXp(profile.xp);
  const accuracy =
    profile.shotsFired > 0 ? Math.round((profile.shotsHit / profile.shotsFired) * 100) : 0;

  const targetChoicesForMode = (mode: GameMode): Array<{ label: string; value: number }> => {
    switch (mode) {
      case 'tdm':
        return [
          { label: '15 Kills', value: 15 },
          { label: '25 Kills', value: 25 },
          { label: '40 Kills', value: 40 },
        ];
      case 'brawl':
        return [
          { label: '10 Kills', value: 10 },
          { label: '15 Kills', value: 15 },
          { label: '25 Kills', value: 25 },
        ];
      case 'ctf':
        return [
          { label: '2 Caps', value: 2 },
          { label: '3 Caps', value: 3 },
          { label: '5 Caps', value: 5 },
        ];
      case 'conquest':
        return [
          { label: '150 Pts', value: 150 },
          { label: '200 Pts', value: 200 },
          { label: '300 Pts', value: 300 },
        ];
      case 'racing':
        return [
          { label: '2 Laps', value: 2 },
          { label: '3 Laps', value: 3 },
          { label: '5 Laps', value: 5 },
        ];
      default:
        return [];
    }
  };

  const defaultTargetForMode = (mode: GameMode): number | undefined => {
    switch (mode) {
      case 'tdm':
        return 25;
      case 'brawl':
        return 15;
      case 'ctf':
        return 3;
      case 'conquest':
        return 200;
      case 'racing':
        return 2;
      default:
        return undefined;
    }
  };

  const handleSelectCustomMode = (mode: GameMode) => {
    audioEngine.playUiClick();
    setCustomMode(mode);
    setCustomTarget(defaultTargetForMode(mode));
    if (mode === 'racing') {
      setCustomVehicles(true);
    }
  };

  const handleDeployMission = (mission: MissionSpec) => {
    audioEngine.playUiClick();
    onDeploy({
      mode: 'campaign',
      biome: mission.biome,
      timeOfDay: mission.timeOfDay,
      weather: mission.weather,
      difficulty,
      mission,
      primaryWeapon: profile.selectedPrimary,
      secondaryWeapon: profile.selectedSecondary,
    });
  };

  const handleDeployCustomMode = () => {
    audioEngine.playUiClick();
    onDeploy({
      mode: customMode,
      biome: customBiome,
      timeOfDay: customTime,
      weather: customWeather,
      difficulty,
      primaryWeapon:
        customMode === 'sniper_challenge' ? 'l96a1' : profile.selectedPrimary,
      secondaryWeapon: profile.selectedSecondary,
      botCount: customBots,
      targetScore: customTarget ?? defaultTargetForMode(customMode),
      vehiclesEnabled: customMode === 'racing' ? true : customVehicles,
      isCustomMatch: true,
    });
  };

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-[#090b0f] text-slate-100">
      {/* Subtle Full-Screen Key Art Backdrop */}
      <div className="pointer-events-none absolute inset-0">
        <img
          src={HERO_KEY_ART}
          alt="Operation Shadow Strike tactical operative overlooking industrial compound"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#090b0f] via-[#090b0f]/80 to-[#090b0f]/65" />
      </div>

      {/* 3-Zone Top Bar Contract (Adapts cleanly across Desktop, Tablet, and Mobile) */}
      <header className="relative z-10 flex items-center justify-between gap-3 sm:gap-8 border-b border-white/10 bg-[#090b0f]/90 px-3 py-2.5 sm:px-6 sm:py-4">
        <button
          onClick={() => setActiveTab('campaign')}
          className="font-display text-sm sm:text-xl font-bold tracking-wider text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span className="hidden md:inline">OPERATION SHADOW STRIKE</span>
          <span className="md:hidden">SHADOW STRIKE</span>
        </button>

        <nav className="flex items-center gap-3 sm:gap-7 overflow-x-auto text-xs sm:text-sm font-medium">
          {(
            [
              { id: 'campaign', label: 'Campaign' },
              { id: 'modes', label: 'Modes' },
              { id: 'armory', label: 'Armory' },
              { id: 'profile', label: 'Profile' },
            ] as Array<{ id: MenuTab; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              onClick={() => {
                audioEngine.playUiClick();
                setActiveTab(item.id);
              }}
              className={`min-h-[36px] whitespace-nowrap shrink-0 px-1 transition-colors cursor-pointer ${
                activeTab === item.id
                  ? 'border-b-2 border-amber-500 text-amber-400'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="shrink-0">
          <button
            onClick={() => {
              audioEngine.playUiClick();
              onOpenSettings();
            }}
            className="flex min-h-[40px] items-center gap-2 rounded-lg border border-white/15 bg-slate-900/90 px-3 sm:px-4 py-2 text-xs font-medium text-slate-200 hover:border-amber-500/60 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Settings className="h-3.5 w-3.5 text-amber-400" />
            <span className="hidden sm:inline">Settings</span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="relative z-10 flex-1 overflow-y-auto px-3 py-4 sm:px-6 sm:py-6">
        <div className="mx-auto max-w-6xl">
          {activeTab === 'campaign' && (
            <div className="space-y-5 sm:space-y-6">
              {/* Featured Selected Mission Hero Split */}
              <div className="grid grid-cols-1 items-stretch overflow-hidden rounded-xl border border-white/10 bg-[#10141d]/95 md:grid-cols-12">
                <div className="relative min-h-[170px] sm:min-h-[240px] md:col-span-6 lg:col-span-7">
                  <img
                    src={BIOMES[selectedMission.biome].imageUrl}
                    alt={BIOMES[selectedMission.biome].name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-r from-transparent via-[#10141d]/30 to-[#10141d]" />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#10141d] via-transparent to-transparent" />
                  <div className="absolute bottom-4 left-5 right-5 flex items-center justify-between text-xs text-slate-200">
                    <span className="font-semibold text-amber-400">
                      {BIOMES[selectedMission.biome].name}
                    </span>
                    <span className="flex items-center gap-3 text-slate-300">
                      <span>{selectedMission.timeOfDay === 'night' ? 'Night Ops' : 'Daylight'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{selectedMission.weather}</span>
                    </span>
                  </div>
                </div>

                <div className="flex flex-col justify-between p-4 sm:p-6 md:col-span-6 lg:col-span-5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-amber-400 font-mono-num">
                      <span>{selectedMission.code}</span>
                      <span aria-hidden="true">·</span>
                      <span>Mission {selectedMission.id} of 10</span>
                      {profile.completedMissions.includes(selectedMission.id) && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-400">Completed</span>
                        </>
                      )}
                    </div>
                    <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-white text-balance">
                      {selectedMission.title}
                    </h1>
                    <p className="mt-2 text-xs sm:text-sm leading-relaxed text-slate-300">
                      {selectedMission.briefing}
                    </p>

                    <div className="mt-3.5 space-y-1.5 border-t border-white/10 pt-3 text-xs text-slate-300">
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-400">Primary Objective</span>
                        <span className="font-medium text-white text-right">
                          {selectedMission.objectiveSummary}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-400">Loadout</span>
                        <span className="font-medium text-amber-300 text-right">
                          {WEAPONS[profile.selectedPrimary].name} +{' '}
                          {WEAPONS[profile.selectedSecondary].name}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-400">Controls</span>
                        <span className="text-slate-200 text-right">
                          {effectiveMode === 'mobile'
                            ? 'Mobile Touch HUD (Auto)'
                            : 'PC Keyboard & Mouse'}
                        </span>
                      </div>
                      <div className="flex justify-between font-mono-num">
                        <span className="text-slate-400">Completion Reward</span>
                        <span className="text-emerald-400">
                          +{selectedMission.rewardXp} XP · +{selectedMission.rewardCredits} CR
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-slate-400">AI Difficulty</span>
                      <div className="flex items-center gap-1 rounded-lg bg-slate-900 p-1">
                        {(['easy', 'normal', 'hard', 'extreme'] as DifficultyLevel[]).map(
                          (lvl) => (
                            <button
                              key={lvl}
                              onClick={() => setDifficulty(lvl)}
                              className={`min-h-[34px] rounded-md px-2.5 py-1 text-[11px] font-medium capitalize transition-colors cursor-pointer ${
                                difficulty === lvl
                                  ? 'bg-amber-500 text-slate-950 font-semibold'
                                  : 'text-slate-300 hover:text-white'
                              }`}
                            >
                              {lvl}
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    <button
                      onClick={() => handleDeployMission(selectedMission)}
                      className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-amber-500 py-3 font-display text-sm font-bold tracking-wide text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      <span>Play Mission</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* 10 Progressive Campaign Missions Grid */}
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold text-white">
                    Campaign Operations (10 Missions)
                  </h2>
                  <span className="text-xs text-slate-400 font-mono-num">
                    {profile.completedMissions.length} / 10 Cleared
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  {CAMPAIGN_MISSIONS.map((m) => {
                    const isSelected = selectedMission.id === m.id;
                    const isDone = profile.completedMissions.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        onClick={() => {
                          audioEngine.playUiClick();
                          setSelectedMission(m);
                        }}
                        className={`group flex flex-col overflow-hidden rounded-lg border text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-amber-500 bg-[#151b28]'
                            : 'border-white/10 bg-[#10141d]/90 hover:border-white/25'
                        }`}
                      >
                        <div className="relative h-24 w-full overflow-hidden bg-slate-900">
                          <img
                            src={BIOMES[m.biome].imageUrl}
                            alt={m.title}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover opacity-80 group-hover:opacity-100 transition-opacity"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#10141d] via-transparent to-transparent" />
                          <div className="absolute top-2 right-2 text-slate-200">
                            {m.timeOfDay === 'night' ? (
                              <Moon className="h-3.5 w-3.5 text-sky-300" />
                            ) : (
                              <Sun className="h-3.5 w-3.5 text-amber-300" />
                            )}
                          </div>
                          {isDone && (
                            <div className="absolute top-2 left-2 rounded bg-emerald-500/90 p-0.5 text-slate-950">
                              <Check className="h-3 w-3" />
                            </div>
                          )}
                        </div>
                        <div className="p-3">
                          <div className="text-[11px] font-mono-num text-amber-400">
                            {m.code} · {BIOMES[m.biome].name}
                          </div>
                          <div className="mt-0.5 truncate text-sm font-semibold text-white">
                            {m.title}
                          </div>
                          <div className="mt-1 truncate text-[11px] text-slate-400">
                            {m.enemyCount} Hostiles · {m.weather}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'modes' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h1 className="font-display text-2xl font-bold text-white">
                    Action Modes &amp; Custom Matches
                  </h1>
                  <span className="text-xs text-amber-400 font-mono-num">
                    8 Sandbox &amp; Combat Modes
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {(
                    [
                      {
                        id: 'freeplay' as GameMode,
                        title: 'Free Roam Sandbox',
                        desc: 'Explore any open arena, test all 8 weapons, drive armed buggies, interceptors, or APCs, and engage patrols.',
                        icon: Compass,
                      },
                      {
                        id: 'tdm' as GameMode,
                        title: 'Team Deathmatch',
                        desc: 'Alpha Squad vs Shadow Syndicate in squad firefights with armed vehicles and instant respawns.',
                        icon: Users,
                      },
                      {
                        id: 'brawl' as GameMode,
                        title: 'Brawl (Free-For-All)',
                        desc: 'Every soldier fights solo in chaotic all-out combat. Highest elimination tally wins.',
                        icon: Swords,
                      },
                      {
                        id: 'ctf' as GameMode,
                        title: 'Capture the Flag',
                        desc: 'Breach enemy territory, steal the Syndicate flag, and escort it back to Alpha HQ.',
                        icon: Flag,
                      },
                      {
                        id: 'conquest' as GameMode,
                        title: 'Conquest (A / B / C)',
                        desc: 'Capture and hold tactical zones Alpha, Bravo, and Charlie to drain enemy control points.',
                        icon: MapPin,
                      },
                      {
                        id: 'survival' as GameMode,
                        title: 'Survival Waves',
                        desc: 'Hold out against endlessly escalating waves of Syndicate infantry, heavies, and snipers.',
                        icon: Shield,
                      },
                      {
                        id: 'racing' as GameMode,
                        title: 'Vehicle Racing',
                        desc: 'High-speed 4-racer perimeter circuit through glowing checkpoints with nitro boost and AI rivals.',
                        icon: Car,
                      },
                      {
                        id: 'sniper_challenge' as GameMode,
                        title: 'Sniper Challenge',
                        desc: '90-second precision L96A1 challenge with moving range targets and long-range scouts.',
                        icon: Target,
                      },
                    ] as const
                  ).map((mode) => {
                    const Icon = mode.icon;
                    const active = customMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        onClick={() => handleSelectCustomMode(mode.id)}
                        className={`flex min-h-[44px] flex-col justify-between rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-amber-500 bg-[#151c29]'
                            : 'border-white/10 bg-[#10141d]/90 hover:border-white/25'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-2 text-amber-400">
                            <Icon className="h-4 w-4 shrink-0" />
                            <span className="font-display text-base font-bold text-white">
                              {mode.title}
                            </span>
                          </div>
                          <p className="mt-2 text-xs leading-relaxed text-slate-300">{mode.desc}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Biome Picker */}
                <div className="rounded-xl border border-white/10 bg-[#10141d]/95 p-4">
                  <div className="mb-3 flex items-center justify-between text-xs font-semibold text-slate-300">
                    <span>Select Battlefield Environment</span>
                    <span className="text-slate-400 font-normal">6 Arenas</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                    {(Object.keys(BIOMES) as BiomeId[]).map((bId) => {
                      const b = BIOMES[bId];
                      const active = customBiome === bId;
                      return (
                        <button
                          key={bId}
                          onClick={() => {
                            audioEngine.playUiClick();
                            setCustomBiome(bId);
                          }}
                          className={`overflow-hidden rounded-lg border text-left transition-colors cursor-pointer ${
                            active
                              ? 'border-amber-500 bg-slate-900'
                              : 'border-white/10 bg-slate-950/70 hover:border-white/25'
                          }`}
                        >
                          <img
                            src={b.imageUrl}
                            alt={b.name}
                            referrerPolicy="no-referrer"
                            className="h-16 w-full object-cover"
                          />
                          <div className="p-2 text-[11px] font-medium text-white truncate">
                            {b.name}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Faction Visual Identification Showcase */}
                <div className="rounded-xl border border-white/10 bg-[#10141d]/95 p-4">
                  <div className="mb-3 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">
                      Squad Identification — Unique Procedural Operators
                    </span>
                    <span className="text-slate-400">Zero Duplicate Soldiers</span>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="flex items-center gap-3.5 rounded-lg border border-white/10 bg-slate-950/70 p-3">
                      <img
                        src={PLAYER_SOLDIER_ART}
                        alt="Alpha Squad Soldier in tan multicam tactical uniform with protective goggles"
                        referrerPolicy="no-referrer"
                        className="h-32 w-24 shrink-0 rounded-md object-cover object-top bg-slate-900"
                      />
                      <div className="min-w-0">
                        <div className="text-[11px] font-medium text-amber-400">
                          Player &amp; Alpha Squad
                        </div>
                        <div className="mt-0.5 font-display text-sm font-bold text-white">
                          Vanguard Tactical Unit
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                          Tan multicam &amp; sage fatigues, ballistic eyewear, comms headsets, and varied rigs per soldier.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3.5 rounded-lg border border-white/10 bg-slate-950/70 p-3">
                      <img
                        src={ENEMY_SOLDIER_ART}
                        alt="Shadow Syndicate Enemy Soldier in dark olive and black tactical uniform"
                        referrerPolicy="no-referrer"
                        className="h-32 w-24 shrink-0 rounded-md object-cover object-top bg-slate-900"
                      />
                      <div className="min-w-0">
                        <div className="text-[11px] font-medium text-rose-400">
                          Hostile Opposition
                        </div>
                        <div className="mt-0.5 font-display text-sm font-bold text-white">
                          Shadow Syndicate Forces
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                          Dark olive &amp; obsidian camo, armored visors, half-masks, and distinct builds on every enemy.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: Custom Match Rules & Launch */}
              <div className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#10141d]/95 p-4 sm:p-6 lg:col-span-5">
                <div className="space-y-4">
                  <div>
                    <img
                      src={BIOMES[customBiome].imageUrl}
                      alt={BIOMES[customBiome].name}
                      referrerPolicy="no-referrer"
                      className="h-36 sm:h-40 w-full rounded-lg object-cover"
                    />
                    <h2 className="mt-3 font-display text-xl font-bold text-white">
                      {BIOMES[customBiome].name}
                    </h2>
                    <p className="mt-1 text-xs text-slate-400">
                      {BIOMES[customBiome].description}
                    </p>
                  </div>

                  <div className="space-y-3 border-t border-white/10 pt-3.5">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <span className="block text-xs text-slate-400 mb-1.5">Time of Day</span>
                        <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-900 p-1">
                          {(['day', 'night'] as TimeOfDay[]).map((t) => (
                            <button
                              key={t}
                              onClick={() => setCustomTime(t)}
                              className={`min-h-[38px] rounded-md py-1.5 text-xs font-medium capitalize cursor-pointer ${
                                customTime === t
                                  ? 'bg-amber-500 text-slate-950 font-semibold'
                                  : 'text-slate-300'
                              }`}
                            >
                              {t === 'day' ? 'Day' : 'Night'}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <span className="block text-xs text-slate-400 mb-1.5">Drivable Vehicles</span>
                        <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-900 p-1">
                          {[true, false].map((enabled) => {
                            const locked =
                              customMode === 'racing' || customMode === 'sniper_challenge';
                            const isActive =
                              customMode === 'racing'
                                ? enabled
                                : customMode === 'sniper_challenge'
                                ? !enabled
                                : customVehicles === enabled;
                            return (
                              <button
                                key={String(enabled)}
                                disabled={locked}
                                onClick={() => setCustomVehicles(enabled)}
                                className={`min-h-[38px] rounded-md py-1.5 text-xs font-medium cursor-pointer disabled:opacity-60 ${
                                  isActive
                                    ? 'bg-amber-500 text-slate-950 font-semibold'
                                    : 'text-slate-300'
                                }`}
                              >
                                {enabled ? 'On' : 'Off'}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div>
                      <span className="block text-xs text-slate-400 mb-1.5">Weather Conditions</span>
                      <div className="grid grid-cols-4 gap-1 rounded-lg bg-slate-900 p-1">
                        {(['clear', 'fog', 'rain', 'dust'] as WeatherType[]).map((w) => (
                          <button
                            key={w}
                            onClick={() => setCustomWeather(w)}
                            className={`min-h-[38px] rounded-md py-1.5 text-xs font-medium capitalize cursor-pointer ${
                              customWeather === w
                                ? 'bg-amber-500 text-slate-950 font-semibold'
                                : 'text-slate-300'
                            }`}
                          >
                            {w}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <span className="block text-xs text-slate-400 mb-1.5">AI Difficulty</span>
                        <div className="grid grid-cols-4 gap-1 rounded-lg bg-slate-900 p-1">
                          {(['easy', 'normal', 'hard', 'extreme'] as DifficultyLevel[]).map((d) => (
                            <button
                              key={d}
                              onClick={() => setDifficulty(d)}
                              className={`min-h-[38px] rounded-md py-1.5 text-[11px] font-medium capitalize cursor-pointer ${
                                difficulty === d
                                  ? 'bg-amber-500 text-slate-950 font-semibold'
                                  : 'text-slate-300'
                              }`}
                            >
                              {d}
                            </button>
                          ))}
                        </div>
                      </div>

                      {customMode !== 'racing' &&
                        customMode !== 'survival' &&
                        customMode !== 'sniper_challenge' && (
                          <div>
                            <span className="block text-xs text-slate-400 mb-1.5">
                              AI Combatants
                            </span>
                            <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-900 p-1">
                              {[4, 8, 12].map((count) => (
                                <button
                                  key={count}
                                  onClick={() => setCustomBots(count)}
                                  className={`min-h-[38px] rounded-md py-1.5 text-xs font-mono-num font-medium cursor-pointer ${
                                    customBots === count
                                      ? 'bg-amber-500 text-slate-950 font-semibold'
                                      : 'text-slate-300'
                                  }`}
                                >
                                  {count}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                    </div>

                    {targetChoicesForMode(customMode).length > 0 && (
                      <div>
                        <span className="block text-xs text-slate-400 mb-1.5">
                          Match Victory Limit
                        </span>
                        <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-900 p-1">
                          {targetChoicesForMode(customMode).map((choice) => {
                            const active =
                              (customTarget ?? defaultTargetForMode(customMode)) === choice.value;
                            return (
                              <button
                                key={choice.value}
                                onClick={() => setCustomTarget(choice.value)}
                                className={`min-h-[38px] rounded-md py-1.5 text-xs font-mono-num font-medium cursor-pointer ${
                                  active
                                    ? 'bg-amber-500 text-slate-950 font-semibold'
                                    : 'text-slate-300'
                                }`}
                              >
                                {choice.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Infrastructure Transparency Notice */}
                    <div className="rounded-lg border border-sky-500/20 bg-slate-950/80 p-3 text-[11px] leading-relaxed text-slate-300">
                      <div className="flex items-center gap-1.5 font-semibold text-sky-400">
                        <Server className="h-3.5 w-3.5 shrink-0" />
                        <span>Local Sandbox &amp; Backend Scope</span>
                      </div>
                      <p className="mt-1 text-slate-400">
                        All 8 modes run locally in real time with AI bots, drivable vehicles, and browser career saves. Live human-vs-human online matchmaking and cross-device cloud account sync require external multiplayer game server and database infrastructure.
                      </p>
                    </div>
                  </div>
                </div>

                <button
                  onClick={handleDeployCustomMode}
                  className="mt-5 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-amber-500 py-3 font-display text-sm font-bold text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>Deploy to Battlefield</span>
                </button>
              </div>
            </div>
          )}

          {activeTab === 'armory' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="space-y-4 lg:col-span-7">
                <div className="flex items-center justify-between">
                  <h1 className="font-display text-2xl font-bold text-white">
                    Tactical Armory & Loadout
                  </h1>
                  <span className="text-xs text-slate-400">
                    Primary: {WEAPONS[profile.selectedPrimary].name} · Secondary:{' '}
                    {WEAPONS[profile.selectedSecondary].name}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {ALL_WEAPON_LIST.map((w) => {
                    const isPrimary = profile.selectedPrimary === w.id;
                    const isSecondary = profile.selectedSecondary === w.id;
                    const selected = inspectedWeapon === w.id;
                    return (
                      <button
                        key={w.id}
                        onClick={() => {
                          audioEngine.playUiClick();
                          setInspectedWeapon(w.id);
                        }}
                        className={`rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                          selected
                            ? 'border-amber-500 bg-[#151c29]'
                            : 'border-white/10 bg-[#10141d]/90 hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-amber-400">{w.categoryLabel}</span>
                          <span className="font-mono-num text-slate-400">
                            {isPrimary ? 'Equipped Primary' : isSecondary ? 'Equipped Secondary' : `${w.magSize} rd`}
                          </span>
                        </div>
                        <div className="mt-1 font-display text-base font-bold text-white">
                          {w.name}
                        </div>
                        <div className="mt-2">
                          <WeaponSilhouette weaponId={w.id} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Inspected Weapon Ballistics */}
              <div className="rounded-xl border border-white/10 bg-[#10141d]/95 p-6 lg:col-span-5">
                {(() => {
                  const w = WEAPONS[inspectedWeapon];
                  const canPrimary = PRIMARY_WEAPON_IDS.includes(w.id);
                  const canSecondary = SECONDARY_WEAPON_IDS.includes(w.id);

                  const stats = [
                    { label: 'Damage', val: Math.min(100, (w.damage * w.pellets) / 1.5) },
                    { label: 'Fire Rate', val: Math.min(100, w.fireRateRpm / 9.5) },
                    { label: 'Effective Range', val: Math.min(100, w.range / 2.6) },
                    { label: 'Mobility', val: Math.min(100, w.moveSpeedMultiplier * 88) },
                  ];

                  return (
                    <div className="flex h-full flex-col justify-between">
                      <div>
                        <div className="text-xs font-medium text-amber-400">{w.categoryLabel}</div>
                        <h2 className="mt-1 font-display text-2xl font-bold text-white">{w.name}</h2>
                        <p className="mt-2 text-xs leading-relaxed text-slate-300">
                          {w.description}
                        </p>

                        <div className="my-5 rounded-lg border border-white/10 bg-slate-950/70 p-4">
                          <WeaponSilhouette weaponId={w.id} />
                        </div>

                        <div className="space-y-3">
                          {stats.map((s) => (
                            <div key={s.label}>
                              <div className="flex justify-between text-xs text-slate-300 mb-1">
                                <span>{s.label}</span>
                                <span className="font-mono-num">{Math.round(s.val)}</span>
                              </div>
                              <div className="h-1.5 w-full overflow-hidden rounded-sm bg-slate-800">
                                <div
                                  className="h-full bg-amber-500"
                                  style={{ width: `${s.val}%` }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="mt-5 grid grid-cols-3 gap-2 border-t border-white/10 pt-4 text-center text-xs font-mono-num">
                          <div>
                            <div className="text-slate-400">Magazine</div>
                            <div className="mt-0.5 text-sm font-semibold text-white">{w.magSize}</div>
                          </div>
                          <div>
                            <div className="text-slate-400">Reload</div>
                            <div className="mt-0.5 text-sm font-semibold text-white">{w.reloadTime}s</div>
                          </div>
                          <div>
                            <div className="text-slate-400">Headshot</div>
                            <div className="mt-0.5 text-sm font-semibold text-amber-400">
                              {w.headshotMultiplier}x
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="mt-6 flex flex-col gap-2">
                        {canPrimary && (
                          <button
                            onClick={() => {
                              audioEngine.playUiClick();
                              onUpdateProfile({ ...profile, selectedPrimary: w.id });
                            }}
                            className={`min-h-[44px] w-full rounded-lg py-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                              profile.selectedPrimary === w.id
                                ? 'bg-emerald-500/20 border border-emerald-500/50 text-emerald-300'
                                : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                            }`}
                          >
                            {profile.selectedPrimary === w.id
                              ? 'Equipped as Primary'
                              : 'Equip as Primary'}
                          </button>
                        )}
                        {canSecondary && (
                          <button
                            onClick={() => {
                              audioEngine.playUiClick();
                              onUpdateProfile({ ...profile, selectedSecondary: w.id });
                            }}
                            className={`min-h-[44px] w-full rounded-lg py-2.5 text-xs font-semibold border transition-colors cursor-pointer ${
                              profile.selectedSecondary === w.id
                                ? 'bg-sky-500/20 border-sky-500/50 text-sky-300'
                                : 'border-white/15 bg-slate-900 text-slate-200 hover:bg-slate-800'
                            }`}
                          >
                            {profile.selectedSecondary === w.id
                              ? 'Equipped as Secondary'
                              : 'Equip as Secondary'}
                          </button>
                        )}
                        {w.id === 'm67' && (
                          <div className="rounded-lg border border-white/10 bg-slate-900/70 p-3 text-center text-xs text-slate-300">
                            {effectiveMode === 'mobile'
                              ? 'Equipped in Ordnance Slot (Tap Grenade button in combat)'
                              : 'Equipped automatically in Tactical Ordnance slot (Press G in combat)'}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          )}

          {activeTab === 'profile' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="rounded-xl border border-white/10 bg-[#10141d]/95 p-6 lg:col-span-5">
                <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
                  <div className="w-full shrink-0 overflow-hidden rounded-lg border border-white/10 bg-slate-950 sm:w-36">
                    <img
                      src={PLAYER_SOLDIER_ART}
                      alt="Player tactical soldier character model"
                      referrerPolicy="no-referrer"
                      className="aspect-[3/4] w-full object-cover object-top"
                    />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-3 text-amber-400">
                      <Award className="h-6 w-6 shrink-0" />
                      <div>
                        <div className="text-xs text-slate-400">Operator Rank</div>
                        <div className="font-display text-2xl font-bold text-white">{rank.title}</div>
                      </div>
                    </div>

                    <div className="mt-5">
                      <div className="flex justify-between text-xs text-slate-300 mb-1.5 font-mono-num">
                        <span>Level {rank.level}</span>
                        <span>
                          {rank.currentXp} / {rank.nextLevelXp} XP
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-sm bg-slate-800">
                        <div
                          className="h-full bg-amber-500"
                          style={{ width: `${Math.round(rank.progress * 100)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-6 border-t border-white/10 pt-5">
                  <label className="block text-xs font-medium text-slate-300 mb-2">
                    Operator Callsign
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={18}
                      value={editingCallsign}
                      onChange={(e) => setEditingCallsign(e.target.value.toUpperCase())}
                      className="flex-1 rounded-lg border border-white/15 bg-slate-950 px-3 py-2 font-mono-num text-sm text-white focus:border-amber-500 focus:outline-none"
                    />
                    <button
                      onClick={() => {
                        audioEngine.playUiClick();
                        onUpdateProfile({
                          ...profile,
                          callsign: editingCallsign.trim() || 'SPECTRE-01',
                        });
                      }}
                      className="min-h-[44px] rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#10141d]/95 p-6 lg:col-span-7">
                <h2 className="font-display text-xl font-bold text-white">Career Combat Record</h2>
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {[
                    { label: 'Total Eliminations', value: profile.totalKills },
                    { label: 'Headshots', value: profile.totalHeadshots },
                    { label: 'Accuracy', value: `${accuracy}%` },
                    {
                      label: 'Missions Cleared',
                      value: `${profile.completedMissions.length} / 10`,
                    },
                    { label: 'Best Survival Wave', value: profile.survivalBestWave },
                    { label: 'Sniper High Score', value: profile.sniperBestScore },
                    { label: 'TDM Wins', value: profile.tdmWins },
                    { label: 'Brawl Wins', value: profile.brawlWins },
                    { label: 'CTF & Conquest Wins', value: profile.ctfWins + profile.conquestWins },
                    { label: 'Vehicle Race Wins', value: profile.raceWins },
                    { label: 'Credits Balance', value: `${profile.credits} CR` },
                  ].map((stat) => (
                    <div
                      key={stat.label}
                      className="rounded-lg border border-white/10 bg-slate-950/60 p-4"
                    >
                      <div className="text-xs text-slate-400">{stat.label}</div>
                      <div className="mt-1 font-display text-2xl font-bold font-mono-num text-white">
                        {stat.value}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
