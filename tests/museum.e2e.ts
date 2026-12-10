import { expect, test, type Page } from '@playwright/test';

const DESK = { width: 1280, height: 800 }, PHONE = { width: 390, height: 760 };

async function open(page: Page, ready = 1, hung: Record<string, 'gold' | 'patched'> = { irises: 'gold', sunflowers: 'patched' }): Promise<void> {
  await page.addInitScript(({ ready, hung }) => {
    localStorage.setItem('interlock.taught', 'true');
    localStorage.setItem('interlock.gallery', JSON.stringify(hung));
    localStorage.setItem('interlock.restore', JSON.stringify({ pieces: 0, ready, paintings: {} }));
    localStorage.setItem('interlock.settings', JSON.stringify({ lessons: false }));
  }, { ready, hung });
  await page.goto('/');
  await page.waitForFunction(() => '__game' in window);
  await page.click('#museum-menu');
  await expect(page.locator('#museum-world')).toBeVisible();
}

test('walks to the studio table, restores, and comes back to the museum', async ({ page }) => {
  await page.setViewportSize(DESK);
  await open(page);
  await expect(page.locator('.museum-room')).toHaveText('Entrance hall');
  await page.keyboard.down('ArrowRight');
  await expect(page.locator('.museum-room')).toHaveText('The studio', { timeout: 10_000 });
  await page.keyboard.up('ArrowRight');
  await page.click('[data-go="table"]');
  await expect(page.locator('#museum-use')).toContainText('Restore', { timeout: 10_000 });
  await expect(page.locator('#museum-use')).toContainText('1 step ready');
  await page.click('#museum-use');
  await expect(page.locator('.restore-room')).toBeVisible();
  await page.click('#restore-back');
  await expect(page.locator('#overlay')).toBeHidden();
  await expect(page.locator('#museum-use')).toContainText('Restore');
  await page.click('#museum-leave');
  await expect(page.locator('#museum-world')).toBeHidden();
  await expect(page.locator('#museum-menu')).toBeVisible();
});

test('a hung painting shows its label, and tapping the table walks there and opens Restoration on a phone', async ({ browser }) => {
  const context = await browser.newContext({ viewport: PHONE, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await open(page);
  await page.click('[data-go="collection"]');
  await expect(page.locator('#museum-use')).toContainText('Read the label', { timeout: 15_000 });
  await page.click('#museum-use');
  await expect(page.locator('#card h2')).toHaveText('Sunflowers'); // the first painting hung, in the gallery's order
  await page.click('#back');
  await expect(page.locator('#overlay')).toBeHidden();
  const layout = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, viewport: innerWidth, hud: document.querySelector('.museum-hud')!.getBoundingClientRect().bottom }));
  expect(layout.width).toBeLessThanOrEqual(layout.viewport);
  expect(layout.hud).toBeLessThan(140);
  // tap the table itself on the canvas: the curator walks over and opens Restoration
  await page.click('[data-go="table"]');
  await expect(page.locator('#museum-use')).toContainText('Restore', { timeout: 15_000 });
  await page.waitForTimeout(1500); // the camera settles
  const spot = await page.evaluate(() => { const b = document.getElementById('museum-use')!.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.bottom + 75 }; });
  await page.click('#museum-leave'); // leave and come back: the curator is still by the table
  await page.click('#museum-menu');
  await page.touchscreen.tap(spot.x, spot.y);
  await expect(page.locator('.restore-room')).toBeVisible({ timeout: 10_000 });
  await context.close();
});

test('Restoration opens only at the table now', async ({ page }) => {
  await page.setViewportSize(DESK);
  await open(page, 2);
  await page.click('#museum-leave');
  await expect(page.locator('#restore-menu')).toHaveCount(0);
  await page.click('#hall');
  await page.locator('[data-label="irises"]').click();
  await expect(page.locator('#restore-label')).toHaveCount(0);
  await expect(page.locator('#card')).toContainText('at the studio table in the Museum');
});

test('the stairs lead to the rooms upstairs, a plaque tells its collection, and the catalogue desk opens the gallery', async ({ page }) => {
  await page.setViewportSize(DESK);
  await open(page);
  await page.click('.museum-room');
  const upstairs = page.locator('.museum-rooms [data-room^="room:"]').filter({ hasText: 'Blue' });
  await expect(page.locator('.museum-rooms')).toContainText('Upstairs');
  await upstairs.click();
  await expect(page.locator('.museum-room')).toHaveText('The upper landing', { timeout: 15_000 });
  await expect(page.locator('.museum-room')).toHaveText('Blue', { timeout: 30_000 });
  await expect(page.locator('#museum-use')).toContainText('Read the plaque', { timeout: 15_000 });
  await expect(page.locator('#museum-use')).toContainText('Blue');
  await page.keyboard.press('e');
  await expect(page.locator('#card h2')).toHaveText('Blue');
  await expect(page.locator('#card')).toContainText('of');
  await page.click('#back');
  await expect(page.locator('#overlay')).toBeHidden();
  // back down to the door by the stairs, then along to the desk
  await page.click('[data-go="door"]');
  await expect(page.locator('#museum-use')).toContainText('Leave for the menu', { timeout: 20_000 });
  await page.keyboard.down('ArrowRight');
  await expect(page.locator('#museum-use')).toContainText('Open the catalogue', { timeout: 10_000 });
  await page.keyboard.up('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(page.locator('#card')).toContainText('Irises');
  await page.click('#home');
  await expect(page.locator('#overlay')).toBeHidden();
  await expect(page.locator('#museum-world')).toBeVisible();
});