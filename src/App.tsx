import { Component, ErrorInfo, ReactNode, useEffect, useState } from 'react';
import { MainMenu } from './components/MainMenu';
import { GameViewport } from './components/GameViewport';
import { SettingsModal } from './components/SettingsModal';
import { CAMPAIGN_MISSIONS } from './game/missions';
import { audioEngine } from './game/audioEngine';
import { loadProfile, loadSettings, saveProfile, saveSettings } from './game/storage';
import { GameSettings, HudState, MatchConfig, PlayerProfile } from './game/types';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Operation Shadow Strike runtime error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-screen w-screen items-center justify-center bg-[#090b0f] p-6 text-slate-100">
          <div className="w-full max-w-md rounded-xl border border-red-500/30 bg-[#10141d] p-6">
            <h1 className="font-display text-xl font-bold text-white">
              Viewport Recovery Needed
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              {this.state.message}
            </p>
            <button
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="mt-5 min-h-[44px] rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 cursor-pointer"
            >
              Recover Session
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [activeMatch, setActiveMatch] = useState<MatchConfig | null>(null);
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => {
    audioEngine.applySettings(settings);
  }, [settings]);

  const handleUpdateSettings = (next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
  };

  const handleUpdateProfile = (next: PlayerProfile) => {
    setProfile(next);
    saveProfile(next);
  };

  const handleDeploy = (config: MatchConfig) => {
    audioEngine.startAmbientMusic();
    setActiveMatch(config);
  };

  const handleExitToMenu = () => {
    audioEngine.stopAmbientMusic();
    setActiveMatch(null);
  };

  const handleMatchFinished = (hud: HudState, config: MatchConfig) => {
    setProfile((prev) => {
      const completed = new Set(prev.completedMissions);
      if (hud.matchResult === 'victory' && config.mission) {
        completed.add(config.mission.id);
      }

      const next: PlayerProfile = {
        ...prev,
        xp: prev.xp + (hud.matchSummary?.xpEarned ?? 0),
        credits: prev.credits + (hud.matchSummary?.creditsEarned ?? 0),
        completedMissions: Array.from(completed),
        totalKills: prev.totalKills + hud.kills,
        totalHeadshots: prev.totalHeadshots + hud.headshots,
        survivalBestWave:
          config.mode === 'survival'
            ? Math.max(prev.survivalBestWave, hud.wave)
            : prev.survivalBestWave,
        sniperBestScore:
          config.mode === 'sniper_challenge'
            ? Math.max(prev.sniperBestScore, hud.score)
            : prev.sniperBestScore,
        tdmWins:
          config.mode === 'tdm' && hud.matchResult === 'victory'
            ? prev.tdmWins + 1
            : prev.tdmWins,
        brawlWins:
          config.mode === 'brawl' && hud.matchResult === 'victory'
            ? prev.brawlWins + 1
            : prev.brawlWins,
        ctfWins:
          config.mode === 'ctf' && hud.matchResult === 'victory'
            ? prev.ctfWins + 1
            : prev.ctfWins,
        conquestWins:
          config.mode === 'conquest' && hud.matchResult === 'victory'
            ? prev.conquestWins + 1
            : prev.conquestWins,
        raceWins:
          config.mode === 'racing' && hud.matchResult === 'victory'
            ? prev.raceWins + 1
            : prev.raceWins,
      };
      saveProfile(next);
      return next;
    });
  };

  const handleNextMission = () => {
    if (!activeMatch?.mission) return;
    const nextMission = CAMPAIGN_MISSIONS.find(
      (m) => m.id === activeMatch.mission!.id + 1
    );
    if (!nextMission) {
      handleExitToMenu();
      return;
    }
    setActiveMatch({
      ...activeMatch,
      biome: nextMission.biome,
      timeOfDay: nextMission.timeOfDay,
      weather: nextMission.weather,
      mission: nextMission,
    });
  };

  return (
    <AppErrorBoundary>
      {activeMatch ? (
        <GameViewport
          config={activeMatch}
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onMatchFinished={handleMatchFinished}
          onExitToMenu={handleExitToMenu}
          onNextMission={
            activeMatch.mission && activeMatch.mission.id < 10
              ? handleNextMission
              : undefined
          }
        />
      ) : (
        <MainMenu
          profile={profile}
          controlPreference={settings.controlMode}
          onUpdateProfile={handleUpdateProfile}
          onOpenSettings={() => setShowSettings(true)}
          onDeploy={handleDeploy}
        />
      )}

      {showSettings && !activeMatch && (
        <SettingsModal
          settings={settings}
          onChange={handleUpdateSettings}
          onClose={() => setShowSettings(false)}
        />
      )}
    </AppErrorBoundary>
  );
}
