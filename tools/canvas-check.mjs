// The new kinds of canvas (v0.111) against the plain door beside them, like for like: the same seeds, and the paintings
// where the kind was offered, on the Studio Painter's rules. npx tsx tools/canvas-check.mjs [runs] [kinds]
// Each row: how often the kind is hung, against the plain door taken instead. A kind should sit within a few points.
import { whole, SKILL } from './campaign-check.mjs';
import { CANVAS_KINDS } from '../src/core/campaign.ts';
import { PRESETS } from '../src/core/difficulty.ts';
const N = +(process.argv[2] ?? 60), only = process.argv[3]?.split(',');
const rate = (kind, plain, k) => {
  process.env.CANVAS = kind;
  if (plain) process.env.PLAIN = '1'; else delete process.env.PLAIN;
  const logs = Array.from({ length: N }, (_, i) => whole(i * 31 + 7, SKILL[k], PRESETS.studio).log).flat().filter((l) => (plain ? l.offered : l.kind === kind));
  return { met: Math.round((logs.filter((l) => l.met).length / Math.max(1, logs.length)) * 100), n: logs.length, ratio: logs.length ? logs.reduce((s, l) => s + l.ratio, 0) / logs.length : 0 };
};
console.log('kind      skill     plain door           this kind');
for (const kind of only ?? CANVAS_KINDS) for (const k of ['novice', 'average']) {
  const p = rate(kind, true, k), x = rate(kind, false, k);
  console.log(kind.padEnd(9), k.padEnd(9), `${p.met}% of ${p.n}, ×${p.ratio.toFixed(2)}`.padEnd(20), `${x.met}% of ${x.n}, ×${x.ratio.toFixed(2)} (${x.met - p.met >= 0 ? '+' : ''}${x.met - p.met})`);
}
delete process.env.CANVAS; delete process.env.PLAIN;
