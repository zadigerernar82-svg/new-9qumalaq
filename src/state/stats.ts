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
  /** Адам ойыншының орны (бот/онлайн режимде «менің» нәтижем үшін). */
  me?: Player;
  firstPlayer: Player;
  moves: { player: Player; pit: number }[];
  /** null — ойын аяқталмай тасталды (шығу, бетті жабу, қайта бастау). */
  result: GameResult | null;
  /** Аяқталмаған ойынның сол сәттегі есебі. */
  kazans?: [number, number];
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
const MAX_GAMES = 200;

/**
 * Браузерден деректерді тазаламауды сұрау (Safari/Chrome сақтау орны толғанда
 * немесе ұзақ кірмегенде localStorage-ты өшіріп жіберуі мүмкін).
 */
let persistAsked = false;
function askPersistentStorage() {
  if (persistAsked) return;
  persistAsked = true;
  try {
    void navigator.storage?.persist?.();
  } catch {
    /* ignore */
  }
}

export function loadStats(): Stats {
  const s = readJSON<Stats>(KEY, { games: [], achievements: [] });
  return { games: Array.isArray(s.games) ? s.games : [], achievements: Array.isArray(s.achievements) ? s.achievements : [] };
}

function save(s: Stats) {
  s.games = s.games.slice(0, MAX_GAMES);
  writeJSON(KEY, s);
  askPersistentStorage();
}

export function unlock(id: AchievementId): boolean {
  const s = loadStats();
  if (s.achievements.includes(id)) return false;
  s.achievements.push(id);
  save(s);
  return true;
}

/** Бір ойынды сақтау. Сол id бұрын сақталған болса (мысалы, аяқталмаған күйінде) — жаңартылады. */
function upsert(s: Stats, game: SavedGame) {
  s.games = [game, ...s.games.filter((g) => g.id !== game.id)];
}

export function recordGame(game: SavedGame & { result: GameResult }, history: MoveRecord[]): AchievementId[] {
  const s = loadStats();
  upsert(s, game);
  const unlocked: AchievementId[] = [];
  const add = (id: AchievementId) => {
    if (!s.achievements.includes(id)) {
      s.achievements.push(id);
      unlocked.push(id);
    }
  };
  add('first_game');
  if (s.games.filter((g) => g.result).length >= 10) add('ten_games');
  const me = game.me ?? 0;
  const human = (p: Player) => game.mode === 'local' || p === me;
  if (game.result.winner !== null && human(game.result.winner)) {
    add('first_win');
    if (game.mode === 'bot' && game.botLevel === 'medium') add('beat_medium');
    if (game.mode === 'bot' && game.botLevel === 'hard') add('beat_hard');
  }
  if (history.some((h) => human(h.player) && h.tuzdykCreated >= 0)) add('tuzdyk');
  if (history.some((h) => human(h.player) && h.captured >= 20)) add('big_capture');
  save(s);
  return unlocked;
}

/** Аяқталмаған ойынды тарихқа жазу (кем дегенде бір жүріс жасалған болса). */
export function recordUnfinished(game: Omit<SavedGame, 'result'> & { kazans: [number, number] }) {
  if (!game.moves.length) return;
  const s = loadStats();
  upsert(s, { ...game, result: null });
  save(s);
}

export interface PlayerStat {
  name: string;
  avatar: string;
  games: number;
  wins: number;
  losses: number;
  draws: number;
}

export function summarize(stats: Stats) {
  const finished = stats.games.filter((g): g is SavedGame & { result: GameResult } => !!g.result);
  // «Менің» нәтижем: бот пен онлайн ойындарда адамның орны белгілі
  let wins = 0;
  let losses = 0;
  let draws = 0;
  for (const g of finished) {
    if (g.mode === 'local') continue;
    if (g.result.winner === null) draws++;
    else if (g.result.winner === (g.me ?? 0)) wins++;
    else losses++;
  }
  // Ойыншылар рейтингі: барлық режим, есім бойынша (бір құрылғыдағы ойындар да)
  const map = new Map<string, PlayerStat>();
  for (const g of finished) {
    for (const seat of [0, 1] as Player[]) {
      const name = g.names[seat].trim();
      const key = name.toLocaleLowerCase();
      const p = map.get(key) ?? { name, avatar: g.avatars[seat], games: 0, wins: 0, losses: 0, draws: 0 };
      p.games++;
      if (g.result.winner === null) p.draws++;
      else if (g.result.winner === seat) p.wins++;
      else p.losses++;
      map.set(key, p);
    }
  }
  const players = [...map.values()].sort((a, b) => b.wins - a.wins || a.losses - b.losses || b.games - a.games);
  return {
    total: stats.games.length,
    finished: finished.length,
    unfinished: stats.games.length - finished.length,
    wins,
    losses,
    draws,
    players,
  };
}
