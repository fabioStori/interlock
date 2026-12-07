import { expect, test, type Page } from '@playwright/test';

type Pt = { x: number; y: number };
const open = async (page: Page, query: string, intro = false) => {
  const errors: string[] = [];
  if (!intro) await page.addInitScript(() => localStorage.setItem('interlock.arcadeSkip', 'true'));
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
/** What the display itself does with nothing to draw: not every one runs at exactly 60 Hz. */
const idle = async (page: Page) => {
  await page.goto('about:blank');
  return page.evaluate(() => new Promise<number>((done) => { const t: number[] = []; let last = performance.now(); const go = (now: number) => { t.push(now - last); last = now; if (t.length < 130) requestAnimationFrame(go); else { const s = t.slice(5).sort((a, b) => a - b); done(s[Math.floor(s.length * 0.95)]!); } }; requestAnimationFrame(go); }));
};
/** How much later than that a frame may be: timer rounding. */
const ROUNDING = 0.8;
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/${name}.png` });

test('title, then slams score, quick ones chain, and mistakes cost', async ({ page }) => {
  const errors = await open(page, '?seed=7', true);
  await page.waitForTimeout(600);
  await shot(page, '1-title');
  await page.click('#go');
  await page.click('#skip'); // a first visit opens the tutorial
  await expect(page.locator('#card h2')).toHaveText('The rules in short');
  await expect(page.locator('#card')).toContainText('places itself'); // what happens once the goal is reached, and levels
  await expect(page.locator('#card')).toContainText('gold frame');
  await shot(page, '1-ready');
  await page.click('#go');
  await expect(page.locator('#card h2')).toHaveText('Arcade'); // how Arcade works, before the first round
  await expect(page.locator('#card')).toContainText('another is dealt');
  await expect(page.locator('#card')).toContainText('Rounds 3, 6 and 9');
  await shot(page, '1-arcade');
  await page.click('#straight');
  await page.click('#start');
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

test('no boss hides the painting, and each painting has its own music', async ({ page }) => {
  for (const round of [3, 6, 9]) {
    const errors = await open(page, `?seed=5&auto=1&round=${round}`);
    await started(page);
    expect(await page.evaluate(() => (window as any).__game.round.spec.boss)).toBeTruthy();
    expect(await page.evaluate(() => (window as any).__game.view.finished.alpha)).toBe(1);
    expect(errors).toEqual([]);
  }
  const ids: string[] = await page.evaluate(async () => (await (await fetch('/puzzles/puzzles.json')).json()).map((a: any) => a.music ?? a.id));
  for (const id of new Set(ids)) {
    const r = await page.request.get(`/music/${id}.mp3`);
    expect(r.headers()['content-type'], id).toContain('audio');
  }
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
  const errors = await open(page, '?seed=7&auto=1&target=900&boosters=wand,magnet,knife&curios=stamp,encore,glue');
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
  await expect(page.locator('[data-shelf]')).toHaveCount(2);
  await page.click('[data-shelf] >> nth=0');
  await expect(page.locator('[data-shelf]')).toHaveCount(0);
  await page.waitForTimeout(300);
  await shot(page, '9b-shelf');
  expect(await page.evaluate(() => new Set([...document.querySelectorAll('[data-buy]')].map((b) => [...b.classList].find((c) => c.startsWith('kind-')))).size)).toBe(1);
  const before = (await state(page)).coins;
  await page.evaluate(() => { (window as any).__game.run.coins = 40; });
  await page.locator('.offer[data-buy]:not([disabled])').first().click();
  expect((await state(page)).coins).toBeLessThan(40);
  expect(before).toBeGreaterThan(0);
  await expect(page.locator('.offer.sold')).toHaveCount(1);
  await page.waitForTimeout(300);
  await shot(page, '9c-bought');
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
  const still = await idle(page);
  const errors = await open(page, '?seed=3&auto=1&round=9&target=999999&time=999&curios=stamp,encore,glue,hot,powder');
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
  console.log(`frames ${f.length} idle p95 ${still.toFixed(1)} median ${f[f.length >> 1]!.toFixed(1)} p95 ${p95.toFixed(1)} max ${f.at(-1)!.toFixed(1)}`);
  const heap = () => page.evaluate(() => (performance as any).memory?.usedJSHeapSize / 1e6);
  const before = await heap();
  for (let i = 0; i < 5; i++) {
    for (let j = 0; j < 40 && !(await state(page)).complete; j++) await slam(page, (await state(page)).loose[0]!.p);
    await page.waitForFunction(() => { const g = (window as any).__game; return !g.round.complete && g.round.running; });
    await page.waitForTimeout(500);
  }
  console.log(`heap MB ${before?.toFixed(0)} -> ${(await heap())?.toFixed(0)} after 5 paintings`);
  expect(p95).toBeLessThan(still + ROUNDING);
  expect(errors).toEqual([]);
});

test('cashing in the last round wins the run, and endless goes on from the shop', async ({ page }) => {
  const errors = await open(page, '?seed=10&auto=1&round=9&target=10&boosters=knife');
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

test('a boss with rules of its own comes after them in pictures, and Got it starts it', async ({ page }) => {
  const errors = await open(page, '?seed=5&auto=1&round=2&target=10');
  await started(page);
  for (let i = 0; i < 4 && !(await state(page)).won; i++) await slam(page, (await state(page)).loose[0]!.p);
  await page.keyboard.press('Space');
  await expect(page.locator('#card h2')).toContainText('Shop', { timeout: 5000 });
  const boss = await page.evaluate(() => (window as any).__game.run.boss(2).name as string);
  await page.click('#go');
  await expect(page.locator('#card h2')).toHaveText(boss);
  expect(await page.locator('#card .lesson').count()).toBeGreaterThan(0);
  await page.waitForTimeout(300);
  await shot(page, '35-boss-lesson');
  await page.click('#lesson-ok');
  await started(page);
  expect(await page.evaluate(() => [(window as any).__game.run.index, !!(window as any).__game.round.spec.boss])).toEqual([2, true]);
  expect(await page.evaluate(() => localStorage.getItem('interlock.lessons'))).toBeTruthy();
  expect(errors).toEqual([]);
});

const step = (page: Page) => page.evaluate(() => `${document.body.dataset.part ?? ''}-${document.body.dataset.step ?? ''}`);
/** Waits for the table to show a step, then presses Show me. */
const next = async (page: Page) => {
  await page.waitForFunction(() => { const g = (window as any).__game; return !g.view.blocked && (!!g.view.aim?.(null) || document.body.dataset.step === 'supply'); }, null, { timeout: 8000 });
  await page.waitForTimeout(350);
  await page.click('#coach-next');
};

test('the tutorial runs on a first visit, follows what the player does, and leads into round 1', async ({ page }) => {
  const errors = await open(page, '');
  await page.click('#go');
  await started(page);
  const coach = page.locator('#coach'), hint = () => page.evaluate(() => [...(window as any).__game.view.hint] as number[]);
  await expect(coach).toContainText('Painting 1 of 3: First strokes');
  await expect(page.locator('#coach-title')).toHaveText('Place a piece');
  await shot(page, '16-coach-1');
  await slam(page, (await state(page)).loose[0]!.p);
  await expect(page.locator('#coach-title')).toHaveText('Join two pieces');
  expect(await page.locator('#clock').textContent()).toBe('∞');
  await page.waitForTimeout(500);
  await shot(page, '17-coach-2');
  const join = async () => {
    const [a, b] = await hint();
    const from = await at(page, a!), to = await at(page, b!), ha = await at(page, a!, true), hb = await at(page, b!, true);
    // The outline shows exactly this spot.
    const aim = await page.evaluate(() => { const g = (window as any).__game.view, t = g.aim(null), r = g.canvasRect, p = t.cluster.members[0], n = (window as any).__game.round.layout.cols; return { x: r.x + (t.x + (p % n) + 0.5) * g.cellPx, y: r.y + (t.y + Math.floor(p / n) + 0.5) * g.cellPx }; });
    expect(Math.hypot(aim.x - (to.x + ha.x - hb.x), aim.y - (to.y + ha.y - hb.y))).toBeLessThan(2);
    await drag(page, from, aim);
  };
  await join();
  await expect(page.locator('#coach-title')).toHaveText('Place them together');
  await shot(page, '18-coach-3');
  await slam(page, (await hint())[0]!);
  await expect(page.locator('#coach-title')).toHaveText('Be quick');
  await expect(page.locator('#coach-text em')).toContainText(/paint × /); // the placement's score, as it happens
  await slam(page, (await state(page)).loose[0]!.p); // right after the last fit
  await expect(page.locator('#coach-title')).toHaveText('Finish the painting');
  await expect(coach).toContainText(/That was (a )?(Quick|Brilliant|Masterstroke)/);
  await expect(page.locator('#coach-next')).toHaveText('Show me');
  await page.setViewportSize({ width: 1366, height: 640 });
  await page.waitForTimeout(300);
  await shot(page, '19-coach-finish');
  await page.click('#skip');
  await expect(page.locator('#card h2')).toHaveText('The rules in short', { timeout: 5000 });
  await page.waitForTimeout(400);
  await shot(page, '20-ready');
  await page.click('#go');
  await page.waitForFunction(() => Number.isFinite((window as any).__game.round.spec.target));
  await started(page);
  expect((await state(page)).clock).toBe(75);
  expect([(await state(page)).rows, (await state(page)).cols]).toEqual([3, 4]);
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
  for (let i = 0; i < 30 && !(await state(page)).complete; i++) await slam(page, (await state(page)).loose[0]!.p);
  await page.waitForFunction(() => { const g = (window as any).__game; return !g.round.complete && g.round.running; });
  expect(await step(page)).toBe('1-join');
  expect(await page.evaluate(() => (window as any).__game.view.hint.length)).toBe(2);
  expect(errors).toEqual([]);
});

test('the guide opens anywhere, and stops the clock in play', async ({ page }) => {
  const errors = await open(page, '?seed=7');
  const guide = page.locator('#guide');
  await page.click('[data-guide]');
  await expect(guide).toBeVisible();
  const pages = await guide.locator('[data-page]').allTextContents();
  expect(pages.at(-1)).toBe('Hacks');
  for (let i = 0; i < pages.length; i++) {
    await guide.locator('[data-page]').nth(i).click();
    await expect(guide.locator('[role=tabpanel]:visible')).toHaveCount(1);
    expect(await guide.evaluate((e) => e.scrollWidth <= e.clientWidth + 1), pages[i]).toBe(true);
    await shot(page, `21-page-${i}`);
  }
  await page.keyboard.press('ArrowRight'); // around to the first
  await expect(guide.locator('#page-basics')).toBeVisible();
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

test('a tutorial of nothing but slams is never stuck: there is always a pair to join, or a new board', async ({ page }) => {
  const errors = await open(page, '');
  await page.click('#learn');
  await started(page);
  // Ten boards' worth of slams, refusing to join.
  for (let i = 0; i < 40; i++) {
    const s = await state(page);
    if (s.complete || s.blocked || !s.loose.length) { await page.waitForTimeout(300); continue; }
    await slam(page, s.loose[0]!.p);
    if (i) await expect.poll(() => page.evaluate(() => { const g = (window as any).__game; return g.view.blocked || g.round.complete || !!g.view.aim?.(null); }), { timeout: 6000 }).toBe(true);
  }
  expect(await step(page)).toBe('1-join');
  await page.waitForFunction(() => { const g = (window as any).__game; return !g.view.blocked && !g.round.complete && g.round.running; });
  // Show me does each step, from wherever the table stands.
  for (const n of ['1-palette', '1-quick', '1-finish']) { await next(page); await expect.poll(() => step(page)).toBe(n); }
  for (let i = 0; i < 20 && (await step(page)).startsWith('1-'); i++) await next(page).catch(() => {});
  await expect.poll(() => step(page), { timeout: 8000 }).toBe('2-block');
  expect(errors).toEqual([]);
});

test('Show me alone walks through the whole tutorial: three paintings, the shop and an act', async ({ page }) => {
  test.setTimeout(180000);
  const errors = await open(page, '');
  await page.click('#learn');
  const seen: string[] = [];
  for (let i = 0; i < 90; i++) {
    await page.waitForTimeout(500);
    const h2 = await page.evaluate(() => (document.getElementById('overlay')!.hidden ? '' : document.querySelector('#card h2')?.textContent ?? ''));
    if (h2 === 'The rules in short') break;
    if (h2 === 'The shop') {
      // the shop is walked through one part at a time, all else dimmed
      await expect(page.locator('#tour .tip')).toContainText('coins');
      await shot(page, '22-tutorial-shop-tour');
      const said: string[] = [];
      for (let k = 0; k < 10 && (await page.locator('#tour').count()); k++) { said.push((await page.locator('#tour .tip p').textContent()) ?? ''); await page.click('#tour-next'); }
      await expect(page.locator('#tour')).toHaveCount(0);
      expect(said.join(' ')).toContain('Tools are always on');
      expect(said.length).toBe(7);
      await page.click('#tour-again'); // it can be seen again, and Escape ends it
      await expect(page.locator('#tour')).toHaveCount(1);
      await page.keyboard.press('Escape');
      await expect(page.locator('#tour')).toHaveCount(0);
      expect(await page.evaluate(() => (window as any).__game.run.coins)).toBe(10);
      await page.click('[data-shelf]'); // a shelf opens, and something can be bought
      await page.click('[data-buy]:not([disabled])');
      await shot(page, '22-tutorial-shop');
      await page.click('#go');
      continue;
    }
    if (h2 === 'Acts and bosses') {
      await expect(page.locator('#card')).toContainText('The Crows');
      await expect(page.locator('#card .lesson')).toHaveCount(1);
      await shot(page, '23-tutorial-act');
      await page.click('#lesson-ok');
      continue;
    }
    if (h2) continue;
    const s = await step(page);
    if (s !== '-' && seen.at(-1) !== s) seen.push(s);
    if (s === '3-supply') {
      expect(await page.evaluate(() => (window as any).__game.round.rules.thief)).toBe(10);
      await expect(page.locator('#boosters .chip').first()).toBeVisible();
      await shot(page, '24-tutorial-act-painting');
    }
    if (await page.locator('#coach').isVisible()) await next(page).catch(() => {});
  }
  // In order; a step learned in passing (a Splash that sets off a Stroke) may go by unseen.
  const all = ['1-place', '1-join', '1-palette', '1-quick', '1-finish', '2-block', '2-splash', '2-stroke', '2-swatch', '3-supply', '3-goal'], at = seen.map((s) => all.indexOf(s));
  expect(at).toEqual([...at].sort((a, b) => a - b));
  expect(at).not.toContain(-1);
  expect(seen).toEqual(expect.arrayContaining(['1-place', '1-join', '2-block', '3-supply', '3-goal']));
  await expect(page.locator('#card h2')).toHaveText('The rules in short');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.lessons') ?? '[]'))).toEqual(expect.arrayContaining(['splash', 'swatch']));
  await page.click('#go'); // from the title's Tutorial, it leads back there
  await expect(page.locator('#card h1')).toBeVisible();
  // Played once, the Tutorial button offers any of its paintings.
  await page.click('#learn');
  await expect(page.locator('[data-part]')).toHaveCount(3);
  await page.click('[data-part="1"]');
  await started(page);
  expect(await step(page)).toBe('2-block');
  expect(errors).toEqual([]);
});

test('in the tutorial’s last painting, time running out offers another go', async ({ page }) => {
  const errors = await open(page, '');
  await page.evaluate(() => { localStorage.setItem('interlock.taught', 'true'); localStorage.setItem('interlock.arcadeSkip', 'true'); });
  await page.click('#learn');
  await page.click('[data-part="2"]');
  await expect(page.locator('#card h2')).toHaveText('The shop');
  await page.click('#go');
  await page.click('#lesson-ok');
  await started(page);
  await slam(page, (await state(page)).loose[0]!.p); // the clock starts
  await page.evaluate(() => { (window as any).__game.round.clock = 0.05; });
  await expect(page.locator('#card h2')).toHaveText('Time!', { timeout: 5000 });
  await page.click('#again');
  await started(page);
  expect(await step(page)).toBe('3-supply');
  expect((await state(page)).clock).toBe(120);
  expect(errors).toEqual([]);
});

test('End tutorial says what it does, and shows the rules before play', async ({ page }) => {
  const errors = await open(page, '');
  await page.click('#go');
  await started(page);
  await expect(page.locator('#skip')).toHaveText('End tutorial');
  await page.click('#skip');
  await expect(page.locator('#coach')).toBeHidden();
  await expect(page.locator('#card h2')).toHaveText('The rules in short');
  await page.click('#home');
  await expect(page.locator('#card h1')).toBeVisible();
  await page.click('#go'); // taught by now
  await started(page);
  await expect(page.locator('#round-name')).toHaveText('Round 1');
  expect(errors).toEqual([]);
});

test('a custom game: the form, no clock, the result, and the same setup from its link', async ({ page }) => {
  const errors = await open(page, '');
  await page.click('#custom');
  await page.selectOption('[name=board]', '3x4');
  await page.selectOption('[name=levels]', '1');
  await page.fill('[name=secs]', '0');
  await page.fill('[name=seed]', '8');
  await page.selectOption('[name=curio] >> nth=0', 'glue');
  await page.selectOption('[name=booster] >> nth=0', 'ice');
  await shot(page, '22-custom');
  await page.click('#go');
  await started(page);
  await expect(page.locator('#clock')).toHaveText('∞');
  await expect(page.locator('#target')).toHaveText('None');
  const first = (await state(page)).loose.map((x: any) => x.p);
  await slam(page, first[0]);
  await page.waitForTimeout(1500);
  expect((await state(page)).over).toBe(false);
  for (let i = 0; i < 30 && !(await state(page)).over; i++) await slam(page, (await state(page)).loose[0]!.p);
  await expect(page.locator('#card h2')).toHaveText('Painting finished!', { timeout: 9000 });
  await page.waitForTimeout(500);
  await shot(page, '23-custom-done');
  await page.click('#change');
  await expect(page.locator('[name=board]')).toHaveValue('3x4');
  await expect(page.locator('[name=curio] >> nth=0')).toHaveValue('glue');
  await page.click('#home');
  expect(await page.evaluate(() => localStorage.getItem('interlock.save'))).toBeNull();
  // The same game, from an address.
  await page.goto('/?auto=custom&board=3x4&levels=1&secs=0&seed=8&curios=glue&boosters=ice');
  await page.waitForFunction(() => '__game' in window);
  await started(page);
  expect((await state(page)).loose.map((x: any) => x.p)).toEqual(first);
  await page.goto('/?auto=custom&board=cross&levels=3&secs=5&goal=99999&boss=hoarder');
  await page.waitForFunction(() => '__game' in window);
  await started(page);
  await expect(page.locator('#round-name')).toHaveText('The Hoarder');
  await slam(page, (await state(page)).loose[0]!.p);
  await expect(page.locator('#card h2')).toContainText('short', { timeout: 40000 });
  await shot(page, '24-custom-short');
  await page.goto('/?mode=custom&board=7x10&boss=critic');
  await page.waitForFunction(() => '__game' in window);
  await expect(page.locator('[name=board]')).toHaveValue('7x10');
  await expect(page.locator('[name=boss]')).toHaveValue('critic');
  expect(errors).toEqual([]);
});

test('London Fog: the reference is misty or in blocks of colour, and fog comes and goes over the grey picture on the canvas', async ({ page }) => {
  const errors = await open(page, '');
  for (const seed of [4, 5, 6]) {
    await page.goto(`/?auto=custom&board=6x8&levels=1&secs=90&goal=99999&seed=${seed}&boss=fog`);
    await page.waitForFunction(() => '__game' in window);
    await started(page);
    await page.evaluate(() => { (window as any).__game.view.preview = false; });
    const veil = () => page.evaluate(() => { const v = (window as any).__game.view.veil; return v ? { clear: v.clear.alpha, fogged: v.fogged.alpha, period: v.period } : null; });
    const first = await veil();
    expect(first?.period).toBe(6);
    expect(first!.clear + first!.fogged).toBeCloseTo(0.45, 2);
    await page.waitForFunction(() => (window as any).__game.view.veil.fogged.alpha > 0.4);
    await shot(page, `66-fog-${seed}-fogged`);
    await page.waitForFunction(() => (window as any).__game.view.veil.clear.alpha > 0.4);
    await shot(page, `66-fog-${seed}-clear`);
  }
  expect(errors).toEqual([]);
});

test('the crows fly over the table before they strike, and one takes the piece in your hand; the wind knocks it out', async ({ page }) => {
  const errors = await open(page, '');
  await page.goto('/?auto=custom&board=6x8&levels=1&secs=90&goal=99999&seed=4&boss=crows');
  await page.waitForFunction(() => '__game' in window);
  await started(page);
  const p = (await state(page)).loose[0]!.p, a = await at(page, p);
  await page.waitForFunction(() => (window as any).__game.round.mischief > 2.5);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(a.x + 40, a.y - 30, { steps: 4 });
  await page.waitForFunction(() => { const m = (window as any).__game.round.mischief; return m < 0.6 && m > 0.2; });
  await shot(page, '62-crows');
  await page.waitForFunction(() => (window as any).__game.round.mischief > 3);
  expect(await page.evaluate(() => (window as any).__game.round.holding.size)).toBe(0);
  expect(await page.evaluate((p) => { const g = (window as any).__game; return g.round.box.includes(p); }, p)).toBe(true);
  await page.mouse.up();
  await page.goto('/?auto=custom&board=6x8&levels=1&secs=90&goal=99999&seed=4&boss=mistral');
  await page.waitForFunction(() => '__game' in window);
  await started(page);
  const q = (await state(page)).loose[0]!.p, b = await at(page, q);
  await page.waitForFunction(() => (window as any).__game.round.mischief > 2.5);
  await page.mouse.move(b.x, b.y);
  await page.mouse.down();
  await page.mouse.move(b.x - 200, b.y, { steps: 6 });
  await page.waitForFunction(() => { const m = (window as any).__game.round.mischief; return m < 0.6 && m > 0.2; });
  await shot(page, '63-wind');
  await page.waitForFunction(() => (window as any).__game.round.mischief > 3);
  expect(await page.evaluate(() => (window as any).__game.round.holding.size)).toBe(0);
  await page.mouse.move(b.x - 100, b.y + 50, { steps: 3 });
  await page.mouse.up();
  expect(errors).toEqual([]);
});

test('at The Harvesters a part of the canvas comes alive, and its placed pieces come loose when its time runs out', async ({ page }) => {
  const errors = await open(page, '');
  await page.goto('/?auto=custom&board=6x8&levels=1&secs=90&goal=99999&seed=4&boss=harvesters');
  await page.waitForFunction(() => '__game' in window);
  await started(page);
  for (const { p } of (await state(page)).loose.slice(0, 14)) await slam(page, p);
  await page.waitForFunction(() => (window as any).__game.round.astir, null, { timeout: 20000 });
  await page.waitForTimeout(400);
  await shot(page, '64-alive');
  const placed = await page.evaluate(() => { const r = (window as any).__game.round; r.astir.left = 0.2; return r.astir.cells.filter((p: number) => r.table.clusterOf(p).locked); });
  expect(placed.length).toBeGreaterThan(0);
  await page.waitForFunction(() => !(window as any).__game.round.astir);
  const loose = (await state(page)).loose.map((c) => c.p);
  for (const p of placed) expect(loose).toContain(p);
  expect(errors).toEqual([]);
});

test('at The Musicians parts of the reference show an earlier version, and the pieces stay true', async ({ page }) => {
  const q = '/?auto=custom&board=6x8&levels=1&secs=90&goal=99999&seed=4&art=musicians';
  const lid = async (boss: string) => {
    await page.goto(q + boss);
    await page.waitForFunction(() => '__game' in window);
    await started(page);
    return page.evaluate(() => (document.getElementById('lid') as HTMLImageElement).src);
  };
  const errors = await open(page, '');
  const plain = await lid('');
  const earlier = await lid('&boss=musicians');
  expect(earlier.length).toBeGreaterThan(1000);
  expect(earlier).not.toBe(plain);
  await shot(page, '65-earlier');
  for (const { p } of (await state(page)).loose.slice(0, 6)) await slam(page, p);
  expect((await state(page)).mistakes).toBe(0);
  expect(errors).toEqual([]);
});

test('at The Monet Family visitors stand before the canvas and move along, and a piece can be placed behind them', async ({ page }) => {
  const errors = await open(page, '');
  await page.goto('/?auto=custom&board=6x8&levels=1&secs=90&goal=99999&seed=4&art=monet-family&boss=garden');
  await page.waitForFunction(() => '__game' in window);
  await started(page);
  const where = () => page.evaluate(() => (window as any).__game.view.crowdView.children.map((c: any) => Math.round(c.x)));
  expect((await where()).length).toBe(2);
  const first = await where();
  for (const { p } of (await state(page)).loose.slice(0, 8)) await slam(page, p);
  await page.waitForTimeout(400);
  await shot(page, '66-crowd');
  await page.evaluate(() => { (window as any).__game.round.elapsed += 40; });
  await page.waitForTimeout(200);
  expect(await where()).not.toEqual(first);
  expect((await state(page)).mistakes).toBe(0);
  expect(errors).toEqual([]);
});

test('the patch notes open from the main menu and lead back to it', async ({ page }) => {
  const errors = await open(page, '');
  const version = await page.evaluate(() => document.getElementById('patches')!.textContent!.match(/v0\.\d+|next/)![0]); // 'next' on a branch, until it is numbered
  await page.click('#patches');
  expect(await page.locator('#card h2').textContent()).toBe('Patch notes');
  expect(await page.locator('.patch.now b').textContent()).toBe(version);
  expect(await page.locator('.patch b').last().textContent()).toBe('v0.1');
  await page.click('#home');
  expect(await page.locator('#campaign').isVisible()).toBe(true);
  expect(errors).toEqual([]);
});
