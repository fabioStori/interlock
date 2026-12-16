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
const readySave = { pieces: 0, ready: 3, paintings: {} };
test.use({ viewport: PHONE, hasTouch: true, isMobile: true });

async function open(page: Page, ready = readySave, hung: Record<string, 'gold' | 'patched'> = { irises: 'gold' }): Promise<void> {
  await page.addInitScript(({ restore, hung }) => {
    localStorage.setItem('interlock.taught', 'true');
    localStorage.setItem('interlock.gallery', JSON.stringify(hung));
    localStorage.setItem('interlock.restore', JSON.stringify(restore));
    localStorage.setItem('interlock.settings', JSON.stringify({ lessons: false }));
  }, { restore: ready, hung });
  await page.goto('/');
  await page.waitForFunction(() => '__game' in window);
  await expect(page.locator('#museum-world')).toBeVisible();
}

/** Restoration opens from the menu, as from the bench in the museum's cellar. */
async function table(page: Page): Promise<void> {
  await page.click('#home-restore');
}

async function started(page: Page): Promise<void> {
  await page.waitForFunction(() => { const g = (window as typeof window & { __game?: any }).__game; return g?.round && g.view.round === g.round && !g.view.blocked; });
  await page.waitForTimeout(500);
}

async function detailCells(page: Page): Promise<number[]> {
  const { gridFor, pickDetails } = await import('../src/core/restore');
  const found = await page.evaluate(async () => {
    const art = await (await fetch('/puzzles/puzzles.json')).json() as { id: string; file: string }[];
    const painting = art.find((a) => a.id === 'irises')!;
    const img = new Image(); img.src = `/${painting.file}`; await img.decode();
    const across = 5, wide = img.naturalWidth >= img.naturalHeight, short = Math.max(2, Math.round((across * Math.min(img.naturalWidth, img.naturalHeight)) / Math.max(img.naturalWidth, img.naturalHeight)));
    const grid = wide ? { cols: across, rows: short } : { cols: short, rows: across }, canvas = document.createElement('canvas');
    canvas.width = grid.cols * 16; canvas.height = grid.rows * 16;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!; ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const scores = Array.from({ length: grid.cols * grid.rows }, (_, n) => {
      const ox = n % grid.cols * 16, oy = Math.floor(n / grid.cols) * 16; let sum = 0, sum2 = 0, edge = 0;
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const i = ((oy + y) * canvas.width + ox + x) * 4, v = d[i]! * .3 + d[i + 1]! * .59 + d[i + 2]! * .11, j = i + 4, k = i + canvas.width * 4;
        sum += v; sum2 += v * v;
        edge += Math.abs(v - (x < 15 ? d[j]! * .3 + d[j + 1]! * .59 + d[j + 2]! * .11 : v)) + Math.abs(v - (y < 15 ? d[k]! * .3 + d[k + 1]! * .59 + d[k + 2]! * .11 : v));
      }
      return sum2 / 256 - (sum / 256) ** 2 + edge / 512;
    });
    return { scores, w: img.naturalWidth, h: img.naturalHeight };
  });
  return pickDetails(found.scores, gridFor(found.w, found.h, 5).cols, 3);
}

/** Lays strokes with the button until the step is done: the button finds the band with the least varnish. */
async function varnish(page: Page): Promise<void> {
  await expect(page.locator('.restore-step h2')).toHaveText('Varnish the painting');
  for (let i = 0; i < 150 && !(await page.locator('.restore-stamp').count()); i++) { await page.click('#varnish-stroke', { timeout: 1500 }).catch(() => {}); await page.waitForTimeout(400); }
}

