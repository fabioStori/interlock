// The tutorial is learned by playing: these play it by hand and never press the coach's buttons, on a computer and on a
// phone, and check at every move that the coach says nothing that isn't on the screen.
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

type Pt = { x: number; y: number };
test.describe.configure({ timeout: 240000 }); // WebKit plays slower

const open = async (page: Page, taught = false) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${m.text()} ${m.location().url}`); });
  await page.addInitScript((t) => { if (t) localStorage.setItem('interlock.taught', 'true'); localStorage.setItem('interlock.arcadeSkip', 'true'); if (!localStorage.getItem('interlock.settings')) localStorage.setItem('interlock.settings', '{"lessons":false}'); }, taught);
  await page.goto('/');
  await page.waitForFunction(() => '__game' in window);
  return errors;
};
const started = async (page: Page) => { await page.waitForFunction(() => { const g = (window as any).__game; return g.round && g.view.round === g.round && !g.view.blocked && !g.round.over; }); await page.waitForTimeout(700); };
const step = (page: Page) => page.evaluate(() => `${document.body.dataset.part ?? ''}-${document.body.dataset.step ?? ''}`);
const heading = (page: Page) => page.evaluate(() => (document.getElementById('overlay')!.hidden ? '' : document.querySelector('#card h2')?.textContent ?? ''));
const drag = async (page: Page, a: Pt, b: Pt) => {
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2);
  await page.mouse.move(b.x, b.y);
  await page.mouse.up();
};
const at = (page: Page, p: number, home = false): Promise<Pt> => page.evaluate(([i, h]) => (window as any).__game.view.screen(i, h), [p, home] as const);
/** The piece the step glows, and the spot its outline shows. */
const aimed = (page: Page) => page.evaluate(() => {
  const g = (window as any).__game, v = g.view, a = v.aim?.(null);
  if (!a || v.blocked) return null;
  const p = a.cluster.members[0], n = g.round.layout.cols, r = v.canvasRect;
  return { from: v.screen(p) as Pt, to: { x: r.x + (a.x + (p % n) + 0.5) * v.cellPx, y: r.y + (a.y + Math.floor(p / n) + 0.5) * v.cellPx } };
});
/** The coach names an outline or a glow only while one is drawn. A moment is allowed for the line to follow a new board. */
const honest = async (page: Page) => {
  const ok = () => page.evaluate(() => {
    const c = document.getElementById('coach')!;
    return c.hidden || !!(window as any).__game.view.aim?.(null) || !/outline|glow/i.test(document.getElementById('coach-text')!.innerHTML);
  });
  if (await ok()) return true;
  await page.waitForTimeout(400);
  return ok();
};
/** Lines of the step's own words, without a note under them. */
const lines = (page: Page) => page.evaluate(() => {
  const t = document.getElementById('coach-text')!, range = document.createRange();
  range.setStart(t, 0);
  const em = t.querySelector('em');
  if (em) range.setEndBefore(em); else range.setEnd(t, t.childNodes.length);
  const tops = [...range.getClientRects()].filter((r) => r.width > 1).map((r) => r.top).sort((a, b) => a - b);
  return tops.filter((t, i) => i === 0 || t - tops[i - 1]! > 6).length; // boxes on one line differ by a pixel or two
});
/** The coach card covers neither the glowing piece nor its spot. */
const clear = (page: Page) => page.evaluate(() => {
  const g = (window as any).__game, v = g.view, a = v.aim?.(null), c = document.getElementById('coach')!;
  if (!a || c.hidden) return true;
  const b = c.getBoundingClientRect(), n = g.round.layout.cols, r = v.canvasRect, p = a.cluster.members[0];
  const pts = [v.screen(p), { x: r.x + (a.x + (p % n) + 0.5) * v.cellPx, y: r.y + (a.y + Math.floor(p / n) + 0.5) * v.cellPx }];
  return pts.every((q: Pt) => q.x < b.left || q.x > b.right || q.y < b.top || q.y > b.bottom);
});
const ALL = ['1-place', '1-join', '1-palette', '1-quick', '1-finish', '2-block', '2-splash', '2-stroke', '2-swatch', '3-supply', '3-goal'];
/** Steps come in their order, each painting's first is shown, and the last is the goal. A step done in passing is skipped. */
const inOrder = (seen: string[]) => {
  expect(seen.map((s) => ALL.indexOf(s))).toEqual(seen.map((s) => ALL.indexOf(s)).sort((a, b) => a - b));
  expect(seen).toEqual(expect.arrayContaining(['1-place', '2-block', '3-goal']));
  expect(seen.every((s) => ALL.includes(s))).toBe(true);
};

/**
 * Plays from wherever the tutorial stands to its end by doing what the table shows: drags the glowing piece onto its
 * outline, or taps a supply. The shop and the act card are passed with their own buttons; Show me is never pressed.
 */
async function playThrough(page: Page, each: (s: string, first: boolean) => Promise<void> = async () => {}): Promise<string[]> {
  const seen: string[] = [];
  await page.evaluate(() => { (window as any).__showMe = 0; document.getElementById('coach-next')!.addEventListener('click', () => (window as any).__showMe++); });
  for (let i = 0; i < 400; i++) {
    const h2 = await heading(page);
    if (h2 === 'The rules in short') break;
    if (h2 === 'The shop') { // its walk-through first, passed with Skip
      if (await page.locator('#tour').count()) await page.click('#tour-skip', { timeout: 2000 }).catch(() => {});
      else await page.click('#go', { timeout: 2000 }).catch(() => {}); // a card fading out may still be read
      continue;
    }
    if (h2 === 'Acts and bosses') { await page.click('#lesson-ok', { timeout: 2000 }).catch(() => {}); continue; }
    if (h2 === 'Time!') { await page.click('#again', { timeout: 2000 }).catch(() => {}); continue; }
    if (h2) { await page.waitForTimeout(300); continue; }
    const s = await step(page);
    if (s !== '-') {
      const first = seen.at(-1) !== s && !seen.includes(s);
      if (first) seen.push(s);
      expect(await honest(page), `the coach on ${s}: ${await page.locator('#coach-text').innerHTML()}`).toBe(true);
      await each(s, first);
    }
    if (s === '3-supply') { await page.click('#boosters .chip'); await page.waitForTimeout(400); continue; }
    const t = await aimed(page);
    if (t) { await drag(page, t.from, t.to); await page.waitForTimeout(200); } else await page.waitForTimeout(300);
  }
  expect(await page.evaluate(() => (window as any).__showMe)).toBe(0);
  return seen;
}

test.describe('on a computer', () => {
  test('a first visit plays the whole tutorial by hand, with no coach button pressed', async ({ page }) => {
    const errors = await open(page);
    await page.click('#arcade');
    await started(page);
    const seen = await playThrough(page);
    inOrder(seen);
    await expect(page.locator('#card h2')).toHaveText('The rules in short');
    expect(errors).toEqual([]);
  });

  test('three placements in a row go straight on: no step waits for reading', async ({ page }) => {
    const errors = await open(page);
    await page.click('#arcade');
    await started(page);
    for (let i = 0; i < 3; i++) {
      const loose = await page.evaluate(() => (window as any).__game.round.loose().map((c: any) => c.members[0]));
      await drag(page, await at(page, loose[0]), await at(page, loose[0], true));
      await page.waitForTimeout(250);
    }
    // Placing alone teaches placing; the step is now one the table offers, with its outline.
    await expect.poll(() => step(page)).toBe('1-join');
    expect(await aimed(page)).not.toBeNull();
    await expect(page.locator('#coach-text')).not.toContainText('Got it');
    expect(errors).toEqual([]);
  });

  test('a wrong drop never speaks of an outline that is not drawn', async ({ page }) => {
    const errors = await open(page, true);
    await visit(page, '#learn');
    await page.click('#learn');
    await page.click('[data-part="2"]');
    await page.click('#go');
    await page.click('#lesson-ok');
    await started(page);
    expect(await step(page)).toBe('3-supply');
    expect(await aimed(page)).toBeNull(); // no outline on this step
    const [a, b] = await page.evaluate(() => {
      const r = (window as any).__game.round, ps: number[] = r.loose().map((c: any) => c.members[0]), a = ps[0]!;
      return [a, ps.find((p) => p !== a && !r.twins(a).includes(p)) ?? (a + 1) % (r.board.rows * r.board.cols)]; // not a look-alike's place
    });
    await drag(page, await at(page, a), await at(page, b, true)); // onto another piece's place
    await page.waitForTimeout(300);
    const text = await page.locator('#coach-text').innerHTML();
    expect(text).not.toMatch(/outline|glow/i);
    expect(await honest(page)).toBe(true);
    // And on a step with an outline, the nudge may name it, because it is there.
    expect(errors).toEqual([]);
  });

  test('wrong drops and parks on every step of the first painting: the line stays true and play goes on', async ({ page }) => {
    const errors = await open(page);
    await page.click('#arcade');
    await started(page);
    for (let i = 0; i < 40 && (await step(page)).startsWith('1-'); i++) {
      const s = await step(page), loose: number[] = await page.evaluate(() => (window as any).__game.round.loose().map((c: any) => c.members[0]));
      if (loose.length >= 2 && i % 3 === 0) await drag(page, await at(page, loose[0]!), await at(page, loose[1]!, true)); // wrong place
      else if (loose.length && i % 3 === 1) { const f = await at(page, loose[0]!); await drag(page, f, { x: 30 + (i % 2) * 40, y: 120 + ((i * 53) % 500) }); } // parked by the edge
      else { const t = await aimed(page); if (t) await drag(page, t.from, t.to); }
      await page.waitForTimeout(250);
      expect(await honest(page), `${s}: ${await page.locator('#coach-text').innerHTML()}`).toBe(true);
    }
    for (let i = 0; i < 60 && (await step(page)).startsWith('1-'); i++) { // then played well, it goes on
      const t = await aimed(page);
      if (t) await drag(page, t.from, t.to);
      await page.waitForTimeout(250);
    }
    await expect.poll(() => step(page), { timeout: 25000 }).toMatch(/^2-/); // the next painting loads; slow on WebKit under load
    expect(errors).toEqual([]);
  });

  test('doing nothing brings the hand back, and never more words', async ({ page }) => {
    test.setTimeout(60000);
    const errors = await open(page);
    await page.click('#arcade');
    await started(page);
    const said = await page.locator('#coach-text').innerHTML();
    await page.waitForTimeout(3000); // the first hand has played
    await page.mouse.move(5, 5);
    await expect.poll(() => page.evaluate(() => !document.getElementById('hand')!.hidden), { timeout: 26000, intervals: [250] }).toBe(true);
    expect(await page.locator('#coach-text').innerHTML()).toBe(said);
    expect(errors).toEqual([]);
  });

  test('a double tap on Show me, pause and resume, and a reload: never stuck', async ({ page }) => {
    const errors = await open(page);
    await page.click('#arcade');
    await started(page);
    await page.dblclick('#coach-next');
    await page.waitForTimeout(1200);
    expect(await step(page)).toMatch(/^1-(join|palette|quick)$/);
    const before = await step(page);
    await page.keyboard.press('Escape');
    await expect(page.locator('#card h2')).toHaveText('Paused');
    await expect(page.locator('#hand')).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(page.locator('#overlay')).toBeHidden();
    expect(await step(page)).toBe(before);
    expect(await honest(page)).toBe(true);
    await page.reload();
    await page.waitForFunction(() => '__game' in window);
    expect(await page.evaluate(() => document.body.classList.contains('coached'))).toBe(false);
    await page.click('#arcade'); // not yet taught: the tutorial again, from its start
    await started(page);
    expect(await step(page)).toBe('1-place');
    const seen = await playThrough(page);
    expect(seen.at(-1)).toBe('3-goal');
    expect(errors).toEqual([]);
  });

  test('End tutorial on each painting leaves nothing behind', async ({ page }) => {
    const errors = await open(page, true);
    for (const part of [0, 1, 2]) {
      await visit(page, '#learn');
      await page.click('#learn');
      await page.click(`[data-part="${part}"]`);
      if (part === 2) { await page.click('#go'); await page.click('#lesson-ok'); }
      await started(page);
      await page.click('#skip');
      await expect(page.locator('#card h2')).toHaveText('The rules in short');
      await expect(page.locator('#coach')).toBeHidden();
      await expect(page.locator('#hand')).toBeHidden();
      expect(await page.evaluate(() => [document.body.classList.contains('coached'), document.body.dataset.step ?? ''])).toEqual([false, '']);
      await page.click('#go');
      await expect(page.locator('#museum-world')).toBeVisible();
    }
    expect(errors).toEqual([]);
  });

  test('Try it in the guide plays a painting of the tutorial again, from the museum only', async ({ page }) => {
    const errors = await open(page, true);
    await page.click('[data-guide]');
    const panel = await page.evaluate(() => document.querySelector('#guide [data-try="1"]')!.closest('[role=tabpanel]')!.id.replace(/^page-/, ''));
    await page.click(`#guide [data-page="${panel}"]`);
    await expect(page.locator('#guide [data-try="1"]').first()).toBeVisible();
    await page.locator('#guide [data-try="1"]').first().click();
    await expect(page.locator('#guide')).toBeHidden();
    await started(page);
    expect(await step(page)).toBe('2-block');
    await page.click('#help'); // in play there is nothing to try
    await expect(page.locator('#guide')).toBeVisible();
    await expect(page.locator('#guide [data-try]').first()).toBeHidden();
    expect(errors).toEqual([]);
  });
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });

  test('the whole tutorial by hand: each line fits two lines, the card covers no target, turning the phone changes nothing', async ({ page }) => {
    const errors = await open(page);
    await page.click('#arcade');
    await started(page);
    let turned = false;
    const seen = await playThrough(page, async (s, first) => {
      if (!first) return;
      await page.waitForTimeout(300);
      expect(await lines(page), `${s} in two lines`).toBeLessThanOrEqual(2);
      expect(await clear(page), `the card is clear of ${s}`).toBe(true);
      await page.screenshot({ path: `test-results/tutorial-phone-${s}.png` });
      if (s === '1-palette' && !turned) { // sideways and back
        turned = true;
        await page.setViewportSize({ width: 740, height: 360 });
        await page.waitForTimeout(500);
        expect(await honest(page)).toBe(true);
        await expect(page.locator('#coach')).toBeVisible();
        await page.screenshot({ path: `test-results/tutorial-phone-sideways.png` });
        await page.setViewportSize({ width: 360, height: 740 });
        await page.waitForTimeout(500);
      }
    });
    inOrder(seen);
    expect(errors).toEqual([]);
  });
});
