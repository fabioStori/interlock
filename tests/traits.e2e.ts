import { expect, test, type Page } from '@playwright/test';

// Each collection plays its own way (v0.108): named on its chip, told in full on the setup, as the campaign begins and on the pause card.
test.describe.configure({ timeout: 120000 });

const open = async (page: Page, settings = '{"lessons":false}') => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${m.text()} ${m.location().url}`); });
  await page.addInitScript((s) => { localStorage.setItem('interlock.taught', 'true'); if (!localStorage.getItem('interlock.settings')) localStorage.setItem('interlock.settings', s); }, settings);
  await page.goto('/');
  await page.waitForFunction(() => '__game' in window);
  await page.waitForSelector('#campaign');
  return errors;
};

test('a collection’s way is shown as it is chosen, as the campaign begins, and on the pause card', async ({ page }) => {
  const errors = await open(page);
  await page.click('#campaign');
  await expect(page.locator('#card [data-theme="water"] .way')).toHaveText('Still water');
  await page.click('#card [data-theme="water"]');
  await expect(page.locator('#card [data-theme="water"] .way')).toContainText('Still water: The flow takes');
  await expect(page.locator('#card [data-theme="monet"] .way')).toHaveText('Open air');
  await page.screenshot({ path: 'test-results/t-setup.png' });
  await page.click('#go');
  await page.click('[data-door="0"]');
  await expect(page.locator('#banner')).toContainText('Still water:');
  await page.waitForFunction(() => { const g = (window as any).__game; return g.round && g.view.round === g.round && !g.view.blocked; });
  await page.click('#pause');
  await page.locator('#card details.lessons summary').click();
  await expect(page.locator('#card .way-line')).toContainText('The way of Waters · Still water');
  // the way spans its sheet, as the lessons under it do
  await expect(page.locator('#card .sheet-box .way-line')).toBeVisible();
  const [line, box] = await page.evaluate(() => ['#card .way-line', '#card .sheet-box'].map((s) => document.querySelector(s)!.getBoundingClientRect().width));
  expect(line!).toBeGreaterThan(box! * 0.85);
  expect(errors).toEqual([]);
});

test('two players see the way too: in the banner and on the pause card', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { localStorage.setItem('interlock.taught', 'true'); localStorage.setItem('interlock.settings', '{"lessons":false}'); });
  await page.goto('/?auto=duo&seed=7&target=2500&acts=halves,relay,sweep&collection=japan');
  await page.waitForSelector('.duo-plan');
  await page.click('[data-door="0"]');
  await page.click('#lesson-ok'); // Halves, met for the first time
  await expect(page.locator('#banner')).toContainText('Woodblocks:');
  await page.waitForFunction(() => { const g = (window as any).__game; return g.round && g.view.round === g.round && !g.view.blocked; });
  await page.click('#pause');
  await page.locator('#card details.lessons summary', { hasText: 'This painting’s way and rules' }).click();
  await expect(page.locator('#card .way-line')).toContainText('The way of Japanese prints · Woodblocks');
  expect(errors).toEqual([]);
});

test.describe('on a phone held sideways', () => {
  test.use({ viewport: { width: 800, height: 412 }, hasTouch: true, isMobile: true });
  test('the pause card for two fits, with its one fold for the way and the rules', async ({ page }) => {
    await page.addInitScript(() => { localStorage.setItem('interlock.taught', 'true'); localStorage.setItem('interlock.settings', '{"lessons":false}'); });
    await page.goto('/?auto=duo&seed=7&target=2500&acts=halves,relay,sweep&collection=japan');
    await page.waitForSelector('.duo-plan');
    await page.click('[data-door="0"]');
    await page.click('#lesson-ok');
    await page.waitForFunction(() => { const g = (window as any).__game; return g.round && g.view.round === g.round && !g.view.blocked; });
    await page.click('#pause');
    await expect(page.locator('#card details.lessons')).toHaveCount(1);
    await expect(page.locator('#card h2')).toHaveText('Paused');
    await page.waitForTimeout(600); // the card's way in
    const fit = await page.evaluate(() => {
      const card = document.getElementById('card')!, h = innerHeight, r = (s: string) => card.querySelector(s)!.getBoundingClientRect();
      return { title: r('h2').top, go: r('#go').bottom, h, over: card.scrollHeight - card.clientHeight };
    });
    expect(fit.title).toBeGreaterThanOrEqual(0);
    expect(fit.go).toBeLessThanOrEqual(fit.h);
    expect(fit.over).toBeLessThanOrEqual(1);
    // opened, the way, the pictures and Close all fit the sheet, none over another
    await page.locator('#card details.lessons summary').click();
    await expect(page.locator('#card .sheet-box .way-line')).toBeVisible();
    const sheet = await page.evaluate(() => {
      const box = document.querySelector('#card .sheet-box')!, close = box.querySelector('.pager [data-go="0"]')!.getBoundingClientRect();
      const steps = [...box.querySelectorAll('.lesson:not([hidden]) li')].map((li) => li.getBoundingClientRect().bottom);
      return { steps: Math.max(...steps), close: close.top, bottom: close.bottom, h: innerHeight };
    });
    expect(sheet.steps).toBeLessThanOrEqual(sheet.close);
    expect(sheet.bottom).toBeLessThanOrEqual(sheet.h);
  });
});

test('the guide lists every collection’s way', async ({ page }) => {
  const errors = await open(page);
  await page.click('#menu [data-guide]');
  const text = await page.evaluate(() => document.getElementById('guide')?.textContent ?? '');
  expect(text).toContain('Each collection’s way');
  for (const way of ['Thick paint', 'Still water', 'Woodblocks', 'Vermilion']) expect(text).toContain(way);
  expect(errors).toEqual([]);
});
