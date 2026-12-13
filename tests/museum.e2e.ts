import { expect, test, type Page } from '@playwright/test';

const DESK = { width: 1280, height: 800 }, PHONE = { width: 390, height: 760 };

interface Setup { ready?: number; hung?: Record<string, 'gold' | 'patched'>; museum?: object; won?: string[] }

async function open(page: Page, { ready = 1, hung = { irises: 'gold', sunflowers: 'patched' }, museum, won }: Setup = {}): Promise<void> {
  await page.addInitScript(({ ready, hung, museum, won }) => {
    if (museum && !localStorage.getItem('interlock.museum2')) localStorage.setItem('interlock.museum2', JSON.stringify(museum));
    if (won) localStorage.setItem('interlock.won', JSON.stringify(won));
    localStorage.setItem('interlock.taught', 'true');
    localStorage.setItem('interlock.gallery', JSON.stringify(hung));
    localStorage.setItem('interlock.restore', JSON.stringify({ pieces: 0, ready, paintings: {} }));
    localStorage.setItem('interlock.settings', JSON.stringify({ lessons: false }));
  }, { ready, hung, museum, won });
  await page.goto('/');
  await page.waitForFunction(() => '__game' in window);
  await expect(page.locator('#museum-world')).toBeVisible();
}

const phone = (browser: import('@playwright/test').Browser) => browser.newContext({ viewport: PHONE, hasTouch: true, isMobile: true });
const thing = (page: Page, id: string) => page.locator(`[data-thing="${id}"]`);
async function into(page: Page, room: string, name: string): Promise<void> {
  if (await page.locator('#museum-world.inside').count()) await page.click('#museum-whole'); // from the whole building, as a player would
  await page.click(`[data-enter="${room}"]`, { position: { x: 6, y: 6 } }); // the corner: things stand over the middle
  await expect(page.locator('.museum-title')).toHaveText(name);
}
const wallOf = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem('interlock.museum2') ?? '{}') as { salon?: (string | null)[] }).salon ?? []);

test('a new museum is small: the hall and studio, scaffolding for the great hall, and nothing upstairs', async ({ page }) => {
  await page.setViewportSize(DESK);
  await open(page);
  await expect(page.locator('.museum-title')).toHaveText('Your museum');
  await expect(page.locator('.room:not(.room-sheet)')).toHaveCount(2);
  await expect(page.locator('[data-enter="sheet-ground"]')).toHaveCount(1);
  await expect(page.locator('.storey[data-floor="1"] .room')).toHaveCount(0);
  await expect(page.locator('.museum-box')).toHaveText('Box 0');
  await into(page, 'sheet-ground', 'The great hall, to build');
  await thing(page, 'build:salon').click();
  await expect(page.locator('.museum-toast')).toContainText('holds 0 of the 20');
  await page.click('#museum-whole');
  await expect(page.locator('.museum-title')).toHaveText('Your museum');
});

test('goes into the studio, restores at the table, and steps back out with Escape', async ({ page }) => {
  await page.setViewportSize(DESK);
  await open(page);
  await into(page, 'studio', 'The studio');
  await expect(thing(page, 'table')).toContainText('1 ready');
  await thing(page, 'table').click();
  await expect(page.locator('.restore-room')).toBeVisible();
  await page.click('#restore-back');
  await expect(page.locator('#overlay')).toBeHidden();
  await expect(page.locator('.museum-title')).toHaveText('The studio');
  await page.keyboard.press('Escape');
  await expect(page.locator('.museum-title')).toHaveText('Your museum');
  await page.keyboard.press('Escape'); // the museum is the start: nothing to leave to
  await expect(page.locator('#museum-world')).toBeVisible();
});

test('on a phone: the hall paintings show their labels, the board tells the collections, and the page never scrolls sideways', async ({ browser }) => {
  const context = await phone(browser);
  const page = await context.newPage();
  await open(page);
  await into(page, 'hall', 'Entrance hall');
  const layout = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, viewport: innerWidth }));
  expect(layout.width).toBeLessThanOrEqual(layout.viewport);
  await thing(page, 'painting:hall:irises').click();
  await expect(page.locator('#card h2')).toHaveText('Irises');
  await page.click('#back');
  await expect(page.locator('#overlay')).toBeHidden();
  await thing(page, 'board').click();
  await expect(page.locator('#card h2')).toHaveText('The collections board');
  await expect(page.locator('#card')).toContainText('Win its campaign to build its room');
  await page.click('#back');
  await thing(page, 'desk').click();
  await expect(page.locator('#card')).toContainText('Irises');
  await page.click('#home');
  await expect(page.locator('#overlay')).toBeHidden();
  await expect(page.locator('#museum-world')).toBeVisible();
  await context.close();
});

