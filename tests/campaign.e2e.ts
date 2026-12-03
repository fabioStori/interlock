import { expect, test, type Page } from '@playwright/test';

test.describe.configure({ timeout: 150000 });
const open = async (page: Page, query = '', taught = true) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${m.text()} ${m.location().url}`); });
  if (taught) await page.addInitScript(() => localStorage.setItem('interlock.taught', 'true'));
  await page.goto('/' + query);
  await page.waitForFunction(() => '__game' in window);
  return errors;
};
const started = async (page: Page) => { await page.waitForFunction(() => { const g = (window as any).__game; return g.round && g.view.round === g.round && !g.view.blocked && !g.round.over; }); await page.waitForTimeout(800); };
const state = (page: Page) => page.evaluate(() => {
  const { round: r, run, camp } = (window as any).__game;
  return { score: r.score, level: r.level, combo: r.combo, clock: r.clock, running: r.running, between: r.between, over: r.over, patched: r.patched.length, mistakes: r.mistakes, loose: r.loose().length, cells: r.layout.cells.length, curios: run.curios, coins: run.coins, phase: camp.c?.phase, index: camp.c?.index, spares: camp.c?.spares };
});
const slam = async (page: Page) => {
  const pt = await page.evaluate(() => { const { round: r, view: v } = (window as any).__game, c = r.loose()[0]; return c && !r.between ? [v.screen(c.members[0], false), v.screen(c.members[0], true)] : null; });
  if (!pt) return false;
  await page.mouse.move(pt[0].x, pt[0].y);
  await page.mouse.down();
  await page.mouse.move((pt[0].x + pt[1].x) / 2, (pt[0].y + pt[1].y) / 2);
  await page.mouse.move(pt[1].x, pt[1].y);
  await page.mouse.up();
  return true;
};
const level = async (page: Page) => { for (let i = 0; i < 60 && await slam(page); i++); };
/** The rest of the levels by hand, to the result card. */
const painting = async (page: Page) => {
  for (let i = 0; i < 3; i++) {
    await level(page);
    const s = await state(page);
    if (s.over) break;
    await page.waitForFunction((l) => (window as any).__game.round.level > l, s.level);
    await started(page);
  }
  await page.waitForSelector('#card h2 ~ .row #go', { state: 'visible' });
  await page.waitForTimeout(600);
};
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/${name}.png` });

test('a first campaign: practice, two doors, three levels, the result, the shop and the next doors', async ({ page }) => {
  const errors = await open(page, '?seed=7&target=3000', false);
  await page.click('#campaign');
  await page.waitForSelector('#skip', { state: 'visible' });
  await page.click('#skip');
  await page.waitForSelector('[data-door]');
  expect(await page.locator('[data-door]').count()).toBe(2);
  await page.waitForTimeout(500);
  await shot(page, 'c1-doors');
  await page.click('[data-door="0"]');
  await started(page);
  let s = await state(page);
  expect(s.running).toBe(false);
  expect(s.cells).toBe(35);
  await slam(page);
  expect((await state(page)).running).toBe(true);
  await painting(page);
  await shot(page, 'c2-result');
  expect(await page.locator('#card h2').textContent()).toBe('Painting finished!');
  expect(await page.locator('#cash').isVisible()).toBe(false);
  await page.click('#go');
  expect(await page.locator('#card h2').textContent()).toContain('Shop');
  expect((await state(page)).coins).toBeGreaterThan(8);
  await page.click('.offer:not([disabled]) >> nth=0');
  await page.waitForTimeout(400);
  await shot(page, 'c3-shop');
  await page.click('#go');
  expect(await page.locator('#card h2').textContent()).toBe('Painting 2 of 10');
  expect(errors).toEqual([]);
});

