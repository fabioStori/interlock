import { expect, test, type Page } from '@playwright/test';
/** From the home menu into the museum, as a player would; nothing if already inside. */
const visit = async (page: import('@playwright/test').Page, sel?: string) => {
  if (await page.locator('#museum-world.at-home').count()) await page.click('#museum-visit');
  if (!sel) return;
  // then the stairs, a storey at a time, to the room that holds it
  for (let i = 0; i < 8; i++) {
    const to = await page.locator(`.storey:has(${sel})`).getAttribute('data-floor'), at = await page.locator('.storey.here').getAttribute('data-floor');
    if (to === null || at === null || to === at) break;
    const next = await page.locator(`.storey[data-floor="${Number(at) + (Number(to) > Number(at) ? 1 : -1)}"]`).getAttribute('data-room');
    await page.click(`.museum-stairs [data-stairs="${next}"]`);
    await page.locator(`.storey.here[data-room="${next}"]`).waitFor();
  }
  // a thing off the side of a narrow screen comes into view when focused, as with the keys
  await page.focus(sel);
  await page.waitForFunction(() => !document.querySelector('.bld.glide'));
};

test.describe.configure({ timeout: 150000 });
const open = async (page: Page, query = '', taught = true, lessons = false) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${m.text()} ${m.location().url}`); });
  if (taught) await page.addInitScript(() => { localStorage.setItem('interlock.taught', 'true'); localStorage.setItem('interlock.arcadeSkip', 'true'); });
  if (!lessons) await page.addInitScript(() => { if (!localStorage.getItem('interlock.settings')) localStorage.setItem('interlock.settings', '{"lessons":false}'); });
  await page.goto('/' + query);
  await page.waitForFunction(() => '__game' in window);
  return errors;
};
const started = async (page: Page) => { await page.waitForFunction(() => { const g = (window as any).__game; return g.round && g.view.round === g.round && !g.view.blocked && !g.round.over; }); await page.waitForTimeout(800); };
const state = (page: Page) => page.evaluate(() => {
  const { round: r, run, camp } = (window as any).__game;
  return { score: r.score, level: r.level, combo: r.combo, clock: r.clock, running: r.running, between: r.between, over: r.over, patched: r.patched.length, mistakes: r.mistakes, loose: r.loose().length, cells: r.layout.cells.length, curios: run.curios, coins: run.coins, phase: camp.c?.phase, index: camp.c?.index };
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
    await page.waitForFunction((l) => { const r = (window as any).__game.round; return r.level > l || r.over; }, s.level);
    if ((await state(page)).over) break;
    await started(page);
  }
  await page.waitForSelector('#card h2 ~ .row #go', { state: 'visible' });
  await page.waitForTimeout(600);
};
/** What the display itself does with nothing to draw: not every one runs at exactly 60 Hz. */
const idle = async (page: Page) => {
  await page.goto('about:blank');
  return page.evaluate(() => new Promise<number>((done) => { const t: number[] = []; let last = performance.now(); const go = (now: number) => { t.push(now - last); last = now; if (t.length < 130) requestAnimationFrame(go); else { const s = t.slice(5).sort((a, b) => a - b); done(s[Math.floor(s.length * 0.95)]!); } }; requestAnimationFrame(go); }));
};
/** How much later than that a frame may be: timer rounding. */
const ROUNDING = 0.8;
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/${name}.png` });

test('a first campaign: practice, two doors, three levels, the result, the shop and the next doors', async ({ page }) => {
  const errors = await open(page, '?seed=7&target=3000', false);
  await page.click('#campaign');
  await page.waitForSelector('#skip', { state: 'visible' });
  await page.click('#skip');
  await page.click('#go'); // the rules
  await page.waitForSelector('.route');
  expect(await page.locator('#card h2').textContent()).toBe('New campaign');
  expect(await page.locator('#card').textContent()).toContain('Miss it and the campaign ends');
  expect(await page.locator('[data-level][aria-pressed=true]').getAttribute('data-level')).toBe('studio');
  expect(await page.evaluate(() => localStorage.getItem('interlock.save'))).toBeNull(); // not until it starts
  await page.waitForTimeout(400);
  await shot(page, 'c0-intro');
  await page.click('#go');
  await page.waitForSelector('[data-door]');
  expect(await page.locator('.route li').count()).toBe(10);
  expect(await page.locator('[data-door]').count()).toBe(2);
  await page.waitForTimeout(500);
  await shot(page, 'c1-doors');
  await page.click('[data-door="0"]');
  await started(page);
  let s = await state(page);
  expect(s.running).toBe(false);
  expect(s.cells).toBe(24);
  expect((await page.locator('#round-name').textContent())?.replace(/\u00a0/g, ' ')).toBe('Painting 1 of 10'); // "1 of 10" is kept together with no-break spaces
  expect(await page.locator('#round-note').textContent()).toContain('Level 1 of 3');
  await slam(page);
  expect((await state(page)).running).toBe(true);
  await painting(page);
  await shot(page, 'c2-result');
  expect(await page.locator('#card h2').textContent()).toBe('Painting finished!');
  expect(await page.locator('#cash').isVisible()).toBe(false);
  await page.click('#go');
  expect(await page.locator('#card h2').textContent()).toContain('Shop');
  expect((await state(page)).coins).toBeGreaterThan(8);
  await page.click('[data-shelf] >> nth=0');
  await page.click('[data-buy]:not([disabled]) >> nth=0');
  await page.waitForTimeout(400);
  await shot(page, 'c3-shop');
  await page.click('#go');
  expect(await page.locator('#card h2').textContent()).toBe('Painting 2 of 10');
  expect(errors).toEqual([]);
});

