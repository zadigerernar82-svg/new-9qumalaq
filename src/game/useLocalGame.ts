import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BotClient, BOT_MIN_THINK_MS } from '../bot/botClient';
import type { BotLevel } from '../bot/search';
import {
  applyMove,
  createInitialState,
  finishGame,
  getLegalMoves,
  replayGame,
  sideOf,
  type GameState,
  type Player,
} from '../engine/rules';
import type { StringKey } from '../i18n/strings';
import { recordGame, recordUnfinished, type AchievementId } from '../state/stats';
import type { GameController } from './controller';
import type { PlayerInfo } from './types';
import { usePlayback } from './usePlayback';

export interface LocalGameConfig {
  mode: 'local' | 'bot';
  players: [PlayerInfo, PlayerInfo];
  botLevel?: BotLevel;
  /** Бот режимінде адамның орны. */
  humanSeat?: Player;
  /** Әр ойыншыға уақыт (мс), null — шектеусіз. */
  timeMs: number | null;
  /** Оқу режимінен келгенде кеңестер қосулы. */
  coach?: boolean;
}

export function useLocalGame(cfg: LocalGameConfig, onAchievements?: (ids: AchievementId[]) => void) {
  const humanSeat: Player = cfg.humanSeat ?? 0;
  const botSeat: Player | null = cfg.mode === 'bot' ? (humanSeat === 0 ? 1 : 0) : null;
  const [firstPlayer] = useState<Player>(0);
  const [state, setState] = useState<GameState>(() => createInitialState(firstPlayer));
  const pb = usePlayback(state);
  const { play, reset } = pb;
  const [clocks, setClocks] = useState<[number, number] | null>(cfg.timeMs ? [cfg.timeMs, cfg.timeMs] : null);
  const [paused, setPaused] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [hint, setHint] = useState<number | null>(null);
  const bot = useMemo(() => new BotClient(), []);
  const generation = useRef(0);
  const recorded = useRef(false);
  const stateRef = useRef(state);
  stateRef.current = state;
  /** Әр партияның тұрақты id-і: аяқталмаған жазба кейін нәтижемен жаңартылады. */
  const gameId = useRef(newGameId());
  const cfgRef = useRef(cfg);
  cfgRef.current = cfg;

  useEffect(() => () => bot.cancelAll(), [bot]);

  const localSeats: Player[] = cfg.mode === 'local' ? [0, 1] : [humanSeat];

  const commit = useCallback(
    (s: GameState, pit: number, player: Player): StringKey | null => {
      const out = applyMove(s, pit, player);
      if (!out.ok) return `game.err.${out.error}` as StringKey;
      setState(out.state);
      setHint(null);
      play(out.events, out.state);
      return null;
    },
    [play],
  );

  const tryMove = useCallback(
    (g: number): StringKey | null => {
      if (state.result) return 'game.err.game_over';
      if (pb.animating) return 'game.err.animating';
      if (paused) return 'game.paused';
      const player = state.currentPlayer;
      if (cfg.mode === 'bot' && player !== humanSeat) return 'game.err.not_your_turn';
      if (sideOf(g) !== player) return 'game.err.opponent_side';
      return commit(state, g % 9, player);
    },
    [state, pb.animating, paused, cfg.mode, humanSeat, commit],
  );

  // ---- бот кезегі (Web Worker)
  useEffect(() => {
    if (botSeat === null || state.result || pb.animating || paused) return;
    if (state.currentPlayer !== botSeat) return;
    const gen = ++generation.current;
    setThinking(true);
    const started = Date.now();
    const level = cfg.botLevel ?? 'easy';
    void bot.move(state, level).then((pit) => {
      const wait = Math.max(0, BOT_MIN_THINK_MS[level] - (Date.now() - started));
      window.setTimeout(() => {
        if (gen !== generation.current) return; // undo/restart болды
        setThinking(false);
        const legal = getLegalMoves(state);
        commit(state, legal.includes(pit) ? pit : legal[0], botSeat);
      }, wait);
    });
  }, [state, pb.animating, paused, botSeat, bot, cfg.botLevel, commit]);

  // ---- таймер
  useEffect(() => {
    if (!clocks || state.result || paused) return;
    const id = window.setInterval(() => {
      setClocks((c) => {
        if (!c) return c;
        const n: [number, number] = [c[0], c[1]];
        n[state.currentPlayer] = Math.max(0, n[state.currentPlayer] - 250);
        return n;
      });
    }, 250);
    return () => window.clearInterval(id);
  }, [clocks === null, state.result, state.currentPlayer, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (clocks && !state.result && clocks[state.currentPlayer] <= 0) {
      generation.current++;
      setThinking(false);
      setState((s) => finishGame(s, s.currentPlayer, 'timeout'));
    }
  }, [clocks, state.result, state.currentPlayer]);

  // ---- статистика: әр ойын соңында міндетті түрде сақталады
  const baseRecord = useCallback(() => {
    const c = cfgRef.current;
    const s = stateRef.current;
    return {
      id: gameId.current,
      date: Date.now(),
      mode: c.mode,
      names: [c.players[0].name, c.players[1].name] as [string, string],
      avatars: [c.players[0].avatar, c.players[1].avatar] as [string, string],
      botLevel: c.botLevel,
      me: humanSeat,
      firstPlayer,
      moves: s.history.map((h) => ({ player: h.player, pit: h.pit })),
      kazans: [s.kazans[0], s.kazans[1]] as [number, number],
    };
  }, [humanSeat, firstPlayer]);

  useEffect(() => {
    if (!state.result || recorded.current) return;
    recorded.current = true;
    const ids = recordGame({ ...baseRecord(), result: state.result }, state.history);
    if (ids.length) onAchievements?.(ids);
  }, [state.result]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Аяқталмай қалған партияны жазу (шығу, бетті жабу, қайта бастау). */
  const saveUnfinished = useCallback(() => {
    const s = stateRef.current;
    if (recorded.current || s.result || !s.history.length) return;
    recordUnfinished(baseRecord());
  }, [baseRecord]);

  useEffect(() => {
    const onHide = () => saveUnfinished();
    window.addEventListener('pagehide', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      saveUnfinished(); // экраннан шыққанда (мәзірге қайту)
    };
  }, [saveUnfinished]);

  const jumpTo = useCallback(
    (s: GameState) => {
      generation.current++;
      setThinking(false);
      setHint(null);
      setState(s);
      reset(s);
    },
    [reset],
  );

  const undo = useCallback(() => {
    if (!state.history.length || state.result) return;
    let k = state.history.length - 1;
    if (cfg.mode === 'bot') {
      // Адамның соңғы жүрісіне дейін (бот жауабымен бірге) қайтару
      while (k >= 0 && state.history[k].player !== humanSeat) k--;
      if (k < 0) return;
    }
    jumpTo(replayGame(state.history.slice(0, k), firstPlayer));
  }, [state, cfg.mode, humanSeat, firstPlayer, jumpTo]);

  const restart = useCallback(() => {
    saveUnfinished();
    recorded.current = false;
    gameId.current = newGameId();
    setClocks(cfg.timeMs ? [cfg.timeMs, cfg.timeMs] : null);
    setPaused(false);
    jumpTo(createInitialState(firstPlayer));
  }, [cfg.timeMs, firstPlayer, jumpTo, saveUnfinished]);

  const requestHint = useCallback(() => {
    if (state.result || pb.animating) return;
    if (cfg.mode === 'bot' && state.currentPlayer !== humanSeat) return;
    const snapshot = state;
    void bot.hint(snapshot, 500).then((r) => {
      if (stateRef.current === snapshot) setHint(r.move + snapshot.currentPlayer * 9);
    });
  }, [state, pb.animating, cfg.mode, humanSeat, bot]);

  const humanTurn = cfg.mode === 'local' || state.currentPlayer === humanSeat;
  const legal =
    state.result || pb.animating || paused || !humanTurn
      ? []
      : getLegalMoves(state).map((m) => m + state.currentPlayer * 9);

  const controller: GameController = {
    mode: cfg.mode,
    state,
    model: pb.model,
    modelVersion: pb.version,
    currentEvent: pb.current,
    animating: pb.animating,
    players: cfg.players,
    legal,
    hint,
    lastMove: state.history[state.history.length - 1] ?? null,
    thinkingSeat: thinking ? botSeat : null,
    localSeats,
    firstPlayer,
    clocks,
    paused,
    thinking,
    tryMove,
    canUndo:
      !state.result &&
      (cfg.mode === 'bot' ? state.history.some((h) => h.player === humanSeat) : state.history.length > 0),
    undo,
    restart,
    togglePause: () => setPaused((p) => !p),
    requestHint,
    botLevel: cfg.botLevel,
  };
  return controller;
}

function newGameId() {
  return `g-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}