test('restores a painting through cleaning, details and varnish', async ({ page }) => {
  test.setTimeout(360_000);
  await page.setViewportSize(DESK);
  await open(page);
  await table(page);
  await page.locator('[data-restore-painting="irises"]').click();
  await expect(page.locator('.restore-report')).toContainText('Condition report');
  await expect(page.locator('.report-steps li')).toHaveCount(3);
  await page.click('#report-begin');
  await page.click('#clean-auto');
  await expect(page.locator('.restore-stamp')).toHaveText('Cleaned', { timeout: 150_000 });
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.restore')!).ready)).toBe(2);

  await page.click('#restore-next');
  const cells = await detailCells(page);
  const wrong = Array.from({ length: 15 }, (_, i) => i).find((i) => !cells.includes(i))!;
  await page.locator(`[data-find-cell="${wrong}"]`).click();
  await expect(page.locator('.restore-step')).toContainText('1 of 3');
  for (const cell of cells) await page.locator(`[data-find-cell="${cell}"]`).click();
  await expect(page.locator('.restore-stamp')).toHaveText('Details found');
  await page.click('#restore-next');
  await varnish(page);
  await expect(page.locator('.restore-stamp')).toHaveText('Restored');
  await expect(page.locator('.restore-notes')).toContainText('Strokes of the brush');
  await expect(page.locator('#restore-next')).toHaveCount(0);
  await expect(page.locator('.restore-reward')).toContainText('Museum:');
  await page.click('#restore-reward-gallery');
  await expect(page.locator('#back')).toBeVisible();
  await expect(page.locator('#card')).toContainText('Varnished');
  await page.click('#back');
  await expect(page.locator('#overlay')).toBeHidden();
  await expect(page.locator('#museum-world')).toBeVisible();
  const state = await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.restore')!));
  expect(state.ready).toBe(0);
  expect(state.paintings.irises.done).toBe(3);
  expect(state.paintings.irises.details.cells).toHaveLength(3);
});

test('the pause card no longer opens Restoration: it is done at the table', async ({ page }) => {
  await open(page, { ...readySave, ready: 1 });
  await visit(page, '#custom');
  await page.click('#custom');
  await page.click('#go');
  await started(page);
  await page.click('#pause');
  await expect(page.locator('#card')).toContainText('Paused');
  await expect(page.locator('#restore-pause')).toHaveCount(0);
  await page.click('#go');
  await expect(page.locator('#overlay')).toBeHidden();
});

test('the room and both Restoration steps fit an upright phone', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await open(page, { pieces: 0, ready: 1, paintings: { sunflowers: { done: 1 }, 'wheat-field': { done: 3 } } }, { irises: 'gold', sunflowers: 'gold', 'wheat-field': 'patched' });
  await expect(page.locator('[data-restore-painting="wheat-field"]')).toHaveCount(0); // Mend the canvas, done in an old save, reads as restored
  await table(page);
  await expect(page.locator('.restore-room')).toBeVisible();
  for (const [id, step] of [['irises', 'Clean the varnish'], ['sunflowers', 'Find the details']] as const) {
    await page.locator(`[data-restore-painting="${id}"]`).click();
    await page.click('#report-begin');
    await expect(page.locator('.restore-step h2')).toHaveText(step);
    const layout = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, viewport: window.innerWidth, height: window.innerHeight, back: document.getElementById('restore-back')!.getBoundingClientRect() }));
    expect(layout.width).toBeLessThanOrEqual(layout.viewport);
    expect(layout.back.left).toBeGreaterThanOrEqual(0);
    expect(layout.back.bottom).toBeLessThanOrEqual(layout.height);
    await page.click('#restore-back');
    await expect(page.locator('.restore-room')).toBeVisible();
  }
});

test('phone keyboard scrubbing lifts varnish and leaving keeps the step ready', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await open(page, { pieces: 0, ready: 1, paintings: {} });
  await table(page);
  await page.locator('[data-restore-painting="irises"]').click();
  await page.click('#report-begin');
  const canvas = page.locator('.clean-canvas');
  await expect(canvas).toBeVisible();
  await canvas.focus();
  await page.keyboard.down('ArrowRight');
  await expect.poll(async () => Number((await page.locator('#clean-percent').textContent())!.replace('%', '')), { timeout: 10000 }).toBeGreaterThan(0);
  await page.keyboard.up('ArrowRight');
  await page.click('#restore-back');
  expect(JSON.parse((await page.evaluate(() => localStorage.getItem('interlock.restore')))!)).toMatchObject({ ready: 1, pieces: 0 });
});

