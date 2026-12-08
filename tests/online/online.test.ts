/**
 * ОНЛАЙН ИНТЕГРАЦИЯЛЫҚ ТЕСТТЕР — нақты Supabase жобасын талап етеді.
 * Іске қосу:  SUPABASE_TEST_URL=... SUPABASE_TEST_ANON_KEY=... npm run test:online
 * Айнымалылар берілмесе, бұл тесттер "skipped" болып белгіленеді (өтті деп есептелмейді).
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';

const URL = process.env.SUPABASE_TEST_URL || process.env.VITE_SUPABASE_URL;
const KEY = process.env.SUPABASE_TEST_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
const enabled = !!(URL && KEY);

async function anonClient(): Promise<{ c: SupabaseClient; uid: string }> {
  const c = createClient(URL!, KEY!, { auth: { persistSession: false } });
  const { data, error } = await c.auth.signInAnonymously();
  if (error || !data.user) throw error ?? new Error('no user');
  return { c, uid: data.user.id };
}

async function call(c: SupabaseClient, body: Record<string, unknown>) {
  const { data, error } = await c.functions.invoke('game', { body });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    const j = ctx ? await ctx.json().catch(() => ({})) : {};
    return { ok: false as const, code: (j as { error?: string }).error ?? 'unknown' };
  }
  return { ok: true as const, room: data.room };
}

describe.skipIf(!enabled)('онлайн: екі бөлек клиент (нақты backend)', () => {
  it('бөлме құру, қосылу, дайындық, синхрондау, тыйымдар, реванш', async () => {
    const A = await anonClient();
    const B = await anonClient();
    const X = await anonClient(); // бөгде адам

    const created = await call(A.c, { action: 'create', name: 'Арман', avatar: 'arman', timeMs: null });
    expect(created.ok).toBe(true);
    const room = created.ok ? created.room : null;
    expect(room.code).toMatch(/^[A-Z0-9]{6}$/);

    // бөгде адам бөлмені оқи алмайды (RLS)
    const peek = await X.c.from('rooms').select('*').eq('id', room.id);
    expect(peek.data ?? []).toHaveLength(0);

    const joined = await call(B.c, { action: 'join', code: room.code, name: 'Дана', avatar: 'dana' });
    expect(joined.ok).toBe(true);

    // үшінші адам кіре алмайды (сыйымдылық 2)
    const third = await call(X.c, { action: 'join', code: room.code, name: 'Бөгде', avatar: 'timur' });
    expect(third).toEqual({ ok: false, code: 'room_full' });

    // клиент кестеге тікелей жаза алмайды
    const direct = await A.c.from('rooms').update({ status: 'finished' }).eq('id', room.id).select();
    expect(direct.data ?? []).toHaveLength(0);

    await call(A.c, { action: 'ready', roomId: room.id, ready: true });
    const started = await call(B.c, { action: 'ready', roomId: room.id, ready: true });
    expect(started.ok && started.room.status).toBe('playing');
    let r = started.ok ? started.room : null;
    const hostSeat = r.seat0 === A.uid ? A : B;
    const guestSeat = hostSeat === A ? B : A;

    // кезексіз жүріс
    const wrongTurn = await call(guestSeat.c, { action: 'move', roomId: r.id, pit: 0, moveId: crypto.randomUUID(), expectedVersion: r.version });
    expect(wrongTurn.ok).toBe(false);

    // бір мезеттегі екі жүріс: тек біреуі өтеді
    const id1 = crypto.randomUUID();
    const [m1, m2] = await Promise.all([
      call(hostSeat.c, { action: 'move', roomId: r.id, pit: 6, moveId: id1, expectedVersion: r.version }),
      call(hostSeat.c, { action: 'move', roomId: r.id, pit: 5, moveId: crypto.randomUUID(), expectedVersion: r.version }),
    ]);
    expect([m1.ok, m2.ok].filter(Boolean)).toHaveLength(1);
    r = (m1.ok ? m1.room : m2.ok ? m2.room : r);

    // қайталанған move ID / ескірген version
    const dup = await call(hostSeat.c, { action: 'move', roomId: r.id, pit: 1, moveId: id1, expectedVersion: r.version - 1 });
    expect(dup.ok).toBe(false);

    // екінші клиент синхрондалған күйді көреді
    const seen = await guestSeat.c.from('rooms').select('*').eq('id', r.id).single();
    expect(seen.data.version).toBe(r.version);
    expect(seen.data.state.history).toHaveLength(1);

    // тапсыру → реванш екі тарап келіскенде ғана
    const resigned = await call(guestSeat.c, { action: 'resign', roomId: r.id });
    expect(resigned.ok && resigned.room.status).toBe('finished');
    const half = await call(A.c, { action: 'rematch', roomId: r.id });
    expect(half.ok && half.room.status).toBe('finished');
    const full = await call(B.c, { action: 'rematch', roomId: r.id });
    expect(full.ok && full.room.status).toBe('playing');

    // қайта қосылу: сол кодпен қайта join орынды сақтайды
    const rejoin = await call(B.c, { action: 'join', code: room.code, name: 'Дана', avatar: 'dana' });
    expect(rejoin.ok && rejoin.room.guest_id).toBe(B.uid);
  });
});

describe.skipIf(!enabled)('онлайн: ашық бөлмелер лоббиі (нақты backend)', () => {
  it('ашық бөлме тізімде көрінеді, жабық бөлме көрінбейді, тізімде құпия өрістер жоқ', async () => {
    const A = await anonClient();
    const B = await anonClient();
    const pub = await call(A.c, { action: 'create', name: 'Ашық', avatar: 'arman', timeMs: null, isPublic: true });
    const priv = await call(A.c, { action: 'create', name: 'Жабық', avatar: 'dana', timeMs: null, isPublic: false });
    expect(pub.ok && priv.ok).toBe(true);
    const pubCode = pub.ok ? pub.room.code : '';
    const privCode = priv.ok ? priv.room.code : '';

    const { data } = await B.c.functions.invoke('game', { body: { action: 'list' } });
    const rooms = data.rooms as Record<string, unknown>[];
    const codes = rooms.map((r) => r.code);
    expect(codes).toContain(pubCode);
    expect(codes).not.toContain(privCode);
    const mine = rooms.find((r) => r.code === pubCode)!;
    expect(mine.mine).toBe(false);
    for (const key of ['id', 'host_id', 'state', 'guest_id']) expect(mine).not.toHaveProperty(key);

    // B кодсыз қосылады → бөлме толады → тізімнен шығады
    const joined = await call(B.c, { action: 'join', code: pubCode, name: 'Қонақ', avatar: 'timur' });
    expect(joined.ok).toBe(true);
    const after = await B.c.functions.invoke('game', { body: { action: 'list' } });
    expect((after.data.rooms as { code: string }[]).map((r) => r.code)).not.toContain(pubCode);
  });
});

describe.skipIf(enabled)('онлайн интеграциялық тесттер', () => {
  it.skip('SUPABASE_TEST_URL / SUPABASE_TEST_ANON_KEY берілмеген — backend тесттері орындалмады', () => undefined);
});
