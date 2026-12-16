import { expect, test, type Page } from '@playwright/test';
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
  await visit(page); // from the menu into the entrance hall
  // then the stairs, a storey at a time, as a player would
  for (let i = 0; i < 8; i++) {
    if ((await page.locator('.museum-title').textContent()) === name) break;
    const to = Number(await page.locator(`.storey[data-room="${room}"]`).getAttribute('data-floor'));
    const at = Number(await page.locator('.storey.here').getAttribute('data-floor'));
    const next = await page.locator(`.storey[data-floor="${at + (to > at ? 1 : -1)}"]`).getAttribute('data-room');
    await page.click(`.museum-stairs [data-stairs="${next}"]`);
    await expect(page.locator('.storey.here')).toHaveAttribute('data-room', next!);
  }
  await expect(page.locator('.museum-title')).toHaveText(name);
  await expect(page.locator('.bld')).not.toHaveClass(/glide/); // the camera has settled before anything in the room is clicked
}
const wallOf = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem('interlock.museum2') ?? '{}') as { salon?: (string | null)[] }).salon ?? []);

test('a new museum is small: the cellar, the hall and the studio, and the great hall under a sheet on top', async ({ page }) => {
  await page.setViewportSize(DESK);
  await open(page);
  await expect(page.locator('.museum-title')).toHaveText('Your museum');
  await expect(page.locator('.storey')).toHaveCount(4);
  await expect(page.locator('.storey:not(.room-sheet)')).toHaveCount(3);
  await expect(page.locator('[data-enter="sheet"]')).toHaveCount(1);
  await expect(page.locator('.museum-box')).toHaveText('Box 0');
  await into(page, 'sheet', 'The great hall, to build');
  await thing(page, 'build:salon').click();
  await expect(page.locator('.museum-toast')).toContainText('holds 0 of the 20');
  await page.click('#museum-menu');
  await expect(page.locator('#museum-world.at-home')).toHaveCount(1);
});

test('goes down to the cellar, restores at the bench, and steps back out with Escape', async ({ page }) => {
  await page.setViewportSize(DESK);
  await open(page);
  await into(page, 'cellar', 'Restoration');
  await expect(thing(page, 'table')).toContainText('1 ready');
  await thing(page, 'table').click();
  await expect(page.locator('.restore-room')).toBeVisible();
  await page.click('#restore-back');
  await expect(page.locator('#overlay')).toBeHidden();
  await expect(page.locator('.museum-title')).toHaveText('Restoration');
  await page.keyboard.press('Escape'); // back to the menu
  await expect(page.locator('#museum-world.at-home')).toHaveCount(1);
  await page.keyboard.press('Escape'); // the menu is the start: nothing to leave to
  await expect(page.locator('#museum-world.at-home')).toBeVisible();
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
  await visit(page, '#hall');
  await page.click('#hall'); // the gallery catalogue, at the desk
  await page.locator('[data-label="irises"]').click();
  await expect(page.locator('#restore-label')).toHaveCount(0);
  await expect(page.locator('#card')).toContainText('at the bench in the museum’s cellar');
});

test('a won collection has its room, a storey of its own, with a plaque', async ({ page }) => {
  await page.setViewportSize(DESK);
  await open(page, { won: ['blue'], hung: { irises: 'gold', sunflowers: 'patched', 'great-wave': 'gold' } });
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
    await expect(page.locator('#campaign')).toContainText('Start the campaign');
    for (const [id, tag] of [['#arcade', 'Arcade'], ['#daily', 'Daily'], ['#duo', 'With a friend']]) await expect(page.locator(id)).toContainText(tag);
    await visit(page);
    for (const [id, tag] of [['#custom', 'Custom'], ['#learn', 'Tutorial'], ['#patches', 'News']]) await expect(page.locator(id)).toContainText(tag);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(onPhone ? PHONE.width : DESK.width);
    await visit(page, '#patches');
    await page.click('#patches');
    await expect(page.locator('#card h2')).toHaveText('Patch notes');
    await expect(page.locator('#museum-world')).toHaveCount(0);
    await page.click('#home');
    await expect(page.locator('#museum-world')).toBeVisible();
    await visit(page, '#ledger');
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
  await into(page, 'sheet', 'The great hall, to build');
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
  // the lecture corner is next, under the sheet on top
  await expect(page.locator('[data-thing="build:lecture"]')).toHaveCount(1);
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

test('the Open/Closed sign opens the doors for an hour: visitors come in, closing early shows the tally, and the doors stay shut until a campaign', async ({ browser }) => {
  for (const onPhone of [false, true]) {
    const context = onPhone ? await phone(browser) : await browser.newContext({ viewport: DESK });
    const page = await context.newPage();
    await open(page);
    await into(page, 'hall', 'Entrance hall');
    await expect(thing(page, 'bell')).toContainText('Closed');
    await expect(thing(page, 'bell')).toContainText('Open the doors');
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

test('Furnish in a room: decor bought from the box stands in it, and the room is done up a level', async ({ page }) => {
  await page.setViewportSize(DESK);
  await open(page, { museum: { box: 60 } });
  await into(page, 'hall', 'Entrance hall');
  await page.click('#museum-furnish');
  await expect(page.locator('#card h2')).toHaveText('Entrance hall');
  await page.click('[data-decor="hall-bust"]');
  await expect(page.locator('[data-decor="hall-bust"]')).toContainText('In the room');
  await expect(page.locator('[data-decor="hall-bust"]')).toBeDisabled();
  await page.click('[data-level="2"]');
  await expect(page.locator('[data-level="3"]')).toBeDisabled(); // 60 − 20 − 30 leaves 10, short of the third level
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.museum2') ?? '{}'));
  expect(saved).toMatchObject({ box: 10, decor: ['hall-bust'], levels: { hall: 2 } });
  await page.click('#back');
  await expect(page.locator('#overlay')).toBeHidden();
  await expect(page.locator('.museum-box')).toHaveText('Box 10');
});

test('Henry’s crate in the attic opens once: his painting comes out and the crate stays open', async ({ page }) => {
  await page.setViewportSize(DESK);
  await open(page, { museum: { box: 0, built: ['salon', 'lecture', 'attic'] } });
  await into(page, 'attic', 'The attic');
  await thing(page, 'crate').click();
  await expect(page.locator('#card h2')).toHaveText('Henry’s crate');
  await page.click('#back');
  await expect(page.locator('#overlay')).toBeHidden();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.museum2') ?? '{}').crate)).toBeTruthy();
  await expect(thing(page, 'crate')).toHaveCount(0); // open, it is part of the room, not a thing to click
});
