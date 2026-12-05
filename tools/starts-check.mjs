// Tries changes to the starts: npx tsx tools/starts-check.mjs '[["label","mosaicist",{"mods":{"joinPaint":5}}]]'
import { whole, SKILL } from './campaign-check.mjs';
import { STARTS } from '../src/core/starts.ts';
import { PRESETS } from '../src/core/difficulty.ts';
const N = 60, V = JSON.parse(process.argv[2]);
for (const [label, id, patch] of V) {
  const s = STARTS.find((x) => x.id === id); const keep = { ...s }; Object.assign(s, patch);
  process.env.START = id;
  const out = ['novice', 'average'].map((k) => { const a = Array.from({ length: N }, (_, i) => whole(i * 31 + 7, SKILL[k], PRESETS.studio)); return k + ' ' + Math.round(a.filter((x) => x.won).length / N * 100) + '%'; });
  console.log(label.padEnd(28), out.join('  '));
  for (const k of Object.keys(s)) delete s[k]; Object.assign(s, keep);
}
