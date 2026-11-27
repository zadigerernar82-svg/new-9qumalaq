// PWA PNG иконкаларын жасау және 3D сахнаның скриншоттарын түсіру.
// Қолдану: (бір терминалда) npm run dev  →  node scripts/shots.mjs [baseUrl]
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const base = process.argv[2] ?? 'http://localhost:5173';
const out = resolve(root, 'docs/screenshots');
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'msedge', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

// 1) иконкалар
const svg = readFileSync(resolve(root, 'public/icon.svg'), 'utf8');
for (const size of [192, 512]) {
  const p = await browser.newPage({ viewport: { width: size, height: size } });
  await p.setContent(`<html><body style="margin:0">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
  await p.screenshot({ path: resolve(root, `public/icon-${size}.png`), omitBackground: true });
  await p.close();
}

// 2) скриншоттар
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
await page.addInitScript(() => {
  if (!sessionStorage.getItem('b')) {
    localStorage.clear();
    localStorage.setItem('tq.settings', JSON.stringify({ lang: 'kk', sound: false, graphics: 'medium', reducedMotion: false }));
    sessionStorage.setItem('b', '1');
  }
});
await page.goto(base);
await page.waitForTimeout(4000);
await page.screenshot({ path: resolve(out, '01-menu.png') });
await page.getByTestId('menu-local').click();
await page.getByTestId('name-0').fill('Әлішер');
await page.getByTestId('p0-char-arman').click();
await page.getByTestId('name-1').fill('Аружан');
await page.getByTestId('p1-char-aruzhan').click();
await page.getByTestId('start-game').click();
await page.waitForTimeout(2600);
await page.screenshot({ path: resolve(out, '02-intro-names.png') });
await page.waitForTimeout(3500);
const skip = page.getByTestId('skip-intro');
if (await skip.isVisible()) await skip.click();
await page.waitForTimeout(2500);
await page.screenshot({ path: resolve(out, '03-board-top.png') });
await page.keyboard.press('7');
await page.waitForTimeout(900);
await page.screenshot({ path: resolve(out, '04-sowing.png') });
await page.waitForTimeout(2500);
await page.screenshot({ path: resolve(out, '05-capture.png') });
await page.getByTestId('cam-p1').click();
await page.waitForTimeout(2000);
await page.screenshot({ path: resolve(out, '06-player-view.png') });
await page.getByTestId('cam-overview').click();
await page.waitForTimeout(2000);
await page.screenshot({ path: resolve(out, '07-overview.png') });

try {
const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
await phone.goto(base);
await phone.waitForTimeout(3000);
await phone.screenshot({ path: resolve(out, '08-phone-menu.png'), timeout: 60000 });
} catch (e) {
  console.warn('phone screenshot skipped:', e.message.split('\n')[0]);
}
await browser.close();
console.log('saved →', out);
