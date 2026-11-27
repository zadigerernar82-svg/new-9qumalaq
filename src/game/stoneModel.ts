/**
 * 162 құмалақтың әрқайсысының орналасқан жері. Анимация engine берген
 * оқиғаларды (events) осы модельге қадам-қадаммен қолданады; 3D және 2D
 * көріністер құмалақ сандарын осы модельден алады.
 */
import { PIT_COUNT, TOTAL_STONES, type GameEvent } from '../engine/rules';

export const KAZAN = [18, 19] as const;
export const HAND = 20;
export const LOC_COUNT = 21;

export class StoneModel {
  /** loc[i] — i-құмалақтың орны: 0..17 отау, 18/19 қазан, 20 «қолда». */
  loc = new Int16Array(TOTAL_STONES);
  /** Орынға түскен реті — бір отаудағы құмалақтардың қабаттасуы үшін. */
  seq = new Int32Array(TOTAL_STONES);
  private counter = 0;

  static fromCounts(pits: readonly number[], kazans: readonly number[]): StoneModel {
    const m = new StoneModel();
    m.setCounts(pits, kazans);
    return m;
  }

  setCounts(pits: readonly number[], kazans: readonly number[]) {
    let i = 0;
    const put = (loc: number, n: number) => {
      for (let k = 0; k < n && i < TOTAL_STONES; k++, i++) {
        this.loc[i] = loc;
        this.seq[i] = this.counter++;
      }
    };
    for (let p = 0; p < PIT_COUNT; p++) put(p, pits[p]);
    put(KAZAN[0], kazans[0]);
    put(KAZAN[1], kazans[1]);
    while (i < TOTAL_STONES) put(KAZAN[0], 1);
  }

  counts(): number[] {
    const c = new Array(LOC_COUNT).fill(0);
    for (let i = 0; i < TOTAL_STONES; i++) c[this.loc[i]]++;
    return c;
  }

  pits(): number[] {
    return this.counts().slice(0, PIT_COUNT);
  }

  kazans(): [number, number] {
    const c = this.counts();
    return [c[KAZAN[0]], c[KAZAN[1]]];
  }

  private move(stone: number, to: number) {
    this.loc[stone] = to;
    this.seq[stone] = this.counter++;
  }

  private moveAll(from: number, to: number) {
    for (let i = 0; i < TOTAL_STONES; i++) if (this.loc[i] === from) this.move(i, to);
  }

  private moveOne(from: number, to: number) {
    // соңғы түскенін емес, ең алғашқысын алу — табиғи көрінеді
    let best = -1;
    for (let i = 0; i < TOTAL_STONES; i++) {
      if (this.loc[i] === from && (best < 0 || this.seq[i] < this.seq[best])) best = i;
    }
    if (best >= 0) this.move(best, to);
  }

  apply(e: GameEvent) {
    switch (e.type) {
      case 'pickup':
        this.moveAll(e.from, HAND);
        break;
      case 'sow':
        this.moveOne(HAND, e.to);
        break;
      case 'toTuzdyk':
        this.moveOne(HAND, KAZAN[e.owner]);
        break;
      case 'capture':
      case 'tuzdyk':
        this.moveAll(e.pit, KAZAN[e.player]);
        break;
      case 'atsyrau':
        for (const f of e.from) this.moveAll(f, KAZAN[e.player]);
        break;
      case 'gameOver':
        break;
    }
  }

  /** Беделді күйге ең аз қозғалыспен сәйкестендіру (қауіпсіздік үшін). */
  syncTo(pits: readonly number[], kazans: readonly number[]) {
    const want = [...pits, kazans[0], kazans[1], 0];
    const have = this.counts();
    const deficits: number[] = [];
    for (let l = 0; l < LOC_COUNT; l++) for (let k = have[l]; k < want[l]; k++) deficits.push(l);
    if (!deficits.length) return;
    for (let i = 0; i < TOTAL_STONES && deficits.length; i++) {
      const l = this.loc[i];
      if (have[l] > want[l]) {
        have[l]--;
        this.move(i, deficits.pop()!);
      }
    }
  }

  /** Әр құмалақтың өз орнындағы реттік нөмірі (3D слот есептеу үшін). */
  ranks(): Int16Array {
    const order = Array.from({ length: TOTAL_STONES }, (_, i) => i).sort((a, b) => this.seq[a] - this.seq[b]);
    const next = new Int16Array(LOC_COUNT);
    const r = new Int16Array(TOTAL_STONES);
    for (const i of order) r[i] = next[this.loc[i]]++;
    return r;
  }
}
