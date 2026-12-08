import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { GameState } from '../engine/rules';
import { DEFAULT_SUPABASE_ANON_KEY, DEFAULT_SUPABASE_URL } from './config';

/**
 * Supabase клиенті. Браузерде тек публикалық URL және anon key қолданылады.
 * service_role кілті тек Edge Function ішінде (сервер жағында) болады.
 */
const URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || DEFAULT_SUPABASE_URL;
const KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || DEFAULT_SUPABASE_ANON_KEY;

export const supabaseConfigured = !!(URL && KEY && !URL.includes('YOUR-PROJECT'));

let client: SupabaseClient | null = null;
export function sb(): SupabaseClient {
  if (!supabaseConfigured) throw new Error('Supabase is not configured');
  if (!client) client = createClient(URL!, KEY!, { auth: { persistSession: true, autoRefreshToken: true } });
  return client;
}

export interface RoomRow {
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
  is_public?: boolean;
  created_at: string;
  updated_at: string;
}

export async function ensureSession(): Promise<string> {
  const { data } = await sb().auth.getSession();
  if (data.session) return data.session.user.id;
  const { data: d2, error } = await sb().auth.signInAnonymously();
  if (error || !d2.user) throw new Error(error?.message ?? 'anonymous sign-in failed');
  return d2.user.id;
}

export class GameApiError extends Error {
  constructor(
    public code: string,
    message?: string,
  ) {
    super(message ?? code);
  }
}

let serverOffset = 0;
/** Сервер уақыты мен жергілікті уақыт айырмасы (таймер үшін). */
export const serverNow = () => Date.now() + serverOffset;

type Action =
  | { action: 'create'; name: string; avatar: string; timeMs: number | null; isPublic?: boolean }
  | { action: 'ping'; roomId: string }
  | { action: 'join'; code: string; name: string; avatar: string }
  | { action: 'profile'; roomId: string; name: string; avatar: string }
  | { action: 'ready'; roomId: string; ready: boolean }
  | { action: 'move'; roomId: string; pit: number; moveId: string; expectedVersion: number }
  | { action: 'timeout'; roomId: string }
  | { action: 'resign'; roomId: string }
  | { action: 'rematch'; roomId: string }
  | { action: 'leave'; roomId: string };

export async function callGame(body: Action): Promise<RoomRow> {
  const { data, error } = await sb().functions.invoke('game', { body });
  if (error) {
    let code = 'network';
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx && typeof ctx.json === 'function') {
        const j = await ctx.json();
        code = j.error ?? code;
      }
    } catch {
      /* ignore */
    }
    throw new GameApiError(code, error.message);
  }
  if (data?.serverNow) serverOffset = data.serverNow - Date.now();
  return data.room as RoomRow;
}

/** Лоббидегі ашық бөлме (сервер тек қауіпсіз өрістерді береді). */
export interface PublicRoom {
  code: string;
  hostName: string;
  hostAvatar: string;
  timeMs: number | null;
  createdAt: string;
  mine: boolean;
}

export async function listPublicRooms(): Promise<PublicRoom[]> {
  const { data, error } = await sb().functions.invoke('game', { body: { action: 'list' } });
  if (error) throw new GameApiError('network', error.message);
  if (data?.serverNow) serverOffset = data.serverNow - Date.now();
  return (data?.rooms ?? []) as PublicRoom[];
}

export async function fetchRoom(roomId: string): Promise<RoomRow | null> {
  const { data, error } = await sb().from('rooms').select('*').eq('id', roomId).maybeSingle();
  if (error) throw error;
  return data as RoomRow | null;
}

export function newMoveId(): string {
  return crypto.randomUUID();
}
