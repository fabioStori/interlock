// The loading screen: the jigsaw shows while the game gets ready, goes once it is, and says so if the game cannot start.
import { expect, test } from '@playwright/test';

for (const [name, size] of [['desktop', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844 }]] as const) {
  test(`loader ${name}`, async ({ page }, info) => {
    await page.setViewportSize(size);
    let release = () => {};
    const held = new Promise<void>((r) => { release = r; });
    await page.route('**/puzzles/puzzles.json', async (route) => { await held; await route.continue(); });
    await page.goto('/');
    await expect(page.locator('#card.loading .loader')).toBeVisible();
    await page.waitForTimeout(1500); // mid-animation: pieces in, shine crossing
    await page.screenshot({ path: `test-results/loader-${name}-${info.project.name}.png` });
    release();
    await expect(page.locator('#card.loading')).toHaveCount(0, { timeout: 30000 });
    await expect(page.locator('#museum-world')).toBeVisible(); // the museum is the start
  });
}
test('loader says so when the game cannot start', async ({ page }) => {
  await page.route('**/puzzles/puzzles.json', (route) => route.fulfill({ status: 200, body: 'not json' }));
  await page.goto('/');
  await expect(page.locator('#loading-text')).toContainText('could not start');
  await expect(page.locator('.loader')).toHaveCount(0);
});
