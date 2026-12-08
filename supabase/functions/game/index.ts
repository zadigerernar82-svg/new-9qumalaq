// Supabase Edge Function (Deno): онлайн тоғызқұмалақтың беделді сервері.
// Ойын ережелері браузердегі файлмен БІРДЕЙ модульден алынады:
//   supabase/functions/_shared/rules.ts  ←  `npm run sync:engine`  ←  src/engine/rules.ts
// (src/engine/sync.test.ts екі файлдың бірдей екенін тексереді).
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
import {
  applyMove,
  createInitialState,
  finishGame,
  validateState,
  type GameState,
  type Player,
} from '../_shared/rules.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!; // тек серверде
const admin = createClient(SUPABASE_URL, SERVICE_ROLE, { auth: { persistSession: false } });

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type Room = {
  id: string;
  code: string;
  host_id: string;
  guest_id: string | null;
  seat0: string | null;
  seat1: string | null;
  host_name: string;
  host_avatar: string;
  guest_name: string | null;
  guest_avatar: string | null;
  host_ready: boolean;
  guest_ready: boolean;
  status: 'waiting' | 'playing' | 'finished' | 'abandoned';
  state: GameState | null;
  version: number;
  time_control_ms: number | null;
  clocks: number[] | null;
  turn_started_at: string | null;
  rematch_host: boolean;
  rematch_guest: boolean;
  is_public: boolean;
};

/** Лоббидегі ашық бөлменің қауіпсіз көрінісі (ID, ойын күйі жоқ). */
type PublicRoom = {
  code: string;
  hostName: string;
  hostAvatar: string;
  timeMs: number | null;
  createdAt: string;
  mine: boolean;
};

/** Иесі осынша уақыт белгі бермесе, бөлме лоббиден жасырылады. */
const LOBBY_TTL_MS = 90_000;

async function listPublic(uid: string): Promise<PublicRoom[]> {
  await rateOk(uid, 'list', 60, 60);
  const since = new Date(Date.now() - LOBBY_TTL_MS).toISOString();
  const { data, error } = await admin
    .from('rooms')
    .select('code, host_id, host_name, host_avatar, time_control_ms, created_at')
    .eq('is_public', true)
    .eq('status', 'waiting')
    .is('guest_id', null)
    .gte('updated_at', since)
    .order('updated_at', { ascending: false })
    .limit(30);
  if (error) throw new HttpError(500, 'db_error');
  return (data ?? []).map((r) => ({
    code: r.code,
    hostName: r.host_name,
    hostAvatar: r.host_avatar,
    timeMs: r.time_control_ms,
    createdAt: r.created_at,
    mine: r.host_id === uid,
  }));
}

class HttpError extends Error {
  constructor(public status: number, public code: string) {
    super(code);
  }
}

const AVATARS = new Set(['arman', 'dana', 'nurlan', 'aruzhan', 'timur', 'aigerim']);
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // шатастыратын 0/O, 1/I жоқ

function cleanName(raw: unknown): string {
  if (typeof raw !== 'string') throw new HttpError(400, 'invalid_name');
  const n = raw.replace(/\s+/g, ' ').trim();
  const len = Array.from(n).length;
  // deno-lint-ignore no-control-regex
  if (len < 2 || len > 24 || /[\u0000-\u001f\u007f]/.test(n)) throw new HttpError(400, 'invalid_name');
  return n;
}
function cleanAvatar(raw: unknown): string {
  return typeof raw === 'string' && AVATARS.has(raw) ? raw : 'arman';
}
function randomCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}

async function rateOk(user: string, kind: string, limit: number, windowSec: number) {
  const { data, error } = await admin.rpc('tq_rate_check', { p_user: user, p_kind: kind, p_limit: limit, p_window_seconds: windowSec });
  if (error) throw new HttpError(500, 'rate_check_failed');
  if (!data) throw new HttpError(429, 'rate_limited');
}

async function loadRoom(id: unknown): Promise<Room> {
  if (typeof id !== 'string') throw new HttpError(400, 'bad_request');
  const { data, error } = await admin.from('rooms').select('*').eq('id', id).maybeSingle();
  if (error) throw new HttpError(500, 'db_error');
  if (!data) throw new HttpError(404, 'room_not_found');
  return data as Room;
}

async function commit(
  room: Room,
  patch: Record<string, unknown>,
  move?: { id: string; player: Player; pit: number; actor: string },
): Promise<Room> {
  const { data, error } = await admin.rpc('tq_commit', {
    p_room: room.id,
    p_expected: room.version,
    p_patch: patch,
    p_move_id: move?.id ?? null,
    p_player: move?.player ?? null,
    p_pit: move?.pit ?? null,
    p_actor: move?.actor ?? null,
  });
  if (error) {
    const msg = error.message ?? '';
    if (msg.includes('stale_version')) throw new HttpError(409, 'stale_version');
    if (msg.includes('duplicate_move') || msg.includes('duplicate key')) throw new HttpError(409, 'duplicate_move');
    if (msg.includes('room_not_found')) throw new HttpError(404, 'room_not_found');
    console.error('tq_commit', msg);
    throw new HttpError(500, 'db_error');
  }
  return data as Room;
}