test('save and quit comes back at the start of the level', async ({ page }) => {
  const errors = await open(page, '?seed=5&target=3000');
  await page.click('#campaign');
  await page.click('[data-door="1"]');
  await started(page);
  await level(page);
  await page.waitForFunction(() => (window as any).__game.round.level === 1);
  await started(page);
  const at = (await state(page)).score;
  await slam(page);
  await page.click('#pause');
  await page.click('#quit');
  expect(await page.locator('#campaign').textContent()).toContain('Continue, painting 1 of 10');
  await page.reload();
  await page.waitForFunction(() => '__game' in window);
  await page.click('#campaign');
  await started(page);
  const s = await state(page);
  expect([s.level, s.score, s.running]).toEqual([1, at, false]);
  await page.waitForTimeout(800);
  await shot(page, 'c4-continued');
  await painting(page);
  await page.click('#go');
  await page.waitForSelector('.offer');
  await page.reload();
  await page.waitForFunction(() => '__game' in window);
  await page.click('#campaign');
  expect(await page.locator('#card h2').textContent()).toContain('Shop');
  expect(errors).toEqual([]);
});

test('time runs out: grey patches, a spare canvas, then the end', async ({ page }) => {
  const errors = await open(page, '?seed=9&time=1&auto=campaign');
  for (let n = 0; n < 3; n++) {
    await page.waitForSelector('[data-door]');
    await page.click('[data-door="0"]');
    await started(page);
    await slam(page);
    await page.waitForFunction(() => (window as any).__game.round.over, null, { timeout: 20000 });
    await page.waitForSelector('#overlay:not([hidden]) #go', { timeout: 10000 });
    await page.waitForTimeout(500);
    const s = await state(page);
    expect(s.patched).toBeGreaterThan(15);
    if (n < 2) {
      expect(await page.locator('#card h2').textContent()).toBe('Goal missed');
      expect(s.spares).toBe(1 - n);
      if (!n) await shot(page, 'c5-patched');
      await page.click('#go');
      await page.click('#go');
    }
  }
  expect(await page.locator('#card h2').textContent()).toContain('short');
  await shot(page, 'c6-lost');
  await page.click('#home');
  expect(await page.locator('#campaign').textContent()).toBe('Campaign');
  expect(errors).toEqual([]);
});

test('odd shapes are played, and an Eye lights pieces and can be switched off', async ({ page }) => {
  const errors = await open(page, '?curios=face-eye,tree-eye');
  for (const shape of ['frame', 'cross', 'steps']) {
    // The painting with the most marks, on this shape.
    await page.evaluate((sh) => {
      const { camp } = (window as any).__game;
      camp.fresh(21);
      const c = camp.c;
      c.index = 5;
      const pair = c.choices(), x = { ...pair[0], shape: sh, special: true };
      const best = c.art.map((_: unknown, i: number) => i).sort((a: number, b: number) => n(b) - n(a))[0];
      function n(i: number) { const m = c.marks({ ...x, art: i }); return (m.face?.length ?? 0) + (m.tree?.length ?? 0); }
      c.choose({ ...x, art: best });
      (camp as any).go();
    }, shape);
    await started(page);
    await slam(page);
    await slam(page);
    await page.waitForTimeout(500);
    const lit = await page.evaluate(() => { const v = (window as any).__game.view; return v.lit.length; });
    expect(lit).toBe(2);
    await shot(page, `c7-${shape}`);
    await page.keyboard.press('e');
    expect(await page.evaluate(() => (window as any).__game.view.lit.length)).toBe(0);
    await page.click('#curios [data-eye="tree"]');
    expect(await page.evaluate(() => (window as any).__game.view.lit)).toEqual(['tree']);
    await page.keyboard.press('e');
    await page.keyboard.press('e');
    expect(await page.evaluate(() => (window as any).__game.view.lit.length)).toBe(2);
    await painting(page);
    expect((await state(page)).patched).toBe(0);
  }
  expect(errors).toEqual([]);
});

