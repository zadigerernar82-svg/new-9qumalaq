/**
 * TOĞYZQUMALAQ — ойын ережелерінің бірыңғай қозғалтқышы (engine).
 *
 * МАҢЫЗДЫ: бұл файлда ешқандай import жоқ. Ол браузерде (Vite), Web Worker-де
 * (бот) және Supabase Edge Function-да (Deno) бірдей қолданылады.
 * `npm run sync:engine` оны supabase/functions/_shared/rules.ts-ке көшіреді,
 * ал src/engine/sync.test.ts екі файлдың бірдей екенін тексереді.
 *
 * Тақта индекстері (global index):
 *   0..8   — 0-ойыншының 1..9 отаулары (өз сол жағынан оң жағына)
 *   9..17  — 1-ойыншының 1..9 отаулары
 * Тарату ретi: i → (i+1) mod 18. Бұл жоғарыдан қарағанда сағат тіліне қарсы
 * айналым (0-ойыншы қатары солдан оңға, 1-ойыншы қатары оңнан солға орналасады).
 * Қазандар тарату айналымына кірмейді.
 */

export const PITS_PER_SIDE = 9;
export const PIT_COUNT = 18;
export const STONES_PER_PIT = 9;
export const TOTAL_STONES = 162;
export const WIN_SCORE = 82;
export const DRAW_SCORE = 81;
export const NO_TUZDYK = -1;

export type Player = 0 | 1;

export type EndReason = 'score' | 'atsyrau' | 'resign' | 'timeout';

export interface GameResult {
  /** Жеңімпаз; null — тең ойын (81:81). */
  winner: Player | null;
  reason: EndReason;
  kazans: [number, number];
}

export interface MoveRecord {
  player: Player;
  /** Жергілікті отау нөмірі 0..8 (адамға 1..9 деп көрсетіледі). */
  pit: number;
  /** Соңғы құмалақ түскен global индекс. */
  lastIndex: number;
  /** Жұп сан арқылы ұтып алынған құмалақ саны. */
  captured: number;
  /** Осы жүрісте тұздық алынса — global индекс, әйтпесе -1. */
  tuzdykCreated: number;
  kazansAfter: [number, number];
}

export interface GameState {
  pits: number[];
  kazans: [number, number];
  /** tuzdyk[p] — p ойыншысына тиесілі тұздықтың global индексі (қарсылас жағында), -1 — жоқ. */
  tuzdyk: [number, number];
  currentPlayer: Player;
  history: MoveRecord[];
  result: GameResult | null;
  /** Әр сәтті жүрістен кейін +1. Онлайн режимде expected version ретінде қолданылады. */
  version: number;
}

export type GameEvent =
  | { type: 'pickup'; player: Player; from: number; count: number }
  | { type: 'sow'; to: number; seq: number }
  | { type: 'toTuzdyk'; to: number; owner: Player; seq: number }
  | { type: 'capture'; player: Player; pit: number; count: number }
  | { type: 'tuzdyk'; player: Player; pit: number; count: number }
  | { type: 'atsyrau'; player: Player; collected: number; from: number[] }
  | { type: 'gameOver'; result: GameResult };

export type MoveError =
  | 'game_over'
  | 'not_your_turn'
  | 'invalid_pit'
  | 'empty_pit'
  | 'tuzdyk_pit';

export type MoveOutcome =
  | { ok: true; state: GameState; events: GameEvent[]; record: MoveRecord }
  | { ok: false; error: MoveError };

// ---------------------------------------------------------------- helpers

export const opponent = (p: Player): Player => (p === 0 ? 1 : 0);
export const sideOf = (index: number): Player => (index < PITS_PER_SIDE ? 0 : 1);
export const globalIndex = (player: Player, localPit: number): number => player * PITS_PER_SIDE + localPit;
export const localIndex = (index: number): number => index % PITS_PER_SIDE;

/** Отау атаулары (1..9). Дереккөз: README «Ережелер дереккөздері» бөлімін қараңыз. */
export const PIT_NAMES_KK = [
  'Арт',
  'Тектұрмас',
  'Атөтпес',
  'Атсыратар',
  'Бел',
  'Белбасар',
  'Қандықақпан',
  'Көкмойын',
  'Маңдай',
] as const;

