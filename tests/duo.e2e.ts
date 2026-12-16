import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { Campaign, type Art } from '../src/core/campaign';
import { PRESETS } from '../src/core/difficulty';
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
const watch = (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${m.text()} ${m.location().url}`); });
  return errors;
};
const open = async (page: Page, query = '') => {
  const errors = watch(page);
  await page.addInitScript(() => { localStorage.setItem('interlock.taught', 'true'); localStorage.setItem('interlock.arcadeSkip', 'true'); if (!localStorage.getItem('interlock.settings')) localStorage.setItem('interlock.settings', '{"lessons":false}'); });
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
/** The table as it stands: the score, the level, the clock and every group with where it lies. */
const table = (page: Page) => page.evaluate(() => {
  const r = (window as any).__game.round;
  return { score: r.score, level: r.level, left: Math.round(r.secondsLeft), groups: [...r.table.clusters.values()].map((c: any) => `${[...c.members].sort((a: number, b: number) => a - b).join('.')}@${c.x},${c.y}${c.locked ? '!' : ''}`).sort() };
});
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/${name}.png` });

test('two players at one computer: the plan, the second hand, a painting, the plaque and the shared shop', async ({ page }) => {
  const errors = await open(page, '?auto=duo&seed=7&target=2500&acts=halves,relay,sweep');
  // The doors first; a rule met for the first time comes with pictures once a painting is chosen.
  await page.waitForSelector('.duo-plan');
  expect(await page.locator('#lesson-ok').count()).toBe(0);
  expect(await page.locator('.duo-plan .name-tag').count()).toBeGreaterThan(0);
  expect(await page.locator('.duo-plan .kicker').textContent()).toBe('Halves');
  await shot(page, 'duo-doors');
  await page.click('[data-door="0"]');
  await page.waitForSelector('#lesson-ok');
  expect(await page.locator('.lesson .kicker').first().textContent()).toBe('Halves');
  expect(await page.locator('.lesson li').count()).toBe(3);
  await shot(page, 'duo-lesson');
  await page.click('#lesson-ok');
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
  // The campaign is the one saved for one player, with the friend's challenges.
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.save')!));
  expect([saved.together, saved.duo, saved.index, saved.pair]).toEqual([true, undefined, 1, ['halves', 'relay', 'sweep']]);
  expect(await page.evaluate(() => localStorage.getItem('interlock.duo'))).toBeNull();
  expect(errors).toEqual([]);
});

