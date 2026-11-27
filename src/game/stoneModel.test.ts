import { describe, expect, it } from 'vitest';
import { applyMove, createInitialState, getLegalMoves } from '../engine/rules';
import { StoneModel } from './stoneModel';

describe('StoneModel анимация моделі', () => {
  it('engine оқиғаларын қолданғанда соңғы сандар engine күйімен бірдей', () => {
    let s = createInitialState();
    const m = StoneModel.fromCounts(s.pits, s.kazans);
    let seed = 99;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    while (!s.result) {
      const moves = getLegalMoves(s);
      const out = applyMove(s, moves[Math.floor(rand() * moves.length)]);
      if (!out.ok) throw new Error(out.error);
      for (const e of out.events) m.apply(e);
      expect(m.pits()).toEqual(out.state.pits);
      expect(m.kazans()).toEqual(out.state.kazans);
      s = out.state;
    }
  });

  it('syncTo кез келген күйге келтіреді', () => {
    const m = StoneModel.fromCounts(new Array(18).fill(9), [0, 0]);
    const pits = new Array(18).fill(0);
    pits[3] = 12;
    m.syncTo(pits, [100, 50]);
    expect(m.pits()).toEqual(pits);
    expect(m.kazans()).toEqual([100, 50]);
  });
});