export function createInitialState(firstPlayer: Player = 0): GameState {
  return {
    pits: new Array(PIT_COUNT).fill(STONES_PER_PIT),
    kazans: [0, 0],
    tuzdyk: [NO_TUZDYK, NO_TUZDYK],
    currentPlayer: firstPlayer,
    history: [],
    result: null,
    version: 0,
  };
}

/** Позицияны қолмен құру (оқу сабақтары мен тесттер үшін). */
export function createPosition(opts: {
  p0: number[];
  p1: number[];
  kazans: [number, number];
  tuzdyk?: [number, number];
  currentPlayer?: Player;
}): GameState {
  const state: GameState = {
    pits: [...opts.p0, ...opts.p1],
    kazans: [opts.kazans[0], opts.kazans[1]],
    tuzdyk: opts.tuzdyk ? [opts.tuzdyk[0], opts.tuzdyk[1]] : [NO_TUZDYK, NO_TUZDYK],
    currentPlayer: opts.currentPlayer ?? 0,
    history: [],
    result: null,
    version: 0,
  };
  const problems = validateState(state);
  if (problems.length) throw new Error('Invalid position: ' + problems.join('; '));
  return state;
}

export function isTuzdyk(tuzdyk: readonly number[], index: number): boolean {
  return tuzdyk[0] === index || tuzdyk[1] === index;
}

/** Жүріс жасауға болатын жергілікті отау нөмірлері (0..8). */
export function getLegalMoves(state: GameState, player: Player = state.currentPlayer): number[] {
  if (state.result) return [];
  return legalMovesRaw(state.pits, state.tuzdyk, player);
}

export function legalMovesRaw(pits: readonly number[], tuzdyk: readonly number[], player: Player): number[] {
  const moves: number[] = [];
  const base = player * PITS_PER_SIDE;
  for (let i = 0; i < PITS_PER_SIDE; i++) {
    const g = base + i;
    if (pits[g] > 0 && tuzdyk[0] !== g && tuzdyk[1] !== g) moves.push(i);
  }
  return moves;
}

/** Тұздық алуға бола ма? (соңғы құмалақ түскеннен кейінгі тексеру) */
export function canCreateTuzdyk(tuzdyk: readonly number[], player: Player, index: number): boolean {
  if (sideOf(index) === player) return false; // тек қарсылас жағында
  if (tuzdyk[player] !== NO_TUZDYK) return false; // бір ойында бір ғана тұздық
  if (localIndex(index) === PITS_PER_SIDE - 1) return false; // 9-отаудан алуға болмайды
  const opp = tuzdyk[opponent(player)];
  if (opp !== NO_TUZDYK && localIndex(opp) === localIndex(index)) return false; // нөмірлес (симметриялы) тұздыққа тыйым
  return true;
}

// ---------------------------------------------------------------- core

export interface CoreResult {
  lastIndex: number;
  captured: number;
  tuzdykCreated: number;
  /** null — ойын жалғасады */
  result: GameResult | null;
  next: Player;
}

/**
 * Ереженің жалғыз іске асырылуы. Массивтерді ОРНЫНДА өзгертеді.
 * applyMove (immutable API) мен бот (жылдам іздеу) екеуі де осыны шақырады.
 * Шақырушы жүрістің заңдылығын алдын ала тексеруі керек.
 */
export function playCore(
  pits: number[],
  kazans: number[],
  tuzdyk: number[],
  player: Player,
  localPit: number,
  emit?: (e: GameEvent) => void,
): CoreResult {
  const from = player * PITS_PER_SIDE + localPit;
  const count = pits[from];
  pits[from] = 0;
  emit?.({ type: 'pickup', player, from, count });

  // 1 құмалақ — келесі отауға; бірнеше — біріншісі бастапқы отауда қалады.
  let pos = count === 1 ? (from + 1) % PIT_COUNT : from;
  for (let i = 0; i < count; i++) {
    if (i > 0) pos = (pos + 1) % PIT_COUNT;
    if (tuzdyk[0] === pos || tuzdyk[1] === pos) {
      const owner: Player = tuzdyk[0] === pos ? 0 : 1;
      kazans[owner] += 1;
      emit?.({ type: 'toTuzdyk', to: pos, owner, seq: i });
    } else {
      pits[pos] += 1;
      emit?.({ type: 'sow', to: pos, seq: i });
    }
  }

  const lastIndex = pos;
  let captured = 0;
  let tuzdykCreated = NO_TUZDYK;
  const onOpponentSide = sideOf(lastIndex) !== player;
  if (onOpponentSide && tuzdyk[0] !== lastIndex && tuzdyk[1] !== lastIndex) {
    const n = pits[lastIndex];
    if (n % 2 === 0) {
      captured = n;
      kazans[player] += n;
      pits[lastIndex] = 0;
      emit?.({ type: 'capture', player, pit: lastIndex, count: n });
    } else if (n === 3 && canCreateTuzdyk(tuzdyk, player, lastIndex)) {
      // Тұздық міндетті түрде алынады (README: дереккөздер).
      tuzdyk[player] = lastIndex;
      kazans[player] += 3;
      pits[lastIndex] = 0;
      tuzdykCreated = lastIndex;
      emit?.({ type: 'tuzdyk', player, pit: lastIndex, count: 3 });
    }
  }

  const result = evaluateRaw(pits, kazans, tuzdyk, opponent(player), emit);
  return { lastIndex, captured, tuzdykCreated, result, next: opponent(player) };
}

