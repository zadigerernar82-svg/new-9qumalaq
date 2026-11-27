import { useCallback, useEffect, useRef, useState } from 'react';
import { applyMove, createInitialState, getLegalMoves, sideOf, type GameState, type Player } from '../engine/rules';
import type { GameController } from '../game/controller';
import { usePlayback } from '../game/usePlayback';
import type { StringKey } from '../i18n/strings';
import { recordGame } from '../state/stats';
import { callGame, fetchRoom, GameApiError, newMoveId, sb, serverNow, type RoomRow } from './api';

/** Бөлмені Realtime арқылы тыңдау, байланыс үзілсе серверден қайта жүктеу. */
export function useRoom(roomId: string | null, uid: string | null) {
  const [room, setRoom] = useState<RoomRow | null>(null);
  const [connected, setConnected] = useState(false);
  const [opponentOnline, setOpponentOnline] = useState(true);
  const roomRef = useRef<RoomRow | null>(null);

  const accept = useCallback((r: RoomRow | null) => {
    if (!r) return;
    const cur = roomRef.current;
    if (cur && cur.id === r.id && r.version < cur.version) return; // ескірген хабар
    roomRef.current = r;
    setRoom(r);
  }, []);

  const refresh = useCallback(async () => {
    if (!roomId) return;
    try {
      accept(await fetchRoom(roomId));
    } catch {
      /* келесі әрекетте */
    }
  }, [roomId, accept]);

  useEffect(() => {
    if (!roomId || !uid) return;
    void refresh();
    const ch = sb()
      .channel(`room:${roomId}`, { config: { presence: { key: uid } } })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'rooms', filter: `id=eq.${roomId}` }, (payload) =>
        accept(payload.new as RoomRow),
      )
      .on('presence', { event: 'sync' }, () => {
        const st = ch.presenceState();
        const r = roomRef.current;
        const other = r ? (r.host_id === uid ? r.guest_id : r.host_id) : null;
        setOpponentOnline(!other || Object.keys(st).includes(other));
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setConnected(true);
          void ch.track({ at: Date.now() });
          void refresh(); // қайта қосылғанда беделді күйді алу
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          setConnected(false);
        }
      });
    const onWake = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    window.addEventListener('online', onWake);
    document.addEventListener('visibilitychange', onWake);
    const poll = window.setInterval(() => void refresh(), 15000); // Realtime үзілсе де синхрондау
    return () => {
      window.removeEventListener('online', onWake);
      document.removeEventListener('visibilitychange', onWake);
      window.clearInterval(poll);
      void sb().removeChannel(ch);
    };
  }, [roomId, uid, refresh, accept]);

  return { room, setRoom: accept, connected, opponentOnline, refresh };
}

export function seatOf(room: RoomRow, uid: string): Player | null {
  if (room.seat0 === uid) return 0;
  if (room.seat1 === uid) return 1;
  return null;
}

function infoFor(room: RoomRow, userId: string | null) {
  if (userId && userId === room.guest_id) return { name: room.guest_name ?? '?', avatar: room.guest_avatar ?? 'dana' };
  return { name: room.host_name, avatar: room.host_avatar };
}

