// Balance check for the timed game. node tools/arcade-sim.mjs [runs]
// Bots model human pace only roughly: the first human playtests should replace these numbers.
import { Round } from '../src/core/round.ts';
import { Run, ROUNDS } from '../src/core/run.ts';
import { curio } from '../src/core/items.ts';
import { makeRng } from '../src/core/cut.ts';

const N = +(process.argv[2] ?? 300);
// pace: median seconds per drop. see: chance to notice an available join. err: chance a drop is wrong.
const SKILL = { novice: { pace: 3.4, see: 0.35, err: 0.12 }, average: { pace: 2.4, see: 0.5, err: 0.07 }, expert: { pace: 1.5, see: 0.75, err: 0.03 } };
const GUESS = { pace: 0.9, see: 0, err: 0.75 }; // spams drops at random cells

function play(round, s, rng, run, style, board) {
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(6.283 * rng());
  const wait = (t) => { for (; t > 0 && !round.over; t -= 0.1) round.tick(0.1); };
  round.running = true;
  for (let guard = 0; !round.over && guard < 2000; guard++) {
    if (round.complete) round.loadBoard(board());
    if (round.targetHit && style.cash) { round.cashIn(); break; }
    wait(s.pace * Math.exp(gauss() * 0.45));
    if (round.over) break;
    const loose = round.loose();
    if (rng() < 0.04 && run.boosters.length) { if (round.use(run.boosters[0])) run.boosters.shift(); continue; }
    if (!loose.length || round.complete) continue;
    if (rng() < s.err) {
      const c = loose[Math.floor(rng() * loose.length)], x = c.x, y = c.y;
      round.table.move(c, (c.x > 0 ? 1 : -1), 0.9); // wrong cell
      if (!round.drop(c).length) round.table.move(c, x, y);
      else if (!c.locked) round.table.move(c, x, y);
      continue;
    }
    let joined = false;
    if (style.join) for (const c of loose) {
      if (c.members.length >= style.max) continue;
      const o = c.members.flatMap((p) => round.table.neighbours(p)).map((q) => round.table.clusterOf(q)).find((o) => o !== c && !o.locked && o.x < 500);
      if (o && rng() < s.see) { round.table.move(c, o.x, o.y); round.drop(c); joined = true; break; }
    }
    if (joined) continue;
    const c = round.loose().sort((a, b) => b.members.length - a.members.length)[0];
    round.table.move(c, 0, 0);
    round.drop(c);
  }
}

function board(plan, rng) {
  return { rows: plan.rows, cols: plan.cols, seed: Math.floor(rng() * 2 ** 31), families: Array.from({ length: plan.rows * plan.cols }, () => Math.floor(rng() ** 1.4 * 5)) };
}
const med = (a) => a.sort((x, y) => x - y)[a.length >> 1];
const styles = { singles: { join: false, max: 0 }, builder: { join: true, max: 4 } };

console.log('Median score without any curios, by round (target)');
for (const [sn, s] of [...Object.entries(SKILL), ['guesser', GUESS]]) for (const [yn, style] of Object.entries(styles)) {
  if (sn === 'guesser' && yn === 'builder') continue;
  const row = ROUNDS.map((plan) => med(Array.from({ length: N }, (_, i) => {
    const rng = makeRng(i * 7 + 1), r = new Round({ board: board(plan, rng), time: plan.time, target: 1e9, curios: [], boss: null, memo: {} });
    play(r, s, rng, { boosters: [] }, style, () => board(plan, rng));
    return r.score;
  })));
  console.log(sn.padEnd(8), yn.padEnd(8), row.map((v) => String(v).padStart(7)).join(''));
}
console.log('target           ', ROUNDS.map((r) => String(r.target).padStart(7)).join(''));

const FRAC = [1, 0];
for (const shop of ['random', 'none']) {
  console.log(`\nWhole runs, shop: ${shop}. Share of runs that clear each round`);
  for (const [sn, s] of Object.entries(SKILL)) {
    const cleared = Array(ROUNDS.length).fill(0), secs = [];
    for (let i = 0; i < N; i++) {
      const rng = makeRng(i * 13 + 5), run = new Run(i + 1);
      let t = 0;
      for (; run.index < ROUNDS.length; run.index++) {
        const plan = run.plan(), r = new Round({ board: board(plan, rng), time: plan.time, target: plan.target, curios: run.curios, boss: run.boss()?.id ?? null, memo: run.memo });
        const before = r.clock;
        play(r, s, rng, run, styles.builder, () => board(plan, rng));
        t += before - r.clock;
        if (!r.targetHit) break;
        cleared[run.index]++;
        run.coins += run.payout(r).total;
        run.openShop();
        if (shop === 'random') for (const o of run.offers) run.buy(o);
      }
      secs.push(t);
    }
    console.log(sn.padEnd(8), cleared.map((c) => (c / N).toFixed(2)).join('  '), ' median play', Math.round(med(secs)), 's');
  }
}

console.log('\nSingle-curio lift on round 5 (average builder; 1.00 = no effect)');
const plan = ROUNDS[4];
const scoreWith = (ids) => med(Array.from({ length: N }, (_, i) => {
  const rng = makeRng(i * 7 + 1), r = new Round({ board: board(plan, rng), time: plan.time, target: 1e9, curios: ids, boss: null, memo: {} });
  play(r, SKILL.average, rng, { boosters: [] }, styles.builder, () => board(plan, rng));
  return r.score;
}));
const base = scoreWith([]);
const { CURIOS } = await import('../src/core/items.ts');
console.log(CURIOS.map((c) => [c.id, scoreWith([c.id]) / base]).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(', '));
