// M0: plan modifiers as data, run through the scoring rules. Usage: node tools/m0-sim.mjs [games]
// The bot is greedy, always knows where a cluster belongs on the board, and does not plan ahead.
const G = +process.argv[2] || 400;
const rng = seed => () => {
  seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
const COMP = { Single: [5, 1], Pair: [10, 2], Cluster: [20, 2], Strip: [30, 3], Block: [40, 4], Frame: [40, 4], Panorama: [60, 5] };

// Score hooks edit a context s: base, mult, and facts about the Set.
const LENSES = {
  Chromatic: s => { s.base += 15 * s.major; },
  Contour: s => { if (s.comp === 'Strip') s.mult += 1; },
  Perimeter: s => { s.base += 40 * s.corners; },
  Continuity: s => { if (s.clean) s.mult += 1; },
  Ghost: s => { if (s.plug) s.mult += 2; },
  Motif: s => { if (s.motif) s.mult += 2; },
};
const RELICS = {
  BrassCorner: { cost: 4 }, // money only
  LongTable: { cost: 6, K: 2 },
  PatientHand: { cost: 5, score: s => { s.mult += s.swaps; } },
  GluePot: { cost: 6, score: s => { if (s.setIndex === 0) s.times = 2; } },
  LooseThread: { cost: 5, score: s => { if (s.comp === 'Pair') s.mult += Math.min(s.thread, 4); } },
  Masonry: { cost: 5, score: s => { if (s.comp === 'Block') s.base += 30; } },
  Keystone: { cost: 7, score: s => { if (s.bridge) s.mult *= 2; } },
  Magpie: { cost: 6, score: s => { s.mult += s.distinct; } },
  Monotone: { cost: 6, score: s => { if (s.prev === s.comp) s.mult += 3; } },
  SpareEasel: { cost: 6, K: -1, sets: 1 },
  Gilder: { cost: 6 }, // handled where finishes are counted
  Archivist: { cost: 4 }, // money only
};

function play(o, rnd) {
  const { R, C, vis, clean = 0, lenses = [], relics = [], sheets = {}, finishes = 0, boss, thread = 0, cleanMult = 1, streakCap = 3, rough = false } = o;
  const N = R * C;
  const K = o.K + relics.reduce((a, r) => a + (RELICS[r].K || 0), 0);
  const S = o.S + relics.reduce((a, r) => a + (RELICS[r].sets || 0), 0);
  const shuf = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const row = p => Math.floor(p / C), col = p => p % C;
  const isB = p => row(p) === 0 || row(p) === R - 1 || col(p) === 0 || col(p) === C - 1;
  const isC = p => (row(p) === 0 || row(p) === R - 1) && (col(p) === 0 || col(p) === C - 1);
  const NB = [];
  for (let p = 0; p < N + 6; p++) {
    const q = [];
    if (p < N) { if (row(p)) q.push(p - C); if (row(p) < R - 1) q.push(p + C); if (col(p)) q.push(p - 1); if (col(p) < C - 1) q.push(p + 1); }
    NB.push(q);
  }
  const nb = p => NB[p];
  const pts = [0, 1, 2, 3].map(() => [rnd() * R, rnd() * C]);
  const FAM = [];
  for (let p = 0; p < N; p++) { let b = 0, d = 1e9; pts.forEach(([r, c], i) => { const e = (r - row(p)) ** 2 + (c - col(p)) ** 2; if (e < d) { d = e; b = i; } }); FAM.push(b); }
  const motifs = [0, 1, 2].map(() => { const t = Math.floor(rnd() * (R - 1)) * C + Math.floor(rnd() * (C - 1)); return [t, t + 1, t + C, t + C + 1]; });
  const fin = new Set(shuf([...Array(N).keys()]).slice(0, finishes)); // Foil: +30 base
  const box = shuf([...Array(N + (boss === 'Forger' ? 6 : 0)).keys()]); // ids >= N are decoys
  const table = new Set(), board = new Set(), known = new Map(), used = new Set(), mix = {};
  let score = 0, swaps = 2, streak = 0, prev = null, setIndex = 0;
  const seen = (a, b) => { const k = Math.min(a, b) * 1000 + Math.max(a, b); if (!known.has(k)) known.set(k, rnd() < vis); return known.get(k); };
  const joins = () => { let n = 0; for (const p of table) for (const q of nb(p)) if (board.has(q) || (q > p && table.has(q))) n++; return n; };
  const fill = () => {
    for (let t = 0; t < 20; t++) { // fair deal: at least 2 joins, else redraw
      const d = [];
      while (table.size < K && box.length) { const p = box.pop(); table.add(p); d.push(p); }
      if (joins() >= 2 || !box.length || t === 19) return;
      d.forEach(p => table.delete(p)); box.push(...d); shuf(box);
    }
  };
  const flood = (start, ok) => { const h = new Set([start]), g = [start]; for (let i = 0; i < g.length; i++) for (const q of nb(g[i])) if (!h.has(q) && ok(q, g[i])) { h.add(q); g.push(q); } return g; };
  const components = () => { const done = new Set(), out = []; for (const p of table) { if (p >= N || done.has(p)) continue; const c = flood(p, (q, x) => table.has(q) && seen(x, q)); c.forEach(q => done.add(q)); out.push(c); } return out; };
  const candidates = c => { // the whole cluster, plus smaller ones the player could have built instead
    const out = [c]; if (c.length < 2) return out;
    const s = new Set(c), sub = (f, ok) => { const g = flood(f, (q, x) => s.has(q) && seen(x, q) && ok(q)); if (g.length < c.length) out.push(g); };
    for (const f of c) {
      if (isB(f)) sub(f, isB);
      sub(f, q => row(q) === row(f)); sub(f, q => col(q) === col(f)); sub(f, q => FAM[q] === FAM[f]);
      for (const q of nb(f)) if (q > f && s.has(q) && seen(f, q)) out.push([f, q]);
      const b = [f, f + 1, f + C, f + C + 1];
      if (col(f) < C - 1 && b.every(p => s.has(p))) out.push(b);
    }
    return out;
  };
  const value = (a, isClean) => {
    const c = new Set(a), n = a.length, rows = new Set(a.map(row)), cols = new Set(a.map(col));
    let comp = n === 1 ? 'Single' : n === 2 ? 'Pair' : 'Cluster';
    if (n >= 3 && (rows.size === 1 || cols.size === 1)) comp = 'Strip';
    if (a.some(p => col(p) < C - 1 && c.has(p + 1) && c.has(p + C) && c.has(p + C + 1))) comp = 'Block';
    else if (n >= 4 && a.every(isB)) comp = 'Frame';
    if (n >= 7) comp = 'Panorama';
    if ((boss === 'Purist' && n < 3) || (boss === 'Censor' && used.has(comp))) return { v: 0, comp };
    let seams = 0; const touch = new Set(), out = [];
    for (const p of a) for (const q of nb(p)) { if (board.has(q)) { seams++; touch.add(q); } if (!c.has(q)) out.push(q); }
    let regions = 0; const left = new Set(touch);
    while (left.size) { regions++; flood(left.values().next().value, q => board.has(q)).forEach(q => left.delete(q)); }
    const fc = {}; a.forEach(p => { fc[FAM[p]] = (fc[FAM[p]] || 0) + 1; });
    const foil = a.filter(p => fin.has(p)).length * (relics.includes('Gilder') ? 2 : 1), L = sheets[comp] || 0;
    const s = {
      comp, n, setIndex, swaps, prev, thread, clean: isClean, times: 1, corners: a.filter(isC).length, major: Math.max(...Object.values(fc)),
      bridge: regions >= 2, plug: out.length > 0 && out.every(q => board.has(q)),
      motif: motifs.some(m => m.some(p => c.has(p)) && m.every(p => c.has(p) || board.has(p))), distinct: new Set([...used, comp]).size,
    };
    s.base = COMP[comp][0] + 10 * n + 5 * seams + 30 * foil + 15 * L;
    s.mult = COMP[comp][1] + L + (s.plug ? 1 : 0) + (s.bridge ? 2 : 0) + (s.motif ? 1 : 0) + (isClean ? cleanMult + Math.min(streak, streakCap) : 0);
    lenses.forEach(l => LENSES[l](s));
    relics.forEach(r => RELICS[r].score && RELICS[r].score(s));
    return { v: Math.floor(s.base * s.mult * s.times * (rough ? .5 : 1)), comp };
  };
  fill();
  while (setIndex < S && table.size) {
    const isClean = rnd() < clean; let best;
    for (;;) {
      const cl = components(); best = { v: -1 };
      for (const c of cl) for (const a of candidates(c)) { const x = value(a, isClean); if (x.v > best.v) best = { ...x, a }; }
      const weak = !best.a || best.a.length < 4 || best.v === 0;
      if (!swaps || !box.length || !weak || relics.includes('PatientHand')) break;
      const loose = [...[...table].filter(p => p >= N), ...cl.filter(c => c.length === 1).map(c => c[0])].slice(0, 5);
      if (!loose.length) break;
      swaps--; loose.forEach(p => table.delete(p)); fill();
      box.unshift(...loose.filter(p => p < N)); shuf(box);
    }
    if (!best.a) break;
    score += best.v; mix[best.comp] = (mix[best.comp] || 0) + 1; used.add(best.comp); prev = best.comp; streak = isClean ? streak + 1 : 0;
    best.a.forEach(p => { table.delete(p); board.add(p); }); setIndex++; fill();
  }
  return { score, mix };
}

const cache = new Map();
function stats(o) {
  const key = JSON.stringify(o); if (cache.has(key)) return cache.get(key);
  const x = [], mix = {};
  for (let i = 0; i < G; i++) { const r = play(o, rng(7000000 + i)); x.push(r.score); for (const k in r.mix) mix[k] = (mix[k] || 0) + r.mix[k]; }
  x.sort((a, b) => a - b); const t = Object.values(mix).reduce((a, b) => a + b, 0);
  const s = { med: x[G >> 1], p10: x[G * .1 | 0], p90: x[G * .9 | 0], win: T => (x.filter(v => v >= T).length / G).toFixed(2), mix: Object.entries(mix).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} ${Math.round(100 * v / t)}%`).join(', ') };
  cache.set(key, s); return s;
}
const P = { p20: { R: 4, C: 5, K: 8, S: 5 }, p24: { R: 4, C: 6, K: 10, S: 5 }, p30: { R: 5, C: 6, K: 10, S: 6 }, p36: { R: 6, C: 6, K: 12, S: 6 }, p42: { R: 6, C: 7, K: 12, S: 6 }, p48: { R: 6, C: 8, K: 14, S: 6 } };

console.log('A. Guessing vs perception, no build, medians');
for (const [name, r] of [['Clean +1 (first plan)', { streakCap: 0 }], ['Clean +2', { cleanMult: 2, streakCap: 0 }], ['Clean +1, streak to +3 more', { streakCap: 3 }], ['CHOSEN: +1, streak, Rough', { streakCap: 3, roughRule: true }]])
  for (const k of ['p24', 'p36', 'p48']) { const m = (vis, clean) => stats({ ...P[k], vis, clean, ...r, rough: !!r.roughRule && clean === 0 }).med; console.log(' ', name.padEnd(27), k, 'honest 60% sight, 80% clean:', m(.6, .8), '| brute force, never clean:', m(1, 0), '| expert:', m(1, 1)); }

console.log('B. Single-item lift, 36 pieces (gate: no relic above 2.5x)');
for (const vis of [.6, 1]) {
  const o = { ...P.p36, vis, clean: .8, finishes: 6, thread: 10 }, b = stats(o).med;
  console.log('  sight', vis, 'base', b, '|', Object.keys(RELICS).map(r => `${r} ${(stats({ ...o, relics: [r] }).med / b).toFixed(2)}`).join(', '));
  console.log('   ', Object.keys(LENSES).map(l => `${l} ${(stats({ ...o, lenses: [l] }).med / b).toFixed(2)}`).join(', '));
}

console.log('C. Acts 1-2, no build, 60% sight, 80% clean');
for (const [k, T, boss] of [['p20', 800], ['p24', 1200], ['p24', 1300, 'Purist'], ['p30', 1400], ['p30', 1800], ['p36', 1800, 'Censor']]) { const x = stats({ ...P[k], vis: .6, clean: .8, boss }); console.log(' ', k, boss || '-', 'target', T, 'p10/med/p90', x.p10, x.med, x.p90, 'win', x.win(T)); }

console.log('D. Act 3 archetypes, 60% sight, 80% clean (gate: 3+ clear)');
const A = {
  'No build': {},
  Colour: { lenses: ['Chromatic', 'Ghost'], relics: ['Magpie', 'GluePot', 'LongTable', 'PatientHand', 'Gilder'], sheets: { Cluster: 2, Block: 3 } },
  Mason: { lenses: ['Motif', 'Ghost'], relics: ['Masonry', 'Monotone', 'GluePot', 'LongTable', 'SpareEasel'], sheets: { Block: 5 } },
  Frame: { lenses: ['Perimeter', 'Chromatic'], relics: ['Monotone', 'BrassCorner', 'GluePot', 'LongTable', 'SpareEasel'], sheets: { Frame: 5 } },
  Pairs: { lenses: ['Ghost', 'Chromatic'], relics: ['LooseThread', 'Monotone', 'SpareEasel', 'GluePot', 'PatientHand'], sheets: { Pair: 5 }, thread: 15 },
  Bridge: { lenses: ['Continuity', 'Ghost'], relics: ['Keystone', 'Magpie', 'GluePot', 'LongTable', 'PatientHand'], sheets: { Block: 3, Strip: 2 } },
  Strip: { lenses: ['Contour', 'Chromatic'], relics: ['Monotone', 'Magpie', 'GluePot', 'LongTable', 'SpareEasel'], sheets: { Strip: 5 } },
};
for (const [n, b] of Object.entries(A)) {
  const has = n !== 'No build';
  const cost = (b.relics || []).reduce((a, r) => a + RELICS[r].cost, 0) + (b.lenses || []).length * 6 + Object.values(b.sheets || {}).reduce((a, x) => a + x * 3, 0) + (has ? 8 : 0);
  const o = { vis: .6, clean: .8, finishes: has ? 8 : 0, ...b };
  const r = [['p36', 4000], ['p42', 5000], ['p48', 6000, 'Forger']].map(([k, T, boss]) => { const x = stats({ ...P[k], ...o, boss }); return `${k} ${x.med}/${T} win ${x.win(T)}`; });
  console.log(' ', n.padEnd(9), `$${cost}`.padEnd(4), r.join(' | '), '|', stats({ ...P.p42, ...o }).mix);
}
