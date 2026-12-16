import { expect, test, type Page } from '@playwright/test';

const PHONE = { width: 390, height: 760 }, SIDE = { width: 760, height: 360 }, DESK = { width: 1280, height: 800 };
/** The card lands with a scale: measure it once it has. */
const settled = (page: Page) => page.waitForFunction(() => !document.getElementById('card')!.getAnimations({ subtree: true }).length);
const open = async (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${m.text()} ${m.location().url}`); });
  await page.addInitScript(() => { localStorage.setItem('interlock.taught', 'true'); localStorage.setItem('interlock.arcadeSkip', 'true'); if (!localStorage.getItem('interlock.settings')) localStorage.setItem('interlock.settings', '{"lessons":false}'); });
  await page.goto('/?seed=5');
  await page.waitForFunction(() => '__game' in window);
  await settled(page);
  return errors;
};
/** A campaign begun and left from the pause, so the menu has one to continue. */
const saveOne = async (page: Page) => {
  await page.click('#campaign');
  await page.click('#go');
  await page.click('[data-door="0"]');
  await page.waitForFunction(() => { const g = (window as any).__game; return g.round && g.view.round === g.round && !g.view.blocked; });
  await page.click('#pause');
  await page.click('#quit');
  await page.waitForSelector('#campaign');
  await settled(page);
};
/** Every button of the menu inside the screen, none on top of another. */
const laidOut = (page: Page) => page.evaluate(() => {
  const bs = [...document.querySelectorAll<HTMLElement>('#card button, .museum-hud button')].filter((b) => b.offsetParent).map((b) => ({ id: b.id || b.textContent, r: b.getBoundingClientRect() }));
  const out = bs.filter(({ r }) => r.left < 0 || r.right > innerWidth + 1).map((b) => b.id);
  const over: string[] = [];
  for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
    const a = bs[i]!.r, b = bs[j]!.r;
    if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) over.push(`${bs[i]!.id} / ${bs[j]!.id}`);
  }
  return { out, over };
});

test('the museum takes the colours of the look worn', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('interlock.looks', JSON.stringify({ bosses: 9, look: 'vermeer' })));
  const errors = await open(page);
  expect(await page.evaluate(() => document.body.dataset.worn)).toBe('vermeer');
  await page.screenshot({ path: 'test-results/m-desk-look.png' });
  await page.setViewportSize(PHONE);
  await page.waitForTimeout(300);
  expect(await laidOut(page)).toEqual({ out: [], over: [] });
  await page.screenshot({ path: 'test-results/m-phone-look.png' });
  expect(errors).toEqual([]);
});

for (const [name, size] of [['desk', DESK], ['phone', PHONE], ['side', SIDE]] as const) {
  test(`the museum on a ${name}: the menu holds the ways to play, the rooms hold the rest, a saved campaign continued`, async ({ page }) => {
    await page.setViewportSize(size);
    const errors = await open(page);
    for (const id of ['#campaign', '#ledger', '#arcade', '#daily', '#duo', '#custom', '#learn', '#hall', '#looks', '#patches', '#prefs', '.museum-home [data-guide]', '#museum-visit']) await expect(page.locator(id)).toHaveCount(1);
    // the menu fits the screen: nothing scrolls
    expect(await page.evaluate(() => { const h = document.querySelector('.museum-home')!; return h.scrollHeight <= h.clientHeight + 1 && document.documentElement.scrollHeight <= innerHeight; })).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
    expect(await laidOut(page)).toEqual({ out: [], over: [] });
    await page.screenshot({ path: `test-results/m-${name}-fresh.png`, fullPage: true });
    await saveOne(page);
    await expect(page.locator('#campaign')).toContainText('Continue the campaign');
    await expect(page.locator('.home-hero')).toContainText('painting 1 of 10');
    expect(await laidOut(page)).toEqual({ out: [], over: [] });
    await page.screenshot({ path: `test-results/m-${name}-saved.png`, fullPage: true });
    expect(errors).toEqual([]);
  });
}
