import { describe, expect, it } from 'vitest';
import {
  applyMove,
  countStones,
  createInitialState,
  createPosition,
  evaluateResult,
  finishGame,
  getLegalMoves,
  replayGame,
  replayMove,
  validateState,
  type GameState,
  type Player,
} from './rules';

const z9 = () => new Array(9).fill(0);

function mustMove(s: GameState, pit: number, player?: Player) {
  const out = applyMove(s, pit, player);
  if (!out.ok) throw new Error('move failed: ' + out.error);
  return out;
}

/** Детерминистік кездейсоқ сандар (тесттер қайталанатын болуы үшін). */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

describe('бастапқы күй', () => {
  it('18 отау, әрқайсында 9, барлығы 162, қазандар бос', () => {
    const s = createInitialState();
    expect(s.pits).toHaveLength(18);
    expect(s.pits.every((n) => n === 9)).toBe(true);
    expect(countStones(s)).toBe(162);
    expect(s.kazans).toEqual([0, 0]);
    expect(s.tuzdyk).toEqual([-1, -1]);
    expect(validateState(s)).toEqual([]);
    expect(getLegalMoves(s)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });
});

describe('тарату', () => {
  it('оқу мысалы: 7-отаудан жүріс → 1 қалады, 8 таралады, қарсыластың 6-отауы 10 болып ұтылады', () => {
    const out = mustMove(createInitialState(), 6);
    const s = out.state;
    expect(s.pits[6]).toBe(1); // бастапқы отауда біреуі қалды
    expect(s.pits[7]).toBe(10);
    expect(s.pits[8]).toBe(10);
    for (let g = 9; g <= 13; g++) expect(s.pits[g]).toBe(10); // қарсыластың 1..5
    expect(s.pits[14]).toBe(0); // қарсыластың 6-отауы ұтылды
    expect(out.record.captured).toBe(10);
    expect(s.kazans).toEqual([10, 0]);
    expect(s.currentPlayer).toBe(1);
    expect(out.events.filter((e) => e.type === 'sow')).toHaveLength(9);
    expect(out.events.find((e) => e.type === 'capture')).toMatchObject({ pit: 14, count: 10 });
  });

  it('бір құмалақ келесі отауға көшеді', () => {
    const s = createPosition({ p0: [0, 0, 0, 1, 0, 0, 0, 0, 5], p1: [5, 5, 5, 5, 5, 5, 5, 5, 5], kazans: [70, 41] });
    const out = mustMove(s, 3);
    expect(out.state.pits[3]).toBe(0);
    expect(out.state.pits[4]).toBe(1);
    expect(out.record.lastIndex).toBe(4);
  });

  it('айналым: 20 құмалақ бүкіл тақтаны айналып, бастапқы отауға қайта түседі, қазандар аттап өтіледі', () => {
    const p0 = [1, 1, 1, 1, 1, 1, 1, 1, 20];
    const p1 = [1, 1, 1, 1, 1, 1, 1, 1, 1];
    const s = createPosition({ p0, p1, kazans: [60, 65] });
    const out = mustMove(s, 8);
    // 20 құмалақ: 8 (қалды), 9..17, 0..8, 9 → соңғысы қарсыластың 1-отауында
    expect(out.record.lastIndex).toBe(9);
    expect(out.state.pits[8]).toBe(2); // басында қалған + айналымда түскен
    for (let g = 0; g < 8; g++) expect(out.state.pits[g]).toBe(2);
    // қарсыластың 1-отауы 1+2=3 → тұздық алынады (1-отау, шектеулер жоқ)
    expect(out.record.tuzdykCreated).toBe(9);
    expect(out.state.pits[9]).toBe(0);
    for (let g = 10; g < 18; g++) expect(out.state.pits[g]).toBe(2);
    expect(countStones(out.state)).toBe(162);
  });

  it('қарсылас жағындағы жұп сан ұтып алынады', () => {
    const s = createPosition({ p0: [0, 0, 0, 0, 0, 0, 0, 0, 2], p1: [3, 0, 0, 0, 0, 0, 0, 0, 1], kazans: [80, 76] });
    // 9-отаудан 2: біреуі қалады, біреуі қарсыластың 1-отауына → 4 (жұп)
    const out = mustMove(s, 8);
    expect(out.record.captured).toBe(4);
    expect(out.state.kazans[0]).toBe(84);
  });

  it('өз жағындағы жұп сан ұтылмайды', () => {
    const s = createPosition({ p0: [0, 1, 1, 0, 0, 0, 0, 0, 0], p1: [9, 9, 9, 9, 9, 9, 9, 9, 9], kazans: [40, 39] });
    const out = mustMove(s, 1);
    expect(out.state.pits[2]).toBe(2);
    expect(out.record.captured).toBe(0);
    expect(out.state.kazans).toEqual([40, 39]);
  });

  it('қарсылас жағындағы тақ сан (3-тен басқа) ұтылмайды', () => {
    const s = createPosition({ p0: [0, 0, 0, 0, 0, 0, 0, 0, 2], p1: [4, 1, 0, 0, 0, 0, 0, 0, 0], kazans: [80, 75] });
    const out = mustMove(s, 8);
    expect(out.state.pits[9]).toBe(5);
    expect(out.record.captured).toBe(0);
    expect(out.record.tuzdykCreated).toBe(-1);
  });
});

describe('тұздық', () => {
  const base = () => ({ p0: [0, 0, 0, 0, 0, 0, 0, 0, 2], p1: [2, 1, 1, 1, 1, 1, 1, 1, 1], kazans: [70, 80] as [number, number] });

  it('соңғы құмалақ қарсылас отауын 3-ке жеткізсе тұздық алынады, 3 құмалақ қазанға түседі', () => {
    const s = createPosition(base());
    const out = mustMove(s, 8);
    expect(out.record.tuzdykCreated).toBe(9);
    expect(out.state.tuzdyk).toEqual([9, -1]);
    expect(out.state.pits[9]).toBe(0);
    expect(out.state.kazans[0]).toBe(73);
    expect(out.events.some((e) => e.type === 'tuzdyk')).toBe(true);
  });

  it('9-отаудан тұздық алуға болмайды', () => {
    // 1-ойыншы өз 9-отауынан... 0-ойыншының соңғы құмалағы қарсыластың 9-отауына (global 17) түседі
    const s = createPosition({ p0: [0, 0, 0, 0, 0, 0, 0, 0, 10], p1: [1, 1, 1, 1, 1, 1, 1, 1, 2], kazans: [70, 72] });
    const out = mustMove(s, 8); // 10: 8 қалады, 9..17 → соңғысы 17-ге, 2+1=3
    expect(out.record.lastIndex).toBe(17);
    expect(out.state.pits[17]).toBe(3);
    expect(out.record.tuzdykCreated).toBe(-1);
    expect(out.state.tuzdyk[0]).toBe(-1);
  });

  it('екінші тұздық алуға болмайды', () => {
    const s = createPosition({ ...base(), p1: [2, 0, 1, 1, 1, 1, 1, 1, 1], kazans: [71, 80], tuzdyk: [10, -1] });
    const out = mustMove(s, 8);
    expect(out.state.pits[9]).toBe(3);
    expect(out.record.tuzdykCreated).toBe(-1);
    expect(out.state.tuzdyk).toEqual([10, -1]);
  });

  it('қарсыластың тұздығымен нөмірлес отаудан алуға болмайды', () => {
    // 1-ойыншының тұздығы 0-ойыншының 1-отауында (global 0). 0-ойыншы қарсыластың 1-отауынан (global 9) ала алмайды.
    const s = createPosition({ p0: [0, 0, 0, 0, 0, 0, 0, 0, 2], p1: [2, 1, 1, 1, 1, 1, 1, 1, 1], kazans: [70, 80], tuzdyk: [-1, 0] });
    const out = mustMove(s, 8);
    expect(out.state.pits[9]).toBe(3);
    expect(out.record.tuzdykCreated).toBe(-1);
  });

  it('тұздыққа түскен құмалақ тұздық иесінің қазанына түседі және тұздық бос қалады', () => {
    // 0-ойыншының тұздығы global 10 (қарсыластың 2-отауы).
    const s = createPosition({ p0: [0, 0, 0, 0, 0, 0, 0, 0, 4], p1: [1, 0, 1, 1, 1, 1, 1, 1, 1], kazans: [72, 78], tuzdyk: [10, -1] });
    const out = mustMove(s, 8); // 8 қалады, 9, 10(тұздық), 11
    expect(out.state.pits[10]).toBe(0);
    expect(out.events.some((e) => e.type === 'toTuzdyk' && e.to === 10 && e.owner === 0)).toBe(true);
    // соңғысы 11-ге: 1+1 = 2 → жұп → ұтылды
    expect(out.record.captured).toBe(2);
    expect(out.state.kazans[0]).toBe(72 + 1 + 2);
  });

  it('қарсыластың тұздығына түскен құмалақ қарсыласқа кетеді', () => {
    // 1-ойыншының тұздығы global 2 (0-ойыншының 3-отауы). 0-ойыншы өз 1-отауынан таратады.
    const s = createPosition({ p0: [3, 0, 0, 0, 0, 0, 0, 0, 0], p1: [9, 9, 9, 9, 9, 9, 9, 9, 9], kazans: [40, 38], tuzdyk: [-1, 2] });
    const out = mustMove(s, 0); // 0 қалады, 1, 2(тұздық)
    expect(out.state.kazans[1]).toBe(39);
    expect(out.state.pits[2]).toBe(0);
  });

  it('тұздық отауынан жүріс жасауға болмайды (ол әрқашан бос)', () => {
    const s = createPosition({ p0: [3, 0, 0, 0, 0, 0, 0, 0, 0], p1: [9, 9, 9, 9, 9, 9, 9, 9, 9], kazans: [40, 38], tuzdyk: [-1, 2] });
    expect(getLegalMoves(s)).toEqual([0]);
    expect(applyMove(s, 2)).toEqual({ ok: false, error: 'tuzdyk_pit' });
  });
});

describe('ойынның аяқталуы', () => {
  it('атсырау: қарсыласта жүріс қалмаса, жүріс жасаушы өз жағындағы құмалақтарды алады', () => {
    const s = createPosition({ p0: [1, 0, 0, 0, 0, 0, 0, 0, 5], p1: z9(), kazans: [76, 80] });
    const out = mustMove(s, 0);
    expect(out.state.result).toEqual({ winner: 0, reason: 'atsyrau', kazans: [82, 80] });
    expect(out.state.pits.every((n) => n === 0)).toBe(true);
    expect(out.events.some((e) => e.type === 'atsyrau' && e.collected === 6)).toBe(true);
  });

  it('82 жинағанда ойын бірден аяқталады', () => {
    const s = createPosition({
      p0: [2, 2, 2, 2, 2, 2, 2, 2, 1],
      p1: [5, 2, 2, 2, 2, 2, 2, 2, 2],
      kazans: [76, 48],
    });
    const out = mustMove(s, 8);
    expect(out.record.captured).toBe(6);
    expect(out.state.result).toEqual({ winner: 0, reason: 'score', kazans: [82, 48] });
    expect(getLegalMoves(out.state)).toEqual([]);
  });

  it('81:81 — тең ойын', () => {
    const s = createPosition({ p0: [1, 0, 0, 0, 0, 0, 0, 0, 2], p1: z9(), kazans: [78, 81] });
    const out = mustMove(s, 0);
    expect(out.state.result).toEqual({ winner: null, reason: 'atsyrau', kazans: [81, 81] });
  });

  it('ойын біткеннен кейін жүріс жасауға болмайды', () => {
    const s = createPosition({ p0: [1, 0, 0, 0, 0, 0, 0, 0, 5], p1: z9(), kazans: [76, 80] });
    const done = mustMove(s, 0).state;
    expect(applyMove(done, 8)).toEqual({ ok: false, error: 'game_over' });
    expect(applyMove(done, 0, 1)).toEqual({ ok: false, error: 'game_over' });
  });

  it('тапсыру және уақыт бітуі', () => {
    const s = finishGame(createInitialState(), 0, 'timeout');
    expect(s.result).toMatchObject({ winner: 1, reason: 'timeout' });
    expect(applyMove(s, 0).ok).toBe(false);
  });

  it('evaluateResult күйді өзгертпейді', () => {
    const s = createPosition({ p0: [1, 0, 0, 0, 0, 0, 0, 0, 5], p1: z9(), kazans: [76, 80], currentPlayer: 1 });
    const r = evaluateResult(s);
    expect(r).toMatchObject({ reason: 'atsyrau', winner: 0 });
    expect(s.pits[8]).toBe(5);
  });
});

describe('тыйымдар', () => {
  it('бос отаудан жүріс жоқ', () => {
    const s = createPosition({ p0: [0, 0, 0, 0, 0, 0, 0, 0, 5], p1: [9, 9, 9, 9, 9, 9, 9, 9, 9], kazans: [40, 36] });
    expect(applyMove(s, 0)).toEqual({ ok: false, error: 'empty_pit' });
  });
  it('кезексіз жүріс жоқ', () => {
    expect(applyMove(createInitialState(), 0, 1)).toEqual({ ok: false, error: 'not_your_turn' });
  });
  it('жарамсыз отау нөмірі', () => {
    expect(applyMove(createInitialState(), 9)).toEqual({ ok: false, error: 'invalid_pit' });
    expect(applyMove(createInitialState(), -1)).toEqual({ ok: false, error: 'invalid_pit' });
    expect(applyMove(createInitialState(), 1.5)).toEqual({ ok: false, error: 'invalid_pit' });
  });
  it('бастапқы state өзгермейді (immutable)', () => {
    const s = createInitialState();
    const snapshot = JSON.stringify(s);
    mustMove(s, 6);
    expect(JSON.stringify(s)).toBe(snapshot);
  });
  it('validateState қате күйлерді табады', () => {
    const s = createInitialState();
    expect(validateState({ ...s, pits: s.pits.map((n, i) => (i === 0 ? 10 : n)) })).toContain('stone count 163 != 162');
    expect(validateState({ ...s, tuzdyk: [17, -1] }).length).toBeGreaterThan(0);
    expect(validateState({ ...s, tuzdyk: [3, -1] }).join()).toContain('own side');
  });
});

describe('инварианттар және replay', () => {
  it('көптеген кездейсоқ заңды партияларда 162 сақталады, күй жарамды, ойын аяқталады', () => {
    const rand = rng(12345);
    let finished = 0;
    for (let game = 0; game < 400; game++) {
      let s = createInitialState(game % 2 === 0 ? 0 : 1);
      let guard = 0;
      while (!s.result && guard++ < 1000) {
        const moves = getLegalMoves(s);
        expect(moves.length).toBeGreaterThan(0);
        const m = moves[Math.floor(rand() * moves.length)];
        const out = mustMove(s, m, s.currentPlayer);
        expect(countStones(out.state)).toBe(162);
        expect(validateState(out.state)).toEqual([]);
        expect(out.state.version).toBe(s.version + 1);
        s = out.state;
      }
      expect(s.result).not.toBeNull();
      const r = s.result!;
      if (r.winner === null) expect(r.kazans).toEqual([81, 81]);
      else if (r.reason === 'score') expect(r.kazans[r.winner]).toBeGreaterThanOrEqual(82);
      finished++;
      // replay нәтижесі бірдей
      const replayed = replayGame(s.history, game % 2 === 0 ? 0 : 1);
      expect(replayed.pits).toEqual(s.pits);
      expect(replayed.kazans).toEqual(s.kazans);
      expect(replayed.result).toEqual(s.result);
    }
    expect(finished).toBe(400);
  });

  it('replayMove тарих жазбасын дәл қайталайды', () => {
    let s = createInitialState();
    const a = mustMove(s, 6);
    s = a.state;
    const b = mustMove(s, 2);
    const r1 = replayMove(createInitialState(), a.record);
    expect(r1.ok && r1.record).toEqual(a.record);
    const r2 = r1.ok ? replayMove(r1.state, b.record) : null;
    expect(r2 && r2.ok && r2.state.pits).toEqual(b.state.pits);
  });

  it('replayGame қате жүрісте қате шығарады', () => {
    expect(() => replayGame([6, 6])).not.toThrow();
    expect(() => replayGame([9])).toThrow();
    expect(() => replayGame([6, 6, 6, 6, 6])).toThrow(); // 5-жүрісте 7-отау бос
  });
});
