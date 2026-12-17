import { expect, test, type Page } from '@playwright/test';

// Presets open by their tools or by a deed in the way they play (v0.110).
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

test('a closed preset names both ways it opens, with how far its deed is; the deed done opens it', async ({ page }) => {
  const errors = await open(page, { 'interlock.deeds': JSON.stringify({ group: 3, hung: 0 }), 'interlock.presets': '[]', 'interlock.paintbox': '[]' });
  await page.click('#campaign');
  const mosaicist = page.locator('#card [data-start="mosaicist"]');
  await expect(mosaicist).toBeDisabled();
  await expect(mosaicist).toContainText('Opens: keep Strong Glue and Block Print in your paintbox; or place a group of 6 joined pieces');
  await expect(page.locator('#card [data-start="framer"]')).toContainText('or hang 5 paintings in gold (0 of 5)');
  await page.evaluate(() => localStorage.setItem('interlock.deeds', JSON.stringify({ group: 6 })));
  await page.reload();
  await page.waitForSelector('#campaign');
  await page.click('#campaign');
  await expect(page.locator('#card [data-start="mosaicist"]')).toBeEnabled();
  expect(errors).toEqual([]);
});

test('deeds count in play, and a preset a deed opened is told on the next card', async ({ page }) => {
  // the deed is done; no card has told it yet
  const errors = await open(page, { 'interlock.deeds': JSON.stringify({ spare: 25, clean: 2 }), 'interlock.presets': '[]', 'interlock.paintbox': '[]', 'interlock.presets-told': '[]' }, '?target=200');
  await page.click('#campaign');
  await page.click('#go');
  await page.click('[data-door="0"]');
  await started(page);
  for (let i = 0; i < 200; i++) {
    const over = await page.evaluate(() => { const r = (window as any).__game.round; return !r || r.over || r.targetHit; });
    if (over) break;
    if (!(await slam(page))) await page.waitForTimeout(300);
  }
  await page.waitForSelector('#card .unlock.big', { timeout: 60000 });
  // one a card: the Miniaturist, unless a big group placed opened the Mosaicist first
  await expect(page.locator('#card')).toContainText(/A preset opens: The (Miniaturist|Mosaicist)/);
  await expect(page.locator('#card .unlock.big')).toHaveCount(1);
  // pieces placed count toward the Mosaicist's deed
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.deeds')!).group)).toBeGreaterThanOrEqual(1);
  // the level that reached the goal counts its time left, and a painting hung with no mistakes is counted (the third)
  const d = await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.deeds')!));
  expect(d.spare).toBeGreaterThan(0);
  expect(d.clean).toBe(3);
  expect(errors).toEqual([]);
});