/**
 * Ойынның аяқталуын тексеру. `toMove` — кезегі келген ойыншы.
 * 1) Біреуі 82+ жинаса — ерте жеңіс.
 * 2) Кезегі келген ойыншыда заңды жүріс жоқ болса — атсырау: қарсыласы
 *    өз жағындағы қалған құмалақтарды өз қазанына алады, есеп салыстырылады.
 * Атсырау жағдайында pits/kazans орнында өзгереді.
 */
export function evaluateRaw(
  pits: number[],
  kazans: number[],
  tuzdyk: readonly number[],
  toMove: Player,
  emit?: (e: GameEvent) => void,
): GameResult | null {
  let result: GameResult | null = null;
  if (kazans[0] >= WIN_SCORE || kazans[1] >= WIN_SCORE) {
    result = { winner: kazans[0] >= WIN_SCORE ? 0 : 1, reason: 'score', kazans: [kazans[0], kazans[1]] };
  } else if (legalMovesRaw(pits, tuzdyk, toMove).length === 0) {
    const collector = opponent(toMove);
    const base = collector * PITS_PER_SIDE;
    let collected = 0;
    const from: number[] = [];
    for (let i = 0; i < PITS_PER_SIDE; i++) {
      const g = base + i;
      if (pits[g] > 0) {
        collected += pits[g];
        from.push(g);
        pits[g] = 0;
      }
    }
    // Стuck ойыншының жағында құмалақ қалмайды (әйтпесе жүрісі болар еді).
    kazans[collector] += collected;
    emit?.({ type: 'atsyrau', player: collector, collected, from });
    const winner: Player | null =
      kazans[0] > DRAW_SCORE ? 0 : kazans[1] > DRAW_SCORE ? 1 : null;
    result = { winner, reason: 'atsyrau', kazans: [kazans[0], kazans[1]] };
  }
  if (result) emit?.({ type: 'gameOver', result });
  return result;
}

// ---------------------------------------------------------------- public immutable API

export function checkMove(state: GameState, localPit: number, player?: Player): MoveError | null {
  if (state.result) return 'game_over';
  if (player !== undefined && player !== state.currentPlayer) return 'not_your_turn';
  if (!Number.isInteger(localPit) || localPit < 0 || localPit >= PITS_PER_SIDE) return 'invalid_pit';
  const g = globalIndex(state.currentPlayer, localPit);
  if (isTuzdyk(state.tuzdyk, g)) return 'tuzdyk_pit';
  if (state.pits[g] <= 0) return 'empty_pit';
  return null;
}

/**
 * Жүріс жасау. Бастапқы state өзгермейді. Нәтижесінде жаңа state,
 * анимацияға арналған оқиғалар (events) және тарих жазбасы қайтарылады.
 * `player` берілсе, кезек тексеріледі (кезексіз жүріске тыйым).
 */
export function applyMove(state: GameState, localPit: number, player?: Player): MoveOutcome {
  const err = checkMove(state, localPit, player);
  if (err) return { ok: false, error: err };
  const pits = state.pits.slice();
  const kazans = state.kazans.slice();
  const tuzdyk = state.tuzdyk.slice();
  const events: GameEvent[] = [];
  const mover = state.currentPlayer;
  const core = playCore(pits, kazans, tuzdyk, mover, localPit, (e) => events.push(e));
  const record: MoveRecord = {
    player: mover,
    pit: localPit,
    lastIndex: core.lastIndex,
    captured: core.captured,
    tuzdykCreated: core.tuzdykCreated,
    kazansAfter: [kazans[0], kazans[1]],
  };
  const next: GameState = {
    pits,
    kazans: [kazans[0], kazans[1]],
    tuzdyk: [tuzdyk[0], tuzdyk[1]],
    currentPlayer: core.result ? mover : core.next,
    history: [...state.history, record],
    result: core.result,
    version: state.version + 1,
  };
  return { ok: true, state: next, events, record };
}

