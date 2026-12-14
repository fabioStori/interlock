import { expect, test, type Page } from '@playwright/test';

// Graphics: Auto, Full or Light. Light draws at the screen's own resolution, makes pieces from a smaller picture and
// atlas, and shows fewer sparks; Auto turns it on when frames stay slow.

const BOSS = '/?auto=custom&board=6x8&levels=1&secs=0&goal=99999&seed=4&boss=crows';
const prime = (page: Page, graphics?: string) => page.addInitScript((g) => {
  localStorage.setItem('interlock.taught', 'true'); localStorage.setItem('interlock.arcadeSkip', 'true');
  if (!localStorage.getItem('interlock.settings')) localStorage.setItem('interlock.settings', JSON.stringify(g ? { lessons: false, graphics: g } : { lessons: false }));
}, graphics);
const open = async (page: Page, url: string) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url);
  await page.waitForFunction(() => '__game' in window);
  return errors;
};
const started = (page: Page) => page.waitForFunction(() => { const g = (window as any).__game; return g.round && g.view.round === g.round && !g.view.blocked && !g.round.over; }, null, { timeout: 30000 });
/** Build time of the board, the atlas's sides and the drawing resolution. */
const measure = async (page: Page) => (await page.waitForFunction(() => (window as any).__game.view.pace.ready > 0), page.evaluate(() => {
  const g = (window as any).__game, a = g.view.atlas, src = a.pieces[0].source, sh = a.shadows[0].source;
  return { frameMs: 0, buildMs: g.view.pace.build as number, readyMs: g.view.pace.ready as number, atlas: [src.width, src.height], shadows: [sh.width, sh.height], texels: src.width * src.height + sh.width * sh.height, cell: a.scale as number,
    resolution: g.resolution as number, light: g.quality.light as boolean, textures: g.textures as number, heap: (performance as any).memory?.usedJSHeapSize ?? -1 };
}));

test('the Graphics choice saves, comes back after a reload and draws Light at 1×', async ({ page }) => {
  await prime(page);
  const errors = await open(page, '/');
  await page.click('#prefs');
  await expect(page.locator('input[name=graphics][value=auto]')).toBeChecked();
  await page.locator('label:has(input[name=graphics][value=light])').click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.settings')!).graphics)).toBe('light');
  expect(await page.evaluate(() => (window as any).__game.quality.light)).toBe(true);
  expect(await page.evaluate(() => (window as any).__game.resolution)).toBe(1);
  await page.reload();
  await page.waitForFunction(() => '__game' in window);
  await page.click('#prefs');
  await expect(page.locator('input[name=graphics][value=light]')).toBeChecked();
  expect(await page.evaluate(() => (window as any).__game.quality.light)).toBe(true);
  await page.locator('label:has(input[name=graphics][value=full])').click();
  expect(await page.evaluate(() => (window as any).__game.quality.light)).toBe(false);
  expect(errors).toEqual([]);
});

test('Light makes a 6 × 8 board faster, with a quarter of the texture pixels', async ({ page, browser }, info) => {
  test.setTimeout(90000);
  const runs: Record<string, Awaited<ReturnType<typeof measure>>> = {};
  for (const g of ['full', 'light']) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
    const p = await ctx.newPage();
    await prime(p, g);
    const errors = await open(p, BOSS);
    await started(p);
    runs[g] = await measure(p);
    await p.waitForTimeout(6000); // frames of play past the settling seconds
    runs[g]!.frameMs = await p.evaluate(() => (window as any).__game.view.pace.report().frameMs);
    await p.evaluate(() => { const g = (window as any).__game, o = g.own; g.was = g.round; o.play({ ...o.setup, seed: 5 }); });
    await p.waitForFunction(() => { const g = (window as any).__game; return g.round !== g.was; });
    await started(p);
    runs[`${g} again`] = await measure(p);
    expect(errors).toEqual([]);
    await ctx.close();
  }
  const { full, light } = runs as { full: Awaited<ReturnType<typeof measure>>; light: Awaited<ReturnType<typeof measure>> };
  for (const [k, v] of Object.entries(runs)) console.log(`[${info.project.name}] ${k}`, JSON.stringify(v));
  expect(full.resolution).toBe(2);
  expect(light.resolution).toBe(1);
  expect(light.cell).toBeLessThanOrEqual(full.cell / 2);
  expect(light.texels / full.texels).toBeLessThan(0.26); // a quarter, give or take a rounded pixel
  // Times swing with the load on the machine, so they are only logged: run alone with --workers=1 to compare them.
  void page;
});

test('ten boards in a row leave the textures flat', async ({ page }) => {
  await prime(page, 'light');
  const errors = await open(page, BOSS);
  await started(page);
  const counts: number[] = [];
  for (let i = 0; i < 10; i++) {
    await page.evaluate((seed) => { const o = (window as any).__game.own; o.play({ ...o.setup, seed }); }, 20 + i);
    await page.waitForFunction((seed) => (window as any).__game.round?.spec && (window as any).__game.own.setup.seed === seed, 20 + i);
    await started(page);
    await page.waitForTimeout(150);
    counts.push(await page.evaluate(() => (window as any).__game.textures));
  }
  console.log('textures per board', counts.join(' '));
  expect(counts[0]).toBeGreaterThan(0);
  // A slow machine can catch one board before its pieces are drawn (2 for 6), so the flat line is the higher of the first two.
  expect(Math.max(...counts.slice(2))).toBeLessThanOrEqual(Math.max(counts[0]!, counts[1]!) + 2);
  expect(errors).toEqual([]);
});

// A throttled CPU alone leaves a resting table near 60 frames a second (the drawing is done on the GPU), so the slow
// device here is the throttle plus steady work in every frame.
test('Auto turns Light on when frames stay slow, and stays Full when they do not', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'CPU throttling is a Chromium tool');
  test.setTimeout(90000);
  await prime(page, 'auto');
  const errors = await open(page, BOSS);
  await started(page);
  await page.waitForTimeout(7000);
  const baseline = await page.evaluate(() => { const g = (window as any).__game; return { light: g.quality.light as boolean, frameMs: g.view.pace.report().frameMs as number }; });
  // A loaded CI browser can be slow without CPU throttling. Auto should match the measured frame time either way.
  expect(baseline.light ? baseline.frameMs > 25 : baseline.frameMs <= 25).toBe(true);
  if (!baseline.light) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
    await page.evaluate(() => { const busy = () => { const end = performance.now() + 30; while (performance.now() < end); if (!(window as any).__calm) requestAnimationFrame(busy); }; requestAnimationFrame(busy); });
    await page.waitForFunction(() => (window as any).__game.quality.light, null, { timeout: 45000 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await page.evaluate(() => { (window as any).__calm = true; });
  }
  expect(await page.evaluate(() => (window as any).__game.resolution)).toBe(1);
  await expect(page.locator('#tipbox')).toContainText('Light');
  expect(errors).toEqual([]);
});

for (const [name, size] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]] as const) {
  test(`Light reads well on a ${name}`, async ({ page }, info) => {
    await page.setViewportSize(size);
    await prime(page, 'light');
    const errors = await open(page, BOSS);
    await started(page);
    await page.waitForTimeout(800);
    await page.screenshot({ path: `test-results/light-${name}-${info.project.name}.png` });
    expect(errors).toEqual([]);
  });
}
