// Scores by simulated player for each planned painting, to choose goals from. node tools/goal-sim.mjs [runs]
import { paint, SKILL, ART, items } from './campaign-check.mjs'; import { Campaign, STANDARD } from '../src/core/campaign.ts'; import { makeRng } from '../src/core/cut.ts';
const N = +(process.argv[2] ?? 60), pc = (a, p) => [...a].sort((x, y) => x - y)[Math.floor(a.length * p)];
for (const [i, p] of STANDARD.entries()) for (const [sn, sk] of Object.entries(SKILL)) {
  if (sn === 'expert') continue;
  const o = Array.from({ length: N }, (_, s) => { const rng = makeRng(s * 97 + i * 13 + 5), camp = new Campaign(s * 31 + 7, ART); camp.index = i; const [c, b] = items(i, rng, 'random'); return paint(camp, { art: 0, shape: 'rect', split: 'fitted', special: false, goal: p.goal, secs: [...p.secs], reward: { kind: 'coins', coins: 3 } }, sk, rng, c, b); });
  const sc = o.map((x) => x.score);
  console.log(i + 1, p.boss ? 'boss' : '    ', sn.padEnd(8), 'p5/10/20/30/40/50/60', [.05, .1, .2, .3, .4, .5, .6].map((q) => pc(sc, q)).join(' '), '| levels done', Math.round(o.reduce((a, x) => a + x.done, 0) / N / 3 * 100) + '%');
}
