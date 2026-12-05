import { expect, test, type Page } from '@playwright/test';

test.describe.configure({ timeout: 150000 });
const watch = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${m.text()} ${m.location().url}`); });
  return errors;
};
const open = async (page: Page, query = '') => {
  const errors = watch(page);
  await page.addInitScript(() => { localStorage.setItem('interlock.taught', 'true'); if (!localStorage.getItem('interlock.settings')) localStorage.setItem('interlock.settings', '{"lessons":false}'); });
  await page.goto('/' + query);
  await page.waitForFunction(() => '__game' in window);
  return errors;
};
const started = async (page: Page) => { await page.waitForFunction(() => { const g = (window as any).__game; return g.round && g.view.round === g.round && !g.view.blocked && !g.round.over; }); await page.waitForTimeout(800); };
/** Takes a loose group to its place with the mouse: the first player's hand. */
const slam = async (page: Page) => {
  const pt = await page.evaluate(() => { const { round: r, view: v } = (window as any).__game, c = r.loose()[0]; return c && !r.between && !r.over ? [v.screen(c.members[0], false), v.screen(c.members[0], true)] : null; });
  if (!pt) return false;
  await page.mouse.move(pt[0].x, pt[0].y);
  await page.mouse.down();
  await page.mouse.move((pt[0].x + pt[1].x) / 2, (pt[0].y + pt[1].y) / 2);
  await page.mouse.move(pt[1].x, pt[1].y);
  await page.mouse.up();
  return true;
};
const score = (page: Page) => page.evaluate(() => (window as any).__game.round.score as number);
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/${name}.png` });

test('two players at one computer: the plan, the second hand, a painting, the plaque and the shared shop', async ({ page }) => {
  const errors = await open(page, '?auto=duo&seed=7&target=2500&acts=halves,relay,sweep');
  // A rule met for the first time comes with pictures first.
  await page.waitForSelector('#lesson-ok');
  expect(await page.locator('.lesson .kicker').first().textContent()).toBe('Halves');
  expect(await page.locator('.lesson li').count()).toBe(3);
  await shot(page, 'duo-lesson');
  await page.click('#lesson-ok');
  await page.waitForSelector('.duo-plan');
  expect(await page.locator('.duo-plan .name-tag').count()).toBeGreaterThan(0);
  expect(await page.locator('.duo-plan .kicker').textContent()).toBe('Halves');
  await shot(page, 'duo-doors');
  await page.click('[data-door="0"]');
  await started(page);
  expect(await page.evaluate(() => (window as any).__game.duo.session.names)).toEqual(['Player 1', 'Player 2']);
  // The one-player keys rest: 1 does not use a supply, and the second hand's keys move its cursor.
  const before = await page.evaluate(() => (window as any).__game.run.boosters.length);
  await page.keyboard.press('1');
  expect(await page.evaluate(() => (window as any).__game.run.boosters.length)).toBe(before);
  await page.keyboard.press('KeyD');
  await page.keyboard.press('KeyS');
  expect(await page.evaluate(() => (window as any).__game.view.cursors.has(1))).toBe(true);
  await page.keyboard.press('KeyJ'); // takes a group, if one is under the cursor
  await page.keyboard.press('KeyJ'); // and puts it down
  await shot(page, 'duo-play');
  // Escape pauses, with the plan and the keys.
  await page.keyboard.press('Escape');
  await page.waitForSelector('#card h2:has-text("Paused")');
  await page.waitForSelector('#card .duo-plan');
  expect(await page.locator('#card .key-row').count()).toBeGreaterThan(5);
  await page.click('#go');
  for (let lvl = 0; lvl < 3; lvl++) {
    for (let i = 0; i < 80 && await slam(page); i++);
    if (await page.evaluate(() => (window as any).__game.round.over)) break;
    const l = await page.evaluate(() => (window as any).__game.round.level);
    await page.waitForFunction((x) => (window as any).__game.round.level > x || (window as any).__game.round.over, l);
    if (await page.evaluate(() => (window as any).__game.round.over)) break;
    await started(page);
  }
  await page.waitForSelector('#card .credits', { timeout: 30000 });
  expect(await page.locator('#card .credits').textContent()).toContain('Player 1');
  await shot(page, 'duo-result');
  await page.click('#go');
  await page.waitForSelector('.duo-bar');
  // One purse, no limit on buys, and Undo takes a slip back.
  const coins = () => page.evaluate(() => (window as any).__game.duo.c.run.coins as number);
  await page.evaluate(() => { const d = (window as any).__game.duo; d.c.run.coins = 40; d.redraw?.(); });
  const purse = await coins();
  await page.click('[data-shelf] >> nth=0');
  await page.waitForSelector('#undo');
  expect(await page.locator('#undo').textContent()).toContain('opened');
  await page.click('[data-buy]:not([disabled]) >> nth=0');
  await page.waitForSelector('#undo:has-text("bought")');
  const after = await coins();
  expect(after).toBeLessThan(purse);
  await page.click('[data-buy]:not([disabled]) >> nth=0'); // a second buy is fine
  expect(await coins()).toBeLessThan(after);
  await shot(page, 'duo-shop');
  for (let k = 0; k < 3; k++) await page.click('#undo'); // both buys, then the shelf
  expect(await coins()).toBe(purse);
  expect(await page.locator('[data-shelf]').count()).toBe(2);
  expect(await page.locator('#undo').count()).toBe(0);
  await page.click('#go'); // the next painting: the same act, so no new rule
  await page.waitForSelector('.duo-plan');
  expect(await page.locator('#lesson-ok').count()).toBe(0);
  expect(await page.locator('.duo-plan .kicker').textContent()).toBe('Halves');
  expect(await page.locator('#card .act').textContent()).toBe('Act 1 of 3, ahead of The Corners Turn.');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.duo')!));
  expect(saved.camp.duo).toBe(true);
  expect(saved.camp.index).toBe(1);
  expect(errors).toEqual([]);
});

