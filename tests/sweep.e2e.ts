// No words cut off, anywhere a player can get to: every boss's plate over the table, the guide's pages, Arcade and the
// daily challenge, the cards for two players, and the controller's signs. At the largest text, the hardest case.
import { expect, test, type Page } from '@playwright/test';
import { ALL_BOSSES } from '../src/core/custom';
import { cut } from './words';

test.describe.configure({ timeout: 420000 });
const LARGEST = '{"lessons":false,"text":1.3,"marks":true}';
const open = async (page: Page, query = '') => {
  await page.goto('/' + query);
  await page.waitForFunction(() => '__game' in window);
};
const started = (page: Page) => page.waitForFunction(() => { const g = (window as any).__game; return g.round && g.view.round === g.round && !g.view.blocked && !g.round.over; }, null, { timeout: 15000 });

for (const [w, h, label, mobile] of [[390, 844, 'phone', true], [360, 640, 'small', true], [844, 390, 'sideways', true], [1280, 720, 'desktop', false]] as const) test.describe(`no words cut off on a ${label}`, () => {
  test.use({ viewport: { width: w, height: h }, hasTouch: mobile, isMobile: mobile });
  test(`every boss, the guide, Arcade, the daily and two players, on a ${label}`, async ({ page }) => {
    test.slow(test.info().project.name === 'safari'); // WebKit is slower through every boss
    const errors: string[] = [], found: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript((s) => { localStorage.setItem('interlock.taught', 'true'); localStorage.setItem('interlock.arcadeSkip', 'true'); localStorage.setItem('interlock.settings', s); }, LARGEST);
    const look = async (where: string) => {
      await page.waitForTimeout(450);
      let list = await cut(page);
      // a slow engine may still be settling something: what's cut is what stays cut a moment later
      if (list.length) { await page.waitForTimeout(800); const again = await cut(page); list = list.filter((c) => again.includes(c)); }
      for (const c of list) found.push(`${where}: ${c}`);
      if (list.length) await page.screenshot({ path: `test-results/sweep-${label}-${where.replace(/\W+/g, '-')}.png` });
    };
    for (const b of ALL_BOSSES) {
      await open(page, `?auto=custom&board=4x5&levels=1&secs=90&goal=99999&seed=3&boss=${b.id}`);
      await started(page).catch(() => found.push(`${b.id}: did not start`));
      await look(`boss ${b.id}`);
    }
    // the controller's signs, over a painting with supplies
    await page.evaluate(() => document.body.classList.add('pad'));
    await look('pad signs');
    await page.click('#pause');
    await look('pause, pad signs');
    // the guide, page by page
    await open(page);
    await page.click('[data-guide]');
    for (const tab of await page.locator('#guide [data-page]').all()) {
      await tab.click();
      await look(`guide ${await tab.textContent()}`);
    }
    await open(page, '?auto=1&seed=4');
    await started(page);
    await look('arcade');
    await open(page, '?auto=daily');
    await started(page).catch(() => {});
    await look('daily');
    // two players at one computer: the doors, the lesson, the table, the pause
    await open(page, '?auto=duo&seed=7&acts=halves,relay,sweep');
    await page.waitForSelector('[data-door="0"]');
    await look('duo doors');
    await page.click('[data-door="0"]');
    await page.waitForSelector('#lesson-ok');
    await look('duo lesson');
    await page.click('#lesson-ok');
    await started(page);
    await page.waitForTimeout(500);
    await look('duo table');
    await page.click('#pause');
    await look('duo pause');
    // two devices: a friend joins the saved campaign from its doors, and the host shows a code
    await open(page, '?duo=tab&seed=11&target=90000&auto=campaign');
    await page.click('#friend-joins');
    await look('duo setup');
    await page.click('#host-net');
    await page.waitForSelector('#card .code');
    await look('duo code');
    console.log(found.join('\n'));
    expect(found).toEqual([]);
    expect(errors).toEqual([]);
  });
});
