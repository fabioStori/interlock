import { expect, test, type Page } from '@playwright/test';

// What opens as you play (v0.107). These start truly new: nothing opened, unlike every other test.
test.use({ storageState: { cookies: [], origins: [] } });
test.describe.configure({ timeout: 150000 });

const open = async (page: Page, setup: Record<string, string> = {}, query = '') => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${m.text()} ${m.location().url}`); });
  await page.addInitScript((s) => {
    if (sessionStorage.getItem('set')) return;
    sessionStorage.setItem('set', '1');
    localStorage.setItem('interlock.taught', 'true');
    localStorage.setItem('interlock.settings', '{"lessons":false}');
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
  }, setup);
  await page.goto('/' + query);
  await page.waitForFunction(() => '__game' in window);
  await page.waitForSelector('#campaign');
  return errors;
};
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
const started = (page: Page) => page.waitForFunction(() => { const g = (window as any).__game; return g.round && g.view.round === g.round && !g.view.blocked && !g.round.over; });

test('a new player sees the daily, Arcade and Custom closed, each saying how it opens; a friend is always there', async ({ page }) => {
  const errors = await open(page);
  for (const id of ['daily', 'arcade', 'custom']) {
    await expect(page.locator(`#${id}`)).toHaveCount(0);
    await expect(page.locator(`#${id}-closed`)).toBeVisible();
  }
  await expect(page.locator('#daily-closed')).toContainText('Opens: a painting hung');
  await expect(page.locator('#arcade-closed')).toContainText('Opens: a boss or 2 campaigns');
  await expect(page.locator('#custom-closed')).toContainText('Opens: a win or 3 campaigns');
  await expect(page.locator('#duo')).toBeVisible();
  // Your progress lists them, nearest first, with every way each opens
  await page.click('#ledger');
  const next = page.locator('#card .next-steps .next-open');
  await expect(next).toContainText('Next to open');
  await expect(next.locator('.next-one')).toHaveCount(3);
  await expect(next).toContainText('Arcade: beat a boss, or end 2 campaigns, won or lost');
  await expect(next).toContainText('(0 of 2)');
  expect(errors).toEqual([]);
});

test('a player from before keeps every way to play, and sees no Next to open', async ({ page }) => {
  const errors = await open(page, { 'interlock.gallery': JSON.stringify({ irises: 'gold' }) });
  for (const id of ['daily', 'arcade', 'custom']) await expect(page.locator(`#${id}`)).toBeVisible();
  await expect(page.locator('.home-way.closed')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('interlock.opened'))).toBe('"all"');
  await page.click('#ledger');
  await expect(page.locator('#card .next-open')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the first painting hung opens the daily: told on the result card, marked New on the menu until tried', async ({ page }) => {
  const errors = await open(page, {}, '?target=200');
  await page.click('#campaign');
  await page.click('#go');
  await page.click('[data-door="0"]');
  await started(page);
  for (let i = 0; i < 200; i++) {
    const over = await page.evaluate(() => { const r = (window as any).__game.round; return !r || r.over || r.targetHit; });
    if (over) break;
    if (!(await slam(page))) await page.waitForTimeout(300);
  }
  await page.waitForSelector('#card .opened', { timeout: 60000 });
  await expect(page.locator('#card .opened')).toContainText('Opens: The daily');
  await page.screenshot({ path: 'test-results/o-opened.png' });
  // to the menu: the daily is a button now, marked New
  await page.goto('/');
  await page.waitForSelector('#campaign');
  await expect(page.locator('#daily .home-new')).toHaveText('New');
  await expect(page.locator('#arcade-closed')).toBeVisible();
  await page.click('#daily');
  await page.goto('/');
  await page.waitForSelector('#campaign');
  await expect(page.locator('#daily')).toBeVisible();
  await expect(page.locator('#daily .home-new')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('deeds done away from the cards open on the way to the menu', async ({ page }) => {
  const errors = await open(page, { 'interlock.opened': '[]', 'interlock.looks': JSON.stringify({ bosses: 1 }) });
  // a boss beaten opens Arcade at once, marked New
  await expect(page.locator('#arcade .home-new')).toHaveText('New');
  await expect(page.locator('#custom-closed')).toBeVisible();
  expect(errors).toEqual([]);
});

for (const [name, size] of [['phone', { width: 360, height: 640 }], ['side', { width: 800, height: 412 }]] as const) {
  test(`closed ways can be read on a ${name} at the largest text, and the menu still fits`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: size, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    const errors = await open(page, { 'interlock.settings': '{"lessons":false,"text":1.3}' });
    await page.screenshot({ path: `test-results/o-${name}.png` });
    for (const id of ['daily', 'arcade', 'custom']) {
      const fits = await page.locator(`#${id}-closed`).evaluate((el) => {
        const r = el.getBoundingClientRect(), small = el.querySelector('small')!, s = small.getBoundingClientRect();
        return { inside: r.left >= 0 && r.right <= innerWidth + 0.5, shown: s.height > 0, under: s.bottom <= r.bottom + 1, whole: small.scrollWidth <= small.clientWidth + 1 };
      });
      expect(fits, id).toEqual({ inside: true, shown: true, under: true, whole: true });
    }
    expect(await page.evaluate(() => { const h = document.querySelector('.menu-home')!; return h.scrollHeight <= h.clientHeight + 1; })).toBe(true);
    // Next to open on Your progress: every line whole and inside the card
    await page.tap('#ledger');
    await page.waitForSelector('#card .next-steps .next-open');
    await page.waitForFunction(() => !document.getElementById('card')!.getAnimations({ subtree: true }).length);
    await page.screenshot({ path: `test-results/o-${name}-next.png` });
    const cut = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('#card .next-steps li')].filter((li) => li.offsetParent).filter((li) => { const r = li.getBoundingClientRect(), c = document.getElementById('card')!.getBoundingClientRect(); return li.scrollWidth > li.clientWidth + 1 || r.left < c.left - 1 || r.right > c.right + 1; }).length);
    expect(cut).toBe(0);
    // the card's own buttons stay in view: nothing to scroll for the main action
    expect(await page.locator('#ledger-go').evaluate((b) => { const r = b.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })).toBe(true);
    await page.screenshot({ path: `test-results/o-${name}-next.png` });
    expect(errors).toEqual([]);
    await ctx.close();
  });
}
