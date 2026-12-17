import { expect, test, type Browser, type Page } from '@playwright/test';
// Always readable (DESIGN-RULES, 16 Dec 2026): on the home menu and every page it opens, no words (a button, a title,
// a line of the progress list) overlap other words or run off the screen. Seen as a real player sees it: a touch phone
// shows everything with no hover, at the largest text size.

const SIZES = {
  'a phone': { viewport: { width: 412, height: 800 }, hasTouch: true, isMobile: true },
  'a small phone': { viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true },
  'a phone on its side': { viewport: { width: 800, height: 412 }, hasTouch: true, isMobile: true },
  'a desktop': { viewport: { width: 1280, height: 800 } },
} as const;

/** A player with something to show: paintings hung, a collection won, a step of the ladder, the largest text. */
async function open(browser: Browser, size: keyof typeof SIZES): Promise<Page> {
  const context = await browser.newContext(SIZES[size]);
  const page = await context.newPage();
  await page.addInitScript(() => {
    localStorage.setItem('interlock.won', JSON.stringify(['blue']));
    localStorage.setItem('interlock.taught', 'true');
    localStorage.setItem('interlock.arcadeSkip', 'true');
    localStorage.setItem('interlock.step', '3');
    localStorage.setItem('interlock.gallery', JSON.stringify({ irises: 'gold', sunflowers: 'patched', 'great-wave': 'gold', 'wheat-field': 'gold' }));
    localStorage.setItem('interlock.settings', JSON.stringify({ lessons: false, text: 1.3 }));
  });
  await page.goto('/');
  await page.waitForFunction(() => '__game' in window);
  await expect(page.locator('#menu')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return page;
}

/** What is wrong with the words on the screen now, in plain words; empty when all can be read. */
function problems(page: Page, where: string): Promise<string[]> {
  return page.evaluate((where) => {
    const vw = innerWidth, vh = innerHeight, out: string[] = [];
    const shown = (el: Element): boolean => {
      for (let p: Element | null = el; p; p = p.parentElement) {
        const s = getComputedStyle(p);
        if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) < 0.05) return false;
      }
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    const inView = (r: DOMRect) => r.right > 0 && r.bottom > 0 && r.left < vw && r.top < vh;
    const name = (el: Element) => `"${(el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40) || el.className}"`;
    const meet = (a: DOMRect, b: DOMRect, slack = 1) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > slack && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > slack;
    // a card over the menu is read, not the menu under it
    const card = !document.getElementById('overlay')!.hidden;
    const words = card
      ? '#card h2, #card button, #card .next-steps li, #card .board-list li, #card label'
      : '.menu-home button, .home-title, .home-sub';
    const boxes = [...document.querySelectorAll(words)].filter(shown).map((el) => ({ el, r: el.getBoundingClientRect() })).filter((b) => inView(b.r));
    for (const { el, r } of boxes) {
      // inside a card that scrolls, the words below are reached by scrolling; only what is cut off sideways counts
      let scrolls = false;
      for (let p = el.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY)) { scrolls = true; break; }
      if (r.left < -1 || r.right > vw + 1 || (!scrolls && (r.top < -1 || r.bottom > vh + 1))) out.push(`${where}: ${name(el)} runs off the screen`);
      for (const t of [el, ...el.querySelectorAll('*')]) {
        const s = getComputedStyle(t);
        if (s.textOverflow === 'ellipsis' && t.scrollWidth > t.clientWidth + 1) out.push(`${where}: ${name(t)} is cut off`);
      }
      // words wider than their own box spill out of it or are clipped
      if (el.matches('button') && el.scrollWidth > el.clientWidth + 1) out.push(`${where}: ${name(el)} does not fit its button`);
    }
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]!, b = boxes[j]!;
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      if (meet(a.r, b.r)) out.push(`${where}: ${name(a.el)} overlaps ${name(b.el)}`);
    }
    return out;
  }, where);
}

