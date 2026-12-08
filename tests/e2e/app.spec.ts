import { expect, test, type Page } from '@playwright/test';

/** Баптауларды бет жүктелмей тұрып орнату. */
async function boot(page: Page, settings: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) {
  await page.addInitScript(
    ([s, x]) => {
      if (!sessionStorage.getItem('booted')) {
        localStorage.clear();
        localStorage.setItem('tq.settings', JSON.stringify({ lang: 'kk', sound: false, reducedMotion: true, ...s }));
        for (const [k, v] of Object.entries(x)) localStorage.setItem(k, JSON.stringify(v));
        sessionStorage.setItem('booted', '1');
      }
    },
    [settings, extra] as const,
  );
  await page.goto('/');
}

async function startLocal(page: Page) {
  await page.getByTestId('menu-local').click();
  await page.getByTestId('name-0').fill('Әлішер');
  await page.getByTestId('name-1').fill('Аружан');
  await page.getByTestId('start-game').click();
}

test('есім енгізбей ойын басталмайды', async ({ page }) => {
  await boot(page, { graphics: '2d' });
  await page.getByTestId('menu-local').click();
  const start = page.getByTestId('start-game');
  await expect(start).toHaveAttribute('aria-disabled', 'true');
  await start.click({ force: true });
  await expect(page.getByText('Есім 2–24 таңбадан тұруы керек').first()).toBeVisible();
  await page.getByTestId('name-0').fill('   ');
  await page.getByTestId('name-1').fill('А');
  await start.click({ force: true });
  await expect(page.locator('.board2d')).toHaveCount(0);
  await expect(start).toHaveAttribute('aria-disabled', 'true');
  // дұрыс есімдермен — басталады
  await page.getByTestId('name-0').fill('Әлішер');
  await page.getByTestId('name-1').fill('Аружан');
  await expect(start).toHaveAttribute('aria-disabled', 'false');
  await start.click();
  await expect(page.locator('.board2d')).toBeVisible();
});

test('персонаж таңдау', async ({ page }) => {
  await boot(page, { graphics: '2d' });
  await page.getByTestId('menu-local').click();
  await page.getByTestId('p0-char-nurlan').click();
  await expect(page.getByTestId('p0-char-nurlan')).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('name-0').fill('Нұрлан');
  await page.getByTestId('name-1').fill('Дана');
  await page.getByTestId('start-game').click();
  await expect(page.getByTestId('player-card-0')).toContainText('Нұрлан');
});

test('бір құрылғыда: отау басу және кезектесу (2D)', async ({ page }) => {
  await boot(page, { graphics: '2d' });
  await startLocal(page);
  await expect(page.getByTestId('player-card-0')).toHaveAttribute('aria-current', 'true');
  await page.getByTestId('pit-6').click();
  await expect(page.getByTestId('kazan-0')).toContainText('10');
  await expect(page.getByTestId('player-card-1')).toHaveAttribute('aria-current', 'true');
  // 1-ойыншының кезегінде 0-ойыншының отауы басылмайды
  await expect(page.getByTestId('pit-0')).toHaveAttribute('aria-disabled', 'true');
  await page.getByTestId('pit-0').click({ force: true });
  await expect(page.locator('.flash')).toContainText('қарсыластың');
  await page.getByTestId('pit-10').click();
  await expect(page.getByTestId('history').locator('li')).toHaveCount(2);
  await expect(page.getByTestId('player-card-0')).toHaveAttribute('aria-current', 'true');
  // Қайта бастау растауды қажет етеді
  await page.getByTestId('restart-btn').click();
  await page.getByTestId('confirm-yes').click();
  await expect(page.getByTestId('history').locator('li')).toHaveCount(0);
});

test('3D: камера тақтаға фокус жасайды, режимдер ауысады', async ({ page }) => {
  await boot(page, { graphics: 'low', reducedMotion: false });
  await startLocal(page);
  const stage = page.locator('[data-camera-mode]');
  await expect(stage).toHaveAttribute('data-camera-mode', 'intro');
  await expect(page.locator('canvas')).toBeVisible();
  await page.getByTestId('skip-intro').click();
  await expect(stage).toHaveAttribute('data-camera-mode', 'top');
  await page.getByTestId('cam-overview').click();
  await expect(stage).toHaveAttribute('data-camera-mode', 'overview');
  await page.getByTestId('cam-p2').click();
  await expect(stage).toHaveAttribute('data-camera-mode', 'p2');
  // пернетақта: 7 → жүріс
  await page.getByTestId('cam-top').click();
  await page.keyboard.press('7');
  await expect(page.getByTestId('history').locator('li')).toHaveCount(1, { timeout: 15000 });
});

