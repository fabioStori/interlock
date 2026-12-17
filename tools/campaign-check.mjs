// Plays the shipped campaign rules with simulated players, to set goals. node tools/campaign-check.mjs [runs]
// Whole campaigns, with shopping: node tools/campaign-check.mjs whole [runs]. The daily challenge: node tools/campaign-check.mjs daily [days]
// Bots do not see pictures, so sections, Eyes and marks are not judged here, only scores and clocks.
import { Round } from '../src/core/round.ts'; import { Campaign, SPECIAL_GOAL, STANDARD } from '../src/core/campaign.ts';
import { CURIOS, BOOSTERS, bossOf } from '../src/core/items.ts'; import { makeRng } from '../src/core/cut.ts'; import { PRESETS } from '../src/core/difficulty.ts'; import { startOf } from '../src/core/starts.ts';
import { daily } from '../src/core/daily.ts'; import { boardLayout, customLevels } from '../src/core/custom.ts'; import { MASKS } from '../src/core/layout.ts';
import { ALIKE, difference } from '../src/core/alike.ts';
const MODE = ['whole', 'daily'].includes(process.argv[2]) ? process.argv[2] : 'each', N = +(process.argv[MODE === 'each' ? 2 : 3] ?? 100);
export const SKILL = { novice: { pace: 3.4, see: .35, err: .12 }, average: { pace: 2.4, see: .5, err: .07 }, expert: { pace: 1.5, see: .75, err: .03 } };
export const ART = Array.from({ length: 73 }, (_, i) => ({ id: 'a' + i, title: '', artist: '', date: '', file: '', subject: '', w: 1536, h: 1024, marks: {} }));
const shuffle = (a, r) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export function bot(round, s, rng, boosters) {
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(6.283 * rng()), stop = () => round.over || round.between;
  const wait = (t) => { for (; t > 0 && !stop(); t -= .1) round.tick(.1); };
  round.running = true;
  const known = new Set(), fakeIn = (c) => c.members.filter((p) => round.forged.has(p)); // fakes the bot has found out: one that would not join, or was placed
  for (let g = 0; !stop() && g < 3000; g++) {
    wait(s.pace * Math.exp(gauss() * .45)); if (stop()) break; const loose = round.loose();
    if (rng() < .08 && boosters.length) { if (round.use(boosters[0])) boosters.shift(); continue; }
    if (!loose.length) continue;
    if (rng() < s.err) { const c = loose[Math.floor(rng() * loose.length)], p = c.members[0], x = c.x, y = c.y, cols = round.board.cols, q = [...round.active].find((q) => q !== p && Math.abs(q - p) > 1 && Math.abs(q - p) !== cols) ?? 0;
      round.table.move(c, q % cols - p % cols, Math.floor(q / cols) - Math.floor(p / cols)); round.drop(c); if (!c.locked && round.table.clusters.has(c.id)) round.table.move(c, x, y); continue; }
    const spotted = loose.find((c) => c.members.length === 1 && known.has(c.members[0]) && round.forged.has(c.members[0]));
    if (spotted) { const p = spotted.members[0], cols = round.board.cols; round.bin ??= { x: -20, y: -20, w: 3, h: 3 }; round.table.move(spotted, round.bin.x + 1 - (p % cols), round.bin.y + 1 - Math.floor(p / cols)); round.drop(spotted); continue; }
    let j = false;
    for (const c of loose) { if (c.members.length >= 4 || c.members.some((p) => known.has(p))) continue; const o = c.members.flatMap((p) => round.table.neighbours(p)).map((q) => round.table.clusterOf(q)).find((o) => o !== c && !o.locked && !round.hidden(o.members[0]) && !o.members.some((p) => known.has(p))); if (o && rng() < s.see) { const f = [...fakeIn(c), ...fakeIn(o)]; if (f.length && rng() < s.see) { for (const p of f) known.add(p); continue; } round.table.move(c, o.x, o.y); round.drop(c); for (const p of f) known.add(p); j = true; break; } }
    if (j || stop()) continue;
    const c = round.loose().sort((a, b) => b.members.length - a.members.length)[0]; if (!c) continue;
    const p = c.members[0], cols = round.board.cols;
    if (c.members.length === 1 && round.forged.has(p) && (known.has(p) || rng() < s.see)) { // a fake, seen for what it is, goes in the bin
      round.bin ??= { x: -20, y: -20, w: 3, h: 3 };
      round.table.move(c, round.bin.x + 1 - (p % cols), round.bin.y + 1 - Math.floor(p / cols)); round.drop(c);
    } else {
      // A single piece with look-alikes still to place: a player who does not look closely may try one of their places first.
      const twins = c.members.length === 1 ? [...round.active].filter((q) => q !== p && !round.table.clusterOf(q).locked && difference(round.board.looks?.[p], round.board.looks?.[q]) < ALIKE) : [];
      if (twins.length && rng() < (1 - s.see) * twins.length / (twins.length + 1)) { const q = twins[Math.floor(rng() * twins.length)], x = c.x, y = c.y; round.table.move(c, q % cols - p % cols, Math.floor(q / cols) - Math.floor(p / cols)); round.drop(c); if (!c.locked && round.table.clusters.has(c.id)) round.table.move(c, x, y); continue; }
      for (const q of fakeIn(c)) known.add(q); round.table.move(c, 0, 0); round.drop(c);
    }
  }
}
/** Colours as a painting might have them: part of it is sky, the rest is all different. */
const looksFor = (n, rng) => { const sky = .05 + rng() * .3; return Array.from({ length: n }, () => (rng() < sky ? [60, 0, 0] : [rng() * 100, rng() * 120 - 60, rng() * 120 - 60])); };
export function paint(camp, canvas, sk, rng, curios, boosters) {
  const layout = camp.layout(canvas), n = layout.rows * layout.cols, rand = () => Math.floor(rng() * 2 ** 24);
  const board = { rows: layout.rows, cols: layout.cols, seed: rand(), layout, cut: canvas.cut, looks: looksFor(n, rng) };
  const r = new Round({ board, time: 1, target: camp.deals ? canvas.goal : 1e9, settle: camp.deals, curios, polish: camp.run.polish, alike: camp.helps.alike, helper: camp.helps.helper, gift: camp.helps.gift, ...(camp.bare ? { bare: true } : {}), boss: camp.boss()?.id ?? null, ...(camp.rulesAt() ? { rules: camp.rulesAt(), by: camp.ahead()?.by } : {}), memo: camp.deals ? camp.run.memo : {}, levels: camp.levels(canvas, Array.from({ length: n }, rand)), chainCap: camp.chainCap, kinds: camp.kinds(), ...(camp.paintMods() ? { start: camp.paintMods() } : {}) });
  if (!camp.deals) boosters = [...boosters]; let done = 0, used = 0;
  for (;;) { const t0 = r.clock; bot(r, sk, rng, boosters); if ([...r.active].every((p) => r.table.clusterOf(p).locked)) done++; used += t0 - r.clock; if (r.over) break; r.patch(); r.nextLevel(); }
  return { score: r.score, done, used, round: r };
}
const pc = (a, p) => [...a].sort((x, y) => x - y)[Math.floor(a.length * p)], share = (a, f) => (Math.round(a.filter(f).length / a.length * 100) + '%').padStart(4);
/** Tools a player who reads them would want: those that always pay. */
const LIKED = ['glue', 'hot', 'solo', 'candle', 'gamble', 'stamp', 'clean', 'fine', 'splatter', 'swatches', 'chain', 'spark', 'thread', 'years', 'negative', 'missing', 'block', 'encore', 'primed', 'varnishing', 'pentimento', 'glaze', 'table', 'wheel', 'clock'];
/** A paintbox packed before each whole campaign: PACK=glue:3,hot gives Glue polished to 3 and Hot. */
const PACKED = process.env.PACK ? (() => { const e = process.env.PACK.split(',').map((x) => x.split(':')); return { curios: e.map(([id]) => id), boosters: [], coins: 0, polish: Object.fromEntries(e.filter(([, l]) => l).map(([id, l]) => [id, +l])) }; })() : undefined;
/** A whole campaign, with the shopping done in between. */
export function whole(seed, sk, rules) {
  const camp = new Campaign(seed, ART, PACKED, rules, process.env.COLLECTION ?? 'all'), rng = makeRng(seed * 13 + 5), log = [], run = camp.run; camp.deals = true;
  if (process.env.LEVELS) camp.levelCount = +process.env.LEVELS; // to try fewer levels: LEVELS=1
  if (process.env.START) camp.useStart(process.env.START); // to try a start: START=mosaicist
  if (process.env.SEAL) camp.seal = process.env.SEAL; // to try a collection's seal: SEAL=water
  if (process.env.CANVAS) { camp.canvasKinds = [process.env.CANVAS]; camp.kindChance = 1; } // to try a kind of canvas whenever it can be: CANVAS=study
  for (const k of [1, 2, 3]) if (process.env['BOSS' + k]) camp.bosses[k - 1] = bossOf(process.env['BOSS' + k]); // to try a boss: BOSS2=forger (BOSS1 and BOSS3 too)
  const want = (o) => (o.kind === 'curio' ? (LIKED.includes(o.id) ? 2 : 1) : 0);
  for (let g = 0; camp.phase !== 'done' && g < 40; g++) {
    let offered = false;
    if (camp.phase === 'choice') { const two = camp.choices(); offered = two.some((c) => c.kind); const kind = two.find((c) => c.kind), other = two.find((c) => c !== kind && !c.special);
      // PLAIN=1: the door a kind was made from, left plain (its cut and painting, the plain goal, clocks and prize), for a like-for-like check
      const pick = kind && process.env.PLAIN && other ? { ...kind, kind: undefined, goal: other.goal, secs: [...other.secs], reward: other.reward } : kind;
      camp.choose(pick ?? two.find((c) => !c.special) ?? two[0]); }
    const index = camp.index, o = paint(camp, camp.canvas, sk, rng, run.curios, run.boosters), end = camp.finish(o.round);
    log.push({ index, kind: camp.canvas.kind, offered, met: end.met, ratio: o.score / camp.canvas.goal, done: o.done, early: end.met && o.round.level < 2 });
    if (camp.phase !== 'shop') break;
    if (camp.gift.length) camp.take(camp.gift[0]);
    for (let turn = 0; turn < 3; turn++) {
      const shelf = run.shelves.find((s) => s !== 'boosters') ?? run.shelves[0];
      if (shelf && run.curios.length < run.toolSlots) { camp.open(shelf); for (const x of [...run.offers].sort((a, b) => want(b) - want(a))) if (want(x) && (want(x) > 1 || turn > 0)) run.buy(x); }
      if (run.curios.length >= run.toolSlots || run.coins < run.rerollCost + 6 || !camp.reroll()) break;
    }
    for (const id of run.curios) run.polishUp(id);
    for (const x of run.offers) if (x.kind === 'booster') run.buy(x);
    camp.leaveShop();
  }
  return { won: camp.won, log, reached: camp.index };
}
export const items = (k, rng, kind) => { const n = Math.min(5, k), ids = shuffle(CURIOS.map((c) => c.id), rng); return [kind === 'none' ? [] : kind === 'good' ? ['glue', 'encore', 'candle', 'block', 'hot'].slice(0, n) : ids.slice(0, n), kind === 'none' ? [] : [shuffle(BOOSTERS.map((b) => b.id), rng)[0]]]; };
if (process.argv[1]?.endsWith('campaign-check.mjs')) {
  // To try other goals: SCALE=1.2 or SCALE=1,1,1.1,... (one a painting)
  if (process.env.SCALE) { const k = process.env.SCALE.split(',').map(Number); STANDARD.forEach((p, i) => { p.goal = Math.round(p.goal * (k[i] ?? k[k.length - 1]) / 500) * 500; }); }
  if (process.env.ONLY) for (const k of Object.keys(PRESETS)) if (k !== process.env.ONLY) delete PRESETS[k];
  const SHAPES = ['rect', 'outside', ...Object.keys(MASKS)];
  if (MODE === 'whole') for (const [name, rules] of Object.entries(PRESETS)) for (const [sn, sk] of Object.entries(SKILL)) {
    const all = Array.from({ length: N }, (_, s) => whole(s * 31 + 7, sk, rules));
    const at = STANDARD.map((_, i) => { const tries = all.flatMap((a) => a.log.filter((l) => l.index === i)); return tries.length ? `${share(tries, (l) => l.met).trim()}×${pc(tries.map((l) => l.ratio), .5).toFixed(1)}` : '-'; });
    console.log(`${name.padEnd(7)} ${sn.padEnd(8)} won ${share(all, (a) => a.won)} | met before level 3 ${share(all.flatMap((a) => a.log.filter((l) => l.met)), (l) => l.early)} | reached ${(all.reduce((x, a) => x + a.reached + 1, 0) / N).toFixed(1)} | met × median score/goal: ${at.join('  ')}`);
  }
  if (MODE === 'daily') {
    const out = {};
    for (let d = 0; d < N; d++) {
      const c = daily(new Date(Date.UTC(2026, 11, 3) + d * 864e5).toISOString().slice(0, 10), ART), layout = boardLayout(c.board), rng = makeRng(d + 5), n = layout.rows * layout.cols, colors = Array.from({ length: n }, () => Math.floor(rng() * 2 ** 24));
      for (const [sn, sk] of Object.entries(SKILL)) {
        const r = new Round({ board: { rows: layout.rows, cols: layout.cols, seed: c.seed, layout, cut: c.cut, looks: looksFor(n, rng) }, time: 1, target: c.goal, curios: c.curios, boss: c.boss, memo: {}, levels: customLevels(c, layout, colors, c.seed) }), boosters = [...c.boosters];
        for (;;) { bot(r, sk, rng, boosters); if (r.over) break; r.patch(); r.nextLevel(); }
        (out[sn + (c.boss ? ' boss' : '')] ??= []).push({ ratio: r.score / c.goal, each: r.score / layout.cells.length });
      }
    }
    for (const [k, v] of Object.entries(out)) console.log(k.padEnd(14), 'met', share(v, (o) => o.ratio >= 1), 'score/goal p10/p50/p90', [.1, .5, .9].map((p) => pc(v.map((o) => o.ratio), p).toFixed(2)).join(' '), 'a piece', pc(v.map((o) => o.each), .5).toFixed(0));
  }
  if (MODE === 'each') for (const [i, p] of STANDARD.entries()) for (const how of p.boss || i === 0 ? ['rect'] : i % 2 === 0 || i === 1 ? SHAPES : ['rect']) {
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
