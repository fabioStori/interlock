// Planning simulation, not game code: one painting built over three levels, on the real round rules.
// node tools/parts-sim.mjs [runs]
const { Round, comboMult } = await import('../src/core/round.ts'); const { CURIOS } = await import('../src/core/items.ts'); const { makeRng } = await import('../src/core/cut.ts');
const N = +(process.argv[2] ?? 200);
const SKILL = { novice: { pace: 3.4, see: .35, err: .12 }, average: { pace: 2.4, see: .5, err: .07 }, expert: { pace: 1.5, see: .75, err: .03 } };

/** A painting whose cells belong to part 0, 1 or 2. Parts before the current one are locked; later ones do not exist yet. */
class PartRound extends Round {
  startPart(active, locked) {
    this.active = new Set(active); this.total = active.length; const t = this.table;
    t.neighbours = (p) => Object.getPrototypeOf(t).neighbours.call(t, p).filter(q => this.active.has(q) || this.done.has(q));
    this.done = new Set(locked);
    for (const p of locked) { const c = t.clusterOf(p); if (!c.locked) { t.move(c, 0, 0); t.release(c); } }
    for (const p of [...this.active]) { const c = t.clusterOf(p); t.move(c, 1000 + p * 50, 1000); }
    this.box = active.slice(); for (let i = this.box.length - 1; i > 0; i--) { const j = Math.floor(this.r2() * (i + 1)); [this.box[i], this.box[j]] = [this.box[j], this.box[i]]; }
    this.specials.clear(); this.over = false; this.targetHit = false; this.sinceFit = 0; this.mistakesThisPainting = 0; this.frozen = 0;
    while (this.box.length && this.loose().reduce((a, c) => a + c.members.length, 0) < this.mods.capacity) { const p = this.box.shift(); this.table.move(this.table.clusterOf(p), -3 - p * 3, 50 + p * 7); }
  }
  // Loose pieces only need to be unlocked and out of the box here; distances never matter to the bot.
  loose() { return this.active ? super.loose().filter(c => this.active.has(c.members[0])) : []; }
  get complete() { return this.active ? [...this.active].every(p => this.table.clusterOf(p).locked) : false; }
  get pieces() { return this.board.rows * this.board.cols; }
  area(k, p) { return super.area(k, p).filter(q => this.active.has(q)); }
  // The rules pay the finishing bonus for the whole board; a part only earns it for its own pieces.
  fix(ev) { for (const e of ev ?? []) if (e.type === 'painting') { const b = Math.round(e.bonus * this.total / this.pieces); this.score += b - e.bonus; } return ev; }
  drop(c) { return this.fix(super.drop(c)); }
  use(id) { return this.fix(super.use(id)); }
  left() { return [...this.active].filter(p => !this.table.clusterOf(p).locked); }
}
function bot(round, s, rng, boosters) {
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(6.283 * rng()), wait = t => { for (; t > 0 && !round.over; t -= .1) round.tick(.1); };
  round.running = true; let used = 0;
  for (let g = 0; !round.over && !round.complete && g < 3000; g++) {
    wait(s.pace * Math.exp(gauss() * .45)); used = round.clock; if (round.over) break; const loose = round.loose();
    if (rng() < .08 && boosters.length) { if (round.use(boosters[0])) boosters.shift(); continue; }
    if (!loose.length) continue;
    if (rng() < s.err) { const c = loose[Math.floor(rng() * loose.length)], x = c.x, y = c.y; round.table.move(c, c.x > 0 ? 1 : -1, .9); const n = round.drop(c).length; if (!c.locked && round.table.clusters.has(c.id)) round.table.move(c, x, y); continue; }
    let j = false;
    for (const c of loose) { if (c.members.length >= 4) continue; const o = c.members.flatMap(p => round.table.neighbours(p)).map(q => round.table.clusterOf(q)).find(o => o !== c && !o.locked && !round.box.includes(o.members[0])); if (o && rng() < s.see) { round.table.move(c, o.x, o.y); round.drop(c); j = true; break; } }
    if (j) continue;
    const c = round.loose().sort((a, b) => b.members.length - a.members.length)[0]; round.table.move(c, 0, 0); round.drop(c);
  }
}
const ids = CURIOS.map(c => c.id);
const shuffle = (a, r) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const share = (list, a = 1 / 3, b = 2 / 3) => { const n = list.length; return [list.slice(0, Math.round(n * a)), list.slice(Math.round(n * a), Math.round(n * b)), list.slice(Math.round(n * b))]; };
const bands = (R, C, a, b) => share(Array.from({ length: R * C }, (_, i) => Math.floor(i / R) + (i % R) * C), a, b);
const rings = (R, C, a, b) => { const d = p => Math.min(Math.floor(p / C), R - 1 - Math.floor(p / C), p % C, C - 1 - p % C), all = Array.from({ length: R * C }, (_, p) => p).sort((a, b) => d(a) - d(b)); return share(all, a, b); };
/** Plays a painting. time: seconds per part. secs: points per second left. carry: unfinished pieces join the last part. mute: chain cap on part 3. */
function painting(R, C, time, o, s, rng, curios, boosters) {
  const board = { rows: R, cols: C, seed: Math.floor(rng() * 2 ** 31), families: Array.from({ length: R * C }, () => Math.floor(rng() ** 1.4 * 5)) };
  const parts = (o.split ?? bands)(R, C, ...(o.cut ?? [])), r = new PartRound({ board, time: 1, target: 1e12, curios, boss: null, memo: {} }); r.r2 = rng; boosters = [...boosters];
  const out = []; let leftover = [], locked = [], cap = 99; Object.defineProperty(r, 'mult', { get() { return comboMult(Math.min(this.combo, cap)); } });
  parts.forEach((cells, i) => {
    const active = o.carry && i === 2 ? [...cells, ...leftover] : cells.slice(); cap = i === 2 || o.muteAll ? (o.mute ?? 99) : 99;
    const before = r.score; r.clock = time[i] + r.mods.time; r.startPart(active, locked); const t0 = r.clock; if (!o.keepChain) { r.combo = 0; r.heat = 0; r.pot = 0; }
    bot(r, s, rng, boosters);
    const left = r.left(), sec = r.clock; if (!left.length) r.score += Math.round(sec * (o.secs ?? 0));
    out.push({ score: r.score - before, used: t0 - sec, done: left.length === 0, left: left.length, n: active.length });
    // Whatever is missing is filled in by the workshop so the next part has something to join to.
    locked = [...locked, ...active.filter(p => !left.includes(p))]; if (o.carry) leftover = i < 2 ? [...leftover, ...left] : []; 
    if (!o.carry) locked = [...locked, ...left];
    for (const c of r.loose()) void c;
  });
  return out;
}
const med = a => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)], pc = (a, p) => [...a].sort((x, y) => x - y)[Math.floor(a.length * p)];
const LOAD = { none: r => [[], []], rand5: r => [shuffle(ids, r).slice(0, 5), []], rand3: r => [shuffle(ids, r).slice(0, 3), []], built5: r => [['glue', 'vermilion', 'candle', 'block', 'hot'], []] };
const runs = (R, C, time, o, sk, ld) => Array.from({ length: N }, (_, i) => { const rng = makeRng(i * 31 + 9), [c, b] = LOAD[ld](rng); return painting(R, C, time, o, sk, rng, c, b); });
const tot = p => p.reduce((a, x) => a + x.score, 0);
export { painting, SKILL, LOAD, bands, rings, shuffle, ids, makeRng, med, pc, runs, tot };
if (process.argv[1]?.endsWith('parts-sim.mjs')) {
  console.log('One painting, three parts. Totals are medians.');
  for (const [name, R, C, time, o] of [
    ['6x6 bands, 45 s a part', 6, 6, [45, 45, 45], {}],
    ['6x6 bands, +25 a second left', 6, 6, [45, 45, 45], { secs: 25 }],
    ['6x6 bands, +60 a second left', 6, 6, [45, 45, 45], { secs: 60 }],
    ['6x6 bands, chain carries over', 6, 6, [45, 45, 45], { keepChain: true, secs: 25 }],
    ['6x6 rings, +25', 6, 6, [45, 45, 45], { split: rings, secs: 25 }],
    ['6x6 bands, +25, last part chain x3', 6, 6, [45, 45, 60], { secs: 25, mute: 4 }],
    ['6x6 bands, +25, last part chain muted', 6, 6, [45, 45, 60], { secs: 25, mute: 0 }],
    ['6x9 bands, +25', 6, 9, [60, 60, 75], { secs: 25 }],
    ['6x9 bands, +25, last part chain muted', 6, 9, [60, 60, 75], { secs: 25, mute: 0 }],
    ['6x9 bands, +25, muted, leftovers return', 6, 9, [60, 60, 75], { secs: 25, mute: 0, carry: true }],
  ]) {
    const m = {}; console.log(name);
    for (const [sn, sk] of Object.entries(SKILL)) { const a = runs(R, C, time, o, sk, 'none'); m[sn] = med(a.map(tot)); const b = runs(R, C, time, o, sk, 'built5'); m[sn + 'B'] = med(b.map(tot));
      console.log('  ', sn.padEnd(8), 'total', m[sn], 'built', m[sn + 'B'], '| part medians', [0, 1, 2].map(i => med(a.map(p => p[i].score))).join('/'), '| parts finished', [0, 1, 2].map(i => Math.round(a.filter(p => p[i].done).length / N * 100) + '%').join('/'), '| seconds used', [0, 1, 2].map(i => Math.round(med(a.map(p => p[i].used)))).join('/')); }
    console.log('   skill spread', (m.expert / m.average).toFixed(2), 'build spread', (m.averageB / m.average).toFixed(2));
  }
}
