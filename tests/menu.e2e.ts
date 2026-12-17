import { expect, test, type Page } from '@playwright/test';

const PHONE = { width: 390, height: 760 }, SIDE = { width: 760, height: 360 }, DESK = { width: 1280, height: 800 };
/** The card lands with a scale: measure it once it has. */
const settled = (page: Page) => page.waitForFunction(() => !document.getElementById('card')!.getAnimations({ subtree: true }).length);
const open = async (page: Page, settings = '{"lessons":false}') => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${m.text()} ${m.location().url}`); });
  await page.addInitScript((s) => { localStorage.setItem('interlock.taught', 'true'); localStorage.setItem('interlock.arcadeSkip', 'true'); if (s && !localStorage.getItem('interlock.settings')) localStorage.setItem('interlock.settings', s); }, settings);
  await page.goto('/?seed=5');
  await page.waitForFunction(() => '__game' in window);
  await settled(page);
  return errors;
};
const started = (page: Page) => page.waitForFunction(() => { const g = (window as any).__game; return g.round && g.view.round === g.round && !g.view.blocked && !g.round.over; });
/** A campaign begun and left from the pause, so the menu has one to continue. */
const saveOne = async (page: Page) => {
  await page.click('#campaign');
  await page.click('#go');
  await page.click('[data-door="0"]');
  await started(page);
  await page.click('#pause');
  await page.click('#quit');
  await page.waitForSelector('#campaign');
  await settled(page);
};
/** Every button of the menu inside the screen, none on top of another. */
const laidOut = (page: Page) => page.evaluate(() => {
  const bs = [...document.querySelectorAll<HTMLElement>('#card button, .menu-home button')].filter((b) => b.offsetParent).map((b) => ({ id: b.id || b.textContent, r: b.getBoundingClientRect() }));
  const out = bs.filter(({ r }) => r.left < 0 || r.right > innerWidth + 1 || r.top < 0 || r.bottom > innerHeight + 1).map((b) => b.id);
  const over: string[] = [];
  for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
    const a = bs[i]!.r, b = bs[j]!.r;
    if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) over.push(`${bs[i]!.id} / ${bs[j]!.id}`);
  }
  return { out, over };
});

test('the menu takes the colours of the look worn', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('interlock.looks', JSON.stringify({ bosses: 9, look: 'vermeer' })));
  const errors = await open(page);
  expect(await page.evaluate(() => document.body.dataset.worn)).toBe('vermeer');
  await page.screenshot({ path: 'test-results/m-desk-look.png' });
  await page.setViewportSize(PHONE);
  await page.waitForTimeout(300);
  expect(await laidOut(page)).toEqual({ out: [], over: [] });
  await page.screenshot({ path: 'test-results/m-phone-look.png' });
  expect(errors).toEqual([]);
});

for (const [name, size] of [['desk', DESK], ['phone', PHONE], ['side', SIDE]] as const) {
  test(`the menu on a ${name}: every way to play and every page on it, no museum, a saved campaign continued`, async ({ page }) => {
    await page.setViewportSize(size);
    const errors = await open(page);
    for (const id of ['#campaign', '#ledger', '#arcade', '#daily', '#duo', '#custom', '#hall', '#looks', '#patches', '#prefs', '.menu-home [data-guide]']) await expect(page.locator(id)).toHaveCount(1);
    // the museum, Restoration, the letters and the gallery talk are put away (v0.106)
    await expect(page.locator('#museum-visit, #home-restore, #home-letters, #home-board, #museum-world, #restore-strip')).toHaveCount(0);
    expect(await page.locator('.menu-home').textContent()).not.toMatch(/museum|restor|letter|cellar/i);
    // the menu fits the screen: nothing scrolls
    expect(await page.evaluate(() => { const h = document.querySelector('.menu-home')!; return h.scrollHeight <= h.clientHeight + 1 && document.documentElement.scrollHeight <= innerHeight; })).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
    expect(await laidOut(page)).toEqual({ out: [], over: [] });
    await page.screenshot({ path: `test-results/m-${name}-fresh.png`, fullPage: true });
    await saveOne(page);
    await expect(page.locator('#campaign')).toContainText('Continue the campaign');
    await expect(page.locator('.home-hero')).toContainText('painting 1 of 10');
    expect(await laidOut(page)).toEqual({ out: [], over: [] });
    await page.screenshot({ path: `test-results/m-${name}-saved.png`, fullPage: true });
    expect(errors).toEqual([]);
  });
}

test('Your progress holds the route, the paintbox, the gallery and the collections, and comes back', async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator('#ledger')).toContainText(/Paintbox \d+ of 30 · Step 0 of 8/);
  await page.click('#ledger');
  await expect(page.locator('#card h2')).toHaveText('Your progress');
  await expect(page.locator('.next-steps')).toContainText('Ladder');
  await page.click('#to-board');
  await expect(page.locator('#card h2')).toHaveText('Collections');
  await expect(page.locator('#card')).not.toContainText(/room|museum|hall/i);
  await page.click('#back');
  await page.click('#to-hall');
  await expect(page.locator('#card h2')).toHaveText('Gallery');
  await page.click('#home');
  await expect(page.locator('#card h2')).toHaveText('Your progress');
  await page.click('#book');
  await page.click('#home');
  await page.click('#home');
  await expect(page.locator('#overlay')).toBeHidden();
  await expect(page.locator('#campaign')).toBeVisible();
  expect(errors).toEqual([]);
});

test.describe('on a touch phone', () => {
  test.use({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
  test('the paintbox, gallery and collections words of Your progress are each a 44 px target', async ({ page }) => {
    const errors = await open(page, '{"lessons":false,"text":1.3}');
    await page.tap('#ledger');
    await settled(page);
    const boxes = await page.locator('.next-steps .link').evaluateAll((ls) => ls.map((l) => { const r = l.getBoundingClientRect(); return { id: l.id, w: r.width, h: r.height, top: r.top, bottom: r.bottom }; }));
    expect(boxes.map((b) => b.id)).toEqual(['book', 'to-hall', 'to-board']);
    for (const b of boxes) expect(Math.min(b.w, b.h), b.id).toBeGreaterThanOrEqual(44);
    for (let i = 1; i < boxes.length; i++) expect(boxes[i]!.top, `${boxes[i]!.id} under ${boxes[i - 1]!.id}`).toBeGreaterThanOrEqual(boxes[i - 1]!.bottom + 4);
    await page.tap('#to-hall');
    await expect(page.locator('#card h2')).toHaveText('Gallery');
    expect(errors).toEqual([]);
  });
});

test('the music starts off, and the settings say so', async ({ page }) => {
  const errors = await open(page, '');
  await page.click('#prefs');
  await expect(page.locator('#card input[data-set="music"]')).toHaveValue('0');
  await expect(page.locator('#card input[data-set="all"]')).toHaveValue('100');
  await page.click('#home');
  await page.click('#arcade');
  await started(page);
  expect(await page.evaluate(() => (window as any).__game.music.state.playing)).toBe(false);
  expect(errors).toEqual([]);
});

test('settings during a painting pause it, and the pause card opens the settings too', async ({ page }) => {
  await page.setViewportSize(DESK);
  const errors = await open(page);
  await page.click('#arcade');
  await started(page);
  await page.evaluate(() => { (window as any).__game.round.running = true; });
  await page.waitForTimeout(300);
  // the gear beside the table: the clock stops, the table is covered, the settings show
  await page.click('#settings');
  await expect(page.locator('#card h2')).toHaveText('Settings');
  await expect(page.locator('#overlay')).toHaveClass(/solid/);
  await expect(page.locator('#card .prefs-paused')).toContainText('Paused');
  const clock = await page.evaluate(() => (window as any).__game.round.clock);
  await page.waitForTimeout(1200);
  expect(await page.evaluate(() => (window as any).__game.round.clock)).toBe(clock);
  expect(await laidOut(page)).toEqual({ out: [], over: [] });
  await page.screenshot({ path: 'test-results/m-settings-paused.png' });
  // Back goes to the pause card, which has its own Settings button
  await page.click('#prefs-done');
  await expect(page.locator('#card h2')).toHaveText('Paused');
  await expect(page.locator('#pause-prefs')).toBeVisible();
  await page.click('#pause-prefs');
  await expect(page.locator('#card h2')).toHaveText('Settings');
  await page.click('#go');
  await expect(page.locator('#overlay')).toBeHidden();
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => (window as any).__game.round.clock)).toBeLessThan(clock);
  expect(errors).toEqual([]);
});

test('the cursor can be the computer’s own pointer', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'the painted hand follows a mouse that hovers; WebKit here reports none');
  const errors = await open(page);
  await page.mouse.move(400, 300);
  await page.mouse.move(420, 320);
  await expect(page.locator('html.painted-hand')).toHaveCount(1);
  await page.click('#prefs');
  await page.click('label:has(input[data-set="cursor"][value="system"])');
  await expect(page.locator('#painted-hand')).toHaveCount(0);
  await expect(page.locator('html.painted-hand')).toHaveCount(0);
  // kept between visits
  await page.reload();
  await page.waitForFunction(() => '__game' in window);
  await page.mouse.move(430, 330);
  await expect(page.locator('#painted-hand')).toHaveCount(0);
  await page.click('#prefs');
  await page.click('label:has(input[data-set="cursor"][value="hand"])');
  await page.mouse.move(400, 300);
  await expect(page.locator('#painted-hand')).toHaveCount(1);
  expect(errors).toEqual([]);
});
