import type { GameResult, MoveRecord, Player } from '../engine/rules';
import { readJSON, writeJSON } from './storage';

export type GameMode = 'local' | 'bot' | 'online';

export interface SavedGame {
  id: string;
  date: number;
  mode: GameMode;
  names: [string, string];
  avatars: [string, string];
  botLevel?: string;
  /** Адам ойыншының орны (бот/онлайн режимде статистика үшін). */
  me?: Player;
  firstPlayer: Player;
  moves: { player: Player; pit: number }[];
  result: GameResult;
}

export interface Stats {
  games: SavedGame[];
  achievements: string[];
}

export const ACHIEVEMENTS = {
  first_game: { kk: 'Алғашқы ойын', ru: 'Первая игра', en: 'First game', icon: '🎲' },
  first_win: { kk: 'Алғашқы жеңіс', ru: 'Первая победа', en: 'First win', icon: '🏆' },
  beat_medium: { kk: 'Орташа ботты жеңу', ru: 'Победа над средним ботом', en: 'Beat medium bot', icon: '🥈' },
  beat_hard: { kk: 'Қиын ботты жеңу', ru: 'Победа над сложным ботом', en: 'Beat hard bot', icon: '🥇' },
  tuzdyk: { kk: 'Алғашқы тұздық', ru: 'Первый туздык', en: 'First tuzdyk', icon: '✨' },
  big_capture: { kk: 'Бір жүрісте 20+ ұту', ru: '20+ камней за ход', en: '20+ in one move', icon: '💥' },
  ten_games: { kk: '10 ойын', ru: '10 игр', en: '10 games', icon: '🔟' },
  tutorial: { kk: 'Жас тоғызқұмалақшы', ru: 'Юный тогызкумалакист', en: 'Young player', icon: '🎓' },
} as const;

export type AchievementId = keyof typeof ACHIEVEMENTS;

const KEY = 'tq.stats';

export function loadStats(): Stats {
  return readJSON<Stats>(KEY, { games: [], achievements: [] });
}

export function unlock(id: AchievementId): boolean {
  const s = loadStats();
  if (s.achievements.includes(id)) return false;
  s.achievements.push(id);
  writeJSON(KEY, s);
  return true;
}

export function recordGame(game: SavedGame, history: MoveRecord[]): AchievementId[] {
  const s = loadStats();
  s.games = [game, ...s.games].slice(0, 100);
  const unlocked: AchievementId[] = [];
  const add = (id: AchievementId) => {
    if (!s.achievements.includes(id)) {
      s.achievements.push(id);
      unlocked.push(id);
    }
  };
  add('first_game');
  if (s.games.length >= 10) add('ten_games');
  const me = game.me ?? 0;
  const human = (p: Player) => game.mode === 'local' || p === me;
  if (game.result.winner !== null && human(game.result.winner)) {
    add('first_win');
    if (game.mode === 'bot' && game.botLevel === 'medium') add('beat_medium');
    if (game.mode === 'bot' && game.botLevel === 'hard') add('beat_hard');
  }
  if (history.some((h) => human(h.player) && h.tuzdykCreated >= 0)) add('tuzdyk');
  if (history.some((h) => human(h.player) && h.captured >= 20)) add('big_capture');
  writeJSON(KEY, s);
  return unlocked;
}

export function summarize(stats: Stats) {
  let wins = 0;
  let losses = 0;
  let draws = 0;
  for (const g of stats.games) {
    if (g.mode === 'local') continue; // бір құрылғыда екі адам — жеке нәтиже емес
    if (g.result.winner === null) draws++;
    else if (g.result.winner === (g.me ?? 0)) wins++;
    else losses++;
  }
  return { wins, losses, draws, total: stats.games.length };
}
