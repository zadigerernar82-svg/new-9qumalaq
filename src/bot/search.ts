/**
 * Бот іздеуі. Ережелер src/engine/rules.ts ішіндегі playCore арқылы ғана
 * қолданылады — бот ешқашан жеке ереже іске асырмайды.
 */
import {
  PITS_PER_SIDE,
  WIN_SCORE,
  legalMovesRaw,
  opponent,
  playCore,
  type GameState,
  type Player,
} from '../engine/rules';

export type BotLevel = 'easy' | 'medium' | 'hard';

export interface SearchOptions {
  level: BotLevel;
  /** Қиын деңгейдің уақыт бюджеті, мс. */
  timeMs?: number;
  /** Медиум деңгейдің тереңдігі. */
  depth?: number;
  /** Кездейсоқтық көзі (тест үшін). */
  random?: () => number;
}

export interface SearchResult {
  move: number;
  score: number;
  depth: number;
  nodes: number;
  timeMs: number;
  /** Барлық отаулардың бағасы (кеңес үшін). */
  scores?: Record<number, number>;
}

interface Pos {
  pits: number[];
  kazans: number[];
  tuzdyk: number[];
  player: Player;
  /** -1 — жалғасуда, 0/1 — жеңімпаз, 2 — тең */
  outcome: number;
}

const WIN = 100000;

function fromState(s: GameState): Pos {
  return {
    pits: s.pits.slice(),
    kazans: s.kazans.slice(),
    tuzdyk: s.tuzdyk.slice(),
    player: s.currentPlayer,
    outcome: s.result ? (s.result.winner === null ? 2 : s.result.winner) : -1,
  };
}

function play(p: Pos, pit: number): Pos & { captured: number; tuz: boolean } {
  const pits = p.pits.slice();
  const kazans = p.kazans.slice();
  const tuzdyk = p.tuzdyk.slice();
  const r = playCore(pits, kazans, tuzdyk, p.player, pit);
  return {
    pits,
    kazans,
    tuzdyk,
    player: r.next,
    outcome: r.result ? (r.result.winner === null ? 2 : r.result.winner) : -1,
    captured: r.captured,
    tuz: r.tuzdykCreated >= 0,
  };
}

// ---------------------------------------------------------------- evaluation

/** Қарапайым бағалау: қазан айырмасы + тұздық. */
function evalSimple(p: Pos, me: Player): number {
  const opp = opponent(me);
  let s = (p.kazans[me] - p.kazans[opp]) * 10;
  if (p.tuzdyk[me] >= 0) s += 40;
  if (p.tuzdyk[opp] >= 0) s -= 40;
  return s;
}

/**
 * Позициялық бағалау (қиын деңгей):
 *  - қазан айырмасы (негізгі);
 *  - тұздық (әсіресе ойын басында және қарсыластың орталық отауларында құндырақ);
 *  - отаулардағы қор (атсырау кезінде өзіңе қалатын құмалақтар);
 *  - жүріс саны (атсырау қаупі);
 *  - қарсыластың келесі жүрісте ұтып алу мүмкіндігі.
 */
function evalPositional(p: Pos, me: Player): number {
  const opp = opponent(me);
  if (p.outcome !== -1) return p.outcome === 2 ? 0 : p.outcome === me ? WIN : -WIN;
  let s = (p.kazans[me] - p.kazans[opp]) * 12;
  const onBoard = 162 - p.kazans[0] - p.kazans[1];
  const tuzWeight = 20 + onBoard * 0.35;
  if (p.tuzdyk[me] >= 0) s += tuzWeight + (4 - Math.abs((p.tuzdyk[me] % 9) - 4)) * 2;
  if (p.tuzdyk[opp] >= 0) s -= tuzWeight + (4 - Math.abs((p.tuzdyk[opp] % 9) - 4)) * 2;

  let myStones = 0;
  let oppStones = 0;
  let myMoves = 0;
  let oppMoves = 0;
  for (let i = 0; i < PITS_PER_SIDE; i++) {
    const a = p.pits[me * 9 + i];
    const b = p.pits[opp * 9 + i];
    myStones += a;
    oppStones += b;
    if (a > 0) myMoves++;
    if (b > 0) oppMoves++;
  }
  s += (myStones - oppStones) * 1.5;
  s += (myMoves - oppMoves) * 3;
  if (myMoves <= 1) s -= 40;
  if (oppMoves <= 1) s += 40;

  // Кезекте тұрған ойыншының бірден ұтып алу мүмкіндігі
  const mover = p.player;
  let bestThreat = 0;
  for (let i = 0; i < PITS_PER_SIDE; i++) {
    const g = mover * 9 + i;
    const n = p.pits[g];
    if (n === 0) continue;
    const last = n === 1 ? (g + 1) % 18 : (g + n - 1) % 18;
    if ((last < 9 ? 0 : 1) === mover) continue;
    if (p.tuzdyk[0] === last || p.tuzdyk[1] === last) continue;
    // n < 18 болғанда соңғы отауға дәл бір құмалақ қосылады
    const after = p.pits[last] + (n >= 18 ? Math.floor((n - 1) / 18) + 1 : 1);
    if (after % 2 === 0 && after > bestThreat) bestThreat = after;
  }
  s += (mover === me ? 1 : -1) * bestThreat * 6;

  // 82-ге жақындау
  if (p.kazans[me] >= WIN_SCORE - 6) s += 25;
  if (p.kazans[opp] >= WIN_SCORE - 6) s -= 25;
  return s;
}

