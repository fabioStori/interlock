import { expect, test, type Page } from '@playwright/test';

// Seals (v0.112): a collection won lends its way to another campaign, at about half strength, and stamps what is hung.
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

test('before any collection is won, the setup has no seals yet: one thing at a time', async ({ page }) => {
  const errors = await open(page);
  await page.click('#campaign');
  await expect(page.locator('#card h3', { hasText: /^Seal/ })).toHaveCount(0);
  await expect(page.locator('#card [data-seal]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a seal is chosen on the setup, named as the campaign begins and on the pause card, and stamps the painting hung', async ({ page }) => {
  const errors = await open(page, { 'interlock.won': JSON.stringify(['water']), 'interlock.campaign': JSON.stringify({ collection: 'water' }) }, '?target=200');
  await page.click('#campaign');
  // its own collection's way plays in full already: its seal is not offered
  await expect(page.locator('#card [data-seal="water"]')).toHaveCount(0);
  await page.click('#card [data-theme="vangogh"]');
  await page.click('#card [data-seal="water"]');
  // choosing the seal's own collection puts the seal back
  await page.click('#card [data-theme="water"]');
  await expect(page.locator('#card [data-seal="none"]')).toHaveCount(0);
  await page.click('#card [data-theme="vangogh"]');
  await expect(page.locator('#card [data-seal="none"]')).toHaveAttribute('aria-pressed', 'true');
  await page.click('#card [data-seal="water"]');
  await expect(page.locator('#card [data-seal="water"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#card [data-seal="water"]')).toContainText('0.6 seconds longer');
  await page.click('#go');
  await page.click('[data-door="0"]');
  await expect(page.locator('#banner')).toContainText('Seal of Waters');
  await started(page);
  expect(await page.evaluate(() => (window as any).__game.camp.c.seal)).toBe('water');
  await page.click('#pause');
  await page.locator('#card details.lessons summary').click();
  await expect(page.locator('#card .seal-line')).toContainText('The seal of Waters · Still water');
  await page.locator('#card #go').dispatchEvent('click'); // back to the painting
  await started(page);
  for (let i = 0; i < 200; i++) {
    const over = await page.evaluate(() => { const r = (window as any).__game.round; return !r || r.over || r.targetHit; });
    if (over) break;
    if (!(await slam(page))) await page.waitForTimeout(300);
  }
  await page.waitForFunction(() => Object.keys(JSON.parse(localStorage.getItem('interlock.sealed') ?? '{}')).length > 0, null, { timeout: 60000 });
  const sealed = await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.sealed')!));
  const id = Object.keys(sealed)[0]!;
  expect(sealed[id]).toBe('water');
  // in the gallery, the painting carries the seal
  await page.goto('/');
  await page.waitForSelector('#campaign');
  await page.click('#ledger');
  await page.click('#to-hall');
  await expect(page.locator(`#card [data-label="${id}"] .seal-on`)).toHaveCount(1);
  await page.click(`#card [data-label="${id}"]`);
  await expect(page.locator('#card')).toContainText('With the seal of Waters');
  expect(errors).toEqual([]);
});