test('supplies that grow: the same one bought again goes a level higher, in another colour, and is used as strong as that', async ({ page }) => {
  const errors = await open(page, '?seed=7');
  await page.click('#campaign');
  await page.click('#go');
  await page.click('[data-door="0"]');
  await started(page);
  await page.evaluate(() => { (window as any).__game.round.spec.target = 1; });
  await painting(page);
  await page.click('#go');
  await page.waitForSelector('[data-shelf]');
  await page.evaluate(() => {
    const g = (window as any).__game;
    Object.assign(g.run, { coins: 40, boosters: ['knife', 'hourglass'], strength: {}, shelves: [], shelf: 'boosters', offers: ['hourglass', 'knife', 'knife'].map((id) => ({ kind: 'booster', id, price: 3, sold: false })) });
    g.camp.shop();
  });
  await expect(page.locator('[data-buy="0"] .raise')).toHaveText('yours to level 2');
  await expect(page.locator('[data-buy="0"]')).toContainText('+20 seconds');
  await page.click('[data-buy="0"]');
  await page.click('[data-buy="1"]');
  await expect(page.locator('[data-buy="2"] .raise')).toHaveText('yours to level 3');
  await expect(page.locator('[data-buy="2"] .tile.lv3')).toHaveCount(1);
  await page.waitForTimeout(300);
  await shot(page, 'c27-supply-levels');
  await page.click('[data-buy="2"]');
  expect(await page.evaluate(() => { const { run } = (window as any).__game; return [run.boosters, run.strength, run.coins]; })).toEqual([['knife', 'hourglass'], { knife: 3, hourglass: 2 }, 31]);
  await expect(page.locator('.slot.supply .tile.lv3')).toHaveCount(1);
  await expect(page.locator('.slot.supply .tile.lv2')).toHaveCount(1);
  await expect(page.locator('.slot.supply', { hasText: 'Palette Knife' })).toContainText('Sell $4');
  await page.setViewportSize({ width: 390, height: 760 });
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('#card .offer, #card .slot')].filter((e) => { const r = e.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth + 1; }).length)).toBe(0);
  await page.locator('.slot.supply').first().scrollIntoViewIfNeeded();
  await shot(page, 'c28-supply-levels-phone');
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.click('#go');
  await page.click('[data-door="0"]');
  await started(page);
  await expect(page.locator('#boosters .tile.lv3')).toHaveCount(1);
  await slam(page);
  const left = () => page.evaluate(() => { const r = (window as any).__game.round; return r.box.length + r.loose().reduce((a: number, c: { members: number[] }) => a + c.members.length, 0); });
  const before = await left();
  await page.keyboard.press('1');
  await page.waitForTimeout(300);
  expect(before - (await left())).toBe(4); // the Palette Knife at level 3
  expect(await page.evaluate(() => [(window as any).__game.run.boosters, (window as any).__game.run.strength])).toEqual([['hourglass'], { hourglass: 2 }]);
  await expect(page.locator('#boosters .tile.lv2')).toHaveCount(1);
  await shot(page, 'c29-supply-level-hud');
  expect(errors).toEqual([]);
});

test('save and quit comes back just where it was left in the level', async ({ page }) => {
  const errors = await open(page, '?seed=5&target=90000');
  await page.click('#campaign');
  await page.click('#go');
  await page.click('[data-door="1"]');
  await started(page);
  await level(page);
  await page.waitForFunction(() => (window as any).__game.round.level === 1);
  await started(page);
  await slam(page);
  const at = (await state(page)).score;
  await page.click('#pause');
  await page.click('#quit');
  expect(await page.locator('#campaign').textContent()).toContain('Continue the campaign');
  expect(await page.locator('.home-hero').textContent()).toContain('1 of 10');
  await page.reload();
  await page.waitForFunction(() => '__game' in window);
  await page.click('#campaign');
  await started(page);
  const s = await state(page);
  expect([s.level, s.score, s.running]).toEqual([1, at, false]);
  await page.waitForTimeout(800);
  await shot(page, 'c4-continued');
  await page.evaluate(() => { (window as any).__game.round.spec.target = 1; });
  await painting(page);
  await page.click('#go');
  await page.waitForSelector('[data-shelf]');
  await page.click('[data-shelf] >> nth=1');
  const shelf = await page.locator('[data-buy]').allTextContents();
  await page.reload();
  await page.waitForFunction(() => '__game' in window);
  await page.click('#campaign');
  expect(await page.locator('#card h2').textContent()).toContain('Shop');
  expect(await page.locator('[data-buy]').allTextContents()).toEqual(shelf); // the open shelf stays open
  expect(errors).toEqual([]);
});

test('past the goal the painting completes itself, and a win is kept when it is left meanwhile', async ({ page }) => {
  const errors = await open(page, '?seed=5&target=90000');
  await page.click('#campaign');
  await page.click('#go');
  await page.click('[data-door="0"]');
  await started(page);
  await level(page);
  await page.waitForFunction(() => (window as any).__game.round.level === 1);
  await started(page);
  await page.evaluate(() => { const r = (window as any).__game.round; r.spec.target = r.score + 1; });
  const win = async () => { await slam(page); const at = await page.evaluate(() => { const { round: r, view: v } = (window as any).__game; return { settled: r.settled, loose: r.loose().length, gliding: v.gliding }; }); expect(at).toMatchObject({ settled: true, loose: 0 }); expect(at.gliding).toBeGreaterThan(1); };
  await win();
  // Read at once: on a slow machine the painting can complete itself within a second or two, and clear the save.
  const score = (await state(page)).score, save = await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.save')!));
  expect(save.resume.score).toBe(score);
  expect(await page.locator('#banner').textContent()).toContain('Goal reached!');
  expect(await page.locator('#levels .past').count()).toBe(3);
  // The table is stopped as the ending starts: on a slow machine it would be over before the test could leave it.
  await page.waitForFunction(() => {
    const view = (window as any).__game.view;
    if (!(view.varnish || view.revealing)) return false; // WebKit uses the drawn reveal when WebGL is unavailable.
    view.app.ticker.stop();
    return true;
  });
  await shot(page, 'c4c-varnish');
  // Left before the result: the goal comes from the address here, so it is lowered to what was reached.
  await page.goto('/?seed=5&target=3000');
  await page.waitForFunction(() => '__game' in window);
  await page.click('#campaign');
  await page.waitForFunction(() => (window as any).__game.round?.settled);
  await page.waitForTimeout(1000);
  await page.keyboard.press('x'); // a key hurries the end animation; a mouse click does not
  await page.waitForSelector('#card h2 ~ .row #go', { state: 'visible', timeout: 15000 });
  expect((await state(page)).score).toBe(score);
  expect(await page.locator('#card h2').textContent()).toBe('Painting finished!');
  expect(await page.locator('.hung.gold').count()).toBe(1);
  await page.waitForTimeout(600);
  await shot(page, 'c4d-result');
  await page.click('#go');
  await page.waitForSelector('[data-shelf]');
  expect(errors).toEqual([]);
});

