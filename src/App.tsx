import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import type { LocalGameConfig } from './game/useLocalGame';
import { setSoundEnabled, unlockAudio } from './game/sound';
import { useSettings } from './state/settings';
import { ACHIEVEMENTS, type AchievementId, type SavedGame } from './state/stats';
import { GameScreen } from './ui/GameScreen';
import { MainMenu } from './ui/MainMenu';
import { PlayerSetup } from './ui/PlayerSetup';
import { RulesScreen } from './ui/RulesScreen';
import { SettingsScreen } from './ui/SettingsScreen';
import { StatsScreen } from './ui/StatsScreen';
import { ReplayScreen } from './ui/ReplayScreen';
import { TutorialScreen } from './ui/TutorialScreen';

const OnlineScreen = lazy(() => import('./ui/OnlineScreen'));

export type Screen =
  | { name: 'menu' }
  | { name: 'setup'; mode: 'local' | 'bot'; coach?: boolean }
  | { name: 'game'; config: LocalGameConfig; key: number }
  | { name: 'online'; code?: string }
  | { name: 'learn' }
  | { name: 'rules' }
  | { name: 'settings' }
  | { name: 'stats' }
  | { name: 'replay'; game: SavedGame };

export default function App() {
  const { settings, t } = useSettings();
  const initialRoom = new URLSearchParams(window.location.search).get('room');
  const [screen, setScreen] = useState<Screen>(initialRoom ? { name: 'online', code: initialRoom } : { name: 'menu' });
  const [toasts, setToasts] = useState<{ id: number; text: string }[]>([]);

  useEffect(() => setSoundEnabled(settings.sound), [settings.sound]);
  useEffect(() => {
    const h = () => unlockAudio();
    window.addEventListener('pointerdown', h, { once: true });
    window.addEventListener('keydown', h, { once: true });
    return () => {
      window.removeEventListener('pointerdown', h);
      window.removeEventListener('keydown', h);
    };
  }, []);

  const toast = useCallback((text: string) => {
    const id = Date.now() + Math.random();
    setToasts((ts) => [...ts, { id, text }]);
    window.setTimeout(() => setToasts((ts) => ts.filter((x) => x.id !== id)), 3500);
  }, []);

  const onAchievements = useCallback(
    (ids: AchievementId[]) => {
      for (const id of ids) toast(`${ACHIEVEMENTS[id].icon} ${ACHIEVEMENTS[id][settings.lang]}`);
    },
    [toast, settings.lang],
  );

  const toMenu = () => {
    if (window.location.search) window.history.replaceState(null, '', window.location.pathname);
    setScreen({ name: 'menu' });
  };

  let content: JSX.Element;
  switch (screen.name) {
    case 'menu':
      content = <MainMenu go={setScreen} />;
      break;
    case 'setup':
      content = (
        <PlayerSetup
          mode={screen.mode}
          coach={screen.coach}
          onBack={toMenu}
          onStart={(config) => setScreen({ name: 'game', config, key: Date.now() })}
        />
      );
      break;
    case 'game':
      content = (
        <GameScreen
          key={screen.key}
          config={screen.config}
          onExit={toMenu}
          onAchievements={onAchievements}
          onReplay={(g) => setScreen({ name: 'replay', game: g })}
        />
      );
      break;
    case 'online':
      content = (
        <Suspense fallback={<div className="screen center">{t('online.connecting')}</div>}>
          <OnlineScreen initialCode={screen.code} onExit={toMenu} />
        </Suspense>
      );
      break;
    case 'learn':
      content = (
        <TutorialScreen
          onExit={toMenu}
          onPlayBot={() => setScreen({ name: 'setup', mode: 'bot', coach: true })}
          onAchievements={onAchievements}
        />
      );
      break;
    case 'rules':
      content = <RulesScreen onBack={toMenu} />;
      break;
    case 'settings':
      content = <SettingsScreen onBack={toMenu} />;
      break;
    case 'stats':
      content = <StatsScreen onBack={toMenu} onReplay={(g) => setScreen({ name: 'replay', game: g })} />;
      break;
    case 'replay':
      content = <ReplayScreen game={screen.game} onBack={() => setScreen({ name: 'stats' })} />;
      break;
  }

  return (
    <div className="app">
      {content}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((x) => (
          <div key={x.id} className="toast">
            {x.text}
          </div>
        ))}
      </div>
    </div>
  );
}
