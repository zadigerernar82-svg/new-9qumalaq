/**
 * Дыбыс эффектілері WebAudio арқылы синтезделеді (сыртқы файл жоқ).
 * AudioContext тек пайдаланушы әрекетінен кейін ашылады — браузердің
 * автоматты дыбыс ережелері бұзылмайды.
 */
let ctx: AudioContext | null = null;
let enabled = true;

export function setSoundEnabled(v: boolean) {
  enabled = v;
}

export function unlockAudio() {
  if (ctx || typeof window === 'undefined') return;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  try {
    ctx = new AC();
  } catch {
    ctx = null;
  }
}

function tone(freq: number, dur: number, type: OscillatorType, gain: number, delay = 0, slide = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq * slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function click(gain: number, freq: number) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const len = Math.floor(ctx.sampleRate * 0.04);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = 3;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t);
}

export type Sfx = 'stone' | 'kazan' | 'tuzdyk' | 'win' | 'error' | 'pickup';

export function playSfx(s: Sfx) {
  if (!enabled || !ctx) return;
  if (ctx.state === 'suspended') void ctx.resume();
  switch (s) {
    case 'pickup':
      click(0.25, 1800);
      break;
    case 'stone':
      click(0.5, 2400 + Math.random() * 800);
      tone(900 + Math.random() * 200, 0.06, 'sine', 0.05);
      break;
    case 'kazan':
      click(0.6, 900);
      tone(220, 0.25, 'triangle', 0.12, 0, 0.6);
      break;
    case 'tuzdyk':
      [660, 880, 1320].forEach((f, i) => tone(f, 0.3, 'sine', 0.1, i * 0.08));
      break;
    case 'win':
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.45, 'triangle', 0.14, i * 0.13));
      break;
    case 'error':
      tone(180, 0.15, 'square', 0.04);
      break;
  }
}
