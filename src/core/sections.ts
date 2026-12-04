// Splits a painting into three sections, so that every level has pieces that can be told apart.
import { makeRng } from './cut.ts';
import type { Layout } from './layout.ts';

/** Share of the pieces in each level. */
export const SHARES = [0.3, 0.3, 0.4] as const;
export function sizes(n: number): [number, number, number] {
  const a = Math.round(n * SHARES[0] - 0.01), b = Math.round(n * SHARES[1] + 0.01);
  return [a, b, n - a - b];
}
export function connected(layout: Layout, cells: readonly number[]): boolean {
  if (!cells.length) return false;
  const left = new Set(cells), stack = [cells[0]!];
  left.delete(cells[0]!);
  while (stack.length) for (const q of layout.neighbours(stack.pop()!)) if (left.delete(q)) stack.push(q);
  return left.size === 0;
}

/** The parts of a board that never touch, the smaller ones first. Most boards are one. */
export function islands(layout: Layout): number[][] {
  const left = new Set(layout.cells), out: number[][] = [];
  for (const p of layout.cells) {
    if (!left.delete(p)) continue;
    const part = [p];
    for (let i = 0; i < part.length; i++) for (const q of layout.neighbours(part[i]!)) if (left.delete(q)) part.push(q);
    out.push(part.sort((a, b) => a - b));
  }
  return out.sort((a, b) => a.length - b.length || a[0]! - b[0]!);
}
/** The pieces in each level of a board split in three. */
export function levelSizes(layout: Layout): number[] {
  const parts = islands(layout);
  return parts.length === 3 ? parts.map((x) => x.length) : sizes(layout.cells.length);
}

const colour = (c: number) => [(c >> 16) & 255, (c >> 8) & 255, c & 255] as const;
export const distance = (a: number, b: number): number => { const x = colour(a), y = colour(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
/** How easy a section reads: the middle piece's distance to its closest lookalike. */
export function readable(cells: readonly number[], d: (a: number, b: number) => number): number {
  const near = cells.map((p) => Math.min(...cells.filter((q) => q !== p).map((q) => d(p, q)))).sort((a, b) => a - b);
  return near[Math.floor(near.length / 2)] ?? 0;
}

/** Swaps cells between touching sections while the dullest section gets more readable and all stay in one piece. */
export function fittedSections(layout: Layout, colors: readonly number[], seed: number, rounds = 1200): number[][] {
  const parts = islands(layout);
  if (parts.length === 3) return parts;
  const rng = makeRng(seed ^ 0x51ce), size = sizes(layout.cells.length), memo = new Map<number, number>();
  const d = (a: number, b: number) => { const k = Math.min(a, b) * 4096 + Math.max(a, b); let v = memo.get(k); if (v === undefined) memo.set(k, (v = distance(colors[a] ?? 0, colors[b] ?? 0))); return v; };
  const score = (s: number[][]) => Math.min(...s.map((c) => readable(c, d)));
  let best: number[][] | null = null, bestScore = -1;
  for (let start = 0; start < 12; start++) {
    const cols = start % 2 === 0, flip = start % 4 > 1;
    const order = [...layout.cells].sort((a, b) => {
      const r = Math.floor(a / layout.cols) - Math.floor(b / layout.cols), c = (a % layout.cols) - (b % layout.cols);
      return (cols ? c * 100 + r : r * 100 + c) * (flip ? -1 : 1);
    });
    let now = [order.slice(0, size[0]), order.slice(size[0], size[0] + size[1]), order.slice(size[0] + size[1])];
    if (!now.every((c) => connected(layout, c))) now = grow(layout, size, rng) ?? now;
    if (!now.every((c) => connected(layout, c))) continue;
    let value = score(now);
    for (let i = 0; i < rounds / 4; i++) {
      const a = Math.floor(rng() * 3), b = (a + 1 + Math.floor(rng() * 2)) % 3, A = now[a]!, B = now[b]!;
      const p = A[Math.floor(rng() * A.length)]!, q = B[Math.floor(rng() * B.length)]!;
      const swap = [A.map((x) => (x === p ? q : x)), B.map((x) => (x === q ? p : x))] as const;
      if (!swap.every((c) => connected(layout, c))) continue;
      const next = now.map((c, k) => (k === a ? swap[0] : k === b ? swap[1] : c)), v = score(next);
      if (v >= value || rng() < 0.02) { now = next; value = v; }
      if (value > bestScore) { bestScore = value; best = now; }
    }
    if (value > bestScore) { bestScore = value; best = now; }
  }
  if (!best) throw new Error('No split found');
  return best.map((c) => [...c].sort((x, y) => x - y));
}

/** Grows sections from random starts, for shapes where rows and columns are not in one piece. */
function grow(layout: Layout, size: readonly number[], rng: () => number): number[][] | null {
  for (let tries = 0; tries < 400; tries++) {
    const free = new Set(layout.cells), out: number[][] = [];
    for (let k = 0; k < 2; k++) {
      const from = [...free][Math.floor(rng() * free.size)]!, part = [from];
      free.delete(from);
      while (part.length < size[k]!) {
        const edge = [...new Set(part.flatMap((p) => layout.neighbours(p)).filter((q) => free.has(q)))];
        if (!edge.length) break;
        const pick = edge[Math.floor(rng() * edge.length)]!;
        part.push(pick);
        free.delete(pick);
      }
      out.push(part);
    }
    out.push([...free]);
    if (out.every((c, k) => c.length === size[k] && connected(layout, c))) return out;
  }
  return null;
}

/** Half the border, the other half, then the heart: how people build real puzzles. */
export function outsideIn(layout: Layout): number[][] {
  const mid = [(layout.rows - 1) / 2, (layout.cols - 1) / 2] as const;
  const turn = (p: number) => Math.atan2(Math.floor(p / layout.cols) - mid[0], (p % layout.cols) - mid[1]);
  const border = layout.cells.filter((p) => layout.isBorder(p)).sort((a, b) => turn(a) - turn(b)), half = Math.ceil(border.length / 2);
  return [border.slice(0, half), border.slice(half), layout.cells.filter((p) => !layout.isBorder(p))];
}