// the home menu fits whole on tall and short phones at every text size (v0.102 put its bottom row off a 390 × 844 phone at the largest)
test('the home menu fits the screen on every phone, at every text size', async ({ browser }) => {
  const found: string[] = [];
  for (const viewport of [{ width: 390, height: 844 }, { width: 412, height: 915 }, { width: 375, height: 667 }, { width: 320, height: 568 }, { width: 844, height: 390 }]) {
    const context = await browser.newContext({ viewport, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    for (const text of [1, 1.15, 1.3]) {
      await page.addInitScript((text) => {
        localStorage.setItem('interlock.taught', 'true');
        localStorage.setItem('interlock.settings', JSON.stringify({ lessons: false, text }));
      }, text);
      await page.goto('/');
      await page.waitForFunction(() => '__game' in window);
      await expect(page.locator('#menu')).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const where = `the home menu at ${viewport.width} × ${viewport.height}, text ${text}`;
      found.push(...await problems(page, where));
      const tall = await page.evaluate(() => ({ home: document.querySelector('.menu-home')!.scrollHeight, page: document.documentElement.scrollHeight, screen: innerHeight }));
      if (tall.home > tall.screen + 1 || tall.page > tall.screen + 1) found.push(`${where}: taller than the screen (${tall.home} in ${tall.screen})`);
    }
    await context.close();
  }
  expect(found).toEqual([]);
});

for (const size of Object.keys(SIZES) as (keyof typeof SIZES)[]) {
  test(`the menu and every page it opens can be read on ${size}`, async ({ browser }) => {
    test.setTimeout(120_000);
    const found: string[] = [];
    const page = await open(browser, size);
    found.push(...await problems(page, 'the home menu'));
    const read = async (where: string) => { await page.waitForFunction(() => !document.getElementById('card')!.getAnimations({ subtree: true }).length); found.push(...await problems(page, where)); };
    await page.click('#ledger');
    await read('your progress');
    await page.click('#to-board');
    await read('the collections');
    await page.click('#back');
    await page.click('#home');
    for (const [id, where] of [['#hall', 'the gallery'], ['#looks', 'the looks'], ['#patches', 'the patch notes'], ['#prefs', 'the settings']] as const) {
      await page.click(id);
      await read(where);
      await page.click('#home');
    }
    // the settings, on the pause card during a painting
    await page.click('#arcade');
    await page.waitForFunction(() => { const g = (window as any).__game; return g.round && g.view.round === g.round && !g.view.blocked; });
    await page.click('#pause');
    await read('the pause card');
    await page.click('#pause-prefs');
    await read('the settings on the pause card');
    await page.context().close();
    expect(found).toEqual([]);
  });
}

// The play screen's bars (v0.105): on a phone the score, the goal, the level dots, the painting's name and its note, the clock,
// the purse and the swatches each keep a place of their own, mid-campaign with a five-figure score, at every text size.
// A player saw the level dots on GOAL, the name spill under the score and "$ $4" on a 412 phone at the usual text size.
const PLAY = [
  ['a phone, usual text', { viewport: { width: 412, height: 800 }, hasTouch: true, isMobile: true }, 1],
  ['a phone', { viewport: { width: 412, height: 800 }, hasTouch: true, isMobile: true }, 1.3],
  ['a small phone', { viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true }, 1.3],
  ['the narrowest phone', { viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true }, 1.3],
  ['a phone on its side', { viewport: { width: 800, height: 412 }, hasTouch: true, isMobile: true }, 1.3],
  ['a desktop', { viewport: { width: 1280, height: 800 } }, 1.3],
] as const;
test('the bars around the table can be read mid-campaign on every screen', async ({ browser }) => {
  test.setTimeout(180_000);
  const found: string[] = [];
  for (const [where, size, text] of PLAY) {
    const context = await browser.newContext(size);
    const page = await context.newPage();
    await page.addInitScript((text) => {
      localStorage.setItem('interlock.taught', 'true');
      localStorage.setItem('interlock.arcadeSkip', 'true');
      localStorage.setItem('interlock.settings', JSON.stringify({ lessons: false, text }));
    }, text);
    await page.goto('/?seed=12');
    await page.waitForFunction(() => '__game' in window);
    await page.click('#campaign');
    await page.click('#go');
    await page.click('[data-door="0"]');
    await page.waitForFunction(() => { const g = (window as any).__game; return g.round && g.view.round === g.round && !g.view.blocked && !g.round.over; });
    await page.evaluate(() => { const g = (window as any).__game; g.round.score = 12545; g.run.coins = 128; });
    await page.waitForTimeout(600);
    found.push(...await page.evaluate((where) => {
      const out: string[] = [];
      const parts = ['#plaque .num:first-child', '#plaque .num:nth-of-type(3)', '#plaque .meter', '#levels', '#round-name', '#round-note', '#clock-box', '#purse', '#pause', '#formula', '#chain-label', '#links'];
      const shown = (el: Element) => { for (let p: Element | null = el; p; p = p.parentElement) { const s = getComputedStyle(p); if (s.display === 'none' || s.visibility === 'hidden') return false; } const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      const boxes = parts.map((sel) => ({ sel, el: document.querySelector(sel)! })).filter((b) => b.el && shown(b.el)).map((b) => ({ ...b, r: b.el.getBoundingClientRect() }));
      const meet = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
      for (const b of boxes) if (b.r.left < -1 || b.r.top < -1 || b.r.right > innerWidth + 1 || b.r.bottom > innerHeight + 1) out.push(`${where}: ${b.sel} runs off the screen`);
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (meet(boxes[i]!.r, boxes[j]!.r)) out.push(`${where}: ${boxes[i]!.sel} overlaps ${boxes[j]!.sel}`);
      // each card holds its words: nothing spills out of the plate, the plaque, the purse or the palette
      for (const card of ['#plaque', '#plate', '#purse', '#ticket', '#chain']) {
        const c = document.querySelector(card);
        if (!c || !shown(c)) continue;
        const r = c.getBoundingClientRect();
        for (const e of c.querySelectorAll('*')) { if (!shown(e)) continue; const q = e.getBoundingClientRect(); if (q.left < r.left - 1 || q.right > r.right + 1 || q.top < r.top - 1 || q.bottom > r.bottom + 1) out.push(`${where}: ${e.id || e.className || e.tagName} spills out of ${card}`); }
      }
      // the name plate keeps to its line: no half line of words peeps out under it
      for (const sel of ['#round-name', '#round-note']) { const e = document.querySelector<HTMLElement>(sel)!; if (shown(e) && getComputedStyle(e).overflow === 'hidden') { const lh = parseFloat(getComputedStyle(e).lineHeight); if (lh && Math.abs(e.clientHeight / lh - Math.round(e.clientHeight / lh)) > 0.2) out.push(`${where}: ${sel} shows part of a line`); } }
      // the purse says its dollar sign once
      const purse = document.querySelector('#purse')!, bare = [...purse.childNodes].find((n) => n.nodeType === 3 && n.textContent!.trim());
      if (shown(purse) && bare) { const range = document.createRange(); range.selectNodeContents(bare); if (range.getBoundingClientRect().width > 1) out.push(`${where}: the purse shows its dollar sign twice`); }
      return out;
    }, `the table on ${where}`));
    await context.close();
  }
  expect(found).toEqual([]);
});
