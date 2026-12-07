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
    { localStorage.setItem('interlock.taught', 'true'); localStorage.setItem('interlock.arcadeSkip', 'true'); if (!localStorage.getItem('interlock.settings')) localStorage.setItem('interlock.settings', '{"lessons":false}'); };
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

// Edge Eye lights every border piece, but numbers only the first one picked up on each level.
test('Edge Eye numbers the first border piece picked up, and no more at level 1', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { localStorage.setItem('interlock.taught', 'true'); localStorage.setItem('interlock.arcadeSkip', 'true'); if (!localStorage.getItem('interlock.settings')) localStorage.setItem('interlock.settings', '{"lessons":false}'); });
  await page.goto('/?curios=edge-eye');
  await page.waitForFunction(() => '__game' in window);
  await page.evaluate(() => {
    const { camp } = (window as any).__game;
    camp.fresh(21);
    const c = camp.c;
    c.choose(c.choices()[0]);
    camp.go();
  });
  await page.waitForFunction(() => { const g = (window as any).__game; return g.round && g.view.round === g.round && !g.view.blocked; });
  await page.waitForTimeout(800);
  const lift = async (k: number) => {
    const pt = await page.evaluate((k) => {
      const { round: r, view: v } = (window as any).__game, ps = r.loose().map((c: any) => c.members[0]).filter((p: number) => r.layout.isBorder(p));
      return ps[k] === undefined ? null : v.screen(ps[k], false);
    }, k);
    expect(pt).not.toBeNull();
    await page.mouse.move(pt.x, pt.y);
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(150);
  };
  await lift(0);
  expect(await page.evaluate(() => (window as any).__game.round.numbers.size)).toBe(1);
  await lift(1);
  expect(await page.evaluate(() => (window as any).__game.round.numbers.size)).toBe(1);
  await page.screenshot({ path: 'test-results/edge-eye-one.png' });
  expect(errors).toEqual([]);
});

// On a phone with the most points: the dots wrap inside the card, and Sunday packs as many supplies as it holds.
test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true });
  test('the paintbox fits, the points wrap, and supplies are packed up to the room the difficulty gives', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('interlock.looks', JSON.stringify({ bosses: 30 }));
      const g: Record<string, string> = {};
      for (let i = 0; i < 40; i++) g['p' + i] = i < 20 ? 'gold' : 'patched';
      localStorage.setItem('interlock.gallery', JSON.stringify(g));
      localStorage.setItem('interlock.paintbox', JSON.stringify(['glue', 'hot', 'solo']));
      localStorage.setItem('interlock.campaign', JSON.stringify({ difficulty: 'sunday', own: null, collection: 'all' }));
      localStorage.setItem('interlock.taught', 'true'); localStorage.setItem('interlock.arcadeSkip', 'true');
      localStorage.setItem('interlock.settings', '{"lessons":false}');
    });
    await page.goto('/?seed=7');
    await page.waitForFunction(() => '__game' in window);
    await page.click('#campaign');
    await page.click('#go');
    const all = Number((await page.locator('.budget b').textContent())!);
    expect(all).toBeGreaterThan(20);
    await expect(page.locator('.budget')).toContainText(`${all} of ${all}`);
    await expect(page.locator('#card h3', { hasText: 'Supplies' })).toContainText('up to 4');
    for (const id of ['ice', 'magnet', 'turps', 'knife']) await page.click(`[data-pack=${id}]`);
    await page.click('[data-pack=hourglass]'); // full: the first packed makes way
    expect(await page.locator('[data-pack][aria-pressed=true]').evaluateAll((bs) => bs.map((b) => (b as HTMLElement).dataset.pack))).toEqual(['knife', 'hourglass', 'magnet', 'turps']); // in the order shown
    expect(await page.locator('[data-pack][aria-pressed=true] .tile.lv2').count()).toBe(2); // packed, the two every campaign starts with go to level 2
    await page.waitForFunction(() => !document.getElementById('card')!.getAnimations({ subtree: true }).length);
    const wide = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('#card .budget, #card .dots, #card .stock, #card h3')].filter((e) => { const r = e.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth + 1; }).map((e) => e.className || e.tagName));
    expect(wide).toEqual([]);
    await page.screenshot({ path: 'test-results/paintbox-phone.png' });
    await page.click('#go');
    expect(await page.evaluate(() => { const { run } = (window as any).__game; return [run.boosters, run.strength]; })).toEqual([['knife', 'hourglass', 'magnet', 'turps'], { knife: 2, hourglass: 2 }]);
    expect(errors).toEqual([]);
  });
});
