import type { GameState } from '../engine/rules';
import { getLegalMoves } from '../engine/rules';
import type { BotLevel } from './search';
import type { BotRequest, BotResponse } from './bot.worker';

export const BOT_TIME_MS: Record<BotLevel, number> = { easy: 0, medium: 0, hard: 1500 };
/** Ботты табиғирақ көрсету үшін ең аз «ойлану» уақыты. */
export const BOT_MIN_THINK_MS: Record<BotLevel, number> = { easy: 600, medium: 700, hard: 400 };

type WithoutId<T> = T extends unknown ? Omit<T, 'id'> : never;

type Pending = { resolve: (r: Extract<BotResponse, { ok: true }>) => void; reject: (e: Error) => void };

/** Web Worker-ді орап тұратын клиент. UI ағыны ешқашан бөгелмейді. */
export class BotClient {
  private worker: Worker | null = null;
  private seq = 0;
  private pending = new Map<number, Pending>();

  private ensure(): Worker {
    if (!this.worker) {
      this.worker = new Worker(new URL('./bot.worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (ev: MessageEvent<BotResponse>) => {
        const p = this.pending.get(ev.data.id);
        if (!p) return;
        this.pending.delete(ev.data.id);
        if (ev.data.ok) p.resolve(ev.data);
        else p.reject(new Error(ev.data.error));
      };
      this.worker.onerror = (e) => {
        for (const p of this.pending.values()) p.reject(new Error(e.message));
        this.pending.clear();
        this.worker?.terminate();
        this.worker = null;
      };
    }
    return this.worker;
  }

  private request(req: WithoutId<BotRequest>): Promise<Extract<BotResponse, { ok: true }>> {
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ensure().postMessage({ ...req, id } as BotRequest);
    });
  }

  async move(state: GameState, level: BotLevel): Promise<number> {
    try {
      const r = await this.request({ kind: 'move', state, level, timeMs: BOT_TIME_MS[level] });
      return r.move;
    } catch {
      // Worker істемесе де заңды жүріс міндетті.
      return getLegalMoves(state)[0];
    }
  }

  hint(state: GameState, timeMs = 500) {
    return this.request({ kind: 'hint', state, timeMs });
  }

  cancelAll() {
    this.pending.clear();
    this.worker?.terminate();
    this.worker = null;
  }
}