test('two devices: the host opens a game, the guest joins with the code, and both play the same painting', async ({ context }) => {
  const a = await context.newPage(), b = await context.newPage();
  const errorsA = await open(a, '?duo=tab&seed=11&target=90000&auto=campaign');
  await a.click('#friend-joins'); // from the campaign's doors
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
  // The doors open at once on both devices.
  await a.waitForSelector('.duo-plan');
  await b.waitForSelector('.duo-plan');
  expect(await b.evaluate(() => (window as any).__game.duo.session.names)).toEqual(['Ana', 'Ben']);
  expect(await a.evaluate(() => (window as any).__game.duo.session.names)).toEqual(['Ana', 'Ben']);
  // The guest swaps the parts: the corners change hands on both devices.
  await b.click('#swap-parts');
  await a.waitForFunction(() => (window as any).__game.duo.swapAt === 0);
  await b.waitForSelector('#swap-parts:not([disabled])');
  await b.click('[data-door="1"]'); // the guest chooses; the host decides
  // Both read the new rule before the painting starts.
  await a.waitForSelector('#lesson-ok');
  await b.waitForSelector('#lesson-ok');
  await b.click('#lesson-ok');
  await b.waitForSelector('.lesson-wait');
  expect(await a.locator('#lesson-ok').count()).toBe(1);
  expect(await a.evaluate(() => (window as any).__game.view.round)).toBeFalsy();
  await a.click('#lesson-ok');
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
  // The guest's page is closed mid-painting: the host waits, paused, with the same code.
  const before = await table(a);
  await b.close();
  await a.waitForSelector('#card h2:has-text("Waiting for Ben")', { timeout: 15000 });
  expect(await a.locator('#card .code').textContent()).toBe(code);
  expect(await a.evaluate(() => JSON.parse(localStorage.getItem('interlock.save')!).together)).toBe(true);
  await a.waitForTimeout(1500);
  expect((await table(a)).left).toBe(before.left); // the clock waits too
  await shot(a, 'duo-waiting');
  // The guest opens the link again: the same painting, just as it was, on both devices.
  const c = await context.newPage();
  await c.addInitScript(() => localStorage.setItem('interlock.duo.names', JSON.stringify({ me: 'Ben', friend: 'x' })));
  const errorsC = await open(c, `?duo=tab&join=${code}`);
  await started(c);
  await started(a);
  expect(await table(c)).toEqual(await table(a));
  expect((await table(a)).groups).toEqual(before.groups);
  expect(await c.evaluate(() => (window as any).__game.duo.session.names)).toEqual(['Ana', 'Ben']);
  // and play goes on together
  const was2 = await score(a);
  for (let i = 0; i < 3; i++) await slam(c);
  await a.waitForFunction((s) => (window as any).__game.round.score > s, was2, { timeout: 10000 });
  await a.waitForTimeout(500);
  expect(await score(c)).toBe(await score(a));
  // A connection that drops with the page still open: the guest joins again by itself.
  await c.evaluate(() => (window as any).__game.duo.session.link.lost());
  await c.waitForSelector('#card h2:has-text("Connection lost"), #card h2:has-text("Joined again")', { timeout: 5000 }).catch(() => {});
  await started(c);
  await started(a);
  expect(await table(c)).toEqual(await table(a));
  expect(await c.evaluate(() => (window as any).__game.duo.session.desyncs)).toBe(0);
  await shot(c, 'duo-back');
  // The guest leaves on purpose: the host is told, and keeps the campaign.
  await c.keyboard.press('Escape');
  await c.waitForSelector('#card #quit');
  await c.click('#quit');
  await a.waitForSelector('#card h2:has-text("Ben left")', { timeout: 15000 });
  expect(await a.evaluate(() => JSON.parse(localStorage.getItem('interlock.save')!).together)).toBe(true);
  await shot(a, 'duo-left');
  await a.click('#go'); // Go on alone: the same campaign, for one player again
  await a.waitForFunction(() => (window as any).__game.camp.c?.duo === false && !(window as any).__game.duo.session);
  expect(errorsA).toEqual([]);
  expect(errorsB).toEqual([]);
  expect(errorsC).toEqual([]);
});

