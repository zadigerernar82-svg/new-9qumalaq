import * as THREE from 'three';

/** Процедуралық текстуралар (сыртқы сурет файлдары қажет емес). */
const cache = new Map<string, THREE.Texture>();

function make(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  cache.set(key, t);
  return t;
}

function rand(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

export function woodTexture(base = '#9a6438', dark = '#6e4224', key = 'wood') {
  return make(key, 512, 256, (g, w, h) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    const r = rand(7);
    for (let i = 0; i < 70; i++) {
      const y = r() * h;
      g.strokeStyle = dark;
      g.globalAlpha = 0.08 + r() * 0.18;
      g.lineWidth = 1 + r() * 3;
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x / 60 + i) * 4 + (r() - 0.5) * 2);
      g.stroke();
    }
    g.globalAlpha = 1;
  });
}

export function plankTexture() {
  const t = make('planks', 512, 512, (g, w, h) => {
    const r = rand(3);
    const rows = 8;
    for (let i = 0; i < rows; i++) {
      const tone = 120 + Math.floor(r() * 30);
      g.fillStyle = `rgb(${tone + 40},${tone - 5},${tone - 45})`;
      g.fillRect(0, (i * h) / rows, w, h / rows);
      g.fillStyle = 'rgba(40,20,10,0.5)';
      g.fillRect(0, (i * h) / rows, w, 2);
      const cut = r() * w;
      g.fillRect(cut, (i * h) / rows, 2, h / rows);
      for (let k = 0; k < 10; k++) {
        g.strokeStyle = 'rgba(60,30,10,0.15)';
        g.beginPath();
        const y = (i * h) / rows + r() * (h / rows);
        g.moveTo(0, y);
        g.lineTo(w, y + (r() - 0.5) * 6);
        g.stroke();
      }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 4);
  return t;
}

/** Қазақы ою-өрнек мотиві (қошқар мүйіз стилизациясы). */
function ram(g: CanvasRenderingContext2D, x: number, y: number, s: number, color: string, lw: number) {
  g.strokeStyle = color;
  g.lineWidth = lw;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x, y + s * 0.5);
  g.lineTo(x, y);
  g.bezierCurveTo(x, y - s * 0.6, x - s * 0.9, y - s * 0.6, x - s * 0.8, y - s * 0.1);
  g.bezierCurveTo(x - s * 0.7, y + s * 0.25, x - s * 0.3, y + s * 0.15, x - s * 0.35, y - s * 0.1);
  g.moveTo(x, y);
  g.bezierCurveTo(x, y - s * 0.6, x + s * 0.9, y - s * 0.6, x + s * 0.8, y - s * 0.1);
  g.bezierCurveTo(x + s * 0.7, y + s * 0.25, x + s * 0.3, y + s * 0.15, x + s * 0.35, y - s * 0.1);
  g.stroke();
}

export function carpetTexture() {
  return make('carpet', 1024, 640, (g, w, h) => {
    g.fillStyle = '#7d2525';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#1f4f3f';
    g.fillRect(40, 40, w - 80, h - 80);
    g.fillStyle = '#8e2d2a';
    g.fillRect(90, 90, w - 180, h - 180);
    g.strokeStyle = '#e0b153';
    g.lineWidth = 6;
    g.strokeRect(60, 60, w - 120, h - 120);
    g.strokeRect(100, 100, w - 200, h - 200);
    for (let x = 140; x < w - 100; x += 90) {
      ram(g, x, 78, 22, '#f0d79a', 4);
      ram(g, x, h - 70, 22, '#f0d79a', 4);
    }
    // орталық медальон
    g.save();
    g.translate(w / 2, h / 2);
    for (let i = 0; i < 4; i++) {
      g.rotate(Math.PI / 2);
      ram(g, 0, -60, 70, '#e0b153', 9);
    }
    g.restore();
    g.fillStyle = '#e0b153';
    g.beginPath();
    g.arc(w / 2, h / 2, 26, 0, Math.PI * 2);
    g.fill();
    for (const [cx, cy] of [
      [260, h / 2],
      [w - 260, h / 2],
    ]) {
      g.save();
      g.translate(cx, cy);
      for (let i = 0; i < 4; i++) {
        g.rotate(Math.PI / 2);
        ram(g, 0, -30, 40, '#f3ead8', 6);
      }
      g.restore();
    }
  });
}

export function tapestryTexture() {
  return make('tapestry', 512, 768, (g, w, h) => {
    g.fillStyle = '#1f4f3f';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#e0b153';
    g.lineWidth = 8;
    g.strokeRect(24, 24, w - 48, h - 48);
    for (let y = 120; y < h - 80; y += 150) ram(g, w / 2, y, 90, '#e0b153', 10);
    for (let y = 70; y < h - 40; y += 75) {
      ram(g, 60, y, 18, '#c8553d', 4);
      ram(g, w - 60, y, 18, '#c8553d', 4);
    }
  });
}

export function ornamentStrip() {
  const t = make('strip', 512, 64, (g, w, h) => {
    g.fillStyle = '#5a3418';
    g.fillRect(0, 0, w, h);
    for (let x = 32; x < w; x += 64) ram(g, x, h * 0.62, 16, '#e7be62', 4);
  });
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.set(6, 1);
  return t;
}
