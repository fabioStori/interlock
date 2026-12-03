// Plays the shipped campaign rules with simulated players, to set goals. node tools/campaign-check.mjs [runs]
// Bots do not see pictures, so sections, Eyes and marks are not judged here, only scores and clocks.
import { Round } from '../src/core/round.ts'; import { Campaign, SPECIAL_GOAL, STANDARD } from '../src/core/campaign.ts';
import { CURIOS, BOOSTERS } from '../src/core/items.ts'; import { makeRng } from '../src/core/cut.ts'; import { CURIO_SLOTS } from '../src/core/run.ts';
const N = +(process.argv[2] ?? 100);
export const SKILL = { novice: { pace: 3.4, see: .35, err: .12 }, average: { pace: 2.4, see: .5, err: .07 }, expert: { pace: 1.5, see: .75, err: .03 } };
export const ART = Array.from({ length: 16 }, (_, i) => ({ id: 'a' + i, title: '', artist: '', date: '', file: '', subject: '', w: 1536, h: 1024, marks: {} }));
const shuffle = (a, r) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export function bot(round, s, rng, boosters) {
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(6.283 * rng()), stop = () => round.over || round.between;
  const wait = (t) => { for (; t > 0 && !stop(); t -= .1) round.tick(.1); };
  round.running = true;
  for (let g = 0; !stop() && g < 3000; g++) {
    wait(s.pace * Math.exp(gauss() * .45)); if (stop()) break; const loose = round.loose();
    if (rng() < .08 && boosters.length) { if (round.use(boosters[0])) boosters.shift(); continue; }
    if (!loose.length) continue;
    if (rng() < s.err) { const c = loose[Math.floor(rng() * loose.length)], p = c.members[0], x = c.x, y = c.y, cols = round.board.cols, q = [...round.active].find((q) => q !== p && Math.abs(q - p) > 1 && Math.abs(q - p) !== cols) ?? 0;
      round.table.move(c, q % cols - p % cols, Math.floor(q / cols) - Math.floor(p / cols)); round.drop(c); if (!c.locked && round.table.clusters.has(c.id)) round.table.move(c, x, y); continue; }
    let j = false;
    for (const c of loose) { if (c.members.length >= 4) continue; const o = c.members.flatMap((p) => round.table.neighbours(p)).map((q) => round.table.clusterOf(q)).find((o) => o !== c && !o.locked && !round.hidden(o.members[0])); if (o && rng() < s.see) { round.table.move(c, o.x, o.y); round.drop(c); j = true; break; } }
    if (j || stop()) continue;
    const c = round.loose().sort((a, b) => b.members.length - a.members.length)[0]; if (c) { round.table.move(c, 0, 0); round.drop(c); }
  }
}
export function paint(camp, canvas, sk, rng, curios, boosters) {
  const layout = camp.layout(canvas), n = layout.rows * layout.cols, rand = () => Math.floor(rng() * 2 ** 24);
  const board = { rows: layout.rows, cols: layout.cols, seed: rand(), families: Array.from({ length: n }, () => Math.floor(rng() ** 1.4 * 5)), layout };
  const r = new Round({ board, time: 1, target: 1e9, curios, boss: camp.boss()?.id ?? null, memo: {}, levels: camp.levels(canvas, Array.from({ length: n }, rand)), chainCap: camp.chainCap });
  boosters = [...boosters]; let done = 0, used = 0;
  for (;;) { const t0 = r.clock; bot(r, sk, rng, boosters); if ([...r.active].every((p) => r.table.clusterOf(p).locked)) done++; used += t0 - r.clock; if (r.over) break; r.patch(); r.nextLevel(); }
  return { score: r.score, done, used, round: r };
}
const pc = (a, p) => [...a].sort((x, y) => x - y)[Math.floor(a.length * p)], share = (a, f) => (Math.round(a.filter(f).length / a.length * 100) + '%').padStart(4);
export const items = (k, rng, kind) => { const n = Math.min(5, k), ids = shuffle(CURIOS.map((c) => c.id), rng); return [kind === 'none' ? [] : kind === 'good' ? ['glue', 'vermilion', 'candle', 'block', 'hot'].slice(0, n) : ids.slice(0, n), kind === 'none' ? [] : [shuffle(BOOSTERS.map((b) => b.id), rng)[0]]]; };
if (process.argv[1]?.endsWith('campaign-check.mjs')) {
  const SHAPES = ['rect', 'outside', 'frame', 'cross', 'steps'];
  for (const [i, p] of STANDARD.entries()) for (const how of p.boss || i === 0 ? ['rect'] : i % 2 === 0 || i === 1 ? SHAPES : ['rect']) {
    const row = {};
    for (const [sn, sk] of Object.entries(SKILL)) for (const it of ['none', 'random', 'good']) row[sn + '/' + it] = Array.from({ length: N }, (_, s) => {
      const rng = makeRng(s * 97 + i * 13 + 5), camp = new Campaign(s * 31 + 7, ART); camp.index = i;
      const base = { art: 0, shape: how === 'outside' ? 'rect' : how, split: how === 'outside' ? 'outside' : 'fitted', special: how !== 'rect', goal: p.goal, secs: [...p.secs], reward: { kind: 'coins', coins: 3 } };
      if (base.special) { const n = camp.layout(base).cells.length, ratio = n / (p.rows * p.cols); base.goal = Math.round(p.goal * ratio * SPECIAL_GOAL / 500) * 500; base.secs = how === 'outside' ? [p.secs[0] + 10, p.secs[1] + 10, p.secs[2]] : p.secs.map((x) => Math.max(30, Math.round(x * ratio / 5) * 5)); }
      const [c, b] = items(i, rng, it), o = paint(camp, base, sk, rng, c, b); o.goal = base.goal; return o; });
    const a = row['average/random'], goal = a[0].goal, won = (k) => share(row[k], (o) => o.score >= goal);
    console.log(`${String(i + 1).padStart(2)}${p.boss ? ' boss' : '     '} ${how.padEnd(8)} goal ${String(goal).padStart(6)} | average random p10/p50 ${pc(a.map((o) => o.score), .1)}/${pc(a.map((o) => o.score), .5)} | met: novice ${won('novice/random')} average none ${won('average/none')} random ${won('average/random')} good ${won('average/good')} expert ${won('expert/random')} | levels finished ${share(a, (o) => o.done === 3)} of average, novice ${Math.round(row['novice/random'].reduce((x, o) => x + o.done, 0) / N / 3 * 100)}%`);
  }
}
