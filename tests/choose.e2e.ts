import { expect, test, type Page } from '@playwright/test';

// Choose what opens next (v0.109). These start truly new, like opens.e2e.ts: nothing opened.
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
};const started = (page: Page) => page.waitForFunction(() => { const g = (window as any).__game; return g.round && g.view.round === g.round && !g.view.blocked && !g.round.over; });
/** Every tile of the choice inside the card, its words whole. */
const tilesFit = (page: Page) => page.evaluate(() => {
  const card = document.getElementById('card')!.getBoundingClientRect();
  return [...document.querySelectorAll<HTMLElement>('.choose-open [data-open-pick]')].filter((b) => {
    const r = b.getBoundingClientRect();
    return r.left < card.left - 1 || r.right > card.right + 1 || [...b.querySelectorAll<HTMLElement>('b, small')].some((t) => t.scrollWidth > t.clientWidth + 1);
  }).length;
});

test('a new player begins with the whole gallery, Waters and Gold; the rest say how they open; the shop has four schools', async ({ page }) => {
  const errors = await open(page);
  await page.waitForSelector('#campaign');
  await page.click('#campaign');
  await expect(page.locator('#card [data-theme="all"]')).toHaveAttribute('aria-pressed', 'true');
  for (const id of ['water', 'gold']) await expect(page.locator(`#card button[data-theme="${id}"]`)).toBeVisible();
  for (const id of ['monet', 'vangogh', 'japan']) {
    await expect(page.locator(`#card [data-theme="${id}"]`)).toHaveCount(0);
    await expect(page.locator(`#card [data-closed="${id}"]`)).toContainText('Opens: your choice after a campaign');
  }
  await expect(page.locator('#card [data-theme="exhibition"]')).toContainText('Opens: win a campaign in');
  await page.click('#card [data-theme="water"]');
  await page.click('#go');
  await page.waitForSelector('[data-door]');
  expect(await page.evaluate(() => (window as any).__game.camp.c.schools)).toEqual(['mosaic', 'singles', 'flow', 'studio']);
  expect(errors).toEqual([]);
});

test('a campaign ended offers three things to open; one is chosen, then it is open and marked New', async ({ page }) => {
  const errors = await open(page, {}, '?seed=9&time=1&auto=campaign');
  await page.waitForSelector('[data-door]');
  await page.click('[data-door="0"]');
  await started(page);
  await slam(page); // the clock starts with the first piece
  await page.waitForFunction(() => (window as any).__game.round.over, null, { timeout: 60000 });
  await page.waitForSelector('#card .choose-open', { timeout: 15000 });
  const tiles = page.locator('#card .choose-open [data-open-pick]');
  await expect(tiles).toHaveCount(3);
  await expect(page.locator('#card .choose-open > :first-child')).toContainText('Choose what opens next');
  const ids = await tiles.evaluateAll((bs) => bs.map((b) => (b as HTMLElement).dataset.openPick!));
  const pick = ids.find((id) => id.startsWith('collection:'))!;
  expect(pick).toBeTruthy();
  await page.waitForFunction(() => !document.getElementById('card')!.getAnimations({ subtree: true }).length);
  await page.screenshot({ path: 'test-results/choose-over.png' });
  await page.click(`#card [data-open-pick="${pick}"]`);
  await expect(page.locator(`#card [data-open-pick="${pick}"]`)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator(`#card [data-open-pick="${pick}"]`)).toContainText('Open now');
  await expect(page.locator('#card .choose-open > :first-child')).toHaveText('Opened');
  for (const id of ids.filter((x) => x !== pick)) await expect(page.locator(`#card [data-open-pick="${id}"]`)).toBeDisabled();
  // a reload does not offer it again
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.offer')!).left)).toBe(0);
  // on the setup, the collection chosen is open and marked New
  await page.goto('/');
  await page.waitForSelector('#campaign');
  await page.click('#campaign');
  const key = pick.slice('collection:'.length);
  await expect(page.locator(`#card button[data-theme="${key}"] .new-mark`)).toHaveText('New');
  expect(errors).toEqual([]);
});