test('time runs out: grey patches, the campaign ends at the first missed goal, then the paintbox', async ({ page }) => {
  const errors = await open(page, '?seed=9&time=1&curios=glue,hot&auto=campaign');
  await page.waitForSelector('[data-door]');
  await expect(page.locator('[data-door="0"] .prize')).toContainText('Prize if you reach the goal');
  await page.click('[data-door="0"]');
  await started(page);
  await slam(page);
  // three levels run out on game time, which crawls where there is no graphics card
  await page.waitForFunction(() => (window as any).__game.round.over, null, { timeout: 45000 });
  await page.waitForSelector('#overlay:not([hidden]) #go', { timeout: 10000 });
  await page.waitForTimeout(500);
  const s = await state(page);
  expect(s.patched).toBeGreaterThan(10);
  expect(await page.locator('#card h2').textContent()).toContain('short');
  await expect(page.locator('#card')).toContainText('the goal was missed, so the campaign ends');
  expect(s.phase).toBe('done');
  await shot(page, 'c5-patched');
  expect(await page.locator('[data-keep][aria-pressed=true]').getAttribute('data-keep')).toBe('hot'); // the dearest
  await page.click('[data-keep=glue]');
  await expect(page.locator('.tracks')).toContainText('No painting hung this campaign');
  await expect(page.locator('.tracks')).toContainText('of 30 points');
  await shot(page, 'c6-lost');
  await expect(page.locator('#home')).toHaveText('Back to the museum');
  await page.click('#home');
  await expect(page.locator('#campaign')).toContainText('Start the campaign');
  await visit(page, '#ledger');
  await page.click('#ledger');
  await expect(page.locator('.next-steps')).toContainText('Keep Block Print to open The Mosaicist');
  await page.waitForTimeout(1500);
  await shot(page, 'c6a-menu');
  await page.click('#book');
  await expect(page.locator('.book-count')).toContainText('Kept 1 of 60');
  await expect(page.locator('.book li.kept')).toContainText(['Strong Glue']);
  await expect(page.locator('.book.presets li', { hasText: 'The Mosaicist' })).toContainText('Keep Block Print to open it');
  await expect(page.locator('.book.presets li', { hasText: 'The Apprentice' })).toContainText('Open from the start');
  await page.waitForTimeout(600);
  await shot(page, 'c6d-book');
  await page.click('#home');
  await page.click('#home');
  await visit(page, '#hall');
  await page.click('#hall');
  await expect(page.locator('ol.past li')).toHaveCount(1);
  await expect(page.locator('ol.past li').first()).toContainText('Ended at painting 1');
  await page.locator('ol.past').scrollIntoViewIfNeeded();
  await shot(page, 'c6c-past');
  await page.click('#home');
  await page.goto('/');
  await page.waitForFunction(() => '__game' in window);
  await page.click('#campaign');
  await expect(page.locator('[data-start="mosaicist"]')).toBeDisabled(); // Block is not kept
  await page.click('[data-start="custom"]');
  await expect(page.locator('#go')).toHaveText('Pack your paintbox');
  await page.click('#go');
  expect(await page.locator('.budget').textContent()).toContain('5 of 5');
  await page.waitForTimeout(400);
  await shot(page, 'c6b-paintbox');
  await page.click('[data-pack=glue]');
  expect(await page.locator('.budget').textContent()).toContain('0 of 5');
  await page.click('#go');
  expect(await page.evaluate(() => { const { run, camp } = (window as any).__game; return [run.curios, camp.c.index]; })).toEqual([['glue'], 0]);
  expect(errors).toEqual([]);
});

test('the shop: tools in another order by mouse and by key, polish, the counter', async ({ page }) => {
  const errors = await open(page, '?seed=7&target=3000&curios=glue,solo,hot&boosters=ice&auto=campaign');
  await page.click('[data-door="0"]');
  await started(page);
  await painting(page);
  await page.evaluate(() => { (window as any).__game.run.coins = 60; });
  await page.click('#go');
  const order = () => page.evaluate(() => (window as any).__game.run.curios.join());
  expect(await order()).toBe('glue,solo,hot');
  await page.waitForTimeout(500); // the card is still opening
  const a = (await page.locator('[data-tool="0"] .grab').boundingBox())!, b = (await page.locator('[data-tool="2"]').boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
  await page.waitForTimeout(150);
  await shot(page, 'c3b-dragging');
  await page.mouse.up();
  expect(await order()).toBe('solo,hot,glue');
  await page.focus('[data-tool="2"]');
  await page.keyboard.press('ArrowLeft');
  expect(await order()).toBe('solo,glue,hot');
  expect(await page.evaluate(() => (document.activeElement as HTMLElement).dataset.tool)).toBe('1');
  await page.click('[data-polish=solo]');
  expect(await page.evaluate(() => (window as any).__game.run.level('solo'))).toBe(2);
  for (const id of ['sitting']) { await page.click(`[data-counter=${id}]`); await expect(page.locator(`[data-counter=${id}]`)).toBeDisabled(); }
  await page.waitForTimeout(400);
  await shot(page, 'c3c-polished');
  await page.click('#go');
  await expect(page.locator('.door svg.covered')).toHaveCount(2); // both canvases covered: no Infrared Camera
  expect(errors).toEqual([]);
});

test('odd shapes are played, and an Eye lights pieces and can be switched off', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = await open(page, '?curios=face-eye,tree-eye');
  for (const shape of ['frame', 'cross', 'steps', 'tondo', 'arch', 'fan', 'lozenge', 'triptych']) {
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
    if (shape !== 'frame' && shape !== 'triptych') continue;
    await page.evaluate(() => {
      const round = (window as any).__game.round;
      round.spec.target = round.score + 1;
    });
    await painting(page);
    expect((await state(page)).patched).toBe(0);
  }
  expect(errors).toEqual([]);
});

