// A controller alone: the menus, a whole campaign painting, the shop and the next painting, with no mouse or keys.
import { expect, test, type Page } from '@playwright/test';

test.describe.configure({ timeout: 240000 });
const A = 0, B = 1, X = 2, RB = 5, START = 9, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;

const open = async (page: Page, query: string) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${m.text()} ${m.location().url}`); });
  await page.addInitScript(() => {
    localStorage.setItem('interlock.taught', 'true'); localStorage.setItem('interlock.arcadeSkip', 'true');
    localStorage.setItem('interlock.settings', '{"lessons":false}');
    // A pretend controller: each frame reads the next state the test queued, and keeps the last one.
    const w = window as any, idle = () => ({ buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false })), axes: [0, 0, 0, 0] });
    w.__padQueue = [] as ReturnType<typeof idle>[];
    w.__padNow = idle();
    w.__padIdle = idle;
    navigator.getGamepads = () => {
      if (w.__padQueue.length) w.__padNow = w.__padQueue.shift();
      return [{ id: 'pretend pad', index: 0, connected: true, mapping: 'standard', timestamp: performance.now(), ...w.__padNow }] as any;
    };
  });
  await page.goto('/' + query);
  await page.waitForFunction(() => '__game' in window);
  return errors;
};
/** One press of a button: down for a frame, then up, and the frames read. */
const press = async (page: Page, button: number, times = 1) => {
  await page.evaluate(([b, n]) => {
    const w = window as any;
    for (let i = 0; i < n; i++) { const d = w.__padIdle(); d.buttons[b] = { pressed: true, value: 1, touched: true }; w.__padQueue.push(d, w.__padIdle()); }
  }, [button, times]);
  await page.waitForFunction(() => (window as any).__padQueue.length === 0);
  await page.waitForTimeout(40);
};
/** Walks the focus to a button with the pad, the way a player would, and presses it. */
const choose = async (page: Page, selector: string) => {
  await page.waitForSelector(selector, { state: 'visible' });
  for (let i = 0; i < 40; i++) {
    const way = await page.evaluate((q) => {
      const t = document.querySelector(q)!, f = document.activeElement;
      if (f && (f === t || t.contains(f) || f.matches(q))) return 'here';
      if (!f || f === document.body || !document.getElementById('overlay')!.contains(f) && !document.querySelector('#guide[open]')) return 'start';
      const a = f.getBoundingClientRect(), b = t.getBoundingClientRect(), dx = b.x + b.width / 2 - (a.x + a.width / 2), dy = b.y + b.height / 2 - (a.y + a.height / 2);
      return Math.abs(dy) > Math.max(a.height, b.height) / 2 ? (dy < 0 ? 'up' : 'down') : dx < 0 ? 'left' : 'right';
    }, selector);
    if (way === 'here') { await press(page, A); return; }
    await press(page, way === 'start' ? DOWN : { up: UP, down: DOWN, left: LEFT, right: RIGHT }[way as 'up']);
  }
  throw new Error(`the pad never reached ${selector}`);
};
const started = async (page: Page) => { await page.waitForFunction(() => { const g = (window as any).__game; return g.round && g.view.round === g.round && !g.view.blocked && !g.round.over && document.getElementById('overlay')!.hidden; }); await page.waitForTimeout(600); };
/** The group under the pad's hand is taken, stepped place by place to where it belongs, and put down. */
const placeOne = async (page: Page) => {
  const ready = await page.evaluate(() => { const r = (window as any).__game.round; return !r.over && !r.between && r.loose().length > 0; });
  if (!ready) return false;
  await press(page, RB);
  await press(page, A);
  const held = await page.evaluate(() => (window as any).__game.view.padHolds);
  if (!held) return true; // in the middle of something: try again
  for (let i = 0; i < 60; i++) {
    const [x, y] = await page.evaluate(() => { const c = (window as any).__game.view.grasp?.cluster; return c ? [c.x, c.y] : [0, 0]; });
    if (!x && !y) break;
    await press(page, x ? (x > 0 ? LEFT : RIGHT) : y > 0 ? UP : DOWN, Math.max(1, Math.abs(x || y)));
  }
  await press(page, A);
  return true;
};

for (const [w, h, label, mobile] of [[1280, 720, 'desktop', false], [390, 844, 'phone', true]] as const) test.describe(`a controller on a ${label}`, () => {
  test.use({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile });
  test(`a whole campaign painting and the shop with the pad alone, on a ${label}`, async ({ page }) => {
    const errors = await open(page, '?seed=7');
    await choose(page, '#campaign');
    await page.waitForSelector('.route');
    expect(await page.evaluate(() => document.body.classList.contains('pad'))).toBe(true);
    await choose(page, '#go');
    await page.waitForSelector('[data-door]');
    await choose(page, '[data-door="0"]');
    await started(page);
    // This scenario checks pad navigation and placement, not campaign timer balance.
    await page.evaluate(() => { (window as any).__game.round.clock = 1_000_000; });
    expect(await page.locator('#pad-hand').isVisible()).toBe(true);
    await page.screenshot({ path: `test-results/pad-${label}-table.png` });
    // Start pauses, and Start goes back to the painting
    await press(page, START);
    await expect(page.locator('#card h2')).toHaveText('Paused');
    await expect(page.locator('#pad-hand')).toBeHidden();
    await press(page, START);
    await expect(page.locator('#overlay')).toBeHidden();
    // a group taken and put back with B
    await press(page, RB);
    await press(page, A);
    expect(await page.evaluate(() => (window as any).__game.view.padHolds)).toBe(true);
    await page.screenshot({ path: `test-results/pad-${label}-holds.png` });
    await press(page, B);
    expect(await page.evaluate(() => (window as any).__game.view.padHolds)).toBe(false);
    // the levels, piece by piece
    let placed = 0;
    for (let i = 0; i < 200; i++) {
      if (await page.locator('#card h2 ~ .row #go').isVisible()) break;
      const s = await page.evaluate(() => { const r = (window as any).__game.round; return { between: r.between, over: r.over, loose: r.loose().length, blocked: (window as any).__game.view.blocked }; });
      if (s.over) { await page.waitForTimeout(400); continue; }
      if (s.between || s.blocked || !s.loose) { await page.waitForTimeout(300); continue; }
      if (await placeOne(page)) placed++;
    }
    expect(placed).toBeGreaterThanOrEqual(6);
    const result = await page.evaluate(() => { const g = (window as any).__game; return { mistakes: g.round.mistakes, coins: g.run.coins }; });
    await page.waitForSelector('#card h2 ~ .row #go', { state: 'visible' });
    await expect(page.locator('#card h2')).toHaveText('Painting finished!');
    expect(result.mistakes).toBe(0);
    expect(await page.evaluate(() => (window as any).__game.round.loose().length)).toBe(0); // every piece home
    await page.waitForTimeout(600);
    await choose(page, '#go');
    await expect(page.locator('#card h2')).toContainText('Shop');
    const coins = await page.evaluate(() => (window as any).__game.run.coins);
    await choose(page, '[data-shelf]');
    await choose(page, '[data-buy]:not([disabled])');
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => (window as any).__game.run.coins)).toBeLessThan(coins);
    await page.screenshot({ path: `test-results/pad-${label}-shop.png` });
    await choose(page, '#go');
    await expect(page.locator('#card h2')).toHaveText('Painting 2 of 10');
    // the mouse or a finger takes over, and the pad's signs go
    await page.mouse.click(5, 5);
    expect(await page.evaluate(() => document.body.classList.contains('pad'))).toBe(false);
    expect(errors).toEqual([]);
  });
});

test('a supply with X, and the chosen one marked', async ({ page }) => {
  const errors = await open(page, '?seed=7&target=3000&auto=campaign');
  await choose(page, '[data-door="0"]');
  await started(page);
  const before = await page.evaluate(() => (window as any).__game.run.boosters.length);
  expect(before).toBeGreaterThan(0);
  await press(page, RB); // the pad is in use
  await expect(page.locator('#boosters .pad-chosen')).toHaveCount(1);
  await press(page, X);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => (window as any).__game.run.boosters.length)).toBe(before - 1);
  expect(errors).toEqual([]);
});