/** Онлайн ойын контроллері. Сервер — жалғыз беделді дереккөз. */
export function useOnlineGame(
  room: RoomRow,
  uid: string,
  accept: (r: RoomRow) => void,
  connected: boolean,
  opponentOnline: boolean,
): GameController {
  const state: GameState = room.state ?? createInitialState();
  const pb = usePlayback(state);
  const { play, reset } = pb;
  const prev = useRef<{ state: GameState; roomVersion: number } | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(serverNow());
  const recordedFor = useRef<string | null>(null);
  const mySeat = seatOf(room, uid) ?? 0;

  // Жаңа сервер күйі келгенде — бір жүріс болса анимациялау, әйтпесе синхрондау
  useEffect(() => {
    const p = prev.current;
    prev.current = { state, roomVersion: room.version };
    if (!p) {
      reset(state);
      return;
    }
    if (p.roomVersion === room.version) return;
    const sameGame = state.history.length === p.state.history.length + 1 && state.version === p.state.version + 1;
    if (sameGame) {
      const last = state.history[state.history.length - 1];
      const out = applyMove(p.state, last.pit, last.player);
      if (out.ok && out.state.pits.every((n, i) => n === state.pits[i]) && out.state.kazans[0] === state.kazans[0]) {
        play(out.events, state);
        return;
      }
    }
    reset(state);
  }, [room.version]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const id = window.setInterval(() => setNow(serverNow()), 250);
    return () => window.clearInterval(id);
  }, []);

  const clocks: [number, number] | null = room.clocks
    ? (() => {
        const c: [number, number] = [room.clocks[0], room.clocks[1]];
        if (room.status === 'playing' && room.turn_started_at && !state.result) {
          const elapsed = now - new Date(room.turn_started_at).getTime();
          c[state.currentPlayer] = Math.max(0, c[state.currentPlayer] - elapsed);
        }
        return c;
      })()
    : null;

  // Уақыт біткенде серверге хабарлау (сервер өзі тексереді)
  const timeoutSent = useRef(0);
  useEffect(() => {
    if (!clocks || state.result || room.status !== 'playing') return;
    if (clocks[state.currentPlayer] <= 0 && timeoutSent.current !== room.version) {
      timeoutSent.current = room.version;
      void callGame({ action: 'timeout', roomId: room.id }).then(accept).catch(() => undefined);
    }
  });

  // Статистика
  useEffect(() => {
    if (!state.result) return;
    const key = `${room.id}:${room.version}`;
    if (recordedFor.current === key) return;
    recordedFor.current = key;
    const p0 = infoFor(room, room.seat0);
    const p1 = infoFor(room, room.seat1);
    recordGame(
      {
        id: key,
        date: Date.now(),
        mode: 'online',
        names: [p0.name, p1.name],
        avatars: [p0.avatar, p1.avatar],
        me: mySeat,
        firstPlayer: 0,
        moves: state.history.map((h) => ({ player: h.player, pit: h.pit })),
        result: state.result,
      },
      state.history,
    );
  }, [state.result]); // eslint-disable-line react-hooks/exhaustive-deps

  const tryMove = useCallback(
    (g: number): StringKey | null => {
      if (state.result) return 'game.err.game_over';
      if (pb.animating || pending) return 'game.err.animating';
      if (state.currentPlayer !== mySeat) return 'game.err.not_your_turn';
      if (sideOf(g) !== mySeat) return 'game.err.opponent_side';
      const local = g % 9;
      const check = applyMove(state, local, mySeat);
      if (!check.ok) return `game.err.${check.error}` as StringKey;
      setPending(true);
      setError(null);
      callGame({ action: 'move', roomId: room.id, pit: local, moveId: newMoveId(), expectedVersion: room.version })
        .then(accept)
        .catch((e: unknown) => {
          setError(e instanceof GameApiError ? e.code : String(e));
          void fetchRoom(room.id).then((r) => r && accept(r));
        })
        .finally(() => setPending(false));
      return null;
    },
    [state, pb.animating, pending, mySeat, room.id, room.version, accept],
  );

  const myIsHost = room.host_id === uid;
  const legal =
    !state.result && !pb.animating && !pending && state.currentPlayer === mySeat
      ? getLegalMoves(state).map((m) => m + mySeat * 9)
      : [];

  return {
    mode: 'online',
    state,
    model: pb.model,
    modelVersion: pb.version,
    currentEvent: pb.current,
    animating: pb.animating,
    players: [infoFor(room, room.seat0), infoFor(room, room.seat1)],
    legal,
    hint: null,
    lastMove: state.history[state.history.length - 1] ?? null,
    localSeats: [mySeat],
    firstPlayer: 0,
    clocks,
    paused: false,
    thinking: false,
    tryMove,
    canUndo: false, // онлайн режимде біржақты undo жоқ
    resign: () => void callGame({ action: 'resign', roomId: room.id }).then(accept).catch(() => undefined),
    online: {
      roomCode: room.code,
      connected,
      opponentOnline,
      rematchMine: myIsHost ? room.rematch_host : room.rematch_guest,
      rematchTheirs: myIsHost ? room.rematch_guest : room.rematch_host,
      requestRematch: () => void callGame({ action: 'rematch', roomId: room.id }).then(accept).catch(() => undefined),
      error,
    },
  };
}
