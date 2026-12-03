import { expect, test, type Page } from '@playwright/test';

type Pt = { x: number; y: number };
const open = async (page: Page, query: string) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${m.text()} ${m.location().url}`); });
  await page.goto('/' + query);
  await page.waitForFunction(() => '__game' in window);
  return errors;
};
const started = async (page: Page) => { await page.waitForFunction(() => { const g = (window as any).__game; return g.round && g.view.round === g.round && !g.view.blocked && !g.round.over; }); await page.waitForTimeout(700); };
const state = (page: Page) => page.evaluate(() => {
  const { round: r, view: v, run } = (window as any).__game;
  return { score: r.score, pot: r.pot, combo: r.combo, clock: r.clock, over: r.over, running: r.running, complete: r.complete, mistakes: r.mistakes, paintings: r.paintings, won: r.targetHit, coins: run.coins, index: run.index, cell: v.cellPx, blocked: v.blocked,
    loose: r.loose().map((c: any) => ({ p: c.members[0], n: c.members.length })), rows: r.board.rows, cols: r.board.cols };
});
const at = (page: Page, p: number, home = false): Promise<Pt> => page.evaluate(([i, h]) => (window as any).__game.view.screen(i, h), [p, home] as const);
const drag = async (page: Page, a: Pt, b: Pt) => {
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2);
  await page.mouse.move(b.x, b.y);
  await page.mouse.up();
};
const slam = async (page: Page, p: number) => drag(page, await at(page, p), await at(page, p, true));
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/${name}.png` });

test('title, then slams score, quick ones chain, and mistakes cost', async ({ page }) => {
  const errors = await open(page, '?seed=7');
  await page.waitForTimeout(600);
  await shot(page, '1-title');
  await page.click('#go');
  await page.click('#skip'); // a first visit opens the tutorial
  await page.waitForFunction(() => Number.isFinite((window as any).__game.round.spec.target));
  await started(page);
  await shot(page, '2-start');
  let s = await state(page);
  expect(s.running).toBe(false); // the clock waits for the first grab
  await slam(page, s.loose[0]!.p);
  s = await state(page);
  expect(s.score).toBeGreaterThan(0);
  expect(s.combo).toBe(1);
  expect(s.running).toBe(true);
  await slam(page, s.loose[0]!.p);
  await page.waitForTimeout(120);
  await shot(page, '3-slam');
  s = await state(page);
  expect(s.combo).toBe(2);
  // Wrong cell: the opposite corner of the canvas.
  const p = s.loose[0]!.p, total = s.rows * s.cols, clock = s.clock;
  await drag(page, await at(page, p), await at(page, (p + total / 2) % total, true));
  await page.waitForTimeout(120);
  await shot(page, '4-mistake');
  s = await state(page);
  expect(s.mistakes).toBe(1);
  expect(s.combo).toBe(1);
  expect(clock - s.clock).toBeGreaterThan(3);
  expect(errors).toEqual([]);
});

test('the painting lies on the canvas until the first grab, and the reference is large at any window size', async ({ page }) => {
  await open(page, '?seed=7&auto=1');
  await started(page);
  await page.waitForTimeout(2200);
  await shot(page, '13-preview');
  const alpha = () => page.evaluate(() => (window as any).__game.view.finished.alpha);
  expect(await alpha()).toBe(1);
  const p = (await state(page)).loose[0]!.p, a = await at(page, p);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.waitForTimeout(200);
  await shot(page, '14-flying');
  await page.waitForTimeout(500);
  await page.mouse.up();
  expect(await alpha()).toBe(0);
  expect(await page.locator('.flying').count()).toBe(0);
  for (const [width, height] of [[1280, 800], [1366, 640], [1920, 1000]] as const) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(300);
    await shot(page, `15-${width}`);
    await page.evaluate(() => { document.getElementById('cash')!.hidden = false; });
    const lid = (await page.locator('#lid').boundingBox())!, tools = (await page.locator('#tools').boundingBox())!, hud = (await page.locator('#hud').boundingBox())!;
    console.log(width, height, 'reference', Math.round(lid.width), 'x', Math.round(lid.height));
    expect(lid.height).toBeGreaterThan(95);
    expect(tools.y + tools.height).toBeLessThanOrEqual(hud.y + hud.height);
    await page.evaluate(() => { document.getElementById('cash')!.hidden = true; });
  }
});

test('the fog hides the painting on the canvas', async ({ page }) => {
  await open(page, '?seed=3&auto=1&round=9');
  await started(page);
  expect(await page.evaluate(() => (window as any).__game.round.spec.boss)).toBe('fog');
  expect(await page.evaluate(() => (window as any).__game.view.finished.alpha)).toBe(0);
});

test('a held piece stays under the pointer and sweeping reveals nothing', async ({ page }) => {
  await open(page, '?seed=7&auto=1');
  await started(page);
  const p = (await state(page)).loose[0]!.p, a = await at(page, p), b = await at(page, p, true);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y);
  const mid = await at(page, p);
  expect(Math.hypot(mid.x - b.x, mid.y - b.y)).toBeLessThan(0.5);
  await page.mouse.move(a.x, a.y);
  await page.mouse.up();
  expect((await state(page)).score).toBe(0);
});

