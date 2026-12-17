// Each collection's seal (v0.112) against no seal, on the whole gallery and the Studio Painter's rules:
// npx tsx tools/seals-check.mjs [runs] [ids]. A seal should leave the win rate within a few points: a choice, not more power.
import { whole, SKILL } from './campaign-check.mjs';
import { SEALS } from '../src/core/traits.ts';
import { PRESETS } from '../src/core/difficulty.ts';
const N = +(process.argv[2] ?? 60), only = process.argv[3]?.split(',');
const rate = (id) => ['novice', 'average'].map((k) => {
  if (id) process.env.SEAL = id; else delete process.env.SEAL;
  const a = Array.from({ length: N }, (_, i) => whole(i * 31 + 7, SKILL[k], PRESETS.studio));
  return Math.round((a.filter((x) => x.won).length / N) * 100);
});
const base = rate(null);
console.log('no seal'.padEnd(10), base.map((r) => `${r}%`.padStart(5)).join(' '));
for (const id of only ?? Object.keys(SEALS)) {
  const r = rate(id);
  console.log(id.padEnd(10), r.map((x, i) => `${x}%`.padStart(5) + ` (${x - base[i] >= 0 ? '+' : ''}${x - base[i]})`).join(' '));
}
delete process.env.SEAL;