import { expect, test, type Page } from '@playwright/test';

const DESK = { width: 1280, height: 800 }, PHONE = { width: 390, height: 760 };

async function open(page: Page, ready = 1, hung: Record<string, 'gold' | 'patched'> = { irises: 'gold', sunflowers: 'patched' }, mail: object | null = null, wall: (string | null)[] | null = null): Promise<void> {
  await page.addInitScript(({ ready, hung, mail, wall }) => {
    if ((mail || wall) && !localStorage.getItem('interlock.museum2')) localStorage.setItem('interlock.museum2', JSON.stringify({ ...(mail ? { letters: mail } : {}), ...(wall ? { salon: wall } : {}) }));
    localStorage.setItem('interlock.taught', 'true');
    localStorage.setItem('interlock.gallery', JSON.stringify(hung));
    localStorage.setItem('interlock.restore', JSON.stringify({ pieces: 0, ready, paintings: {} }));
    localStorage.setItem('interlock.settings', JSON.stringify({ lessons: false }));
  }, { ready, hung, mail, wall });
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
  await expect(page.locator('#museum-use')).toContainText('Ring the bell', { timeout: 20_000 });
  // short steps right, so a slow machine cannot carry the curator past the desk
  for (let i = 0; i < 40 && !(await page.locator('#museum-use').textContent())?.includes('Open the catalogue'); i++) {
    await page.keyboard.down('ArrowRight'); await page.waitForTimeout(90); await page.keyboard.up('ArrowRight'); await page.waitForTimeout(160);
  }
  await expect(page.locator('#museum-use')).toContainText('Open the catalogue');
  await page.keyboard.press('Enter');
  await expect(page.locator('#card')).toContainText('Irises');
  await page.click('#home');
  await expect(page.locator('#overlay')).toBeHidden();
  await expect(page.locator('#museum-world')).toBeVisible();
});
test('the mailbox holds a sealed letter; one whose request is met is answered for a paintbox point', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await open(page, 1, { irises: 'gold', sunflowers: 'patched' }, { sent: 4, opened: ['opens', 'rooms', 'hooks'], answered: ['opens', 'rooms'], seen: [] });
  // the curator starts by the mailbox
  await expect(page.locator('#museum-use')).toContainText('Read the letters');
  await expect(page.locator('#museum-use')).toContainText('1 new');
  await page.click('#museum-use');
  await expect(page.locator('#card h2')).toHaveText('Letters');
  await expect(page.locator('#card .letter')).toHaveCount(2);
  // Empty hooks asks for 10 paintings, and 2 hang
  await expect(page.locator('#card .letter', { hasText: 'Empty hooks' }).locator('.letter-ask')).not.toHaveClass(/met/);
  await page.click('[data-seal="gold"]');
  await expect(page.locator('#card .letter', { hasText: 'A little gold leaf' })).toContainText('Dear curator');
  await page.click('[data-answer="gold"]');
  await expect(page.locator('#card .callout')).toContainText('Answered');
  await expect(page.locator('#card .letter')).toHaveCount(1);
  await expect(page.locator('#card details')).toContainText('Answered (3)');
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.museum2')!).letters.answered);
  expect(kept).toEqual(['opens', 'rooms', 'gold']);
  await page.click('#back');
  await expect(page.locator('#overlay')).toBeHidden();
  await expect(page.locator('#museum-use')).toContainText('1 to answer');
});

test('the first letter is waiting the first time, and the menu says so', async ({ page }) => {
  await page.setViewportSize(DESK);
  await open(page);
  await page.keyboard.press('e');
  await expect(page.locator('#card .letter.sealed h3')).toHaveText('The house opens');
  await page.click('#back');
  await page.keyboard.press('Escape');
  await expect(page.locator('#museum-menu')).toContainText('A letter in the mailbox');
});
const wallOf = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem('interlock.museum2') ?? '{}') as { salon?: (string | null)[] }).salon ?? []);

test('in the great hall, the curator climbs the scaffold and hangs a painting on the high row', async ({ page }) => {
  await page.setViewportSize(DESK);
  await open(page);
  await page.click('.museum-room');
  await page.click('.museum-rooms [data-room="salon"]');
  await expect(page.locator('.museum-room')).toHaveText('The great hall', { timeout: 30_000 });
  await expect(page.locator('#museum-use')).toContainText('Climb the scaffold', { timeout: 30_000 });
  await page.keyboard.press('e');
  await expect(page.locator('#museum-use')).toContainText('Hang a painting', { timeout: 15_000 });
  await expect(page.locator('#museum-use')).toContainText('2 paintings to choose from');
  await page.keyboard.press('e');
  await expect(page.locator('#card h2')).toHaveText('Hang a painting');
  await expect(page.locator('#card')).toContainText('High row, place 1');
  await page.click('[data-hang="irises"]');
  await expect(page.locator('#overlay')).toBeHidden();
  expect((await wallOf(page))[15]).toBe('irises');
  await expect(page.locator('#museum-use')).toContainText('Change the painting');
  await expect(page.locator('#museum-use')).toContainText('Irises');
  // down off the scaffolding by hand: the high row is out of reach from the floor
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#museum-use')).not.toContainText('Irises', { timeout: 10_000 });
});

