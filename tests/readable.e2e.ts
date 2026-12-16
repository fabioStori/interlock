import { expect, test, type Browser, type Page } from '@playwright/test';
// Always readable (DESIGN-RULES, 16 Dec 2026): in every room of the museum and on the home menu, no words (a thing's tag,
// a room's name, the title card, the chips, the stairs, a sign) overlap other words or a thing, or run off the screen,
// and the stairs and the title card never cover the room. Seen as a real player sees it: a touch phone shows the tags
// with no hover, at the largest text size.

const SIZES = {
  'a phone': { viewport: { width: 412, height: 800 }, hasTouch: true, isMobile: true },
  'a small phone': { viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true },
  'a phone on its side': { viewport: { width: 800, height: 412 }, hasTouch: true, isMobile: true },
  'a desktop': { viewport: { width: 1280, height: 800 } },
} as const;

/** Every room there is: the great hall, the lecture corner and a collection's room built, the attic still to build; then the attic. */
const SAVES = [
  { built: ['salon', 'lecture'], salon: ['irises', 'sunflowers', null, 'great-wave'] },
  { built: ['salon', 'lecture', 'attic'] },
];

async function open(browser: Browser, size: keyof typeof SIZES, museum: object): Promise<Page> {
  const context = await browser.newContext(SIZES[size]);
  const page = await context.newPage();
  await page.addInitScript((museum) => {
    localStorage.setItem('interlock.museum2', JSON.stringify(museum));
    localStorage.setItem('interlock.won', JSON.stringify(['blue']));
    localStorage.setItem('interlock.taught', 'true');
    localStorage.setItem('interlock.gallery', JSON.stringify({ irises: 'gold', sunflowers: 'patched', 'great-wave': 'gold', 'wheat-field': 'gold' }));
    // the longest words: steps ready at the bench, a sealed letter, the doors ready to open, the largest text
    localStorage.setItem('interlock.restore', JSON.stringify({ pieces: 0, ready: 2, paintings: {} }));
    localStorage.setItem('interlock.settings', JSON.stringify({ lessons: false, text: 1.3 }));
  }, museum);
  await page.goto('/');
  await page.waitForFunction(() => '__game' in window);
  await expect(page.locator('#museum-world.at-home')).toBeVisible();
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
    const home = !!document.querySelector('#museum-world.at-home');
    const words = home
      ? '.museum-home button, .home-title, .home-sub, .home-box'
      : '.room.here .thing-tag, .room-name, .museum-head, .museum-chips > *, .museum-stairs button, .museum-clock, .room.here .open-sign, .room.here .t-build .sign';
    const boxes = [...document.querySelectorAll(words)].filter(shown).map((el) => ({ el, r: el.getBoundingClientRect() })).filter((b) => inView(b.r));
    for (const { el, r } of boxes) {
      if (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1) out.push(`${where}: ${name(el)} runs off the screen`);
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
    if (!home) {
      // a tag never lies over another thing, and the title card, the chips and the stairs never cover the room's things
      const things = [...document.querySelectorAll('.room.here .thing')].filter(shown).map((el) => ({ el, r: el.getBoundingClientRect() })).filter((b) => inView(b.r));
      const bars = [...document.querySelectorAll('.museum-head, .museum-chips > *, .museum-stairs button')].filter(shown).map((el) => ({ el, r: el.getBoundingClientRect() }));
      for (const t of things) {
        for (const bar of bars) if (meet(t.r, bar.r, 2)) out.push(`${where}: ${name(bar.el)} covers the thing ${t.el.getAttribute('data-thing') ?? ''}`);
        for (const tag of boxes) if (tag.el.matches('.thing-tag') && !t.el.contains(tag.el) && meet(t.r, tag.r, 2)) out.push(`${where}: the tag ${name(tag.el)} lies over the thing ${t.el.getAttribute('data-thing') ?? ''}`);
      }
    }
    return out;
  }, where);
}

/** The problems once the room has settled: a slow machine lays the tags out a moment after the camera stops. */
async function settled(page: Page, where: string): Promise<string[]> {
  let found = await problems(page, where);
  for (let i = 0; i < 8 && found.length; i++) { await page.waitForTimeout(250); found = await problems(page, where); }
  return found;
}

const settle = async (page: Page) => {
  await expect(page.locator('.bld')).not.toHaveClass(/glide/);
  await page.waitForTimeout(300); // the tags are laid out once the camera stops
};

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
      await expect(page.locator('#museum-world.at-home')).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const where = `the home menu at ${viewport.width} × ${viewport.height}, text ${text}`;
      found.push(...await problems(page, where));
      const tall = await page.evaluate(() => ({ home: document.querySelector('.museum-home')!.scrollHeight, page: document.documentElement.scrollHeight, screen: innerHeight }));
      if (tall.home > tall.screen + 1 || tall.page > tall.screen + 1) found.push(`${where}: taller than the screen (${tall.home} in ${tall.screen})`);
    }
    await context.close();
  }
  expect(found).toEqual([]);
});

for (const size of Object.keys(SIZES) as (keyof typeof SIZES)[]) {
  test(`every room and the menu can be read on ${size}`, async ({ browser }) => {
    test.setTimeout(120_000);
    const found: string[] = [];
    for (const [k, museum] of SAVES.entries()) {
      const page = await open(browser, size, museum);
      if (k === 0) found.push(...await problems(page, 'the home menu'));
      await page.click('#museum-visit');
      await settle(page);
      // down to the cellar, then up a storey at a time to the top, by the stairs as a player would
      const floor = async () => Number(await page.locator('.storey.here').getAttribute('data-floor'));
      while (await floor() > 0) {
        const down = await page.locator(`.storey[data-floor="${await floor() - 1}"]`).getAttribute('data-room');
        await page.click(`.museum-stairs [data-stairs="${down}"]`);
        await expect(page.locator('.storey.here')).toHaveAttribute('data-room', down!);
        await settle(page);
      }
      for (;;) {
        const room = await page.locator('.storey.here').getAttribute('data-room');
        if (k === 0 || room === 'attic') found.push(...await settled(page, `${room}`));
        const above = page.locator(`.storey[data-floor="${await floor() + 1}"]`);
        if (!(await above.count())) break;
        const up = await above.getAttribute('data-room');
        await page.click(`.museum-stairs [data-stairs="${up}"]`);
        await expect(page.locator('.storey.here')).toHaveAttribute('data-room', up!);
        await settle(page);
      }
      await page.context().close();
    }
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
