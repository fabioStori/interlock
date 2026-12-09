import { expect, test, type Page } from '@playwright/test';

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
  await expect(page.locator('#restore-menu')).toBeVisible();
}

async function started(page: Page): Promise<void> {
  await page.waitForFunction(() => { const g = (window as typeof window & { __game?: any }).__game; return g?.round && g.view.round === g.round && !g.view.blocked; });
  await page.waitForTimeout(500);
}

async function detailCells(page: Page): Promise<number[]> {
  return page.evaluate(async () => {
    const art = await (await fetch('/puzzles/puzzles.json')).json() as { id: string; file: string }[];
    const painting = art.find((a) => a.id === 'irises')!;
    const img = new Image(); img.src = `/${painting.file}`; await img.decode();
    const { gridFor, pickDetails } = await import('/src/core/restore.ts');
    const grid = gridFor(img.naturalWidth, img.naturalHeight, 5), canvas = document.createElement('canvas');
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
    return pickDetails(scores, grid.cols, 3);
  });
}

test('restores a painting through cleaning, details and the jigsaw', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize(DESK);
  await open(page);
  await page.click('#restore-menu');
  await page.locator('[data-restore-painting="irises"]').click();
  await page.click('#clean-auto');
  await expect(page.locator('.restore-stamp')).toHaveText('Cleaned', { timeout: 60_000 });
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.restore')!).ready)).toBe(2);

  await page.click('#restore-next');
  const cells = await detailCells(page);
  const wrong = Array.from({ length: 15 }, (_, i) => i).find((i) => !cells.includes(i))!;
  await page.locator(`[data-find-cell="${wrong}"]`).click();
  await expect(page.locator('.restore-step')).toContainText('1 of 3');
  for (const cell of cells) await page.locator(`[data-find-cell="${cell}"]`).click();
  await expect(page.locator('.restore-stamp')).toHaveText('Details found');

  await page.click('#restore-next');
  for (let i = 0; i < 12; i++) await page.click('#mend-set');
  await expect(page.locator('.restore-stamp')).toHaveText('Restored');
  await expect(page.locator('.restore-reward')).toContainText('Museum:');
  await page.click('#restore-reward-gallery');
  await expect(page.locator('#back')).toBeVisible();
  await expect(page.locator('#card')).toContainText('Details found');
  await page.click('#back');
  await expect(page.locator('#restore-menu')).toBeVisible();
  const state = await page.evaluate(() => JSON.parse(localStorage.getItem('interlock.restore')!));
  expect(state.ready).toBe(0);
  expect(state.paintings.irises.done).toBe(3);
  expect(state.paintings.irises.details.cells).toHaveLength(3);
});

test('pause opens Restoration and returns to the stopped game', async ({ page }) => {
  await open(page, { ...readySave, ready: 1 });
  await page.click('#custom');
  await page.click('#go');
  await started(page);
  await page.click('#pause');
  const clock = await page.locator('#clock').textContent();
  await page.click('#restore-pause');
  await page.click('#restore-back');
  await expect(page.locator('#card')).toContainText('Paused');
  await expect(page.locator('#clock')).toHaveText(clock!);
  await page.click('#go');
  await expect(page.locator('#overlay')).toBeHidden();
});

test('the room and all three Restoration steps fit an upright phone', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await open(page, { pieces: 0, ready: 1, paintings: { sunflowers: { done: 1 }, 'wheat-field': { done: 2 } } }, { irises: 'gold', sunflowers: 'gold', 'wheat-field': 'patched' });
  await page.click('#restore-menu');
  await expect(page.locator('.restore-room')).toBeVisible();
  for (const [id, step] of [['irises', 'Clean the varnish'], ['sunflowers', 'Find the details'], ['wheat-field', 'Mend the canvas']] as const) {
    await page.locator(`[data-restore-painting="${id}"]`).click();
    await expect(page.locator('.restore-step h2')).toHaveText(step);
    const layout = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, viewport: window.innerWidth, back: document.getElementById('restore-back')!.getBoundingClientRect() }));
    expect(layout.width).toBeLessThanOrEqual(layout.viewport);
    expect(layout.back.left).toBeGreaterThanOrEqual(0);
    expect(layout.back.bottom).toBeLessThanOrEqual(window.innerHeight);
    await page.click('#restore-back');
    await expect(page.locator('.restore-room')).toBeVisible();
  }
});

test('a phone touch drag lifts varnish and leaving keeps the step ready', async ({ page, context }, info) => {
  test.skip(info.project.name === 'safari', 'Touch dispatch is Chromium-specific; the step itself runs in the Safari project above.');
  await page.setViewportSize(PHONE);
  await open(page, { pieces: 0, ready: 1, paintings: {} });
  await page.click('#restore-menu');
  await page.locator('[data-restore-painting="irises"]').click();
  const canvas = page.locator('.clean-canvas');
  await expect(canvas).toBeVisible();
  const box = (await canvas.boundingBox())!;
  const cdp = await context.newCDPSession(page);
  const touch = (type: string, x = 0, y = 0) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const y = box.y + box.height * .52;
  await touch('touchStart', box.x + box.width * .12, y);
  for (let i = 1; i <= 8; i++) {
    await touch('touchMove', box.x + box.width * (.12 + .76 * i / 8), y + Math.sin(i) * 2);
    await page.waitForTimeout(20);
  }
  await touch('touchEnd');
  await expect.poll(async () => Number((await page.locator('#clean-percent').textContent())!.replace('%', ''))).toBeGreaterThan(0);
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