test('a themed campaign by your own rules: its paintings only, the label beside each, and the rules kept', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('interlock.step', '4'));
  const errors = await open(page, '?seed=11&target=3000');
  await page.click('#campaign');
  await page.click('[data-theme=japan]');
  await page.click('[data-level=studio]'); // the ladder, at its highest open step: 4, the Old Master
  await page.click('[data-level=own]'); // starts from step 4
  await page.click('[data-rule="supplies,1"]');
  await page.click('[data-rule="alike,1"]');
  await page.waitForTimeout(400);
  await shot(page, 'c12-setup');
  await page.click('#go');
  const c = () => page.evaluate(() => { const x = (window as any).__game.camp.c; return { rules: x.rules, theme: x.collection, tags: x.choices().map((v: any) => x.art[v.art].tags) }; });
  let now = await c();
  expect(now.rules).toMatchObject({ tools: 5, supplies: 3, alike: 1, price: 1 });
  expect(now.theme).toBe('japan');
  for (const t of now.tags) expect(t).toContain('japan');
  await page.click('[data-door="0"]');
  await started(page);
  await painting(page);
  await expect(page.locator('.label').first()).toBeVisible();
  await shot(page, 'c13-label');
  await page.reload();
  await page.waitForFunction(() => '__game' in window);
  await page.click('#campaign');
  now = await c();
  expect([now.rules.supplies, now.theme]).toEqual([3, 'japan']);
  await page.goto('/');
  await page.waitForFunction(() => '__game' in window);
  await visit(page, '#hall');
  await page.click('#hall');
  await page.click('[data-label]');
  await expect(page.locator('#card .label').first()).toBeVisible();
  await shot(page, 'c14-gallery-label');
  await page.click('#back');
  await page.click('[data-room="japan"]');
  await expect(page.locator('[data-room="japan"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.room-line')).toContainText('Japanese prints');
  const of = Number((await page.locator('[data-room="japan"] small').textContent())!.match(/of (\d+)/)![1]);
  await expect(page.locator('#card .wall > *')).toHaveCount(of);
  await shot(page, 'c14b-gallery-room');
  expect(errors).toEqual([]);
});

test('the daily challenge: the same game twice, kept as today’s best, and the marks fade while a piece is held', async ({ page }) => {
  const errors = await open(page);
  await page.click('#daily');
  await page.waitForTimeout(500);
  await shot(page, 'd1-daily');
  const games: unknown[] = [];
  for (let i = 0; i < 2; i++) {
    await page.click('#go');
    await started(page);
    games.push(await page.evaluate(() => { const { round: r } = (window as any).__game; return [r.spec.board.seed, r.spec.target, r.layout.cells.length, r.spec.boss, r.primed]; }));
    if (i) break;
    // Keep this coverage about the Daily result and mark fade, not a full 30-piece timed challenge.
    await page.evaluate(() => { const r = (window as any).__game.round; r.spec.target = 1; r.spec.settle = true; });
    const [a, b] = await page.evaluate(() => { const { round: r, view: v } = (window as any).__game, p = r.loose()[0].members[0]; return [v.screen(p, false), v.screen(p, true)]; });
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 });
    await page.waitForFunction(() => (window as any).__game.view.dim > 0.95);
    await page.waitForTimeout(400);
    await shot(page, 'd2-held');
    await page.mouse.move(b.x, b.y, { steps: 4 });
    await page.mouse.up();
    await page.waitForFunction(() => (window as any).__game.view.dim < 0.05);
    await page.waitForSelector('#overlay:not([hidden]) #go', { state: 'visible', timeout: 30_000 });
    await page.waitForTimeout(800);
    await shot(page, 'd3-over');
    const [met, hung] = await page.evaluate(() => { const r = (window as any).__game.round; return [r.targetHit, Object.keys(JSON.parse(localStorage.getItem('interlock.gallery') ?? '{}')).length]; });
    expect(hung).toBe(met ? 1 : 0); // a goal reached hangs the painting
    if (met) await expect(page.locator('#card')).toContainText('in your gallery');
    const best = (await state(page)).score;
    expect(best).toBeGreaterThan(0);
  }
  expect(games[1]).toEqual(games[0]);
  await page.goto('/');
  await page.waitForFunction(() => '__game' in window);
  await shot(page, 'd4-title');
  expect(await page.locator('#daily').textContent()).toMatch(/[1-9]/);
  expect(errors).toEqual([]);
});

test('a beaten boss hands over a look, which stays on after a reload', async ({ page }) => {
  const errors = await open(page, '?seed=7&painting=4&target=3000&auto=campaign');
  await page.waitForSelector('.villain');
  await page.click('[data-door="0"]');
  await started(page);
  await painting(page);
  expect(await page.locator('.unlock').textContent()).toContain('Starry Night');
  await shot(page, 'c8-unlock');
  await page.click('.unlock [data-wear]');
  expect(await page.evaluate(() => document.body.dataset.look)).toBe('vangogh');
  await page.goto('/');
  await page.waitForFunction(() => '__game' in window);
  expect(await page.evaluate(() => document.body.dataset.look)).toBe('vangogh');
  await visit(page, '#looks');
  await page.click('#looks');
  expect(await page.locator('.lookcard:not([disabled])').count()).toBe(2);
  await page.waitForTimeout(600);
  await shot(page, 'c9-looks');
  await page.click('.lookcard >> nth=0');
  expect(await page.evaluate(() => document.body.dataset.look)).toBe('monet');
  await page.click('#home');
  await visit(page, '#hall');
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
  await expect(page.locator('.tracks')).toContainText('1 painting hung this campaign. Your gallery: 1 of');
  await shot(page, 'c11-won');
  await page.click('#home');
  await expect(page.locator('#campaign')).toContainText('Start the campaign');
  expect(errors).toEqual([]);
});

