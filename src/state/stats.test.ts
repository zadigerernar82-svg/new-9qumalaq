import { beforeEach, describe, expect, it } from 'vitest';
import type { GameResult } from '../engine/rules';
import { loadStats, recordGame, recordUnfinished, summarize, type SavedGame } from './stats';

// node ортасында localStorage жоқ — қарапайым жад нұсқасы
const mem = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k),
  clear: () => mem.clear(),
  key: () => null,
  length: 0,
};

const base = (id: string, mode: SavedGame['mode'], names: [string, string], me = 0 as 0 | 1) => ({
  id,
  date: Date.now(),
  mode,
  names,
  avatars: ['arman', 'dana'] as [string, string],
  me,
  firstPlayer: 0 as const,
  moves: [{ player: 0 as const, pit: 6 }],
  kazans: [10, 0] as [number, number],
});
const res = (winner: 0 | 1 | null, k: [number, number]): GameResult => ({ winner, reason: 'score', kazans: k });

describe('статистика', () => {
  beforeEach(() => mem.clear());

  it('бір құрылғыдағы ойын сақталады және жалпы санға кіреді', () => {
    recordGame({ ...base('a', 'local', ['Әлішер', 'Аружан']), result: res(1, [54, 82]) }, []);
    const s = summarize(loadStats());
    expect(s.total).toBe(1);
    expect(s.finished).toBe(1);
    expect(s.players.find((p) => p.name === 'Аружан')).toMatchObject({ games: 1, wins: 1, losses: 0 });
    expect(s.players.find((p) => p.name === 'Әлішер')).toMatchObject({ games: 1, wins: 0, losses: 1 });
  });

  it('аяқталмаған ойын тарихқа түседі, бірақ жеңіс/жеңіліске кірмейді', () => {
    recordUnfinished(base('b', 'local', ['Әлішер', 'Дана']));
    const s = summarize(loadStats());
    expect(s.total).toBe(1);
    expect(s.unfinished).toBe(1);
    expect(s.players).toHaveLength(0);
    expect(loadStats().games[0].result).toBeNull();
  });

  it('бір id-мен аяқталмаған жазба кейін нәтижемен жаңартылады (қайталанбайды)', () => {
    recordUnfinished(base('c', 'bot', ['Тест', 'Бот']));
    recordGame({ ...base('c', 'bot', ['Тест', 'Бот']), result: res(0, [82, 40]) }, []);
    const st = loadStats();
    expect(st.games).toHaveLength(1);
    const s = summarize(st);
    expect(s.wins).toBe(1);
  });

  it('есімдер үлкен-кіші әріпке қарамай біріктіріледі', () => {
    recordGame({ ...base('d', 'local', ['Әлішер', 'Аружан']), result: res(0, [82, 10]) }, []);
    recordGame({ ...base('e', 'local', ['әлішер ', 'Дана']), result: res(0, [82, 20]) }, []);
    const players = summarize(loadStats()).players;
    const p = players[0];
    expect(p.name.toLocaleLowerCase()).toBe('әлішер'); // ең соңғы жазылуы көрсетіледі, бос орынсыз
    expect(p.wins).toBe(2);
    expect(p.games).toBe(2);
    expect(players.filter((x) => x.name.toLocaleLowerCase() === 'әлішер')).toHaveLength(1);
  });

  it('ескі нұсқадағы жазбалар (result бар, kazans жоқ) оқылады', () => {
    mem.set('tq.stats', JSON.stringify({ games: [{ ...base('old', 'bot', ['Тест', 'Бот']), kazans: undefined, result: res(1, [30, 82]) }], achievements: [] }));
    const s = summarize(loadStats());
    expect(s.losses).toBe(1);
  });
});
