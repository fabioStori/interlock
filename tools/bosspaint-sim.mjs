// Planning simulation: share of runs beating a boss painting's total goal. node tools/bosspaint-sim.mjs [runs]
import { painting, SKILL, LOAD, makeRng } from './parts-sim.mjs';
const N = +(process.argv[2] ?? 150);
LOAD.rand3 ??= null;
for (const [name, R, C, t, lds, goals] of [['painting 4', 5, 8, [50, 50, 65], ['none', 'rand3'], [14000, 18000, 22000]], ['painting 7', 6, 8, [55, 55, 75], ['none', 'rand5', 'built5'], [24000, 30000, 36000]], ['painting 10', 7, 10, [75, 75, 100], ['none', 'rand5', 'built5'], [28000, 34000, 40000, 48000]]])
  for (const mute of [undefined, 4, 0]) for (const all of mute === undefined ? [0] : [0, 1]) {
    console.log(name, R + 'x' + C, mute === undefined ? 'full Chain' : `Chain cap ${mute} links on ${all ? 'every level' : 'level 3'}`);
    for (const sn of ['average', 'expert']) { const res = lds.map(l => [l, Array.from({ length: N }, (_, i) => { const rng = makeRng(i * 31 + 9), [c, b] = LOAD[l](rng); return painting(R, C, t, { cut: [.3, .6], secs: 25, keepChain: true, mute, muteAll: all }, SKILL[sn], rng, c, b).reduce((a, x) => a + x.score, 0); })]);
      console.log('   ', sn.padEnd(8), goals.map(g => g + ': ' + res.map(([l, v]) => l + ' ' + Math.round(v.filter(x => x >= g).length / N * 100) + '%').join(' ')).join(' | ')); }
  }
