// Retouch the losses: small places where paint has fallen away are filled with a colour mixed to match the paint around them.
// Pure: the pigments, how drops of them mix (like paint, not light: two colours make a darker one), how near a match is, and where the losses are.

export type Rgb = readonly [number, number, number];
export interface Paint { name: string; rgb: Rgb }
export type Grade = 'invisible' | 'close' | 'visible';

/** Real pigments, roughly as they look straight from the tube. */
export const PIGMENTS: readonly Paint[] = [
  { name: 'Lead white', rgb: [240, 236, 224] },
  { name: 'Naples yellow', rgb: [235, 205, 120] },
  { name: 'Cadmium yellow', rgb: [240, 196, 40] },
  { name: 'Yellow ochre', rgb: [204, 160, 60] },
  { name: 'Raw sienna', rgb: [190, 120, 50] },
  { name: 'Burnt sienna', rgb: [150, 75, 40] },
  { name: 'Raw umber', rgb: [115, 90, 60] },
  { name: 'Vermilion', rgb: [215, 60, 40] },
  { name: 'Rose madder', rgb: [190, 80, 100] },
  { name: 'Ultramarine', rgb: [50, 60, 160] },
  { name: 'Cobalt blue', rgb: [60, 100, 180] },
  { name: 'Prussian blue', rgb: [30, 50, 80] },
  { name: 'Viridian', rgb: [40, 120, 100] },
  { name: 'Sap green', rgb: [90, 120, 50] },
  { name: 'Ivory black', rgb: [40, 38, 36] },
];

/** The most drops of one paint, and on the palette in all. */
export const MOST_DROPS = 6, MOST_ON_PALETTE = 12;
/** How near a match must be, in colour difference, to vanish or to come close. */
export const INVISIBLE = 4.5, CLOSE = 12;

// Paint mixes by what it absorbs (Kubelka and Munk): each channel's reflectance becomes an absorption that adds up by drops,
// so yellow and blue make green, and every mix is a little darker than its paints.
const LOW = 0.004;
const linear = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const gamma = (c: number) => 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const absorb = (v: number) => { const r = Math.max(LOW, Math.min(0.999, linear(v))); return (1 - r) ** 2 / (2 * r); };
const reflect = (ks: number) => gamma(Math.max(0, Math.min(1, 1 + ks - Math.sqrt(ks * ks + 2 * ks))));

/** Drops of paints mixed, as paint does. White if nothing is on the palette. */
export function mix(paints: readonly Rgb[], drops: readonly number[]): Rgb {
  const total = drops.reduce((a, b) => a + b, 0);
  if (!total) return [246, 242, 232];
  const out = [0, 1, 2].map((c) => reflect(paints.reduce((s, p, i) => s + (drops[i] ?? 0) * absorb(p[c]!), 0) / total));
  return [Math.round(out[0]!), Math.round(out[1]!), Math.round(out[2]!)];
}

/** A colour in CIE Lab, for judging how different two colours look. */
export function lab([r, g, b]: Rgb): [number, number, number] {
  const lin = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const R = lin(r), G = lin(g), B = lin(b);
  const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047, y = R * 0.2126 + G * 0.7152 + B * 0.0722, z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}
/** How different two colours look: 0 the same, about 2 just noticeable, 100 black from white. */
export function difference(a: Rgb, b: Rgb): number {
  const p = lab(a), q = lab(b);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}
export const grade = (d: number): Grade => (d <= INVISIBLE ? 'invisible' : d <= CLOSE ? 'close' : 'visible');

/** What the mix most needs to come nearer: the biggest way it is off, in plain words. */
export function hint(mixed: Rgb, target: Rgb): string {
  const [l1, a1, b1] = lab(mixed), [l2, a2, b2] = lab(target), dl = l1 - l2, da = a1 - a2, db = b1 - b2;
  const big = Math.max(Math.abs(dl), Math.abs(da), Math.abs(db));
  if (big === Math.abs(dl)) return dl > 0 ? 'Too light' : 'Too dark';
  if (big === Math.abs(da)) return da > 0 ? 'Too red' : 'Too green';
  return db > 0 ? 'Too yellow' : 'Too blue';
}

export interface Palette {
  /** The paints set out for this loss: three that make the colour, and one more that does not. */
  paints: Paint[];
  /** Drops of each that make the colour exactly. */
  recipe: number[];
  /** The colour to match: the paint around the loss, as near as these paints allow. */
  target: Rgb;
}

/** The paints for a loss of this colour: the three pigments that come nearest in a few drops, the last adjusted to make it exactly, and one more. */
export function palette(around: Rgb, rng: () => number): Palette {
  const tones = PIGMENTS.map((p) => p.rgb);
  let best = { d: Infinity, pick: [0, 1, 2], drops: [1, 1, 1] };
  for (let i = 0; i < tones.length; i++) for (let j = i + 1; j < tones.length; j++) for (let k = j + 1; k < tones.length; k++)
    for (let a = 1; a <= 3; a++) for (let b = 1; b <= 3; b++) for (let c = 1; c <= 3; c++) {
      const d = difference(mix([tones[i]!, tones[j]!, tones[k]!], [a, b, c]), around);
      if (d < best.d - 1e-9) best = { d, pick: [i, j, k], drops: [a, b, c] };
    }
  // the last paint is nudged so the recipe makes the colour around the loss, as far as a paint can be
  const [i, j, k] = best.pick as [number, number, number], [a, b, c] = best.drops as [number, number, number];
  const last = [0, 1, 2].map((ch) => {
    const want = (a + b + c) * absorb(around[ch]!) - a * absorb(tones[i]![ch]!) - b * absorb(tones[j]![ch]!);
    return Math.round(reflect(Math.max(0, want / c)));
  }) as unknown as Rgb;
  const adjusted = difference(last, tones[k]!) < 18 ? last : tones[k]!;
  const paints: Paint[] = [PIGMENTS[i]!, PIGMENTS[j]!, { name: PIGMENTS[k]!.name, rgb: adjusted }];
  const others = PIGMENTS.filter((_, n) => n !== i && n !== j && n !== k);
  const spare = others[Math.floor(rng() * others.length)]!;
  // the spare goes in at a random place, so the order tells nothing
  const at = Math.floor(rng() * 4), recipe = [a, b, c];
  paints.splice(at, 0, spare);
  recipe.splice(at, 0, 0);
  return { paints, recipe, target: mix(paints.map((p) => p.rgb), recipe) };
}

/** Where the losses are on a painting, as fractions of its width and height: apart from one another and the edges. A seeded rng keeps them the same each visit. */
export function losses(rng: () => number, n: number): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let tries = 0; out.length < n && tries < 400; tries++) {
    const p = { x: 0.14 + rng() * 0.72, y: 0.14 + rng() * 0.72 };
    if (out.every((q) => Math.hypot(q.x - p.x, q.y - p.y) > 0.2)) out.push(p);
  }
  return out;
}

/** A small seeded random source, the same for the same seed. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 2 ** 32; };
}
