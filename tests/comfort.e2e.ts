// Comfort: the largest text and colour marks, with no words cut off anywhere.
import { expect, test, type Page } from '@playwright/test';

test.describe.configure({ timeout: 150000 });
const LARGEST = '{"lessons":false,"text":1.3,"marks":true}';
const open = async (page: Page, query = '', settings = LARGEST) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${m.text()} ${m.location().url}`); });
  await page.addInitScript((s) => { localStorage.setItem('interlock.taught', 'true'); localStorage.setItem('interlock.settings', s); }, settings);
  await page.goto('/' + query);
  await page.waitForFunction(() => '__game' in window);
  return errors;
};
const started = async (page: Page) => { await page.waitForFunction(() => { const g = (window as any).__game; return g.round && g.view.round === g.round && !g.view.blocked && !g.round.over; }); await page.waitForTimeout(900); };
const slam = async (page: Page) => {
  const pt = await page.evaluate(() => { const { round: r, view: v } = (window as any).__game, c = r.loose()[0]; return c && !r.between && !r.over ? [v.screen(c.members[0], false), v.screen(c.members[0], true)] : null; });
  if (!pt) return false;
  await page.mouse.move(pt[0].x, pt[0].y);
  await page.mouse.down();
  await page.mouse.move((pt[0].x + pt[1].x) / 2, (pt[0].y + pt[1].y) / 2);
  await page.mouse.move(pt[1].x, pt[1].y);
  await page.mouse.up();
  return true;
};
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/${name}.png` });

/** Words cut off: a box that hides what overflows it, with more text than room, and no ellipsis to say so; or words past the screen's edge. */
const cut = (page: Page) => page.evaluate(() => {
  const out: string[] = [];
  const name = (e: Element) => `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).join('.') : ''}`;
  for (const e of document.querySelectorAll<HTMLElement>('body *')) {
    if (!e.offsetParent && getComputedStyle(e).position !== 'fixed') continue;
    const s = getComputedStyle(e), b = e.getBoundingClientRect();
    if (!b.width || !b.height || s.visibility === 'hidden' || Number(s.opacity) === 0) continue;
    const text = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
    const hidesX = /hidden|clip/.test(s.overflowX), hidesY = /hidden|clip/.test(s.overflowY);
    const clamp = (s as any).webkitLineClamp, told = s.textOverflow === 'ellipsis' || (clamp && clamp !== 'none');
    if (!told && (e.textContent ?? '').trim()) {
      if ((hidesY && e.scrollHeight > e.clientHeight + 2) || (hidesX && e.scrollWidth > e.clientWidth + 2)) out.push(`${name(e)} ${e.scrollWidth}x${e.scrollHeight} in ${e.clientWidth}x${e.clientHeight}: ${(e.textContent ?? '').trim().slice(0, 40)}`);
    }
    if (text && (b.right > innerWidth + 1 || b.left < -1 || b.bottom > innerHeight + 1 || b.top < -1)) {
      // inside something that scrolls, it can be reached
      let p = e.parentElement, scrolls = false;
      while (p) { if (/auto|scroll/.test(getComputedStyle(p).overflowY + getComputedStyle(p).overflowX)) { scrolls = true; break; } p = p.parentElement; }
      if (!scrolls) out.push(`${name(e)} off screen: ${(e.textContent ?? '').trim().slice(0, 40)}`);
    }
  }
  return out;
});

for (const [w, h, label, mobile] of [[390, 844, 'phone', true], [360, 640, 'small', true], [1280, 720, 'desktop', false]] as const) test.describe(`the largest text on a ${label}`, () => {
  test.use({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile });
  test(`nothing is cut off on a ${label}`, async ({ page }) => {
    const found: string[] = [];
    const look = async (where: string) => { await page.waitForTimeout(500); for (const c of await cut(page)) found.push(`${where}: ${c}`); await shot(page, `t-${label}-${where}`); };
    const errors = await open(page);
    expect(await page.evaluate(() => getComputedStyle(document.body).fontSize)).toBe('19.5px');
    await look('menu');
    for (const [id, where] of [['#prefs', 'settings'], ['#hall', 'gallery'], ['#looks', 'looks'], ['#patches', 'patches'], ['#duo', 'duo'], ['#daily', 'daily'], ['#custom', 'custom'], ['#learn', 'tutorials'], ['[data-guide]', 'guide']] as const) {
      await page.goto('/');
      await page.waitForFunction(() => '__game' in window);
      await page.click(id, { timeout: 5000 });
      await look(where);
    }
    await page.goto('/?seed=12&painting=4');
    await page.waitForFunction(() => '__game' in window);
    await page.click('#campaign');
    await look('route');
    await page.click('#go', { timeout: 5000 });
    await page.waitForSelector('[data-door="1"]', { timeout: 5000 });
    await look('doors');
    await page.click('[data-door="1"]');
    await started(page);
    await look('boss');
    await page.click('#pause');
    await look('pause');
    await page.click('#go');
    await page.waitForTimeout(300);
    if (await page.locator('#settings').isVisible()) { await page.click('#settings'); await look('panel'); await page.click('#settings'); }
    await page.evaluate(() => { (window as any).__game.round.spec.target = 1; });
    for (let i = 0; i < 200 && !(await page.locator('#card h2 ~ .row #go').isVisible()); i++) if (!(await slam(page))) await page.waitForTimeout(400);
    await page.waitForSelector('#card h2 ~ .row #go', { state: 'visible' });
    await page.waitForTimeout(600);
    await look('result');
    await page.click('#go');
    await page.waitForTimeout(800);
    await look('shop');
    console.log(found.join('\n'));
    expect(found).toEqual([]);
    expect(errors).toEqual([]);
  });
});

test('colour marks: the Eyes’ places carry their signs, fakes are striped, and the second player’s side is dashed', async ({ page }) => {
  let errors = await open(page, '?seed=7&auto&curios=face-eye,tree-eye,edge-eye');
  await started(page);
  expect(await page.evaluate(() => (window as any).__game.view.lit.length)).toBeGreaterThan(1);
  await slam(page);
  await page.waitForTimeout(1500);
  await shot(page, 't-marks-eyes');
  errors = errors.concat(await open(page, '?seed=20&painting=7&target=3000&auto=campaign'));
  await page.waitForSelector('[data-door="0"]');
  await page.click('[data-door="0"]');
  await started(page);
  const stripes = () => page.evaluate(() => { const { round: r, view: v } = (window as any).__game; return [[...r.forged].filter((p: number) => r.isLoose(p) && !r.spotted.has(p)).length, v.pieces.filter((x: any) => x.rim?.label.includes('striped')).length]; });
  const [forged, striped] = await stripes();
  expect(forged).toBeGreaterThan(0);
  expect(striped).toBe(forged);
  await shot(page, 't-marks-fakes');
  // Turned off beside the column, the stripes go at once.
  await page.click('#settings');
  await page.click('#settings-panel [data-set="marks"]');
  await page.click('#settings');
  expect((await stripes())[1]).toBe(0);
  errors = errors.concat(await open(page, '?auto=duo&seed=7&target=2500&acts=halves,relay,sweep'));
  await page.waitForSelector('#lesson-ok');
  await page.click('#lesson-ok');
  await page.waitForSelector('[data-door="0"]');
  await page.click('[data-door="0"]');
  await started(page);
  await shot(page, 't-marks-duo');
  expect(errors).toEqual([]);
});
