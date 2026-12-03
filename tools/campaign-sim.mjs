// Planning simulation: a box of 10 paintings, three levels each. node tools/campaign-sim.mjs [runs]
import { painting, SKILL, makeRng, ids, shuffle, med, pc } from './parts-sim.mjs';
const N = +(process.argv[2] ?? 150);
// rows, cols, seconds per level. The last level of each painting holds 40% of the pieces.
export const BOX = [[5, 7, [45, 45, 60]], [5, 7, [45, 45, 60]], [6, 6, [45, 45, 60]], [5, 8, [50, 50, 65]], [5, 8, [50, 50, 65]], [6, 8, [55, 55, 75]], [6, 8, [55, 55, 75]], [6, 9, [60, 60, 80]], [6, 9, [60, 60, 80]], [7, 10, [75, 75, 100]]];
const O = { cut: [.3, .6], secs: 25, keepChain: true };
const START = ['knife'], BOOST = ['knife', 'hourglass', 'ice', 'magnet', 'wand'];
// items: 'none', or one random passive after each painting up to five, plus one booster a painting.
const campaign = (i, sk, items, mute) => { const rng = makeRng(i * 97 + 5), order = shuffle(ids, rng); return BOX.map(([R, C, t], k) => painting(R, C, t, { ...O, mute: k === 9 || mute ? 4 : undefined }, sk, rng, items ? order.slice(0, Math.min(5, k)) : [], items ? [BOOST[Math.floor(rng() * 5)]] : [])); };
const all = {}; for (const [sn, sk] of Object.entries(SKILL)) for (const it of [true, false]) all[sn + (it ? '+items' : '')] = Array.from({ length: N }, (_, i) => campaign(i, sk, it));
console.log('medians per painting (three levels):'); for (const k in all) console.log(' ', k.padEnd(14), BOX.map((_, p) => med(all[k].map(c => c[p].reduce((a, x) => a + x.score, 0)))).join(' '));
console.log('share of levels finished (no pieces left):'); for (const k in all) console.log(' ', k.padEnd(14), BOX.map((_, p) => Math.round(all[k].reduce((a, c) => a + c[p].filter(x => x.done).length, 0) / N / 3 * 100) + '%').join(' '));
console.log('play minutes, full campaign:'); for (const k in all) console.log(' ', k.padEnd(14), (med(all[k].map(c => c.flat().reduce((a, x) => a + x.used, 0))) / 60).toFixed(1));
const avg = all['average+items'];
for (const q of [.05, .1, .2]) {
  const level = BOX.map((_, p) => [0, 1, 2].map(l => pc(avg.map(c => c[p][l].score), q))), total = BOX.map((_, p) => pc(avg.map(c => c[p].reduce((a, x) => a + x.score, 0)), q));
  console.log(`goals at the ${q * 100}th percentile of average+items. painting goals:`, total.join(' '));
  for (const k in all) { const g = (f) => Math.round(all[k].filter(f).length / N * 100) + '%', fails = (c) => c.filter((p, i) => p.reduce((a, x) => a + x.score, 0) < total[i]).length;
    console.log('  ', k.padEnd(14), '30 level gates', g(c => c.every((p, i) => p.every((x, l) => x.score >= level[i][l]))).padEnd(5), '10 painting gates', g(c => fails(c) === 0).padEnd(5), '10 gates, 2 spare', g(c => fails(c) <= 2)); }
}