test('Custom slams earn steps; tutorial slams do not', async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('interlock.taught', 'true'); if (!localStorage.getItem('interlock.restore')) localStorage.setItem('interlock.restore', JSON.stringify({ pieces: 39, ready: 0, paintings: {} })); });
  await page.goto('/?auto=custom&board=3x4&levels=1&secs=90&goal=99999&seed=8');
  await page.waitForFunction(() => '__game' in window);
  await page.waitForFunction(() => !!(window as typeof window & { __game?: { round?: unknown } }).__game?.round);
  const [from, to] = await page.evaluate(() => {
    const g = (window as typeof window & { __game: any }).__game, piece = g.round.loose()[0].members[0];
    return [g.view.screen(piece), g.view.screen(piece, true)];
  });
  await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2); await page.mouse.move(to.x, to.y); await page.mouse.up();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('interlock.restore')!).ready)).toBe(1);
  await page.goto('/');
  await page.waitForFunction(() => '__game' in window);
  await visit(page, '#learn');
  await page.click('#learn');
  await page.locator('[data-part="0"]').click();
  await started(page);
  const practice = await page.evaluate(() => {
    const g = (window as typeof window & { __game: any }).__game, piece = g.round.loose()[0].members[0];
    return [g.view.screen(piece), g.view.screen(piece, true)];
  });
  await page.mouse.move(practice[0].x, practice[0].y); await page.mouse.down(); await page.mouse.move((practice[0].x + practice[1].x) / 2, (practice[0].y + practice[1].y) / 2); await page.mouse.move(practice[1].x, practice[1].y); await page.mouse.up();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('interlock.restore')!).ready)).toBe(1);
});

for (const [name, size] of [['desk', DESK], ['phone', PHONE]] as const) test(`retouching mixes paint into each loss on ${name}`, async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize(size);
  await open(page, { pieces: 0, ready: 1, paintings: { sunflowers: { done: 1, plan: ['clean', 'retouch', 'find'] } } }, { sunflowers: 'gold' });
  await table(page);
  await page.locator('[data-restore-painting="sunflowers"]').click();
  await expect(page.locator('.report-steps li')).toHaveCount(3);
  await expect(page.locator('.report-steps li.done')).toContainText('Cleaned');
  await page.click('#report-begin');
  await expect(page.locator('.restore-step h2')).toHaveText('Retouch the losses');
  await expect(page.locator('[data-paint]')).toHaveCount(4);
  await expect(page.locator('#retouch-dab')).toBeDisabled();
  const layout = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, viewport: window.innerWidth }));
  expect(layout.width).toBeLessThanOrEqual(layout.viewport);
  for (let loss = 1; loss <= 4; loss++) {
    await expect(page.locator('#retouch-count')).toHaveText(`${loss} of 4`);
    await page.locator('[data-paint]').first().click();
    await expect(page.locator('#retouch-grade')).not.toHaveText('No paint mixed');
    await page.click('#retouch-undo');
    await expect(page.locator('#retouch-grade')).toHaveText('No paint mixed');
    await page.locator('[data-paint]').nth(1).click();
    await page.click('#retouch-dab');
    // a single drop may match by chance; then the step moves on by itself
    if (await page.locator('#retouch-next').isVisible()) await page.click('#retouch-next');
    else await expect(page.locator('#retouch-count, .restore-stamp').first()).toBeVisible();
  }
  await expect(page.locator('.restore-stamp')).toHaveText('Retouched');
  await expect(page.locator('.restore-notes')).toContainText('of 4');
  await expect(page.locator('#restore-next')).toHaveCount(0); // the one ready step is spent
  const state = await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.restore')!));
  expect(state.paintings.sunflowers).toMatchObject({ done: 2, plan: ['clean', 'retouch', 'find'] });
});

