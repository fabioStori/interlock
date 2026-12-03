import { makeLayout, type Layout } from './layout.ts';

// Cutting: every interior edge is built once and shared by both neighbours, so mating is exact.
// Coordinates are in cells: piece (r, c) covers x in [c, c+1], y in [r, r+1] plus its tabs.
export type Pt = readonly [number, number];
/** Cubic path: a start point followed by triples (control, control, end). */
export type Path = Pt[];

export interface Cut {
  rows: number;
  cols: number;
  seed: number;
  /** Closed clockwise outline per piece, as a cubic path. */
  outlines: Path[];
  /** Same outlines flattened to polygons, for hit testing. */
  polygons: Pt[][];
}

/** Furthest a tab reaches outside its cell. */
export const TAB_REACH = 0.26;

export function makeRng(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Family { neck: number; head: number; height: number; center: number }

/** Five tab families; jitter is per puzzle, so shapes repeat and never name a unique answer. */
function families(rng: () => number): Family[] {
  const base: Family[] = [
    { neck: 0.07, head: 0.12, height: 0.21, center: 0.5 },
    { neck: 0.055, head: 0.1, height: 0.24, center: 0.46 },
    { neck: 0.09, head: 0.14, height: 0.18, center: 0.54 },
    { neck: 0.06, head: 0.14, height: 0.2, center: 0.43 },
    { neck: 0.08, head: 0.11, height: 0.23, center: 0.57 },
  ];
  const j = () => 1 + (rng() - 0.5) * 0.08;
  return base.map((f) => ({ neck: f.neck * j(), head: f.head * j(), height: Math.min(0.25, f.height * j()), center: f.center }));
}

/** Edge from (0,0) to (1,0) with a tab toward +y * sign. */
function edgePath(f: Family, sign: number): Path {
  const { neck: n, head: h, height, center: m } = f;
  const y = (v: number) => v * sign;
  const neckY = height * 0.3;
  return [
    [0, 0],
    [m * 0.5, 0], [m - n, y(-0.03)], [m - n, y(neckY)],
    [m - n, y(height * 0.45)], [m - h, y(height * 0.4)], [m - h, y(height * 0.68)],
    [m - h, y(height * 0.95)], [m - h * 0.45, y(height)], [m, y(height)],
    [m + h * 0.45, y(height)], [m + h, y(height * 0.95)], [m + h, y(height * 0.68)],
    [m + h, y(height * 0.4)], [m + n, y(height * 0.45)], [m + n, y(neckY)],
    [m + n, y(-0.03)], [m + (1 - m) * 0.5, 0], [1, 0],
  ];
}

const straight: Path = [[0, 0], [1 / 3, 0], [2 / 3, 0], [1, 0]];

/** Missing cells get an empty outline; edges that face them are straight. */
export function makeCut(rows: number, cols: number, seed: number, layout: Layout = makeLayout(rows, cols)): Cut {
  const rng = makeRng(seed);
  const fams = families(rng);
  const edge = (interior: boolean): Path =>
    interior ? edgePath(fams[Math.floor(rng() * fams.length)]!, rng() < 0.5 ? 1 : -1) : straight;

  const horizontal: Path[][] = [];
  for (let r = 0; r <= rows; r++) {
    horizontal.push([]);
    for (let c = 0; c < cols; c++)
      horizontal[r]!.push(edge(layout.inside(c, r - 1) >= 0 && layout.inside(c, r) >= 0).map(([t, n]): Pt => [c + t, r + n]));
  }
  const vertical: Path[][] = [];
  for (let r = 0; r < rows; r++) {
    vertical.push([]);
    for (let c = 0; c <= cols; c++)
      vertical[r]!.push(edge(layout.inside(c - 1, r) >= 0 && layout.inside(c, r) >= 0).map(([t, n]): Pt => [c - n, r + t]));
  }

  const outlines: Path[] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      outlines.push(!layout.has(r * cols + c) ? [] : [
        ...horizontal[r]![c]!,
        ...vertical[r]![c + 1]!.slice(1),
        ...[...horizontal[r + 1]![c]!].reverse().slice(1),
        ...[...vertical[r]![c]!].reverse().slice(1),
      ]);
  return { rows, cols, seed, outlines, polygons: outlines.map((o) => (o.length ? flatten(o) : [])) };
}

export function flatten(path: Path, steps = 8): Pt[] {
  const out: Pt[] = [path[0]!];
  for (let i = 1; i + 2 < path.length; i += 3) {
    const a = path[i - 1]!, b = path[i]!, c = path[i + 1]!, d = path[i + 2]!;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps, u = 1 - t;
      const k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t] as const;
      out.push([
        k[0] * a[0] + k[1] * b[0] + k[2] * c[0] + k[3] * d[0],
        k[0] * a[1] + k[1] * b[1] + k[2] * c[1] + k[3] * d[1],
      ]);
    }
  }
  return out;
}

export function insidePolygon(poly: Pt[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!, [xj, yj] = poly[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
