import { expect, test } from '@playwright/test';

// The paintbox card with points from bosses, paintings hung and gold, and a tool polished.
test('the paintbox: points from all you have done, and a tool packed polished', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    const g: Record<string, string> = {};
    ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l'].forEach((k, i) => { g['p' + k] = i < 5 ? 'gold' : 'patched'; });
    localStorage.setItem('interlock.gallery', JSON.stringify(g));
    localStorage.setItem('interlock.looks', JSON.stringify({ bosses: 3 }));
    localStorage.setItem('interlock.paintbox', JSON.stringify(['glue', 'hot', 'solo']));
    localStorage.setItem('interlock.campaign', JSON.stringify({ difficulty: 'studio', own: null, collection: 'all' }));
    localStorage.setItem('interlock.taught', 'true');
  });
  await page.goto('/?seed=7');
  await page.waitForFunction(() => '__game' in window);
  await page.click('#campaign');
  await page.click('#go');
  await expect(page.locator('.budget')).toContainText('11 of 11'); // 5 + 3 bosses + 2 for 12 hung + 1 for 5 in gold
  await expect(page.locator('.sources')).toContainText('Next point: 1 more boss beaten, or 3 more paintings hung, or 5 more paintings in gold');
  await page.click('[data-pack=glue]');
  await page.click('[data-polish="glue,1"]');
  await expect(page.locator('.budget')).toContainText('1 of 11');
  await expect(page.locator('[data-polish="glue,1"]')).toBeDisabled(); // 8 more is too dear
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/paintbox-polish.png', fullPage: true });
  await page.click('#go');
  expect(await page.evaluate(() => { const { run } = (window as any).__game; return [run.curios, run.polish]; })).toEqual([['glue'], { glue: 2 }]);
  expect(errors).toEqual([]);
});