test('every look leaves the table, the column and the cards apart, and the last boss stays smooth in it', async ({ page, browserName }) => {
  test.setTimeout(300_000); // seven paintings, each checked at three viewport sizes
  const still = await idle(page);
  for (const look of ['monet', 'vangogh', 'hokusai', 'seurat', 'cezanne', 'vermeer', 'mine']) {
    const errors = await open(page, `?seed=3&painting=10&curios=face-eye,tree-eye,frame,hot,solo&boosters=knife,ice,wand&look=${look}&auto=campaign`);
    await page.click('[data-door="0"]');
    await started(page);
    // Let Auto graphics finish its slow-frame check before measuring the settled table.
    await page.waitForTimeout(5500);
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
    // Headless WebKit's fallback renderer does not produce display-rate frame samples;
    // keep its full layout coverage and measure frame pacing on the WebGL-backed engine.
    if (browserName === 'webkit') { expect(errors).toEqual([]); continue; }
    const renderer = await page.evaluate(() => {
      const gl = (window as any).__game.view.app.renderer.gl as WebGLRenderingContext | undefined;
      if (!gl) return 'canvas';
      const info = gl.getExtension('WEBGL_debug_renderer_info') as { UNMASKED_RENDERER_WEBGL: number } | null;
      return String(gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)).toLowerCase();
    });
    console.log(look, 'renderer', renderer);
    if (/canvas|swiftshader|llvmpipe|software/.test(renderer)) { expect(errors).toEqual([]); continue; }
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForTimeout(500);
    for (let i = 0; i < 10; i++) { await slam(page); await page.waitForTimeout(90); }
    // Let the last splash and ring finish; measure steady play, not the effects from the slams.
    await page.waitForTimeout(2500);
    // Keep WebDriver command latency out of the frame samples.
    const times = page.evaluate(() => new Promise<number[]>((done) => { const t: number[] = []; let last = performance.now(); const go = (now: number) => { t.push(now - last); last = now; if (t.length < 130) requestAnimationFrame(go); else done(t.slice(5)); }; requestAnimationFrame(go); }));
    const sorted = (await times).sort((a, b) => a - b), p95 = sorted[Math.floor(sorted.length * 0.95)]!;
    console.log(look, 'idle p95', still.toFixed(1), 'p95', p95.toFixed(1), 'max', sorted.at(-1)!.toFixed(1));
    expect(p95).toBeLessThan(still + ROUNDING);
    expect(errors).toEqual([]);
  }
});

test('no ideas on trial: a save with the museum and briefs switched on still opens, with neither; commissions come on plain paintings, The Forger brings fakes and a Loupe', async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('interlock.twists', JSON.stringify(['museum', 'briefs'])); localStorage.setItem('interlock.museum', JSON.stringify({ rooms: [], tickets: 3 })); });
  let errors = await open(page);
  expect(await page.locator('#ideas, #museum, [data-idea]').count()).toBe(0);
  for (const id of ['#campaign', '#arcade', '#daily', '#custom', '#duo', '#learn']) await expect(page.locator(id)).toHaveCount(1);
  await expect(page.locator('#museum-world.at-home')).toHaveCount(1); // the game opens on the menu
  await shot(page, 'c12-menu');
  errors = await open(page, '?seed=20&painting=5&target=3000&auto=campaign');
  await page.waitForSelector('[data-door="1"]');
  expect(await page.locator('.commission').count()).toBe(1);
  await shot(page, 'c13-commission');
  await page.click('[data-door="0"]');
  await started(page);
  expect(await page.evaluate(() => { const { round: r, run } = (window as any).__game; return [r.forgeries, r.forged.size, run.boosters.includes('loupe')]; })).toEqual([1, 1, true]);
  expect(await page.evaluate(() => !!(window as any).__game.round.spec.briefs)).toBe(false);
  await shot(page, 'c14-forger-practice');
  await page.goto('/?seed=20&painting=7&target=3000&auto=campaign');
  await page.waitForSelector('.villain');
  expect(await page.locator('.villain').textContent()).toContain('The Forger');
  expect(await page.locator('.commission').count()).toBe(0);
  await page.click('[data-door="0"]');
  await started(page);
  expect(await page.evaluate(() => (window as any).__game.round.forged.size)).toBe(2);
  await shot(page, 'c15-forger');
  expect(errors).toEqual([]);
});

test('presets: the Apprentice open, the rest locked until their tools are kept; a kept pair opens the Mosaicist, marked new, with Glue, Block and its rule', async ({ page }) => {
  const errors = await open(page, '?seed=7', false);
  await page.click('#campaign');
  await page.waitForSelector('#skip', { state: 'visible' });
  await page.click('#skip');
  await page.click('#go'); // the rules
  await page.waitForSelector('[data-start]');
  expect(await page.locator('[data-start]').count()).toBe(10); // bare, eight presets, Custom
  expect(await page.locator('[data-start="none"]').getAttribute('aria-pressed')).toBe('true');
  expect(await page.locator('[data-start]:disabled').count()).toBe(8);
  await expect(page.locator('[data-start="apprentice"]')).toBeEnabled();
  await expect(page.locator('[data-start="custom"]')).toBeDisabled();
  expect(await page.locator('[data-start="copyist"]').textContent()).toContain('Keep Face Eye and Colour Eye in your paintbox');
  await page.evaluate(() => localStorage.setItem('interlock.paintbox', JSON.stringify(['glue', 'block'])));
  await page.goto('/?seed=7');
  await page.waitForFunction(() => '__game' in window);
  await page.click('#campaign');
  await page.waitForSelector('[data-start]');
  await expect(page.locator('[data-start="mosaicist"]')).toBeEnabled();
  await expect(page.locator('[data-start="mosaicist"] .fresh')).toHaveText('New');
  await expect(page.locator('[data-start="custom"]')).toBeEnabled();
  await page.click('[data-start="mosaicist"]');
  expect(await page.locator('[data-start="mosaicist"]').getAttribute('aria-pressed')).toBe('true');
  await page.locator('[data-start]').first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await shot(page, 'c16-starts');
  await page.click('#go');
  await page.waitForSelector('[data-door]');
  expect(await page.evaluate(() => (window as any).__game.run.curios)).toEqual(['glue', 'block']);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.campaign')!).start)).toBe('mosaicist');
  await page.click('[data-door="0"]');
  await started(page);
  const mods = await page.evaluate(() => { const m = (window as any).__game.round.mods; return [m.joinPaint, m.capacity]; });
  expect(mods).toEqual([10, 7]);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.save')!).start)).toBe('mosaicist');
  expect(errors).toEqual([]);
});

