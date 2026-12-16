// The playtest kit: the gallery saves what was played here as a file, and the file is readable JSON.
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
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

for (const [w, h, label, mobile] of [[1280, 720, 'desktop', false], [390, 844, 'phone', true]] as const) test.describe(`the play record on a ${label}`, () => {
  test.use({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile });
  test(`the gallery saves past campaigns and the painting log as a JSON file, on a ${label}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.addInitScript(() => {
      localStorage.setItem('interlock.taught', 'true'); localStorage.setItem('interlock.arcadeSkip', 'true');
      localStorage.setItem('interlock.settings', '{"lessons":false}');
      localStorage.setItem('interlock.past', JSON.stringify([{ day: '2026-12-05', collection: 'all', begun: 'bare', rules: 'Studio Painter', reached: 4, won: false, score: 41000, tools: ['oils'] }]));
      localStorage.setItem('interlock.paintings', JSON.stringify([{ painting: 1, id: 'x', boss: null, goal: 6000, score: 7200, met: true, gold: false, mistakes: 2 }]));
    });
    await page.goto('/');
    await page.waitForFunction(() => '__game' in window);
    await visit(page, '#hall');
    await page.click('#hall');
    await expect(page.locator('#record')).toBeVisible();
    await page.screenshot({ path: `test-results/record-${label}.png` });
    const [file] = await Promise.all([page.waitForEvent('download'), page.click('#record')]);
    expect(file.suggestedFilename()).toMatch(/^interlock-play-\d{4}-\d{2}-\d{2}\.json$/);
    const record = JSON.parse(readFileSync((await file.path())!, 'utf8'));
    expect(record.game).toBe('Interlock');
    expect(record.version).toMatch(/^v\d+\.\d+$/);
    expect(record.campaigns).toHaveLength(1);
    expect(record.campaigns[0].score).toBe(41000);
    expect(record.paintings[0].score).toBe(7200);
    expect(Array.isArray(record.rounds)).toBe(true);
    expect(typeof record.ladder.open).toBe('number');
    expect(errors).toEqual([]);
  });
});