/** Берілген күйдің нәтижесін есептеу (күйді өзгертпейді). */
export function evaluateResult(state: GameState): GameResult | null {
  if (state.result) return state.result;
  return evaluateRaw(state.pits.slice(), state.kazans.slice(), state.tuzdyk, state.currentPlayer);
}

/** Тапсыру немесе уақыт бітуі арқылы ойынды аяқтау. */
export function finishGame(state: GameState, loser: Player, reason: 'resign' | 'timeout'): GameState {
  if (state.result) return state;
  return {
    ...state,
    result: { winner: opponent(loser), reason, kazans: [state.kazans[0], state.kazans[1]] },
    version: state.version + 1,
  };
}

/** Күйдің ішкі сәйкестігін тексеру. Бос массив — бәрі дұрыс. */
export function validateState(state: GameState): string[] {
  const p: string[] = [];
  if (!Array.isArray(state.pits) || state.pits.length !== PIT_COUNT) p.push('pits length must be 18');
  else if (state.pits.some((n) => !Number.isInteger(n) || n < 0)) p.push('pits must be non-negative integers');
  if (!Array.isArray(state.kazans) || state.kazans.length !== 2 || state.kazans.some((n) => !Number.isInteger(n) || n < 0))
    p.push('kazans invalid');
  if (state.currentPlayer !== 0 && state.currentPlayer !== 1) p.push('currentPlayer invalid');
  if (p.length) return p;
  const total = state.pits.reduce((a, b) => a + b, 0) + state.kazans[0] + state.kazans[1];
  if (total !== TOTAL_STONES) p.push(`stone count ${total} != ${TOTAL_STONES}`);
  for (const pl of [0, 1] as Player[]) {
    const t = state.tuzdyk[pl];
    if (t === NO_TUZDYK) continue;
    if (!Number.isInteger(t) || t < 0 || t >= PIT_COUNT) p.push(`tuzdyk[${pl}] out of range`);
    else {
      if (sideOf(t) === pl) p.push(`tuzdyk[${pl}] on own side`);
      if (localIndex(t) === PITS_PER_SIDE - 1) p.push(`tuzdyk[${pl}] on pit 9`);
      if (state.pits[t] !== 0) p.push(`tuzdyk[${pl}] pit not empty`);
    }
  }
  if (
    state.tuzdyk[0] !== NO_TUZDYK &&
    state.tuzdyk[1] !== NO_TUZDYK &&
    localIndex(state.tuzdyk[0]) === localIndex(state.tuzdyk[1])
  )
    p.push('symmetric tuzdyks');
  return p;
}

/** Тарихтағы бір жүрісті қайта ойнатып, жазбамен сәйкестігін тексеру. */
export function replayMove(state: GameState, record: Pick<MoveRecord, 'player' | 'pit'>): MoveOutcome {
  return applyMove(state, record.pit, record.player);
}

/** Жүрістер тізімінен партияны толық қайта құру. */
export function replayGame(
  moves: ReadonlyArray<number | Pick<MoveRecord, 'player' | 'pit'>>,
  firstPlayer: Player = 0,
): GameState {
  let s = createInitialState(firstPlayer);
  for (const m of moves) {
    const out = typeof m === 'number' ? applyMove(s, m) : replayMove(s, m);
    if (!out.ok) throw new Error(`Replay failed at move ${s.history.length + 1}: ${out.error}`);
    s = out.state;
  }
  return s;
}

/** Жүрісті нақты орындамай, нәтижесін болжау (кеңестер мен оқу үшін). */
export function previewMove(state: GameState, localPit: number): MoveOutcome {
  return applyMove(state, localPit);
}

/** Барлық құмалақ санын қайтарады (инвариант тексеру үшін). */
export function countStones(state: Pick<GameState, 'pits' | 'kazans'>): number {
  return state.pits.reduce((a, b) => a + b, 0) + state.kazans[0] + state.kazans[1];
}