test('the museum offers a friend joining, and the second hand keys can be changed in Settings', async ({ page }) => {
  const errors = await open(page);
  expect(await page.locator('#duo').textContent()).toContain('With a friend');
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

test('a friend joins the campaign at one computer and leaves between paintings; the pause names the music playing', async ({ page }) => {
  const errors = await open(page);
  await page.click('#duo'); // no campaign yet: one is begun first
  await page.waitForSelector('#card h2:has-text("A friend joins")');
  await expect(page.locator('#mine')).toContainText('Begin a campaign');
  await expect(page.locator('#one-pc')).toHaveCount(0);
  await expect(page.locator('#join-net')).toHaveCount(1);
  await open(page, '?auto=campaign&seed=7');
  await page.waitForSelector('#friend-joins');
  const alone = await page.evaluate(() => (window as any).__game.camp.c.plan().goal as number);
  await page.click('#friend-joins');
  await page.waitForSelector('#card h2:has-text("A friend joins")');
  await shot(page, 'duo-front-door');
  await page.click('#one-pc');
  await page.waitForSelector('.duo-plan');
  expect(await page.evaluate(() => { const c = (window as any).__game.duo.c; return [c.duo, c.forTwo, c.seed]; })).toEqual([true, false, 7]);
  await page.click('#alone'); // the friend goes; the same doors, for one player
  await page.waitForSelector('#friend-joins');
  expect(await page.evaluate(() => { const c = (window as any).__game.camp.c; return [c.duo, c.seed, c.plan().goal]; })).toEqual([false, 7, alone]);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.save')!).together)).toBeUndefined();
  // The pause card asks for a friend at the next painting.
  await page.click('[data-door="0"]');
  await page.locator('#lesson-ok').click({ timeout: 3000 }).catch(() => {});
  await started(page);
  await page.keyboard.press('Escape');
  await page.click('#friend-next');
  expect(await page.evaluate(() => (window as any).__game.camp.friendNext)).toBe(true);
  await page.click('#go');
  await open(page, '?auto=duo&seed=7');
  await page.click('[data-door="0"]');
  await page.click('#lesson-ok');
  await started(page);
  await page.waitForFunction(() => document.getElementById('track')!.textContent!.startsWith('♪'));
  await shot(page, 'duo-track');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#card .track-line');
  expect(await page.locator('#card .track-line').textContent()).toBe(await page.locator('#track').textContent());
  expect(errors).toEqual([]);
});

test('an old campaign for two is offered once to finish, and is let go', async ({ page }) => {
  const art = JSON.parse(readFileSync('public/puzzles/puzzles.json', 'utf8')) as Art[];
  const old = new Campaign(3, art, undefined, { ...PRESETS.studio }, 'all', true);
  old.useActs(['halves', 'relay', 'sweep']);
  old.index = 2;
  const errors = await open(page);
  await page.evaluate((camp) => localStorage.setItem('interlock.duo', JSON.stringify({ camp })), JSON.parse(JSON.stringify(old.toJSON())));
  await page.click('#duo');
  await page.waitForSelector('#card h2:has-text("Your campaign for two")');
  await expect(page.locator('#card')).toContainText('painting 3 of ');
  await shot(page, 'duo-old-offer');
  await page.click('#go'); // Finish it
  await page.click('#one-pc');
  await page.waitForSelector('.duo-plan');
  expect(await page.evaluate(() => (window as any).__game.duo.c.forTwo)).toBe(true);
  await expect(page.locator('#alone')).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.save') ?? 'null'))).toBeNull(); // the campaign alone is not touched
  await page.click('#quit');
  await page.waitForSelector('#duo');
  await page.click('#duo');
  await page.click('#drop'); // Let it go
  await page.waitForSelector('#mine');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.duo') ?? 'null'))).toBeNull();
  expect(errors).toEqual([]);
});

test('Sort and fit: the sorter files pieces in trays beside the canvas, a wrong tray sends one back, the fitter takes from the trays, on a phone too', async ({ page }) => {
  const errors = await open(page, '?auto=duo&seed=7&painting=5&acts=halves,relay,sweep');
  await page.click('[data-door="0"]');
  await page.waitForSelector('#lesson-ok');
  expect(await page.locator('.lesson .kicker').first().textContent()).toBe('Sort and fit');
  await shot(page, 'duo-trays-lesson');
  await page.click('#lesson-ok');
  await started(page);
  await expect(page.locator('#round-note')).toContainText('Trays: ');
  /** The sorter puts a pile piece down in a tray: its own, or the first that is not. */
  const file = (right: boolean) => page.evaluate((right) => {
    const g = (window as any).__game, r = g.round, s = g.duo.session, p = r.spec.duo.sorter, cols = r.board.cols;
    const c = r.loose().find((x: any) => x.members.length === 1 && !r.passed.has(x.members[0]) && (right || r.trays.some((t: any) => !t.cells.has(x.members[0]))));
    const q = c.members[0], k = r.trays.findIndex((t: any) => t.cells.has(q) === right), b = r.trayBoxes()[k];
    s.act(['g', p, c.id, 0.5, 0.5]);
    s.act(['d', p, b.x + b.w / 2 - 0.5 - (q % cols), b.y + b.h / 2 - 0.5 - Math.floor(q / cols)]);
    return { q, k, filed: r.passed.has(q), at: r.trayOf(r.table.clusterOf(q)), fitter: r.mayGrab(1 - p, r.table.clusterOf(q)) };
  }, right);
  const good = await file(true);
  expect(good).toMatchObject({ filed: true, at: good.k, fitter: true });
  const bad = await file(false);
  expect(bad).toMatchObject({ filed: false, at: -1, fitter: false });
  await page.waitForTimeout(250);
  await shot(page, 'duo-trays');
  expect(await page.evaluate(() => { const r = (window as any).__game.round; return r.mayGrab(1 - r.spec.duo.sorter, r.loose().find((c: any) => !r.passed.has(c.members[0]))); })).toBe(false);
  await page.setViewportSize({ width: 390, height: 760 });
  await page.waitForFunction(() => (window as any).__game.round.tall);
  await page.waitForTimeout(700);
  expect(await page.evaluate((q) => { const r = (window as any).__game.round; return r.trayOf(r.table.clusterOf(q)); }, good.q)).toBe(good.k);
  await shot(page, 'duo-trays-phone');
  expect(errors).toEqual([]);
});

test('Sorted by Place, the boss of Sort and fit: three trays for the thirds of the canvas', async ({ page }) => {
  const errors = await open(page, '?auto=duo&seed=7&painting=7&acts=halves,relay,sweep');
  await page.click('[data-door="0"]');
  await page.waitForSelector('#lesson-ok');
  expect(await page.locator('.lesson .kicker').allTextContents()).toContain('Sorted by Place');
  await shot(page, 'duo-thirds-lesson');
  await page.click('#lesson-ok');
  await started(page);
  expect(await page.evaluate(() => (window as any).__game.round.trays.map((t: any) => t.kind))).toEqual(['left', 'centre', 'right']);
  await shot(page, 'duo-thirds');
  expect(errors).toEqual([]);
});

test('at one computer, Swap parts before a painting changes who sorts, and is kept with the campaign', async ({ page }) => {
  const errors = await open(page, '?auto=duo&seed=7&painting=5&acts=halves,relay,sweep');
  await page.waitForSelector('.duo-plan');
  expect(await page.locator('.duo-plan li').first().textContent()).toMatch(/^Player 1 files/);
  await page.click('#swap-parts');
  await page.waitForFunction(() => /^Player 2 files/.test(document.querySelector('.duo-plan li')?.textContent ?? ''));
  expect(JSON.parse((await page.evaluate(() => localStorage.getItem('interlock.duo.swap')))!)).toEqual({ seed: 7, index: 4 });
  await shot(page, 'duo-swapped-plan');
  await page.click('[data-door="0"]');
  await page.waitForSelector('#lesson-ok');
  expect(await page.locator('.lesson-roles').textContent()).toBe('Player 2 sorts · Player 1 fits');
  await page.click('#swap-parts'); // on the lesson too, and back again
  await page.waitForFunction(() => document.querySelector('.lesson-roles')?.textContent === 'Player 1 sorts · Player 2 fits');
  await page.click('#swap-parts');
  await page.waitForFunction(() => document.querySelector('.lesson-roles')?.textContent === 'Player 2 sorts · Player 1 fits');
  await shot(page, 'duo-swapped-lesson');
  await page.click('#lesson-ok');
  await started(page);
  expect(await page.evaluate(() => (window as any).__game.round.spec.duo.sorter)).toBe(1);
  await expect(page.locator('#swap-parts')).toBeHidden();
  expect(errors).toEqual([]);
});

test('a boss for two: its twist comes as a lesson of its own, and plays at the table', async ({ page }) => {
  const errors = await open(page, '?auto=duo&seed=7&painting=4&acts=halves,relay,sweep');
  await page.waitForSelector('.duo-plan');
  expect(await page.locator('#card .act').textContent()).toBe('Act 1 of 3: its boss');
  await page.click('[data-door="0"]');
  await page.waitForSelector('#lesson-ok');
  expect(await page.locator('.lesson .kicker').allTextContents()).toEqual(['The Corners Turn']);
  await shot(page, 'duo-boss-lesson');
  await page.click('#lesson-ok');
  await started(page);
  expect(await page.evaluate(() => (window as any).__game.round.spec.duo.turn)).toBe(true);
  await shot(page, 'duo-boss-play');
  expect(errors).toEqual([]);
});

test('before The Magpies, magpies come slowly and a flock shows them coming, and the room stays lit for Eyes and Hands until its boss', async ({ page }) => {
  const errors = await open(page, '?auto=duo&seed=7&painting=5&acts=halves,warden,sweep');
  await page.click('[data-door="0"]');
  await page.waitForSelector('#lesson-ok');
  expect(await page.locator('.lesson').first().textContent()).toContain('Every 12 seconds');
  expect(await page.locator('.lesson').first().textContent()).toContain('you see them coming');
  await shot(page, 'duo-warden-lesson');
  await page.click('#lesson-ok');
  await started(page);
  const spec = await page.evaluate(() => { const r = (window as any).__game.round; return { rules: r.spec.rules, by: r.carrier }; });
  expect(spec).toEqual({ rules: { thief: 12 }, by: 'crow' });
  await page.evaluate(() => { // the builder picks up a piece and puts it down: the clock starts
    const g = (window as any).__game, r = g.round, s = g.duo.session, p = 1 - r.spec.duo.warden, c = r.loose()[0];
    s.act(['g', p, c.id, 0.5, 0.5]);
    s.act(['d', p, c.x, c.y]);
  });
  // Wait for the countdown to begin, then approach the flock deterministically instead of polling a narrow timer window.
  await page.waitForFunction(() => (window as any).__game.round.mischief < 11.9, null, { timeout: 30000 });
  await page.evaluate(() => { const r = (window as any).__game.round; r.mischief = Math.min(r.mischief, 0.9); });
  await page.waitForFunction(() => { const m = (window as any).__game.round.mischief; return m < 0.6 && m > 0.2; }, null, { timeout: 20000 });
  await shot(page, 'duo-magpies-coming');
  expect(errors).toEqual([]);
});

test('a campaign played with a friend counts on this device: listed among past campaigns, and its last card says so', async ({ page }) => {
  const errors = await open(page, '?auto=duo&seed=7&time=1&acts=halves,relay,sweep');
  await page.click('[data-door="0"]');
  await page.click('#lesson-ok');
  await started(page);
  // Each level's clock waits for a grab, so keep placing until the one-second levels have run out.
  await expect.poll(async () => { if (await page.evaluate(() => (window as any).__game.round.over)) return true; await slam(page); return false; }, { timeout: 45000, intervals: [500] }).toBe(true);
  await page.waitForSelector('#card .which:has-text("Counted on this device")', { timeout: 15000 });
  await shot(page, 'duo-counted');
  const past = await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.past') ?? '[]'));
  expect(past).toHaveLength(1);
  expect(past[0]).toMatchObject({ won: false, rules: 'Studio Painter, with a friend' });
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.save') ?? 'null'))).toBeNull(); // the campaign is over
  await page.goto('/');
  await page.waitForFunction(() => '__game' in window);
  await visit(page, '#hall');
  await page.click('#hall');
  await expect(page.locator('.past')).toContainText('Studio Painter, with a friend');
  expect(errors).toEqual([]);
});

test('two devices: the guest drops on the lesson card after the doors, and comes back to it, still read', async ({ context }) => {
  const a = await context.newPage(), b = await context.newPage();
  const errorsA = await open(a, '?duo=tab&seed=11&target=90000&auto=campaign');
  await a.waitForSelector('#friend-joins');
  await a.goto('/?duo=tab&seed=11&target=90000');
  await a.waitForFunction(() => '__game' in window);
  await a.click('#duo'); // from the museum's front door
  await a.fill('#me', 'Ana');
  await a.click('#host-net');
  await a.waitForSelector('#card .code');
  const code = (await a.locator('#card .code').textContent())!.trim();
  await b.addInitScript(() => localStorage.setItem('interlock.duo.names', JSON.stringify({ me: 'Ben', friend: 'x' })));
  const errorsB = await open(b, `?duo=tab&join=${code}`);
  await b.waitForSelector('[data-door="0"]');
  await a.click('[data-door="0"]');
  await b.waitForSelector('#lesson-ok');
  await b.click('#lesson-ok');
  await b.waitForSelector('.lesson-wait');
  await b.close();
  await a.waitForSelector('#card h2:has-text("Waiting for Ben")', { timeout: 15000 });
  const c = await context.newPage();
  await c.addInitScript(() => localStorage.setItem('interlock.duo.names', JSON.stringify({ me: 'Ben', friend: 'x' })));
  const errorsC = await open(c, `?duo=tab&join=${code}`);
  await c.waitForSelector('.lesson-wait'); // Ben has read it already
  await a.waitForSelector('#lesson-ok');
  await a.click('#lesson-ok');
  await started(a);
  await started(c);
  expect(await c.evaluate(() => (window as any).__game.round.spec.board.seed)).toBe(await a.evaluate(() => (window as any).__game.round.spec.board.seed));
  expect([...errorsA, ...errorsB, ...errorsC]).toEqual([]);
});