test('the last boss hangs the campaign on one wall, the pictures large', async ({ page }) => {
  const errors = await open(page, '?seed=3&painting=10&target=3000&auto=campaign');
  await page.waitForSelector('[data-door]');
  await page.evaluate(() => { const c = (window as any).__game.camp.c; c.gallery = c.art.slice(0, 9).map((a: { id: string }, i: number) => ({ id: a.id, score: 1, gold: i % 3 === 0, met: i !== 4 })); });
  await page.click('[data-door="0"]');
  await started(page);
  expect(await page.evaluate(() => (window as any).__game.camp.wall?.title)).toBe('Mise en abyme');
  await page.waitForTimeout(600);
  await shot(page, 'c17-mural');
  expect(errors).toEqual([]);
});

test('levels a painting: one level puts the whole painting on one clock, with a lower goal', async ({ page }) => {
  const errors = await open(page, '?seed=7', false);
  await page.click('#campaign');
  await page.waitForSelector('#skip', { state: 'visible' });
  await page.click('#skip');
  await page.click('#go'); // the rules
  await page.waitForSelector('[data-levels]');
  expect(await page.locator('[data-levels="3"]').getAttribute('aria-pressed')).toBe('true');
  await page.click('[data-levels="1"]');
  expect(await page.locator('#card .how').textContent()).toContain('One level');
  await page.locator('[data-levels]').first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await shot(page, 'c18-levels');
  await page.click('#go');
  await page.waitForSelector('[data-door]');
  expect(await page.locator('[data-door="0"] small').first().textContent()).toMatch(/^\d+ in \d+s$/);
  await page.click('[data-door="0"]');
  await started(page);
  expect(await page.locator('#round-note').textContent()).toContain('Level 1 of 1');
  expect(await page.evaluate(() => (window as any).__game.round.spec.levels.length)).toBe(1);
  await shot(page, 'c19-one-level');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.save')!).levels)).toBe(1);
  expect(errors).toEqual([]);
});

test('the Sunday Painter: a helper paints pieces in, a loose piece is given a bonus mark, and more pay', async ({ page }) => {
  const errors = await open(page, '?seed=11&target=3000');
  await page.click('#campaign');
  await page.click('[data-level=sunday]');
  await expect(page.locator('#card .rules')).toContainText('A piece is painted in every 15s');
  await page.waitForTimeout(300);
  await shot(page, 'c20-sunday');
  await page.click('#go');
  await page.click('[data-door="0"]');
  await started(page);
  await slam(page); // the clock starts with the first piece held
  const before = await page.evaluate(() => { const r = (window as any).__game.round; r.helpWait = 0.2; r.giftWait = 0.2; return r.filled.size; });
  await page.waitForFunction((n) => { const r = (window as any).__game.round; return r.filled.size > n && r.specials.size > 0; }, before);
  await page.waitForTimeout(500);
  await shot(page, 'c21-helper');
  await painting(page);
  await expect(page.locator('.payout')).toContainText('Pay at 125%');
  await shot(page, 'c22-pay');
  expect(errors).toEqual([]);
});

test('briefs: a lesson once the first painting with them is chosen, then a card under the score that the table leaves room for, on a phone too', async ({ page }) => {
  const errors = await open(page, '?seed=7&try=briefs&painting=3', true, true);
  await page.click('#campaign');
  await page.click('#go');
  await page.click('[data-door="0"]');
  await page.waitForSelector('#lesson-ok');
  expect(await page.locator('#card .lesson[data-lesson=briefs]').count()).toBe(1);
  await page.locator('#card .lesson[data-lesson=briefs]').scrollIntoViewIfNeeded();
  await shot(page, 'c30-briefs-lesson');
  await page.click('#lesson-ok');
  await started(page);
  await page.evaluate(() => { const r = (window as any).__game.round; r.running = true; r.briefWait = 0; });
  await expect(page.locator('#brief')).toBeVisible();
  await expect(page.locator('#brief .tag')).toHaveText('Brief');
  const room = () => page.evaluate(() => { const b = document.getElementById('brief')!.getBoundingClientRect(), p = document.getElementById('plaque')!.getBoundingClientRect(); return [b.top >= p.bottom - 1, (window as any).__game.view.insets.top >= b.bottom - 1]; });
  expect(await room()).toEqual([true, true]);
  await page.waitForTimeout(300);
  await shot(page, 'c31-brief');
  await page.setViewportSize({ width: 390, height: 760 });
  await page.waitForTimeout(600);
  await expect(page.locator('#brief')).toBeVisible();
  expect(await page.evaluate(() => { const b = document.getElementById('brief')!.getBoundingClientRect(); return [b.left >= 0, b.right <= innerWidth, (window as any).__game.view.insets.top >= b.bottom - 1]; })).toEqual([true, true, true]);
  await shot(page, 'c32-brief-phone');
  await page.evaluate(() => { (window as any).__game.round.brief.left = 0.01; });
  await expect(page.locator('#brief.missed')).toContainText('It cost nothing');
  await shot(page, 'c33-brief-missed-phone');
  expect(errors).toEqual([]);
});

test('picture lessons: once a painting is chosen, its rules, the Sunday helper once, the plate opens them again, and Settings turns them off', async ({ page }) => {
  const errors = await open(page, '?seed=11', true, true);
  await page.click('#campaign');
  await page.click('[data-level=sunday]');
  await page.click('#go');
  await page.waitForSelector('[data-door]');
  expect(await page.locator('#lesson-ok').count()).toBe(0); // the doors come first
  const onDoors = await page.locator('#card details.lessons .lesson').count();
  await page.click('[data-door="0"]');
  await page.waitForSelector('#lesson-ok');
  // left on the lesson, the campaign comes back to it
  await page.reload();
  await page.waitForFunction(() => '__game' in window);
  await page.click('#campaign');
  await page.waitForSelector('#lesson-ok');
  expect(await page.locator('#card .lesson[data-lesson=sunday]').count()).toBe(1);
  expect(await page.locator('#card .lesson[data-lesson=twins]').count()).toBe(1);
  const rules = await page.locator('#card .lesson').count();
  expect(rules).toBeGreaterThan(1); // the rule practised for the first boss, too
  await page.waitForTimeout(300);
  await shot(page, 'c23-lessons');
  expect(onDoors).toBe(rules - 2); // the Sunday helper and look-alikes are shown once, on the lesson card
  await page.click('#lesson-ok');
  await started(page);
  expect(JSON.parse((await page.evaluate(() => localStorage.getItem('interlock.lessons')))!)).toContain('sunday');
  await page.click('#plate');
  await expect(page.locator('#card details.lessons[open] .lesson')).toHaveCount(rules - 2);
  await page.waitForTimeout(300);
  await shot(page, 'c24-plate');
  // the rules open as a sheet that fits the screen; Close goes back to the paused card
  await expect(page.locator('#card details.lessons .sheet-box .lesson:not([hidden])')).toHaveCount(1);
  await page.click('.pager [data-go="0"]');
  await expect(page.locator('#card details.lessons[open]')).toHaveCount(0);
  await page.click('#go');
  await page.click('#settings');
  await page.uncheck('#settings-panel [data-set=lessons]');
  expect(JSON.parse((await page.evaluate(() => localStorage.getItem('interlock.settings')))!).lessons).toBe(false);
  expect(errors).toEqual([]);
});