for (const level of ['easy', 'medium', 'hard'] as const) {
  test(`бот (${level}) заңды жүріспен жауап береді`, async ({ page }) => {
    await boot(page, { graphics: '2d' });
    await page.getByTestId('menu-bot').click();
    await page.getByTestId('name-0').fill('Тест');
    await page.getByTestId(`level-${level}`).click();
    await page.getByTestId('start-game').click();
    await page.getByTestId('pit-0').click();
    await expect(page.getByTestId('history').locator('li')).toHaveCount(2, { timeout: 20000 });
    await expect(page.getByTestId('player-card-0')).toHaveAttribute('aria-current', 'true');
    // ботқа қарсы undo: адам мен боттың жүрістері бірге қайтарылады
    await page.getByTestId('undo-btn').click();
    await expect(page.getByTestId('history').locator('li')).toHaveCount(0);
  });
}

test('оқу: сабақ прогресі сақталады', async ({ page }) => {
  await boot(page, { graphics: '2d' });
  await page.getByTestId('menu-learn').click();
  await page.getByTestId('lesson-capture').click();
  // қате басу — түсіндірме
  await page.getByTestId('pit-2').click();
  await expect(page.getByTestId('coach-feedback')).toContainText('7');
  await page.getByTestId('pit-6').click();
  await expect(page.getByTestId('coach-feedback')).toContainText('10');
  await page.getByTestId('tut-next').click();
  await page.getByTestId('pit-1').click();
  await page.getByTestId('tut-next').click();
  await expect(page.getByTestId('tut-progress')).toHaveText('1/8');
  await page.reload();
  await page.getByTestId('menu-learn').click();
  await expect(page.getByTestId('tut-progress')).toHaveText('1/8');
});

test('статистика: ойын соңында және шыққанда сақталады, бет жаңарғанда жоғалмайды', async ({ page }) => {
  await boot(page, { graphics: '2d' });
  await startLocal(page);
  // ойынды соңына дейін кездейсоқ заңды жүрістермен ойнау
  for (let i = 0; i < 400; i++) {
    if (await page.getByTestId('result').isVisible().catch(() => false)) break;
    const legal = page.locator('.pit2d.legal');
    const n = await legal.count();
    if (!n) continue;
    await legal.nth(Math.floor(Math.random() * n)).click();
  }
  await expect(page.getByTestId('result')).toBeVisible();
  await page.getByRole('button', { name: 'Мәзірге' }).click();
  // аяқталмаған ойын: бір жүріс жасап, шығу
  await startLocal(page);
  await page.getByTestId('pit-6').click();
  await page.getByTestId('exit-btn').click();
  await page.getByTestId('confirm-yes').click();
  // «сілтемеге қайта кіру»
  await page.reload();
  await page.getByTestId('menu-stats').click();
  await expect(page.getByTestId('stats-total')).toContainText('2');
  await expect(page.getByTestId('stats-players')).toContainText('Әлішер');
  await expect(page.getByTestId('stats-games').locator('li')).toHaveCount(2);
  await expect(page.getByTestId('stats-games')).toContainText('аяқталмаған');
});

test('2D fallback: WebGL жоқ режимде де ойын жұмыс істейді', async ({ page }) => {
  await boot(page, { graphics: '2d' });
  await startLocal(page);
  await expect(page.locator('canvas')).toHaveCount(0);
  await expect(page.locator('.board2d')).toBeVisible();
});

test('онлайн: Supabase-ке қосылып, лобби ашылады', async ({ page }) => {
  await boot(page, { graphics: '2d' });
  await page.getByTestId('menu-online').click();
  await expect(page.getByTestId('online-not-configured')).toHaveCount(0);
  await expect(page.getByTestId('create-room')).toBeVisible({ timeout: 20000 });
});

test('телефон өлшемі: мәзір мен тақта сыяды @mobile', async ({ page }) => {
  await boot(page, { graphics: '2d' });
  await expect(page.getByTestId('menu-local')).toBeVisible();
  await startLocal(page);
  const board = await page.locator('.board2d').boundingBox();
  const vw = page.viewportSize()!.width;
  expect(board!.width).toBeLessThanOrEqual(vw);
  const scrollW = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollW).toBeLessThanOrEqual(vw);
  await page.getByTestId('pit-4').click();
  await expect(page.getByTestId('history').locator('li')).toHaveCount(1);
});