test('on a phone, a painting beside one by the same painter is joined to it, and can be taken down again', async ({ browser }) => {
  const context = await browser.newContext({ viewport: PHONE, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const wall: (string | null)[] = Array(23).fill(null);
  wall[16] = 'sunflowers';
  await open(page, 1, { irises: 'gold', sunflowers: 'patched' }, null, wall);
  await page.click('.museum-room');
  await page.click('.museum-rooms [data-room="salon"]');
  await expect(page.locator('#museum-use')).toContainText('Climb the scaffold', { timeout: 30_000 });
  await page.click('#museum-use');
  await expect(page.locator('#museum-use')).toContainText('Hang a painting', { timeout: 15_000 });
  await expect(page.locator('#museum-use')).toContainText('1 painting to choose from');
  await page.click('#museum-use');
  await expect(page.locator('[data-hang="irises"] .pairs')).toHaveText('Same painter');
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(PHONE.width);
  await page.click('[data-hang="irises"]');
  await expect(page.locator('#museum-use')).toContainText('Same painter');
  await page.click('#museum-use');
  await expect(page.locator('#card h2')).toHaveText('Change the painting');
  await page.click('#take-down');
  expect((await wallOf(page))[15]).toBeNull();
  await expect(page.locator('#museum-use')).toContainText('Hang a painting');
  await context.close();
});

test('the bell opens the doors for an hour: visitors come in, closing early shows the tally, and the doors stay shut until a campaign', async ({ browser }) => {
  for (const phone of [false, true]) {
    const context = await browser.newContext(phone ? { viewport: PHONE, hasTouch: true, isMobile: true } : { viewport: DESK });
    const page = await context.newPage();
    await open(page);
    await page.click('[data-go="door"]');
    await expect(page.locator('#museum-use')).toContainText('Ring the bell', { timeout: 15_000 });
    await expect(page.locator('#museum-use')).toContainText('Open the doors for an hour');
    await page.click('#museum-use');
    await expect(page.locator('.museum-clock')).toContainText('Open · 2:', { timeout: 5_000 });
    await expect(page.locator('.museum-clock')).toContainText('1 visitor', { timeout: 10_000 });
    const box = await page.locator('.museum-clock').boundingBox();
    expect(box!.x + box!.width).toBeLessThanOrEqual((phone ? PHONE : DESK).width);
    await expect(page.locator('#museum-use')).toContainText('Close the doors');
    await page.click('#museum-use');
    await expect(page.locator('#card h2')).toHaveText('The opening hour');
    await expect(page.locator('#card')).toContainText('came in');
    await expect(page.locator('#card')).toContainText('donation box');
    await page.click('#back');
    await expect(page.locator('#overlay')).toBeHidden();
    await expect(page.locator('.museum-clock')).toBeHidden();
    await expect(page.locator('#museum-use')).toContainText('Leave for the menu');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.museum2') ?? '{}'));
    expect(saved.doors).toBe(false);
    expect(saved.box).toBeGreaterThan(0);
    await context.close();
  }
});

test('the lectern in the lecture corner gives a rehearsal talk: the choices are kept, notes play to the keys or a tap, and stopping comes back to the museum', async ({ browser }) => {
  for (const phone of [false, true]) {
    const context = await browser.newContext(phone ? { viewport: PHONE, hasTouch: true, isMobile: true } : { viewport: DESK });
    const page = await context.newPage();
    await open(page);
    await page.click('.museum-room');
    await page.click('.museum-rooms [data-room="lecture"]');
    await expect(page.locator('.museum-room')).toHaveText('The lecture corner', { timeout: 30_000 });
    await expect(page.locator('#museum-use')).toContainText('Rehearse a talk', { timeout: 15_000 });
    await page.click('#museum-use');
    await expect(page.locator('#talk .talk-panel h2')).toHaveText('Rehearse a talk');
    const panel = await page.locator('#talk .talk-panel').boundingBox();
    expect(panel!.x).toBeGreaterThanOrEqual(0);
    expect(panel!.x + panel!.width).toBeLessThanOrEqual((phone ? PHONE : DESK).width);
    await page.click('#slower');
    await expect(page.locator('#slower')).toHaveAttribute('aria-pressed', 'true');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.museum2') ?? '{}'));
    expect(saved.talk.slow).toBe(true);
    await page.click('#talk-begin');
    await expect(page.locator('#talk .talk-panel')).toBeHidden();
    await expect(page.locator('#talk-stop')).toHaveText('Stop the talk');
    if (phone) await page.touchscreen.tap(60, 600); else await page.keyboard.press('f');
    await page.click('#talk-stop');
    await expect(page.locator('#talk .talk-panel h2')).toHaveText('Rehearse a talk');
    await page.click('#talk-stop');
    await expect(page.locator('#talk')).toHaveCount(0);
    await expect(page.locator('#museum-use')).toContainText('Rehearse a talk');
    await context.close();
  }
});