test('two devices: the host opens a game, the guest joins with the code, and both play the same painting', async ({ context }) => {
  const a = await context.newPage(), b = await context.newPage();
  const errorsA = await open(a, '?duo=tab&seed=11&target=90000');
  await a.click('#duo');
  await a.fill('#me', 'Ana');
  await a.click('#host-net');
  await a.waitForSelector('#card .code');
  const code = (await a.locator('#card .code').textContent())!.trim();
  expect(code).toMatch(/^[A-Z0-9]{4}$/);
  await a.bringToFront(); // the guest's page was opened on top
  await a.waitForTimeout(500); // the card fades in
  await shot(a, 'duo-host-code');
  await b.addInitScript(() => localStorage.setItem('interlock.duo.names', JSON.stringify({ me: 'Ben', friend: 'x' })));
  const errorsB = await open(b, `?duo=tab&join=${code}`);
  // Both read the new rule before either chooses.
  await a.waitForSelector('#lesson-ok');
  await b.waitForSelector('#lesson-ok');
  await b.click('#lesson-ok');
  await b.waitForSelector('.duo-plan');
  await b.waitForSelector('.lesson-wait');
  expect(await b.locator('[data-door="1"]').isDisabled()).toBe(true);
  await a.click('#lesson-ok');
  await a.waitForSelector('.duo-plan');
  await b.waitForSelector('[data-door="1"]:not([disabled])');
  expect(await a.locator('.lesson-wait').count()).toBe(0);
  expect(await b.evaluate(() => (window as any).__game.duo.session.names)).toEqual(['Ana', 'Ben']);
  expect(await a.evaluate(() => (window as any).__game.duo.session.names)).toEqual(['Ana', 'Ben']);
  // The guest swaps the parts: the corners change hands on both devices.
  await b.click('#swap-parts');
  await a.waitForFunction(() => (window as any).__game.duo.swapAt === 0);
  await b.waitForSelector('#swap-parts:not([disabled])');
  await b.click('[data-door="1"]'); // the guest chooses; the host decides
  await started(a);
  await started(b);
  expect(await a.evaluate(() => (window as any).__game.round.spec.duo.owner[0])).toBe(1);
  expect(await b.evaluate(() => (window as any).__game.round.spec.duo.owner[0])).toBe(1);
  expect(await b.evaluate(() => (window as any).__game.round.spec.board.seed)).toBe(await a.evaluate(() => (window as any).__game.round.spec.board.seed));
  for (let i = 0; i < 4; i++) await slam(a);
  await a.waitForTimeout(500);
  expect(await score(a)).toBeGreaterThan(0);
  await b.waitForFunction((s) => (window as any).__game.round.score === s, await score(a));
  // The guest's hand: asked of the host, and done on both tables.
  const was = await score(a);
  for (let i = 0; i < 3; i++) await slam(b);
  await a.waitForFunction((s) => (window as any).__game.round.score > s, was, { timeout: 10000 });
  await a.waitForTimeout(500);
  expect(await score(b)).toBe(await score(a));
  await shot(b, 'duo-guest');
  // A pause on one pauses both.
  await b.keyboard.press('Escape');
  await a.waitForSelector('#card h2:has-text("Paused")');
  expect(await a.locator('#card').textContent()).toContain('Ben paused the game');
  await a.click('#go');
  await b.waitForSelector('#overlay', { state: 'hidden' });
  expect(await b.evaluate(() => (window as any).__game.duo.session.desyncs)).toBe(0);
  // The guest leaves: the host is told, and keeps the campaign.
  await b.close();
  await a.waitForSelector('#card h2:has-text("Ben left")', { timeout: 15000 });
  expect(await a.evaluate(() => JSON.parse(localStorage.getItem('interlock.duo')!).camp.duo)).toBe(true);
  expect(errorsA).toEqual([]);
  expect(errorsB).toEqual([]);
});

