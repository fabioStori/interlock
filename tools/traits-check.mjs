// Each collection's way against the whole gallery's, on the Studio Painter's rules: npx tsx tools/traits-check.mjs [runs] [ids]
// A way should leave a campaign's win rate within a few points of the usual one (PLAN §2 item 0).
import { whole, SKILL } from './campaign-check.mjs';
import { TRAITS } from '../src/core/traits.ts';
import { PRESETS } from '../src/core/difficulty.ts';
const N = +(process.argv[2] ?? 60), only = process.argv[3]?.split(',');
const rate = (id) => ['novice', 'average'].map((k) => { process.env.COLLECTION = id; const a = Array.from({ length: N }, (_, i) => whole(i * 31 + 7, SKILL[k], PRESETS.studio)); return Math.round(a.filter((x) => x.won).length / N * 100); });
const base = rate('all');
console.log('all'.padEnd(10), base.map((r) => `${r}%`.padStart(5)).join(' '));
for (const id of only ?? Object.keys(TRAITS)) {
  const r = rate(id);
  console.log(id.padEnd(10), r.map((x, i) => `${x}%`.padStart(5) + ` (${x - base[i] >= 0 ? '+' : ''}${x - base[i]})`).join(' '));
}