test('Restoration opens only at the table now', async ({ page }) => {
  await page.setViewportSize(DESK);
  await open(page, { ready: 2 });
  await expect(page.locator('#restore-menu')).toHaveCount(0);
  await page.click('#hall'); // the gallery catalogue, at the desk
  await page.locator('[data-label="irises"]').click();
  await expect(page.locator('#restore-label')).toHaveCount(0);
  await expect(page.locator('#card')).toContainText('at the studio table in the Museum');
});

test('a won collection has its room, upstairs by the stairs, with a plaque', async ({ page }) => {
  await page.setViewportSize(DESK);
  await open(page, { won: ['blue'], hung: { irises: 'gold', sunflowers: 'patched', 'great-wave': 'gold' } });
  await into(page, 'hall', 'Entrance hall');
  await thing(page, 'stairs-up').click();
  await expect(page.locator('.museum-title')).toHaveText('The upper landing');
  await into(page, 'room:blue', 'Blue');
  await page.locator('[data-thing="plaque:blue"]').click();
  await expect(page.locator('#card h2')).toHaveText('Blue');
  await page.click('#back');
  await expect(page.locator('#overlay')).toBeHidden();
});

test('the mailbox holds a sealed letter; one whose request is met is answered for a paintbox point', async ({ browser }) => {
  const context = await phone(browser);
  const page = await context.newPage();
  await open(page, { museum: { letters: { sent: 4, opened: ['opens', 'rooms', 'hooks'], answered: ['opens', 'rooms'], seen: [] } } });
  await into(page, 'hall', 'Entrance hall');
  await expect(thing(page, 'mailbox')).toContainText('1 new');
  await thing(page, 'mailbox').click();
  await expect(page.locator('#card h2')).toHaveText('Letters');
  await expect(page.locator('#card .letter')).toHaveCount(2);
  await expect(page.locator('#card .letter', { hasText: 'Empty hooks' }).locator('.letter-ask')).not.toHaveClass(/met/);
  await page.click('[data-seal="gold"]');
  await expect(page.locator('#card .letter', { hasText: 'A little gold leaf' })).toContainText('Dear curator');
  await page.click('[data-answer="gold"]');
  await expect(page.locator('#card .callout')).toContainText('Answered');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.museum2')!).letters.answered)).toEqual(['opens', 'rooms', 'gold']);
  await page.click('#back');
  await expect(page.locator('#overlay')).toBeHidden();
  await expect(thing(page, 'mailbox')).toContainText('1 to answer');
  await context.close();
});

test('the first letter is waiting the first time, and the mailbox says so', async ({ page }) => {
  await page.setViewportSize(DESK);
  await open(page);
  await expect(thing(page, 'mailbox')).toContainText('1 new');
  await into(page, 'hall', 'Entrance hall');
  await thing(page, 'mailbox').click();
  await expect(page.locator('#card .letter.sealed h3')).toHaveText('The house opens');
  await page.click('#back');
});

test('the museum is the start: each way to play is a thing in it, and a card left comes back to it', async ({ browser }) => {
  for (const onPhone of [false, true]) {
    const context = onPhone ? await phone(browser) : await browser.newContext({ viewport: DESK });
    const page = await context.newPage();
    await open(page);
    await expect(page.locator('#card h1')).toHaveCount(0);
    await expect(page.locator('#campaign')).toContainText('Start a campaign');
    for (const [id, tag] of [['#arcade', 'Arcade'], ['#daily', 'Daily'], ['#duo', 'Two players'], ['#custom', 'Custom'], ['#learn', 'Tutorial'], ['#patches', 'News']]) await expect(page.locator(id)).toContainText(tag);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(onPhone ? PHONE.width : DESK.width);
    await page.click('#patches');
    await expect(page.locator('#card h2')).toHaveText('Patch notes');
    await expect(page.locator('#museum-world')).toHaveCount(0);
    await page.click('#home');
    await expect(page.locator('#museum-world')).toBeVisible();
    await page.click('#ledger');
    await expect(page.locator('#card h2')).toHaveText('The campaign');
    await page.click('#home');
    await expect(page.locator('#museum-world')).toBeVisible();
    await context.close();
  }
});

test('the donation box builds the great hall, and a painting hangs on its high row', async ({ page }) => {
  await page.setViewportSize(DESK);
  await open(page, { museum: { box: 25 } });
  await into(page, 'sheet-ground', 'The great hall, to build');
  await thing(page, 'build:salon').click();
  await expect(page.locator('.museum-title')).toHaveText('The great hall');
  await expect(page.locator('.museum-box')).toHaveText('Box 5');
  await thing(page, 'slot:15').click();
  await expect(page.locator('#card h2')).toHaveText('Hang a painting');
  await expect(page.locator('#card')).toContainText('High row, place 1');
  await page.click('[data-hang="irises"]');
  await expect(page.locator('#overlay')).toBeHidden();
  expect((await wallOf(page))[15]).toBe('irises');
  await expect(thing(page, 'slot:15')).toHaveAttribute('aria-label', /Change the painting: Irises/);
  // the lecture corner is next, upstairs
  await expect(page.locator('[data-enter="sheet-upper"]')).toHaveCount(1);
});