// ---------------------------------------------------------------- easy

function searchEasy(state: GameState, random: () => number): SearchResult {
  const t0 = Date.now();
  const p = fromState(state);
  const moves = legalMovesRaw(p.pits, p.tuzdyk, p.player);
  // 60% жағдайда ең көп ұтатын жүрісті таңдайды, қалғанында кездейсоқ.
  if (random() < 0.6) {
    let best = moves[0];
    let bestGain = -1;
    for (const m of moves) {
      const n = play(p, m);
      const gain = n.kazans[p.player] - p.kazans[p.player] + random() * 0.5;
      if (gain > bestGain) {
        bestGain = gain;
        best = m;
      }
    }
    return { move: best, score: bestGain, depth: 1, nodes: moves.length, timeMs: Date.now() - t0 };
  }
  const move = moves[Math.floor(random() * moves.length)];
  return { move, score: 0, depth: 0, nodes: 1, timeMs: Date.now() - t0 };
}

// ---------------------------------------------------------------- medium: plain minimax

function minimax(p: Pos, depth: number, me: Player, counter: { n: number }): number {
  counter.n++;
  if (p.outcome !== -1) return p.outcome === 2 ? 0 : p.outcome === me ? WIN + depth : -WIN - depth;
  if (depth === 0) return evalSimple(p, me);
  const moves = legalMovesRaw(p.pits, p.tuzdyk, p.player);
  const maximizing = p.player === me;
  let best = maximizing ? -Infinity : Infinity;
  for (const m of moves) {
    const v = minimax(play(p, m), depth - 1, me, counter);
    if (maximizing ? v > best : v < best) best = v;
  }
  return best;
}

function searchMedium(state: GameState, depth: number, random: () => number): SearchResult {
  const t0 = Date.now();
  const p = fromState(state);
  const me = p.player;
  const counter = { n: 0 };
  const moves = legalMovesRaw(p.pits, p.tuzdyk, me);
  let best = moves[0];
  let bestScore = -Infinity;
  const scores: Record<number, number> = {};
  for (const m of moves) {
    const v = minimax(play(p, m), depth - 1, me, counter) + random() * 0.01;
    scores[m] = v;
    if (v > bestScore) {
      bestScore = v;
      best = m;
    }
  }
  return { move: best, score: bestScore, depth, nodes: counter.n, timeMs: Date.now() - t0, scores };
}

// ---------------------------------------------------------------- hard: alpha-beta + ID + TT

const EXACT = 0;
const LOWER = 1;
const UPPER = 2;

interface TTEntry {
  depth: number;
  score: number;
  flag: number;
  best: number;
}

class Timeout extends Error {}

function hashPos(p: Pos): string {
  return p.pits.join(',') + '|' + p.kazans[0] + ',' + p.kazans[1] + '|' + p.tuzdyk[0] + ',' + p.tuzdyk[1] + '|' + p.player;
}

export class HardSearcher {
  private tt = new Map<string, TTEntry>();
  nodes = 0;
  private deadline = 0;

