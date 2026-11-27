import { useEffect } from 'react';
import { useLocalGame, type LocalGameConfig } from '../game/useLocalGame';
import { loadStats, unlock, type AchievementId, type SavedGame } from '../state/stats';
import { writeJSON, readJSON } from '../state/storage';
import { GameView } from './GameView';

interface Props {
  config: LocalGameConfig;
  onExit: () => void;
  onAchievements: (ids: AchievementId[]) => void;
  onReplay: (g: SavedGame) => void;
}

export function GameScreen({ config, onExit, onAchievements, onReplay }: Props) {
  const c = useLocalGame(config, onAchievements);

  // Оқу курсының соңғы сабағы: жаттықтырушымен толық ойын аяқталды
  useEffect(() => {
    if (!config.coach || !c.state.result) return;
    const prog = readJSON<{ done: string[] }>('tq.tutorial', { done: [] });
    if (!prog.done.includes('botgame')) {
      prog.done.push('botgame');
      writeJSON('tq.tutorial', prog);
    }
    if (unlock('tutorial')) onAchievements(['tutorial']);
  }, [c.state.result]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <GameView
      c={c}
      onExit={onExit}
      coach={config.coach}
      onPlayAgain={c.restart}
      onReplay={() => {
        const last = loadStats().games[0];
        if (last) onReplay(last);
      }}
    />
  );
}