test('on a phone, a painting beside one by the same painter is joined to it, and can be taken down again', async ({ browser }) => {
  const context = await phone(browser);
  const page = await context.newPage();
  const wall: (string | null)[] = Array(23).fill(null);
  wall[16] = 'sunflowers';
  await open(page, { museum: { built: ['salon'], salon: wall } });
  await into(page, 'salon', 'The great hall');
  await thing(page, 'slot:15').click();
  await expect(page.locator('[data-hang="irises"] .pairs')).toHaveText('Same painter');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(PHONE.width);
  await page.click('[data-hang="irises"]');
  await expect(page.locator('#overlay')).toBeHidden();
  await thing(page, 'slot:15').click();
  await expect(page.locator('#card h2')).toHaveText('Change the painting');
  await page.click('#take-down');
  expect((await wallOf(page))[15]).toBeNull();
  await context.close();
});

test('the bell opens the doors for an hour: visitors come in, closing early shows the tally, and the doors stay shut until a campaign', async ({ browser }) => {
  for (const onPhone of [false, true]) {
    const context = onPhone ? await phone(browser) : await browser.newContext({ viewport: DESK });
    const page = await context.newPage();
    await open(page);
    await into(page, 'hall', 'Entrance hall');
    await expect(thing(page, 'bell')).toContainText('Ring to open');
    await thing(page, 'bell').click();
    await expect(page.locator('.museum-clock')).toContainText('Open · 2:', { timeout: 5_000 });
    await expect(page.locator('.museum-clock')).toContainText('1 visitor', { timeout: 10_000 });
    const box = await page.locator('.museum-clock').boundingBox();
    expect(box!.x + box!.width).toBeLessThanOrEqual((onPhone ? PHONE : DESK).width);
    await expect(thing(page, 'bell')).toContainText('Close the doors');
    await thing(page, 'bell').click();
    await expect(page.locator('#card h2')).toHaveText('The opening hour');
    await expect(page.locator('#card')).toContainText('came in');
    await expect(page.locator('#card')).toContainText('donation box');
    await page.click('#back');
    await expect(page.locator('#overlay')).toBeHidden();
    await expect(page.locator('.museum-clock')).toBeHidden();
    await thing(page, 'bell').click();
    await expect(page.locator('.museum-toast')).toContainText('after your next campaign');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.museum2') ?? '{}'));
    expect(saved.doors).toBe(false);
    expect(saved.box).toBeGreaterThan(0);
    await context.close();
  }
});

test('the lectern in the lecture corner gives a rehearsal talk: the choices are kept, notes play to the keys or a tap, and stopping comes back to the museum', async ({ browser }) => {
  for (const onPhone of [false, true]) {
    const context = onPhone ? await phone(browser) : await browser.newContext({ viewport: DESK });
    const page = await context.newPage();
    await open(page, { museum: { built: ['salon', 'lecture'] } });
    await into(page, 'lecture', 'The lecture corner');
    await expect(thing(page, 'lectern')).toContainText('Rehearse a talk');
    await thing(page, 'lectern').click();
    await expect(page.locator('#talk .talk-panel h2')).toHaveText('Rehearse a talk');
    const panel = await page.locator('#talk .talk-panel').boundingBox();
    expect(panel!.x).toBeGreaterThanOrEqual(0);
    expect(panel!.x + panel!.width).toBeLessThanOrEqual((onPhone ? PHONE : DESK).width);
    await page.click('#slower');
    await expect(page.locator('#slower')).toHaveAttribute('aria-pressed', 'true');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.museum2') ?? '{}'));
    expect(saved.talk.slow).toBe(true);
    await page.click('#talk-begin');
    await expect(page.locator('#talk .talk-panel')).toBeHidden();
    await expect(page.locator('#talk-stop')).toHaveText('Stop the talk');
    if (onPhone) await page.touchscreen.tap(60, 600); else await page.keyboard.press('f');
    await page.click('#talk-stop');
    await expect(page.locator('#talk .talk-panel h2')).toHaveText('Rehearse a talk');
    await page.click('#talk-stop');
    await expect(page.locator('#talk')).toHaveCount(0);
    await expect(page.locator('.museum-title')).toHaveText('The lecture corner');
    await context.close();
  }
});