test('the main menu offers two players, and the second hand keys can be changed in Settings', async ({ page }) => {
  const errors = await open(page);
  expect(await page.locator('#duo').textContent()).toContain('Two players');
  await page.click('#prefs');
  await page.click('#card .how summary');
  await page.click('[data-bind="grab"]');
  await page.keyboard.press('KeyO');
  expect(await page.locator('[data-bind="grab"]').textContent()).toBe('O');
  expect(JSON.parse((await page.evaluate(() => localStorage.getItem('interlock.keys')))!).grab).toBe('KeyO');
  await page.click('[data-keys-reset]');
  expect(await page.locator('[data-bind="grab"]').textContent()).toBe('J');
  expect(errors).toEqual([]);
});

test('two players choose a difficulty for a new campaign, and the pause names the music playing', async ({ page }) => {
  const errors = await open(page);
  await page.click('#duo');
  await page.waitForSelector('.duo-levels [data-level]');
  expect(await page.locator('.duo-levels [data-level]').count()).toBe(3);
  expect(await page.locator('[data-level="studio"]').getAttribute('aria-pressed')).toBe('true');
  await page.click('[data-level="master"]');
  expect(await page.locator('[data-level="master"]').getAttribute('aria-pressed')).toBe('true');
  expect(JSON.parse((await page.evaluate(() => localStorage.getItem('interlock.duo.level')))!)).toBe('master');
  await open(page, '?auto=duo&seed=7');
  await page.waitForSelector('#lesson-ok');
  await page.click('#lesson-ok');
  await page.click('[data-door="0"]');
  await started(page);
  await page.waitForFunction(() => document.getElementById('track')!.textContent!.startsWith('♪'));
  await shot(page, 'duo-track');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#card .track-line');
  expect(await page.locator('#card .track-line').textContent()).toBe(await page.locator('#track').textContent());
  expect(errors).toEqual([]);
});

test('two players can begin with a start: its tools, supplies and rule come with the campaign, and locked ones say what opens them', async ({ page }) => {
  const errors = await open(page, '?seed=7');
  await page.click('#duo');
  await page.waitForSelector('.duo-levels [data-start]');
  expect(await page.locator('[data-start="none"]').getAttribute('aria-pressed')).toBe('true');
  await expect(page.locator('[data-start="copyist"]')).toBeDisabled(); // opens with a campaign won
  await page.click('[data-start="mosaicist"]');
  expect(await page.locator('[data-start="mosaicist"]').getAttribute('aria-pressed')).toBe('true');
  expect(JSON.parse((await page.evaluate(() => localStorage.getItem('interlock.duo.start')))!)).toBe('mosaicist');
  await page.locator('[data-start="mosaicist"]').scrollIntoViewIfNeeded();
  await shot(page, 'duo-starts');
  await page.click('#one-pc');
  await page.click('#lesson-ok');
  await page.click('[data-door="0"]');
  await started(page);
  expect(await page.evaluate(() => { const g = (window as any).__game; return [g.duo.c.start, g.run.curios, g.round.mods.joinPaint >= 10]; })).toEqual(['mosaicist', ['glue', 'block'], true]);
  expect(errors).toEqual([]);
});