test('look-alikes on Sunday: their places outlined while one is held, and a drop on the wrong one goes back at no cost', async ({ page }) => {
  const errors = await open(page, '?seed=11&target=99999');
  await page.click('#campaign');
  await page.click('[data-level=sunday]');
  await page.click('#go');
  await page.click('[data-door="0"]');
  await started(page);
  const pick = () => page.evaluate(() => {
    const { round: r, view: v } = (window as any).__game;
    for (const c of r.loose()) {
      if (c.members.length !== 1) continue;
      const p = c.members[0], list = r.twins(p), q = list.find((x: number) => x !== p);
      if (q !== undefined) return { p, q, n: list.length, from: v.screen(p, false), to: v.screen(q, true) };
    }
    return null;
  });
  let found = await pick();
  for (let i = 0; !found && i < 2; i++) { const s = await state(page); await level(page); await page.waitForFunction((l) => (window as any).__game.round.level > l, s.level); await started(page); found = await pick(); }
  expect(found).not.toBeNull();
  const { p, q, n, from, to } = found!;
  const before = await state(page);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2);
  await page.mouse.move(to.x, to.y);
  expect(await page.evaluate(() => (window as any).__game.view.held?.cluster.members.length)).toBe(1);
  await page.waitForTimeout(200);
  await shot(page, 'c25-twins');
  await page.mouse.up();
  await page.waitForTimeout(250);
  await shot(page, 'c26-twin-back');
  const after = await state(page);
  expect(after.mistakes).toBe(before.mistakes);
  expect(await page.evaluate(([a, b]) => { const r = (window as any).__game.round; return r.table.clusterOf(a).locked || r.table.clusterOf(b).locked; }, [p, q])).toBe(false);
  expect(n).toBeGreaterThan(1);
  expect(errors).toEqual([]);
});

test('the Exhibition: locked until 5 collections are won, then three of them, one an act, and a closing card', async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('interlock.won', localStorage.getItem('interlock.won') ?? '["all","monet","vangogh","japan","water"]'); localStorage.setItem('interlock.paintbox', '["glue"]'); });
  const errors = await open(page, '?seed=5&target=600&painting=10');
  await visit(page, '#ledger');
  await page.click('#ledger');
  await expect(page.locator('.next-steps')).toContainText('4 of 5 collections won for the Exhibition');
  await page.click('#ledger-go');
  await expect(page.locator('[data-theme=exhibition]')).toBeDisabled();
  await expect(page.locator('[data-theme=exhibition]')).toContainText('4 of 5 collections won');
  await page.click('#home');
  await page.evaluate(() => localStorage.setItem('interlock.won', '["all","monet","vangogh","japan","water","blue"]'));
  await page.reload();
  await page.waitForFunction(() => '__game' in window);
  await visit(page, '#ledger');
  await page.click('#ledger');
  await expect(page.locator('.next-steps')).toContainText('The Exhibition is open');
  await page.click('#ledger-go');
  await page.click('[data-theme=exhibition]');
  await page.locator('[data-theme=exhibition]').scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await shot(page, 'c15-exhibition-setup');
  await page.click('#go');
  const rooms: string[] = await page.evaluate(() => (window as any).__game.camp.c.rooms);
  expect(rooms).toHaveLength(3);
  expect(rooms.every((id) => ['monet', 'vangogh', 'japan', 'water', 'blue'].includes(id))).toBe(true);
  await expect(page.locator('#card .act')).toContainText('Act 3 of 3, from');
  await page.click('[data-door="0"]');
  await started(page);
  await painting(page);
  await expect(page.locator('#card h2')).toHaveText('The Exhibition is hung!');
  await shot(page, 'c15b-exhibition-hung');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.won')!))).toContain('exhibition');
  expect(errors).toEqual([]);
});

test('boss encores: on the Old Master’s rules the boss comes with its encore, told once on its lesson card', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('interlock.step', '4'));
  const errors = await open(page, '?seed=11&target=600&painting=4', true, true);
  await page.click('#campaign');
  await page.click('[data-level=studio]');
  await expect(page.locator('#card .ladder b')).toHaveText('Step 4 · Old Master');
  await expect(page.locator('#card .ladder')).toContainText('Each boss comes with its encore');
  await page.click('#go');
  await expect(page.locator('#card .act')).toContainText('its boss, with its encore');
  await page.click('[data-door="0"]');
  await page.waitForSelector('#lesson-ok');
  await expect(page.locator('#card .callout')).toContainText('Encore.');
  const [id, line] = await page.evaluate(() => { const b = (window as any).__game.camp.c.boss(); return [b.id, b.encore]; });
  await expect(page.locator('#card .callout')).toContainText(line);
  await page.waitForTimeout(300);
  await shot(page, 'c16-encore-lesson');
  await page.click('#lesson-ok');
  await started(page);
  expect(JSON.parse((await page.evaluate(() => localStorage.getItem('interlock.lessons')))!)).toContain(`encore:${id}`);
  expect(await page.evaluate(() => { const g = (window as any).__game; return JSON.stringify(g.round.rules) === JSON.stringify(g.camp.c.boss().rules); })).toBe(true);
  await painting(page);
  expect(errors).toEqual([]);
});