test('boosters, specials, a finished painting, the shop and the next round', async ({ page }) => {
  const errors = await open(page, '?seed=7&auto=1&target=900&boosters=wand,magnet,knife&curios=vermilion,encore,glue');
  await started(page);
  await page.keyboard.press('1');
  await page.waitForTimeout(500);
  await shot(page, '5-specials');
  await page.keyboard.press('1'); // the magnet moved into slot 1
  await page.waitForTimeout(600);
  await shot(page, '6-magnet');
  expect((await state(page)).pot).toBeGreaterThan(0);
  let cut = false;
  for (let i = 0; i < 60; i++) {
    const s = await state(page);
    if (s.over) break;
    if (s.blocked) { await page.waitForTimeout(120); continue; }
    const big = s.loose.sort((x: any, y: any) => y.n - x.n)[0]!;
    await slam(page, big.p);
    if (!cut) { cut = true; await page.waitForTimeout(350); await shot(page, '7-cascade'); }
  }
  expect((await state(page)).won).toBe(true);
  await page.waitForTimeout(1400);
  await shot(page, '8-finished');
  await expect(page.locator('#card h2')).toContainText('Shop');
  await page.waitForTimeout(400);
  await shot(page, '9-shop');
  const before = (await state(page)).coins;
  await page.locator('.offer:not([disabled])').first().click();
  expect((await state(page)).coins).toBeLessThan(before);
  await page.dblclick('#go');
  await started(page);
  expect((await state(page)).index).toBe(1);
  expect(errors).toEqual([]);
});

test('a painting finished below target deals another, with the clock held meanwhile', async ({ page }) => {
  const errors = await open(page, '?seed=7&auto=1&target=999999');
  await started(page);
  const first = await page.locator('#lid').getAttribute('src');
  for (let i = 0; i < 20 && !(await state(page)).complete; i++) await slam(page, (await state(page)).loose[0]!.p);
  const c = (await state(page)).clock;
  await page.waitForTimeout(900);
  expect((await state(page)).clock).toBeCloseTo(c, 1);
  await page.waitForFunction(() => { const g = (window as any).__game; return !g.round.complete && g.round.running; });
  const s = await state(page);
  expect(s.paintings).toBe(1);
  expect(await page.locator('#lid').getAttribute('src')).not.toBe(first);
  await page.waitForTimeout(600);
  await slam(page, s.loose[0]!.p);
  expect((await state(page)).score).toBeGreaterThan(s.score);
  expect(errors).toEqual([]);
});

test('running out of time loses, and one click starts again; pausing stops the clock', async ({ page }) => {
  await open(page, '?seed=7&auto=1&time=4');
  await started(page);
  await slam(page, (await state(page)).loose[0]!.p);
  await page.keyboard.press('Escape');
  const c = (await state(page)).clock;
  await page.waitForTimeout(500);
  expect((await state(page)).clock).toBe(c);
  await page.click('#go');
  await expect(page.locator('#card h2')).toContainText('short', { timeout: 8000 });
  await page.waitForTimeout(400);
  await shot(page, '10-lost');
  await page.click('#go');
  await started(page);
  expect((await state(page)).score).toBe(0);
});

test('30 pieces on the last boss: frame times in play, and memory over many boards', async ({ page }) => {
  const errors = await open(page, '?seed=3&auto=1&round=9&target=999999&time=999&curios=vermilion,encore,glue,hot,powder');
  await started(page);
  await page.evaluate(() => {
    const w = window as any; w.frames = []; let last = performance.now();
    const f = (t: number) => { w.frames.push(t - last); last = t; requestAnimationFrame(f); };
    requestAnimationFrame(f);
  });
  for (let i = 0; i < 12 && !(await state(page)).complete; i++) { await slam(page, (await state(page)).loose[0]!.p); await page.waitForTimeout(150); }
  await shot(page, '11-boss');
  const f: number[] = await page.evaluate(() => (window as any).frames.slice(5).sort((a: number, b: number) => a - b));
  const p95 = f[Math.floor(f.length * 0.95)]!;
  console.log(`frames ${f.length} median ${f[f.length >> 1]!.toFixed(1)} p95 ${p95.toFixed(1)} max ${f.at(-1)!.toFixed(1)}`);
  const heap = () => page.evaluate(() => (performance as any).memory?.usedJSHeapSize / 1e6);
  const before = await heap();
  for (let i = 0; i < 5; i++) {
    for (let j = 0; j < 40 && !(await state(page)).complete; j++) await slam(page, (await state(page)).loose[0]!.p);
    await page.waitForFunction(() => { const g = (window as any).__game; return !g.round.complete && g.round.running; });
    await page.waitForTimeout(500);
  }
  console.log(`heap MB ${before?.toFixed(0)} -> ${(await heap())?.toFixed(0)} after 5 paintings`);
  expect(p95).toBeLessThan(17.5); // one 60 Hz interval plus timer rounding
  expect(errors).toEqual([]);
});