test('Sort and fit: a piece put back where it lay is not handed over, and the side panel counts single hand-overs', async ({ page }) => {
  const errors = await open(page, '?auto=duo&seed=7&painting=5&acts=halves,relay,sweep');
  await page.waitForSelector('#lesson-ok');
  expect(await page.locator('.lesson .kicker').first().textContent()).toBe('Sort and fit');
  await page.click('#lesson-ok');
  await page.click('[data-door="0"]');
  await started(page);
  expect(await page.locator('#round-note').textContent()).toContain('●●●');
  const lift = (dy: number) => page.evaluate((dy) => {
    const g = (window as any).__game, r = g.round, s = g.duo.session, p = r.spec.duo.sorter, c = r.loose().find((x: any) => x.members.length === 1 && !r.passed.has(x.members[0]));
    s.act(['g', p, c.id, 0.5, 0.5]);
    s.act(['d', p, c.x, c.y + dy]);
    return r.passed.has(c.members[0]);
  }, dy);
  expect(await lift(0)).toBe(false);
  await shot(page, 'duo-kept');
  expect(await lift(3)).toBe(true);
  await page.waitForFunction(() => document.getElementById('round-note')!.textContent!.includes('●●○'));
  expect(errors).toEqual([]);
});

test('at one computer, Swap parts before a painting changes who sorts, and is kept with the campaign', async ({ page }) => {
  const errors = await open(page, '?auto=duo&seed=7&painting=5&acts=halves,relay,sweep');
  await page.waitForSelector('#lesson-ok');
  expect(await page.locator('.lesson-roles').textContent()).toBe('Player 1 sorts · Player 2 fits');
  await page.click('#swap-parts');
  await page.waitForFunction(() => document.querySelector('.lesson-roles')?.textContent === 'Player 2 sorts · Player 1 fits');
  await shot(page, 'duo-swapped-lesson');
  await page.click('#lesson-ok');
  await page.waitForSelector('.duo-plan');
  expect(await page.locator('.duo-plan li').first().textContent()).toMatch(/^Player 2 joins/);
  await page.click('#swap-parts'); // and back again
  await page.waitForFunction(() => /^Player 1 joins/.test(document.querySelector('.duo-plan li')?.textContent ?? ''));
  await page.click('#swap-parts');
  expect(JSON.parse((await page.evaluate(() => localStorage.getItem('interlock.duo')))!).swap).toBe(4);
  await shot(page, 'duo-swapped-plan');
  await page.click('[data-door="0"]');
  await started(page);
  expect(await page.evaluate(() => (window as any).__game.round.spec.duo.sorter)).toBe(1);
  await expect(page.locator('#swap-parts')).toBeHidden();
  expect(errors).toEqual([]);
});

test('a boss for two: its twist comes as a lesson of its own, and plays at the table', async ({ page }) => {
  const errors = await open(page, '?auto=duo&seed=7&painting=4&acts=halves,relay,sweep');
  await page.waitForSelector('#lesson-ok');
  expect(await page.locator('.lesson .kicker').allTextContents()).toEqual(['The Corners Turn']);
  await shot(page, 'duo-boss-lesson');
  await page.click('#lesson-ok');
  await page.waitForSelector('.duo-plan');
  expect(await page.locator('#card .act').textContent()).toBe('Act 1 of 3: its boss');
  await page.click('[data-door="0"]');
  await started(page);
  expect(await page.evaluate(() => (window as any).__game.round.spec.duo.turn)).toBe(true);
  await shot(page, 'duo-boss-play');
  expect(errors).toEqual([]);
});

test('before The Magpies, magpies come slowly, and the room stays lit for Eyes and Hands until its boss', async ({ page }) => {
  const errors = await open(page, '?auto=duo&seed=7&painting=5&acts=halves,warden,sweep');
  await page.waitForSelector('#lesson-ok');
  expect(await page.locator('.lesson').first().textContent()).toContain('Every 12 seconds');
  await page.click('#lesson-ok');
  await page.click('[data-door="0"]');
  await started(page);
  const spec = await page.evaluate(() => { const r = (window as any).__game.round; return { rules: r.spec.rules, by: r.carrier }; });
  expect(spec).toEqual({ rules: { thief: 12 }, by: 'crow' });
  expect(errors).toEqual([]);
});