test('the ladder: the setup shows the step and what it adds, a win at the highest step opens the next, the menu counts it', async ({ page }) => {
  await page.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('interlock.step', '3'); sessionStorage.setItem('seeded', '1'); } });
  const errors = await open(page, '?seed=3&painting=10&target=3000');
  await visit(page, '#ledger');
  await page.click('#ledger');
  await expect(page.locator('.next-steps')).toContainText('Step 3 of 8 open: win there to open Step 4');
  await page.click('#ledger-go');
  await page.click('[data-level=studio]');
  const step = page.locator('#card .ladder b');
  await expect(step).toHaveText('Step 3');
  await expect(page.locator('[data-climb="1"]')).toBeDisabled();
  await page.click('[data-climb="-1"]');
  await expect(step).toHaveText('Step 2');
  await expect(page.locator('#card .ladder')).toContainText('Goals 110%');
  await page.click('[data-climb="1"]');
  await expect(step).toHaveText('Step 3');
  await expect(page.locator('#card .ladder')).toContainText('One supply fewer held');
  await page.waitForTimeout(300);
  await shot(page, 'c17-ladder-setup');
  await page.click('#go');
  expect(await page.evaluate(() => (window as any).__game.camp.c.step)).toBe(3);
  await page.click('[data-door="0"]');
  await started(page);
  await painting(page);
  await expect(page.locator('.unlock.big')).toContainText('Step 4 opens');
  await expect(page.locator('.unlock.big .step-mark')).toHaveText('4');
  await page.waitForTimeout(300);
  await shot(page, 'c18-ladder-opened');
  expect(await page.evaluate(() => localStorage.getItem('interlock.step'))).toBe('4');
  await expect(page.locator('.tracks')).toContainText('1 painting now in the Cassetta frame');
  const id: string = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('interlock.framed')!))[0]);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.framed')!))).toEqual({ [id]: 3 });
  const begun: Record<string, number> = await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.best-step')!));
  expect(Object.values(begun)).toEqual([3]);
  await page.click('#home');
  await visit(page, '#ledger');
  await page.click('#ledger');
  await expect(page.locator('.next-steps')).toContainText('Step 4 of 8 open');
  await page.click('#home');
  await visit(page, '#hall');
  await page.click('#hall');
  await expect(page.locator('#card > p').first()).toContainText('1 in frames of the ladder');
  await expect(page.locator('.wall .hung.framed')).toHaveCount(1);
  await page.click(`[data-label="${id}"]`);
  await expect(page.locator('#card')).toContainText('In the Cassetta frame: hung at Step 3');
  await page.waitForTimeout(300);
  await shot(page, 'c19-ladder-frame');
  await page.goto('/');
  await page.waitForFunction(() => '__game' in window);
  await page.click('#campaign');
  await expect(step).toHaveText('Step 4 · Old Master');
  await expect(page.locator('.step-won')).toHaveText('Won to Step 3');
  expect(errors).toEqual([]);
});

/** Save and quit mid-level at a boss with timers, come back, and find it as it was. */
const leaveAndReturn = async (page: Page, name: string) => {
  const errors = await open(page, '?seed=12&painting=4&target=99999&auto=campaign');
  await page.waitForSelector('.villain');
  await page.click('[data-door="0"]');
  await started(page);
  for (let i = 0; i < 4; i++) await slam(page);
  await page.waitForTimeout(1500);
  const look = () => page.evaluate(() => {
    const { round: r, run } = (window as any).__game, groups = [...r.table.clusters.values()].map((c: any) => [c.id, +c.x.toFixed(3), +c.y.toFixed(3), c.locked, c.members.length]).sort((a: any, b: any) => a[0] - b[0]);
    return { score: r.score, clock: +r.clock.toFixed(2), level: r.level, combo: r.combo, elapsed: +r.elapsed.toFixed(2), mischief: +r.mischief.toFixed(2), box: r.box.length, groups: JSON.stringify(groups), boss: r.spec.boss, boosters: run.boosters.join() };
  });
  await page.keyboard.press('Escape');
  await expect(page.locator('#quit')).toHaveText('Save and quit');
  const left = await look();
  expect(left.boss).toBeTruthy();
  expect(Number.isFinite(left.clock)).toBe(true);
  expect(left.elapsed).toBeGreaterThan(1);
  await page.click('#quit');
  await page.goto('/?seed=12');
  await page.waitForFunction(() => '__game' in window);
  await page.click('#campaign');
  await started(page);
  await expect(page.locator('#banner')).toContainText('Welcome back');
  await shot(page, name);
  expect(await look()).toEqual(left);
  expect(await page.evaluate(() => (window as any).__game.round.running)).toBe(false); // the clock waits for the next piece
  await slam(page);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => { const r = (window as any).__game.round; return [r.running, r.elapsed > 0]; })).toEqual([true, true]);
  // Finished or left at a level's end, nothing mid-level is kept.
  await page.evaluate(() => { const r = (window as any).__game.round; r.clock = 0.05; });
  await page.waitForFunction(() => (window as any).__game.round.level === 1 || (window as any).__game.round.between);
  expect(await page.evaluate(() => localStorage.getItem('interlock.midlevel'))).toBe('null');
  expect(errors).toEqual([]);
};
test('save and quit mid-level: a boss with timers comes back as it was left', async ({ page }) => leaveAndReturn(page, 'c40-welcome-back'));
test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('save and quit mid-level on a phone', async ({ page }) => leaveAndReturn(page, 'c41-welcome-back-phone'));
});

test('after a campaign, Back to the museum goes straight there', async ({ page }) => {
  // the round runs out on its own clock, which a machine without a graphics card runs slower
  test.setTimeout(120_000);
  await open(page, '?seed=9&time=1&auto=campaign');
  await page.click('[data-door="0"]');
  await started(page);
  await slam(page);
  await page.waitForFunction(() => (window as any).__game.round.over, null, { timeout: 60000 });
  await page.waitForSelector('#overlay:not([hidden]) #home', { timeout: 10000 });
  await page.waitForTimeout(500);
  await page.click('#home');
  await expect(page.locator('#museum-world')).toBeVisible();
  await expect(page.locator('#overlay')).toBeHidden();
  await expect(page.locator('[data-thing="mailbox"]')).toContainText('Letters');
});