for (const [name, size] of [['desk', DESK], ['phone', PHONE]] as const) test(`setting the lifting paint and tacking the canvas on ${name}`, async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize(size);
  await open(page, { pieces: 0, ready: 2, paintings: { sunflowers: { done: 0, plan: ['set', 'tack', 'clean'] } } }, { sunflowers: 'gold' });
  await table(page);
  await page.locator('[data-restore-painting="sunflowers"]').click();
  await expect(page.locator('.report-steps li')).toHaveCount(3);
  await page.click('#report-begin');
  await expect(page.locator('.restore-step h2')).toHaveText('Set the lifting paint');
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth && document.getElementById('restore-back')!.getBoundingClientRect().left >= 0);
  expect(await fits()).toBe(true);
  // a press on a lifted flake crumples it; after a few, the next press sets it anyway, so presses always finish
  for (let i = 0; i < 25 && !(await page.locator('.restore-stamp').count()); i++) { await page.click('#set-press', { timeout: 1500 }).catch(() => {}); await page.waitForTimeout(60); }
  await expect(page.locator('.restore-stamp')).toHaveText('Paint set');
  await expect(page.locator('.restore-notes')).toContainText('of 5');

  await page.click('#restore-next');
  await expect(page.locator('.restore-step h2')).toHaveText('Tack the canvas');
  expect(await fits()).toBe(true);
  await page.waitForTimeout(1700); // the count-in
  for (let i = 0; i < 30 && !(await page.locator('.restore-stamp').count()); i++) { await page.click('#tack-hammer', { timeout: 1500 }).catch(() => {}); await page.waitForTimeout(260); }
  await expect(page.locator('.restore-stamp')).toHaveText('Tacked');
  await expect(page.locator('.restore-notes')).toContainText('of 12');
  const state = await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.restore')!));
  expect(state.paintings.sunflowers).toMatchObject({ done: 2, plan: ['set', 'tack', 'clean'] });
});

for (const [name, size] of [['desk', DESK], ['phone', PHONE]] as const) test(`varnishing in long strokes on ${name}: a gap stays dull until brushed over`, async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize(size);
  await open(page, { pieces: 0, ready: 1, paintings: { sunflowers: { done: 1, plan: ['clean', 'varnish'] } } }, { sunflowers: 'gold' });
  await table(page);
  await page.locator('[data-restore-painting="sunflowers"]').click();
  await page.click('#report-begin');
  await expect(page.locator('.restore-step h2')).toHaveText('Varnish the painting');
  const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth && document.getElementById('restore-back')!.getBoundingClientRect().left >= 0);
  expect(fits).toBe(true);
  // one long stroke by hand across the top: some coat, not done
  await page.locator('.varnish-board').scrollIntoViewIfNeeded();
  const box = (await page.locator('.varnish-board').boundingBox())!;
  await page.mouse.move(box.x + 2, box.y + box.height * 0.1);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(box.x + (box.width - 4) * (i / 12), box.y + box.height * 0.1);
  await page.mouse.up();
  await expect.poll(async () => Number((await page.locator('#varnish-percent').textContent())!.replace('%', '')), { timeout: 10_000 }).toBeGreaterThan(0);
  expect(await page.locator('.restore-stamp').count()).toBe(0);
  // leaving keeps the step ready
  await page.click('#restore-back');
  expect(JSON.parse((await page.evaluate(() => localStorage.getItem('interlock.restore')))!)).toMatchObject({ ready: 1 });
  await page.locator('[data-restore-painting="sunflowers"]').click();
  await page.click('#report-begin');
  // the keyboard lays the rest
  await page.locator('.varnish-board').focus();
  for (let i = 0; i < 30 && !(await page.locator('.restore-stamp').count()); i++) { await page.keyboard.press('Space'); await page.waitForTimeout(400); }
  await expect(page.locator('.restore-stamp')).toHaveText('Restored');
  const state = await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.restore')!));
  expect(state).toMatchObject({ ready: 0, paintings: { sunflowers: { done: 2, plan: ['clean', 'varnish'] } } });
});