test('a beaten boss hands over a look, which stays on after a reload', async ({ page }) => {
  const errors = await open(page, '?seed=7&painting=4&target=3000&auto=campaign');
  await page.waitForSelector('.villain');
  await page.click('[data-door="0"]');
  await started(page);
  await painting(page);
  expect(await page.locator('.unlock').textContent()).toContain('Affiche');
  await shot(page, 'c8-unlock');
  await page.click('.unlock [data-wear]');
  expect(await page.evaluate(() => document.body.dataset.look)).toBe('affiche');
  await page.goto('/');
  await page.waitForFunction(() => '__game' in window);
  expect(await page.evaluate(() => document.body.dataset.look)).toBe('affiche');
  await page.click('#looks');
  expect(await page.locator('.lookcard:not([disabled])').count()).toBe(2);
  await page.waitForTimeout(600);
  await shot(page, 'c9-looks');
  await page.click('.lookcard >> nth=0');
  expect(await page.evaluate(() => document.body.dataset.look)).toBe('theatre');
  await page.click('#home');
  await page.click('#hall');
  await page.waitForTimeout(500);
  await shot(page, 'c10-gallery');
  expect(await page.locator('.hung.gold').count()).toBe(1);
  expect(errors).toEqual([]);
});

test('winning the last boss ends the campaign and clears the save', async ({ page }) => {
  const errors = await open(page, '?seed=3&painting=10&target=3000&auto=campaign');
  await page.click('[data-door="0"]');
  await started(page);
  expect((await state(page)).cells).toBe(70);
  await painting(page);
  expect(await page.locator('#card h2').textContent()).toContain('gallery is complete');
  await shot(page, 'c11-won');
  await page.click('#home');
  expect(await page.locator('#campaign').textContent()).toBe('Campaign');
  expect(errors).toEqual([]);
});

test('every look leaves the table, the column and the cards apart, and the last boss stays smooth in it', async ({ page }) => {
  for (const look of ['theatre', 'affiche', 'rose', 'night', 'pop']) {
    const errors = await open(page, `?seed=3&painting=10&curios=face-eye,tree-eye,frame,hot,solo&boosters=knife,ice,wand&look=${look}&auto=campaign`);
    await page.click('[data-door="0"]');
    await started(page);
    for (const [width, height] of [[1280, 800], [1366, 640], [1920, 1000]] as const) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(500);
      const o = await page.evaluate(() => {
        const box = (q: string) => document.querySelector(q)!.getBoundingClientRect(), v = (window as any).__game.view, c = v.canvasRect;
        const meet = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
        const table = new DOMRect(c.x, c.y, c.w, c.h), parts = ['#hud', '#plaque', '#curios', '#boosters'];
        const bad = parts.filter((q) => meet(box(q), table)).map((q) => `${q} over the table`);
        parts.forEach((a, i) => parts.slice(i + 1).forEach((b) => { if (meet(box(a), box(b))) bad.push(`${a} over ${b}`); }));
        for (const q of ['#chain', '#tools', '#plaque', '#curios', '#boosters']) { const b = box(q); if (b.left < -1 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1) bad.push(`${q} outside`); }
        if (meet(box('#chain'), box('#tools')) || meet(box('#chain'), table)) bad.push('chain covered');
        if (document.querySelector('#hud')!.scrollHeight > innerHeight) bad.push('column too tall');
        return { bad, cell: Math.round(v.cellPx) };
      });
      console.log(look, width, height, 'cell', o.cell);
      expect(o.bad, `${look} ${width}x${height}`).toEqual([]);
      if (height !== 1000) await shot(page, `look-${look}-${width}`);
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForTimeout(500);
    const times = page.evaluate(() => new Promise<number[]>((done) => { const t: number[] = []; let last = performance.now(); const go = (now: number) => { t.push(now - last); last = now; if (t.length < 130) requestAnimationFrame(go); else done(t.slice(5)); }; requestAnimationFrame(go); }));
    for (let i = 0; i < 10; i++) { await slam(page); await page.waitForTimeout(90); }
    const sorted = (await times).sort((a, b) => a - b), p95 = sorted[Math.floor(sorted.length * 0.95)]!;
    console.log(look, 'p95', p95.toFixed(1), 'max', sorted.at(-1)!.toFixed(1));
    expect(p95).toBeLessThan(17.5);
    expect(errors).toEqual([]);
  }
});
