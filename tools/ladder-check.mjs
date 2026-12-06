// How often a skilled and an expert player win a whole campaign at each step of the ladder. Each step should be a little
// harder than the one below, and the top step still winnable by an expert. npx tsx tools/ladder-check.mjs [runs]
// Bots do not see pictures, so fog, dark and other rules of sight are not judged here, only scores, clocks and coins.
import { stepRules, TOP_STEP } from '../src/core/difficulty.ts';
import { SKILL, whole } from './campaign-check.mjs';

const N = +(process.argv[2] ?? 40);
for (let n = 0; n <= TOP_STEP; n++) {
  const rate = (skill) => Math.round((Array.from({ length: N }, (_, s) => whole(s * 31 + 7, skill, stepRules(n))).filter((a) => a.won).length / N) * 100);
  console.log(`step ${n}: ${Object.entries(SKILL).map(([k, v]) => `${k} ${rate(v)}%`).join(' | ')}`);
}
