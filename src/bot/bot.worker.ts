/// <reference lib="webworker" />
import { findBestMove, suggestMove, type BotLevel } from './search';
import type { GameState } from '../engine/rules';

export type BotRequest =
  | { id: number; kind: 'move'; state: GameState; level: BotLevel; timeMs?: number }
  | { id: number; kind: 'hint'; state: GameState; timeMs?: number };

export type BotResponse =
  | { id: number; ok: true; move: number; score: number; depth: number; nodes: number; timeMs: number; scores?: Record<number, number> }
  | { id: number; ok: false; error: string };

self.onmessage = (ev: MessageEvent<BotRequest>) => {
  const req = ev.data;
  try {
    const r =
      req.kind === 'move'
        ? findBestMove(req.state, { level: req.level, timeMs: req.timeMs })
        : suggestMove(req.state, req.timeMs ?? 400);
    const res: BotResponse = { id: req.id, ok: true, ...r };
    (self as unknown as Worker).postMessage(res);
  } catch (e) {
    (self as unknown as Worker).postMessage({ id: req.id, ok: false, error: String(e) } satisfies BotResponse);
  }
};
