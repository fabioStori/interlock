import { expect, test, type CDPSession, type Page } from '@playwright/test';

const UP = { width: 390, height: 760 }, SIDE = { width: 760, height: 360 };
test.use({ viewport: UP, hasTouch: true, isMobile: true });
test.describe.configure({ timeout: 90000 });

const open = async (page: Page, query: string) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${m.text()} ${m.location().url}`); });
  await page.addInitScript(() => { localStorage.setItem('interlock.taught', 'true'); localStorage.setItem('interlock.arcadeSkip', 'true'); if (!localStorage.getItem('interlock.settings')) localStorage.setItem('interlock.settings', '{"lessons":false}'); });
  await page.goto('/' + query);
  await page.waitForFunction(() => '__game' in window);
  return errors;
};
const started = async (page: Page) => { await page.waitForFunction(() => { const g = (window as any).__game; return g.round && g.view.round === g.round && !g.view.blocked && !g.round.over; }); await page.waitForTimeout(900); };
const state = (page: Page) => page.evaluate(() => { const { round: r, run, view: v } = (window as any).__game; return { score: r.score, mistakes: r.mistakes, loose: r.loose().length, boosters: run.boosters.length, cell: v.cellPx }; });
const touch = (cdp: CDPSession, type: string, x = 0, y = 0) => cdp.send('Input.dispatchTouchEvent', { type: type as any, touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : [{ x, y }] });
/** Drags the first loose piece by finger until the piece itself is over its place. The last 46 px are the piece rising over the finger. */
const slam = async (page: Page, cdp: CDPSession, end = 'touchEnd') => {
  const [a, b] = await page.evaluate(() => { const { round: r, view: v } = (window as any).__game, p = r.loose()[0].members[0]; return [v.screen(p, false), v.screen(p, true)]; });
  await touch(cdp, 'touchStart', a.x, a.y);
  for (let i = 1; i <= 10; i++) { await touch(cdp, 'touchMove', a.x + (b.x - a.x) * i / 10, a.y + (b.y + 46 - a.y) * i / 10); await page.waitForTimeout(16); }
  await touch(cdp, end);
  await page.waitForTimeout(300);
};
/** Every loose piece, between the bars and inside the screen. */
const onTable = (page: Page) => page.evaluate(() => {
  const { round: r, view: v } = (window as any).__game, half = v.cellPx / 2;
  return r.loose().flatMap((c: any) => c.members).filter((p: number) => { const s = v.screen(p, false), e = document.elementFromPoint(s.x, s.y); return s.x < half - 2 || s.x > innerWidth - half + 2 || s.y < half - 2 || s.y > innerHeight - half + 2 || e?.tagName !== 'CANVAS'; }).length;
});
const strays = (page: Page) => page.evaluate(() => [...document.querySelectorAll('#hud > *, #plaque, #tools, .chip, #curios, #boosters')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && (b.left < -1 || b.top < -1 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1); }).map((e) => e.id || e.className));

test('upright: everything fits, a finger slams, and letting the system take the touch costs nothing', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'CDP touch injection is Chromium-only.');
  for (const look of ['monet', 'vangogh', 'hokusai', 'seurat', 'cezanne', 'vermeer', 'mine']) {
    const errors = await open(page, `?seed=7&auto&look=${look}&curios=glue,block,hot,table,net&boosters=wand,ice,knife`);
    await started(page);
    expect(await page.evaluate(() => document.body.classList.contains('phone'))).toBe(true);
    expect(await strays(page)).toEqual([]);
    expect(await onTable(page)).toBe(0);
    expect(errors).toEqual([]);
  }
  const cdp = await context.newCDPSession(page), before = await state(page);
  await slam(page, cdp, 'touchCancel');
  expect(await state(page)).toMatchObject({ score: 0, mistakes: 0, loose: before.loose });
  await slam(page, cdp);
  const after = await state(page);
  expect(after.mistakes).toBe(0);
  expect(after.score).toBeGreaterThan(0);
});

test('holding a card shows what it does, a tap uses it, and a tap enlarges the painting', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'CDP touch injection is Chromium-only.');
  await open(page, '?seed=7&auto&curios=glue&boosters=wand,ice');
  await started(page);
  const cdp = await context.newCDPSession(page), b = (await page.locator('#boosters .chip').first().boundingBox())!;
  await touch(cdp, 'touchStart', b.x + 12, b.y + 12);
  await page.waitForTimeout(500);
  await expect(page.locator('#boosters .chip .tip').first()).toBeVisible();
  await touch(cdp, 'touchEnd');
  await page.waitForTimeout(200);
  expect((await state(page)).boosters).toBe(2);
  await page.tap('#curios .chip:not(.empty)');
  await expect(page.locator('#curios .chip .tip').first()).toBeVisible();
  await page.locator('#boosters .chip').nth(1).tap();
  await page.waitForTimeout(200);
  expect((await state(page)).boosters).toBe(1);
  await page.tap('#reference');
  await expect(page.locator('#reference')).toHaveClass(/big/);
  expect((await page.locator('#reference').boundingBox())!.width).toBeGreaterThan(340);
  await page.touchscreen.tap(195, 380);
  await expect(page.locator('#reference')).not.toHaveClass(/big/);
});

test('turning the phone in mid-game keeps the game and every piece', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'CDP touch injection is Chromium-only.');
  const errors = await open(page, '?seed=7&auto');
  await started(page);
  const cdp = await context.newCDPSession(page);
  await slam(page, cdp);
  const a = await state(page);
  for (const size of [SIDE, UP, SIDE, UP]) {
    await page.setViewportSize(size);
    await page.waitForTimeout(700);
    expect(await onTable(page)).toBe(0);
    expect(await strays(page)).toEqual([]);
    expect(await state(page)).toMatchObject({ score: a.score, mistakes: 0, loose: a.loose });
  }
  await slam(page, cdp);
  expect((await state(page)).score).toBeGreaterThan(a.score);
  expect(errors).toEqual([]);
});

test('the same game on a phone as on a computer', async ({ page, browser }) => {
  const facts = (p: Page) => p.evaluate(() => { const r = (window as any).__game.round; return JSON.stringify([r.clock, r.target, r.mods, r.layout.cells, r.board.rows, r.board.cols, r.loose().map((c: any) => c.members)]); });
  for (const q of ['?seed=7&auto', '?seed=7&auto&round=8']) {
    await open(page, q);
    await started(page);
    const desk = await browser.newPage({ viewport: { width: 1280, height: 800 }, hasTouch: false, isMobile: false, baseURL: 'http://localhost:5199' });
    await open(desk, q);
    await started(desk);
    expect(await desk.evaluate(() => document.body.className)).not.toMatch(/phone|short|touch/);
    expect(await facts(page)).toBe(await facts(desk));
    console.log(q, 'cell', (await state(page)).cell);
    await desk.close();
  }
});

test('the largest board and the smallest phone: pieces stay large enough to touch', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await open(page, '?seed=7&mode=custom');
  const size = page.locator('#card select').nth(1);
  await size.selectOption({ index: (await size.locator('option').count()) - 1 });
  await page.tap('#go');
  await started(page);
  const s = await state(page);
  console.log('largest board', JSON.stringify(s));
  expect(s.cell).toBeGreaterThan(26);
  expect(await onTable(page)).toBe(0);
  await page.screenshot({ path: 'test-results/phone-largest.png' });
});

test('picture lessons on a phone: the card once a door is chosen, and the plate opens the rules while playing', async ({ page }) => {
  await page.addInitScript(() => { if (!localStorage.getItem('interlock.settings')) localStorage.setItem('interlock.settings', '{"lessons":true}'); });
  const errors = await open(page, '?seed=11&auto=campaign');
  await page.tap('[data-door="0"]');
  await page.waitForSelector('#lesson-ok');
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/p-lessons.png' });
  await page.tap('#lesson-ok');
  await started(page);
  await page.tap('#plate');
  await expect(page.locator('#card details.lessons[open] .lesson').first()).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/p-plate.png' });
  expect(errors).toEqual([]);
});

test('Arcade between rounds on a phone: four picks one under another, all on the screen, and a tap starts the next round', async ({ page }) => {
  const errors = await open(page, '?seed=7&auto=1&curios=glue,block,hot&boosters=knife');
  await started(page);
  await page.evaluate(() => { const g = (window as any).__game; g.round.targetHit = true; g.view.onEvents(g.round.close()); });
  await expect(page.locator('[data-pick]')).toHaveCount(4, { timeout: 5000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/phone-picks.png' });
  const boxes = await page.locator('[data-pick]').evaluateAll((els) => els.map((e) => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, r: b.right, b: b.bottom }; }));
  for (let i = 1; i < 4; i++) expect(boxes[i]!.y).toBeGreaterThan(boxes[i - 1]!.b - 1);
  for (const b of boxes) { expect(b.x).toBeGreaterThanOrEqual(0); expect(b.r).toBeLessThanOrEqual(UP.width); expect(b.b).toBeLessThanOrEqual(UP.height); }
  await page.setViewportSize(SIDE);
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/phone-picks-side.png' });
  await page.setViewportSize(UP);
  await page.waitForTimeout(300);
  await page.locator('[data-pick]').nth(3).tap();
  await started(page);
  expect(await page.evaluate(() => (window as any).__game.run.index)).toBe(1);
  expect(errors).toEqual([]);
});