  search(state: GameState, timeMs: number, maxDepth = 30): SearchResult {
    const t0 = Date.now();
    this.deadline = t0 + timeMs;
    this.nodes = 0;
    if (this.tt.size > 400000) this.tt.clear();
    const root = fromState(state);
    const me = root.player;
    const moves = legalMovesRaw(root.pits, root.tuzdyk, me);
    // Тереңдік 1 әрқашан толық есептеледі — уақыт біткенде де жарамды жүріс бар.
    let bestMove = moves[0];
    let bestScore = -Infinity;
    let completedDepth = 0;
    let scores: Record<number, number> = {};
    if (moves.length === 1) {
      return { move: moves[0], score: 0, depth: 0, nodes: 0, timeMs: Date.now() - t0 };
    }
    let order = moves.slice();
    for (let depth = 1; depth <= maxDepth; depth++) {
      try {
        let alpha = -Infinity;
        const beta = Infinity;
        let iterBest = order[0];
        let iterScore = -Infinity;
        const iterScores: Record<number, number> = {};
        for (const m of order) {
          const child = play(root, m);
          const v = -this.negamax(child, depth - 1, -beta, -alpha, 1, depth > 1);
          iterScores[m] = v;
          if (v > iterScore) {
            iterScore = v;
            iterBest = m;
          }
          if (v > alpha) alpha = v;
        }
        bestMove = iterBest;
        bestScore = iterScore;
        scores = iterScores;
        completedDepth = depth;
        order = [iterBest, ...order.filter((x) => x !== iterBest)];
        if (Math.abs(iterScore) >= WIN - 100) break; // мат табылды
      } catch (e) {
        if (e instanceof Timeout) break;
        throw e;
      }
    }
    return { move: bestMove, score: bestScore, depth: completedDepth, nodes: this.nodes, timeMs: Date.now() - t0, scores };
  }

  private negamax(p: Pos, depth: number, alpha: number, beta: number, ply: number, canTimeout: boolean): number {
    this.nodes++;
    if (canTimeout && (this.nodes & 1023) === 0 && Date.now() > this.deadline) throw new Timeout();
    const side = p.player;
    if (p.outcome !== -1) {
      if (p.outcome === 2) return 0;
      return p.outcome === side ? WIN - ply : -WIN + ply;
    }
    if (depth <= 0) return evalPositional(p, side);

    const key = hashPos(p);
    const entry = this.tt.get(key);
    const alphaOrig = alpha;
    let ttBest = -1;
    if (entry) {
      ttBest = entry.best;
      if (entry.depth >= depth) {
        if (entry.flag === EXACT) return entry.score;
        if (entry.flag === LOWER && entry.score > alpha) alpha = entry.score;
        else if (entry.flag === UPPER && entry.score < beta) beta = entry.score;
        if (alpha >= beta) return entry.score;
      }
    }

    const moves = legalMovesRaw(p.pits, p.tuzdyk, side);
    // Жүрістерді реттеу: TT-дағы ең жақсы жүріс, сосын ұтып алу/тұздық.
    const children = moves.map((m) => {
      const c = play(p, m);
      const gain = c.kazans[side] - p.kazans[side] + (c.tuz ? 30 : 0);
      return { m, c, key: m === ttBest ? 1e6 : gain };
    });
    children.sort((a, b) => b.key - a.key);

    let best = -Infinity;
    let bestMove = children[0].m;
    for (const ch of children) {
      const v = -this.negamax(ch.c, depth - 1, -beta, -alpha, ply + 1, canTimeout);
      if (v > best) {
        best = v;
        bestMove = ch.m;
      }
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    const flag = best <= alphaOrig ? UPPER : best >= beta ? LOWER : EXACT;
    this.tt.set(key, { depth, score: best, flag, best: bestMove });
    return best;
  }
}

const sharedHard = new HardSearcher();

export function findBestMove(state: GameState, opts: SearchOptions): SearchResult {
  const random = opts.random ?? Math.random;
  if (state.result) throw new Error('game is over');
  switch (opts.level) {
    case 'easy':
      return searchEasy(state, random);
    case 'medium':
      return searchMedium(state, opts.depth ?? 4, random);
    case 'hard':
      return sharedHard.search(state, opts.timeMs ?? 1500);
  }
}

/** Кеңес: ағымдағы ойыншы үшін ұсынылатын жүріс және оның себебі. */
export function suggestMove(state: GameState, timeMs = 400): SearchResult {
  return new HardSearcher().search(state, timeMs, 8);
}