test('cashing in the last round wins the run, and endless goes on from the shop', async ({ page }) => {
  const errors = await open(page, '?seed=7&auto=1&round=9&target=10&boosters=knife');
  await started(page);
  await page.keyboard.press('1');
  for (let i = 0; i < 4 && !(await state(page)).won; i++) await slam(page, (await state(page)).loose[0]!.p);
  await page.keyboard.press('Space');
  await expect(page.locator('#card h2')).toContainText('gallery is complete', { timeout: 5000 });
  await page.waitForTimeout(400);
  await shot(page, '12-won');
  await page.click('#more');
  await expect(page.locator('#card h2')).toContainText('Shop');
  await page.click('#go');
  await started(page);
  expect((await state(page)).index).toBe(9);
  await expect(page.locator('#round-note')).toHaveText('Endless');
  expect(errors).toEqual([]);
});

test('the tutorial runs on a first visit, follows what the player does, and leads into round 1', async ({ page }) => {
  const errors = await open(page, '');
  await page.click('#go');
  await started(page);
  const coach = page.locator('#coach'), hint = () => page.evaluate(() => [...(window as any).__game.view.hint] as number[]);
  await expect(coach).toContainText('1/4');
  await shot(page, '16-coach-1');
  await slam(page, (await state(page)).loose[0]!.p);
  await expect(coach).toContainText('2/4');
  expect(await page.locator('#clock').textContent()).toBe('∞');
  await page.waitForTimeout(500);
  await shot(page, '17-coach-2');
  const join = async () => {
    const [a, b] = await hint();
    const from = await at(page, a!), to = await at(page, b!), ha = await at(page, a!, true), hb = await at(page, b!, true);
    await drag(page, from, { x: to.x + ha.x - hb.x, y: to.y + ha.y - hb.y });
  };
  await join();
  await expect(coach).toContainText('3/4');
  await shot(page, '18-coach-3');
  await slam(page, (await hint())[0]!);
  await expect(coach).toContainText('4/4');
  await page.waitForFunction(() => (window as any).__game.view.hint.length > 0);
  await page.waitForTimeout(900);
  await page.setViewportSize({ width: 1366, height: 640 });
  await page.waitForTimeout(300);
  await shot(page, '19-coach-4');
  await slam(page, (await hint())[0]!);
  await expect(page.locator('#card h2')).toContainText('ready', { timeout: 5000 });
  await page.waitForTimeout(400);
  await shot(page, '20-ready');
  await page.click('#go');
  await page.waitForFunction(() => Number.isFinite((window as any).__game.round.spec.target));
  await started(page);
  expect((await state(page)).clock).toBe(60);
  await expect(coach).toBeHidden();
  await page.reload();
  await page.waitForFunction(() => '__game' in window);
  await page.click('#go'); // the second visit goes straight to round 1
  await started(page);
  await expect(page.locator('#round-name')).toHaveText('Round 1');
  expect(errors).toEqual([]);
});

test('finishing a painting in the tutorial deals another and keeps teaching', async ({ page }) => {
  const errors = await open(page, '');
  await page.click('#go');
  await started(page);
  for (let i = 0; i < 20 && !(await state(page)).complete; i++) await slam(page, (await state(page)).loose[0]!.p);
  await page.waitForFunction(() => { const g = (window as any).__game; return !g.round.complete && g.round.running; });
  await expect(page.locator('#coach')).toContainText('2/4');
  expect(await page.evaluate(() => (window as any).__game.view.hint.length)).toBe(2);
  expect(errors).toEqual([]);
});

test('the guide opens anywhere, and stops the clock in play', async ({ page }) => {
  const errors = await open(page, '?seed=7');
  const guide = page.locator('#guide');
  await page.click('[data-guide]');
  await expect(guide).toBeVisible();
  for (const [width, height] of [[1280, 800], [1366, 640], [1920, 1000]] as const) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(150);
    await shot(page, `21-guide-${width}`);
    console.log('guide', width, height, await guide.evaluate((e) => `${e.scrollHeight} in ${e.clientHeight}`));
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.keyboard.press('g');
  await expect(guide).toBeHidden();
  await page.goto('/?seed=7&auto=1');
  await page.waitForFunction(() => '__game' in window);
  await started(page);
  await slam(page, (await state(page)).loose[0]!.p);
  await page.click('#help');
  await expect(guide).toBeVisible();
  const c = (await state(page)).clock;
  await page.waitForTimeout(400);
  expect((await state(page)).clock).toBe(c);
  await page.keyboard.press('Escape'); // closes the guide without opening the pause card
  await expect(guide).toBeHidden();
  await expect(page.locator('#overlay')).toBeHidden();
  await page.waitForTimeout(300);
  expect((await state(page)).clock).toBeLessThan(c);
  await page.keyboard.press('Escape');
  await page.click('[data-guide]');
  await page.keyboard.press('g');
  await expect(page.locator('#card h2')).toHaveText('Paused');
  expect(errors).toEqual([]);
});