test('a choice left waiting is made later from Your progress, and fits a small phone at the largest text', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = await open(page, {
    'interlock.settings': '{"lessons":false,"text":1.3}', 'interlock.opened': '[]', 'interlock.opened-played': 'true',
    'interlock.offer': JSON.stringify({ from: 4, ids: ['collection:monet', 'school:makers', 'collection:people'], left: 2, chosen: [] }),
  });
  await page.waitForSelector('#campaign');
  await page.tap('#ledger');
  await page.tap('#choose-open');
  await page.waitForSelector('#card .choose-open');
  await expect(page.locator('#card .choose-open > :first-child')).toContainText('two of these');
  await page.waitForFunction(() => !document.getElementById('card')!.getAnimations({ subtree: true }).length);
  await page.screenshot({ path: 'test-results/choose-phone.png' });
  expect(await tilesFit(page)).toBe(0);
  // the card fits the phone: Back in sight without a scroll
  expect(await page.evaluate(() => { const c = document.getElementById('card')!; return c.scrollHeight <= c.clientHeight + 1 && document.getElementById('back')!.getBoundingClientRect().bottom <= innerHeight; })).toBe(true);
  // every tile a touch target of 44 px or more
  expect(await page.locator('#card [data-open-pick]').evaluateAll((bs) => bs.filter((b) => b.getBoundingClientRect().height < 44).length)).toBe(0);
  await page.tap('#card [data-open-pick="school:makers"]');
  await expect(page.locator('#card .choose-open > :first-child')).toContainText('one more');
  await page.tap('#card [data-open-pick="collection:monet"]');
  await expect(page.locator('#card .choose-open > :first-child')).toHaveText('Opened');
  await page.tap('#back');
  await expect(page.locator('#choose-open')).toHaveCount(0);
  const opened = await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.opened')!));
  expect(opened).toEqual(expect.arrayContaining(['school:makers', 'collection:monet']));
  expect(errors).toEqual([]);
  await ctx.close();
});

test('Your progress with a choice waiting on a tall touch phone: every button 44 px, the choice first', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 800 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = await open(page, {
    'interlock.settings': '{"lessons":false,"text":1.3}', 'interlock.opened': '[]', 'interlock.opened-played': 'true',
    'interlock.offer': JSON.stringify({ from: 4, ids: ['collection:monet', 'school:makers', 'collection:people'], left: 1, chosen: [] }),
  });
  await page.waitForSelector('#campaign');
  await page.tap('#ledger');
  await page.waitForFunction(() => !document.getElementById('card')!.getAnimations({ subtree: true }).length);
  const boxes = await page.locator('#card .next-steps button').evaluateAll((bs) => bs.map((b) => { const r = b.getBoundingClientRect(); return { id: b.id, h: r.height, top: r.top }; }));
  expect(boxes.map((b) => b.id)).toEqual(['choose-open', 'book', 'to-hall', 'to-board']);
  for (const b of boxes) expect(b.h, b.id).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => { const c = document.getElementById('card')!; return c.scrollHeight <= c.clientHeight + 1; })).toBe(true);
  expect(errors).toEqual([]);
  await ctx.close();
});

test('a player from before is offered only the new kinds of canvas (v0.111), and every collection stays open', async ({ page }) => {
  const errors = await open(page, { 'interlock.gallery': JSON.stringify({ irises: 'gold' }) });
  await page.waitForSelector('#campaign');
  await page.click('#campaign');
  await expect(page.locator('#card .stock.theme.closed')).toHaveCount(0);
  await page.click('#home');
  await page.click('#ledger');
  await expect(page.locator('#card .choose-row')).toContainText('3 kinds of canvas still closed');
  await expect(page.locator('#card .choose-row')).not.toContainText('collection');
  expect(errors).toEqual([]);
});
