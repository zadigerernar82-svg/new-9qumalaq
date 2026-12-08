// Екі бөлек браузер контекстінде (екі «құрылғы») UI арқылы нақты онлайн ойын.
// Қолдану: npm run dev (.env толтырылған) → node tests/e2e-online/two-players.mjs [baseUrl]
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const base = process.argv[2] ?? 'http://localhost:5173';
const out = resolve('docs/screenshots');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'msedge' });

async function device(name, avatar, viewport) {
  const ctx = await browser.newContext({ viewport });
  await ctx.addInitScript(() => {
    if (!sessionStorage.getItem('b')) {
      localStorage.setItem('tq.settings', JSON.stringify({ lang: 'kk', sound: false, graphics: '2d', reducedMotion: true }));
      sessionStorage.setItem('b', '1');
    }
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log(`[${name}] pageerror`, e.message));
  await page.goto(base);
  await page.getByTestId('menu-online').click();
  await page.getByTestId('online-name').fill(name);
  await page.getByTestId(`on-char-${avatar}`).click();
  return { ctx, page };
}

const step = (m) => console.log('✔', m);

const A = await device('Әлішер', 'arman', { width: 1100, height: 720 });
// «Ашық бөлме» әдепкі бойынша қосулы
if (!(await A.page.getByTestId('public-toggle').isChecked())) await A.page.getByTestId('public-toggle').check();
await A.page.getByTestId('create-room').click();
const code = (await A.page.getByTestId('room-code').locator('b').textContent()).trim();
await A.page.getByTestId('room-kind').filter({ hasText: 'Ашық' }).waitFor({ timeout: 5000 });
step(`ашық бөлме құрылды: ${code}`);

// Екінші құрылғы кодсыз, лоббидегі «Ашық бөлмелер» тізімінен қосылады
const B = await device('Аружан', 'aruzhan', { width: 412, height: 860 });
const joinBtn = B.page.getByTestId(`join-open-${code}`);
await joinBtn.waitFor({ timeout: 15000 });
step('бөлме екінші құрылғының лоббиінде көрінді (кодсыз)');
await joinBtn.click();
await A.page.getByText('Аружан').first().waitFor({ timeout: 15000 });
step('екінші ойыншы тізімнен бір басумен қосылды, есімі бірінші құрылғыда көрінді (Realtime)');

// Толған бөлме лоббиден жоғалады (үшінші құрылғы оны көрмейді)
const C = await device('Бөгде', 'timur', { width: 412, height: 860 });
await C.page.getByTestId('open-rooms').waitFor({ state: 'attached', timeout: 15000 });
await C.page.waitForTimeout(4500);
const stillListed = await C.page.getByTestId(`join-open-${code}`).count();
if (stillListed) throw new Error('толған бөлме лоббиде қалып қойды');
step('толған бөлме үшінші адамның лоббиінен жоғалды');
await C.ctx.close();

await A.page.getByTestId('ready-btn').click();
await B.page.getByTestId('ready-btn').click();
await A.page.locator('.board2d').waitFor({ timeout: 15000 });
try { await B.page.locator('.board2d').waitFor({ timeout: 15000 }); } catch (e) { console.log('B TEXT:', (await B.page.locator('body').innerText()).slice(0, 600)); await B.page.screenshot({ path: resolve(out, 'debug-B.png') }); throw e; }
step('екеуі дайын → ойын басталды');
await A.page.screenshot({ path: resolve(out, '09-online-host.png') });

// Кім бірінші жүретінін анықтау
const aTurn = (await A.page.getByTestId('player-card-0').getAttribute('aria-current')) === 'true';
const [first, second] = aTurn ? [A, B] : [B, A];
const firstSeat = aTurn ? 0 : 1; // host = seat0
const secondSeat = 1 - firstSeat;

// Кезексіз жүріс бұғатталады
await second.page.getByTestId(`pit-${secondSeat * 9}`).click({ force: true });
await second.page.locator('.flash').waitFor({ timeout: 5000 });
step(`кезексіз жүріс қабылданбады: «${(await second.page.locator('.flash').textContent()).trim()}»`);

// 1-жүріс: 7-отау → 10 ұту
await first.page.getByTestId(`pit-${firstSeat * 9 + 6}`).click();
await second.page.getByTestId('history').locator('li').first().waitFor({ timeout: 15000 });
const k = await second.page.getByTestId(`kazan-${firstSeat}`).textContent();
step(`жүріс екінші құрылғыда синхрондалды, қазан: ${k.replace(/\D+/g, ' ').trim()}`);

// 2-жүріс қарсыластан
await second.page.getByTestId(`pit-${secondSeat * 9 + 2}`).click();
await first.page.getByTestId('history').locator('li').nth(1).waitFor({ timeout: 15000 });
step('қарсыластың жауабы бірінші құрылғыда көрінді');

// Қайта қосылу: бетті жаңарту → орын мен күй сақталады
await second.page.reload();
await second.page.getByTestId('menu-online').click().catch(() => undefined);
await second.page.locator('.board2d').waitFor({ timeout: 20000 });
const hist = await second.page.getByTestId('history').locator('li').count();
step(`бетті жаңартқаннан кейін қайта қосылды, тарих сақталды (${hist} жүріс)`);
await B.page.screenshot({ path: resolve(out, '10-online-phone.png') });

// Тапсыру → реванш екі жақ келіскенде ғана
await first.page.getByRole('button', { name: /Тапсыру/ }).click();
await first.page.getByTestId('confirm-yes').click();
await second.page.getByTestId('result').waitFor({ timeout: 15000 });
step('тапсыру → екі құрылғыда нәтиже терезесі');
await A.page.getByRole('button', { name: /Реванш/ }).click();
await B.page.getByRole('button', { name: /Реванш/ }).click();
await A.page.waitForFunction(() => !document.querySelector('[data-testid=result]'), null, { timeout: 15000 });
const histAfter = await A.page.getByTestId('history').locator('li').count();
step(`реванш басталды (тарих: ${histAfter})`);

await browser.close();
console.log('ONLINE_OK');
