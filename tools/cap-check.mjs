// The highest goal a player can set. An expert playing whole campaigns on the hardest rules otherwise, shopping as usual,
// should meet each painting it reaches in 90% of runs. With no tools at all, late goals are out of reach at any setting,
// since they count on a paintbox. npx tsx tools/cap-check.mjs [runs] [goal,goal,...]
// Bots do not see pictures, so fog, dark and other rules of sight are not judged here, only scores and clocks.
import { STANDARD } from '../src/core/campaign.ts';
import { PRESETS } from '../src/core/difficulty.ts';
import { SKILL, whole } from './campaign-check.mjs';

const N = +(process.argv[2] ?? 40), GOALS = (process.argv[3] ?? '110,130,150,170,200').split(',').map(Number), WANT = 0.9;
for (const goal of GOALS) {
  const all = Array.from({ length: N }, (_, s) => whole(s * 31 + 7, SKILL.expert, { ...PRESETS.master, goal }));
  const each = STANDARD.map((_, i) => { const t = all.flatMap((a) => a.log.filter((l) => l.index === i)); return t.length ? t.filter((l) => l.met).length / t.length : 1; });
  const low = each.map((m, i) => [i, m]).filter(([, m]) => m < WANT);
  console.log(`goal ${goal}%: won ${Math.round((all.filter((a) => a.won).length / N) * 100)}% | met: ${each.map((m) => `${Math.round(m * 100)}%`).join(' ')}${low.length ? ` | below ${WANT * 100}% at ${low.map(([i]) => i + 1).join(', ')}` : ''}`);
}