function seatOf(room: Room, uid: string): Player | null {
  if (room.seat0 === uid) return 0;
  if (room.seat1 === uid) return 1;
  return null;
}
function assertMember(room: Room, uid: string) {
  if (room.host_id !== uid && room.guest_id !== uid) throw new HttpError(403, 'not_a_member');
}

/** Уақытты сервер есептейді: кезектегі ойыншының қалған уақыты. */
function remaining(room: Room, now: number): [number, number] | null {
  if (!room.clocks || !room.state) return null;
  const c: [number, number] = [room.clocks[0], room.clocks[1]];
  if (room.status === 'playing' && room.turn_started_at && !room.state.result) {
    const p = room.state.currentPlayer;
    c[p] = Math.max(0, c[p] - (now - new Date(room.turn_started_at).getTime()));
  }
  return c;
}

function startGame(room: Room, seat0: string, seat1: string, now: number) {
  const state = createInitialState(0);
  return {
    status: 'playing',
    seat0,
    seat1,
    state,
    clocks: room.time_control_ms ? [room.time_control_ms, room.time_control_ms] : null,
    turn_started_at: new Date(now).toISOString(),
    rematch_host: false,
    rematch_guest: false,
  };
}

async function handle(uid: string, body: Record<string, unknown>): Promise<Room> {
  const now = Date.now();
  switch (body.action) {
    case 'create': {
      await rateOk(uid, 'create', 10, 600);
      const name = cleanName(body.name);
      const timeMs = body.timeMs == null ? null : Number(body.timeMs);
      if (timeMs !== null && (!Number.isInteger(timeMs) || timeMs < 60000 || timeMs > 3600000)) throw new HttpError(400, 'bad_time');
      for (let attempt = 0; attempt < 6; attempt++) {
        const { data, error } = await admin
          .from('rooms')
          .insert({
            code: randomCode(),
            host_id: uid,
            host_name: name,
            host_avatar: cleanAvatar(body.avatar),
            time_control_ms: timeMs,
            is_public: body.isPublic === true,
          })
          .select('*')
          .single();
        if (!error) return data as Room;
        if (!String(error.message).includes('duplicate')) {
          console.error('create', error.message);
          throw new HttpError(500, 'db_error');
        }
      }
      throw new HttpError(500, 'code_generation_failed');
    }
    case 'join': {
      // Бөлме кодын болжауға қарсы: минутына 12 әрекет
      await rateOk(uid, 'join', 12, 60);
      const code = typeof body.code === 'string' ? body.code.toUpperCase() : '';
      if (!/^[A-Z0-9]{6}$/.test(code)) throw new HttpError(400, 'room_not_found');
      const { data } = await admin.from('rooms').select('*').eq('code', code).maybeSingle();
      if (!data) throw new HttpError(404, 'room_not_found');
      const room = data as Room;
      if (room.host_id === uid || room.guest_id === uid) return room; // қайта қосылу — орын сақталады
      if (room.guest_id || room.status !== 'waiting') throw new HttpError(409, 'room_full'); // сыйымдылық — 2
      return commit(room, { guest_id: uid, guest_name: cleanName(body.name), guest_avatar: cleanAvatar(body.avatar), guest_ready: false });
    }
    case 'ping': {
      // Бөлме иесі күту бөлмесінде отырғанын білдіреді (ашық бөлме лоббиде көрініп тұрады).
      // version өзгермейді — бұл ойын күйіне әсер етпейді.
      const room = await loadRoom(body.roomId);
      assertMember(room, uid);
      if (room.host_id === uid && room.status === 'waiting') {
        await admin.from('rooms').update({ updated_at: new Date(now).toISOString() }).eq('id', room.id).eq('host_id', uid);
      }
      return room;
    }
    case 'profile': {
      const room = await loadRoom(body.roomId);
      assertMember(room, uid);
      if (room.status !== 'waiting') throw new HttpError(409, 'game_started');
      const host = room.host_id === uid;
      return commit(room, host
        ? { host_name: cleanName(body.name), host_avatar: cleanAvatar(body.avatar) }
        : { guest_name: cleanName(body.name), guest_avatar: cleanAvatar(body.avatar) });
    }
    case 'ready': {
      const room = await loadRoom(body.roomId);
      assertMember(room, uid);
      if (room.status !== 'waiting') throw new HttpError(409, 'game_started');
      const host = room.host_id === uid;
      const ready = !!body.ready;
      const hostReady = host ? ready : room.host_ready;
      const guestReady = host ? room.guest_ready : ready;
      const patch: Record<string, unknown> = host ? { host_ready: ready } : { guest_ready: ready };
      if (hostReady && guestReady && room.guest_id) Object.assign(patch, startGame(room, room.host_id, room.guest_id, now));
      return commit(room, patch);
    }
    case 'move': {
      const room = await loadRoom(body.roomId);
      const seat = seatOf(room, uid);
      if (seat === null) throw new HttpError(403, 'not_a_member');
      if (room.status !== 'playing' || !room.state) throw new HttpError(409, 'game_not_active');
      if (typeof body.expectedVersion !== 'number' || body.expectedVersion !== room.version) throw new HttpError(409, 'stale_version');
      const moveId = typeof body.moveId === 'string' && /^[0-9a-f-]{36}$/i.test(body.moveId) ? body.moveId : null;
      if (!moveId) throw new HttpError(400, 'bad_move_id');
      const pit = Number(body.pit);
      const clocks = remaining(room, now);
      if (clocks && clocks[seat] <= 0 && room.state.currentPlayer === seat) {
        const ended = finishGame(room.state, seat, 'timeout');
        return commit(room, { state: ended, status: 'finished', clocks });
      }
      const out = applyMove(room.state, pit, seat); // кезек, заңдылық, ойын статусы тексеріледі
      if (!out.ok) throw new HttpError(422, out.error);
      const problems = validateState(out.state);
      if (problems.length) throw new HttpError(500, 'invariant_violation');
      return commit(
        room,
        {
          state: out.state,
          status: out.state.result ? 'finished' : 'playing',
          clocks,
          turn_started_at: new Date(now).toISOString(),
        },
        { id: moveId, player: seat, pit, actor: uid },
      );
    }
    case 'timeout': {
      const room = await loadRoom(body.roomId);
      assertMember(room, uid);
      if (room.status !== 'playing' || !room.state || room.state.result) return room;
      const clocks = remaining(room, now);
      const p = room.state.currentPlayer;
      if (!clocks || clocks[p] > 0) throw new HttpError(409, 'not_expired');
      return commit(room, { state: finishGame(room.state, p, 'timeout'), status: 'finished', clocks });
    }
    case 'resign': {
      const room = await loadRoom(body.roomId);
      const seat = seatOf(room, uid);
      if (seat === null) throw new HttpError(403, 'not_a_member');
      if (room.status !== 'playing' || !room.state) throw new HttpError(409, 'game_not_active');
      return commit(room, { state: finishGame(room.state, seat, 'resign'), status: 'finished', clocks: remaining(room, now) });
    }
    case 'rematch': {
      const room = await loadRoom(body.roomId);
      assertMember(room, uid);
      if (room.status !== 'finished' || !room.guest_id) throw new HttpError(409, 'game_not_finished');
      const host = room.host_id === uid;
      const rh = host ? true : room.rematch_host;
      const rg = host ? room.rematch_guest : true;
      if (rh && rg) {
        // Реванш тек екі тарап келіскенде; орындар ауысады (кім бірінші жүретіні ауысады)
        return commit(room, startGame(room, room.seat1 ?? room.guest_id, room.seat0 ?? room.host_id, now));
      }
      return commit(room, host ? { rematch_host: true } : { rematch_guest: true });
    }
    case 'leave': {
      const room = await loadRoom(body.roomId);
      assertMember(room, uid);
      if (room.status === 'playing') throw new HttpError(409, 'game_started');
      if (room.host_id === uid) return commit(room, { status: 'abandoned' });
      return commit(room, { guest_id: null, guest_name: null, guest_avatar: null, guest_ready: false, host_ready: false });
    }
    default:
      throw new HttpError(400, 'unknown_action');
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const json = (status: number, payload: unknown) =>
    new Response(JSON.stringify(payload), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
  try {
    if (req.method !== 'POST') throw new HttpError(405, 'method_not_allowed');
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    if (!token) throw new HttpError(401, 'unauthorized');
    const { data: auth, error } = await admin.auth.getUser(token); // қатысушының identity
    if (error || !auth.user) throw new HttpError(401, 'unauthorized');
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    if (body.action === 'list') {
      return json(200, { rooms: await listPublic(auth.user.id), serverNow: Date.now() });
    }
    // Жүрістен басқа әрекеттер (дайын, реванш, қосылу...) бір мезетте келсе,
    // бөлме қайта оқылып, әрекет қайталанады. Жүріс үшін ескірген version — әрқашан қате.
    let room: Room | null = null;
    for (let attempt = 0; ; attempt++) {
      try {
        room = await handle(auth.user.id, body);
        break;
      } catch (e) {
        const retryable = e instanceof HttpError && e.code === 'stale_version' && body.action !== 'move' && attempt < 4;
        if (!retryable) throw e;
        await new Promise((r) => setTimeout(r, 30 + Math.random() * 70));
      }
    }
    return json(200, { room, serverNow: Date.now() });
  } catch (e) {
    if (e instanceof HttpError) return json(e.status, { error: e.code });
    console.error(e);
    return json(500, { error: 'internal' });
  }
});
