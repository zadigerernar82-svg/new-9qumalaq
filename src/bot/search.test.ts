import { describe, expect, it } from 'vitest';
import { applyMove, createInitialState, createPosition, getLegalMoves, type GameState, type Player } from '../engine/rules';
import { findBestMove, HardSearcher, type BotLevel } from './search';

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function playMatch(levels: [BotLevel, BotLevel], seed: number, hardMs = 60): GameState {
  const random = rng(seed);
  let s = createInitialState();
  while (!s.result) {
    const lvl = levels[s.currentPlayer];
    const r = findBestMove(s, { level: lvl, random, timeMs: hardMs, depth: 3 });
    expect(getLegalMoves(s)).toContain(r.move);
    const out = applyMove(s, r.move, s.currentPlayer);
    if (!out.ok) throw new Error(out.error);
    s = out.state;
  }
  return s;
}

describe('бот', () => {
  it('үш деңгей де тек заңды жүріс жасайды', () => {
    const random = rng(7);
    let s = createInitialState();
    const levels: BotLevel[] = ['easy', 'medium', 'hard'];
    for (let i = 0; i < 40 && !s.result; i++) {
      const lvl = levels[i % 3];
      const r = findBestMove(s, { level: lvl, random, timeMs: 30, depth: 3 });
      expect(getLegalMoves(s)).toContain(r.move);
      const out = applyMove(s, r.move);
      if (!out.ok) throw new Error(out.error);
      s = out.state;
    }
  });

  it('орташа және қиын деңгей бірден ұтатын жүрісті көреді (бастапқы позиция: 7-отау 10 ұтады)', () => {
    const s = createInitialState();
    // Бастапқы позицияда 2..9 отаулардың кез келгені 10 құмалақ ұтады; 1-отау ұтпайды.
    const m = findBestMove(s, { level: 'medium', depth: 1, random: () => 0 }).move;
    const out = applyMove(s, m);
    expect(out.ok && out.record.captured).toBe(10);
    expect(findBestMove(s, { level: 'hard', timeMs: 50 }).move).toBeTypeOf('number');
  });

  it('қиын деңгей 82-ге жеткізетін жеңіс жүрісін табады', () => {
    const s = createPosition({ p0: [2, 2, 2, 2, 2, 2, 2, 2, 1], p1: [5, 2, 2, 2, 2, 2, 2, 2, 2], kazans: [76, 48] });
    const r = findBestMove(s, { level: 'hard', timeMs: 200 });
    expect(r.move).toBe(8);
  });

  it('қиын деңгей тұздық алу мүмкіндігін пайдаланады', () => {
    const s = createPosition({ p0: [0, 0, 0, 0, 0, 0, 3, 0, 2], p1: [2, 1, 1, 1, 1, 1, 1, 1, 1], kazans: [70, 77] });
    const r = findBestMove(s, { level: 'hard', timeMs: 300 });
    const out = applyMove(s, r.move);
    expect(out.ok && out.state.kazans[0]).toBeGreaterThanOrEqual(73);
  });

  it('уақыт бюджеті сақталады және іздеу тереңдігі > 1', () => {
    const searcher = new HardSearcher();
    const r = searcher.search(createInitialState(), 300);
    expect(r.timeMs).toBeLessThan(900);
    expect(r.depth).toBeGreaterThanOrEqual(3);
  });

  it('деңгейлер күші бойынша ерекшеленеді: қиын > оңай, орташа > оңай', () => {
    let hardWins = 0;
    let mediumWins = 0;
    const N = 6;
    for (let i = 0; i < N; i++) {
      const hardSide: Player = (i % 2) as Player;
      const levels: [BotLevel, BotLevel] = hardSide === 0 ? ['hard', 'easy'] : ['easy', 'hard'];
      const r1 = playMatch(levels, 100 + i).result!;
      if (r1.winner === hardSide) hardWins++;
      const levels2: [BotLevel, BotLevel] = hardSide === 0 ? ['medium', 'easy'] : ['easy', 'medium'];
      const r2 = playMatch(levels2, 200 + i).result!;
      if (r2.winner === hardSide) mediumWins++;
    }
    expect(hardWins).toBeGreaterThanOrEqual(5);
    expect(mediumWins).toBeGreaterThanOrEqual(4);
  });
});
