import { describe, expect, it } from 'vitest';
import { CUTS, makeCut, makeRng, TAB_REACH, type Pt } from '../src/core/cut';
import { ClusterTable } from '../src/core/clusters';

const area = (p: Pt[]) => p.reduce((a, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]!; return a + (x * v - u * y) / 2; }, 0);
const cross = (a: Pt, b: Pt, c: Pt) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const intersects = (a: Pt, b: Pt, c: Pt, d: Pt) => cross(a, b, c) * cross(a, b, d) < -1e-18 && cross(c, d, a) * cross(c, d, b) < -1e-18;

describe('cut', () => {
  it.each(CUTS)('%s is valid over random cuts: areas tile the board, tabs stay in reach, neighbours share edges', { timeout: 30000 }, (style) => {
    for (let seed = 0; seed < 150; seed++) {
      const cut = makeCut(4, 6, seed, undefined, style);
      expect(cut.polygons.reduce((a, p) => a + area(p), 0)).toBeCloseTo(24, 9);
      cut.polygons.forEach((poly, p) => {
        const r = Math.floor(p / 6), c = p % 6;
        expect(area(poly)).toBeGreaterThan(0.5);
        expect(poly.every(([x, y]) => x >= c - TAB_REACH && x <= c + 1 + TAB_REACH && y >= r - TAB_REACH && y <= r + 1 + TAB_REACH)).toBe(true);
        const keys = (q: number) => new Set(cut.outlines[q]!.map(String));
        // Every point of a tabbed edge is shared exactly with its neighbour: 19 of them on the classic cut, never fewer than 13.
        for (const q of [c < 5 ? p + 1 : -1, r < 3 ? p + 6 : -1])
          if (q >= 0) { const k = keys(q); expect([...keys(p)].filter((s) => k.has(s)).length).toBeGreaterThanOrEqual(style === 'classic' ? 19 : 13); }
      });
    }
  });
  it.each(CUTS)('%s never self-intersects', { timeout: 30000 }, (style) => {
    for (let seed = 0; seed < 20; seed++)
      for (const poly of makeCut(4, 6, seed, undefined, style).polygons)
        for (let i = 0; i < poly.length - 1; i++) for (let j = i + 2; j < poly.length - 1; j++)
          if (intersects(poly[i]!, poly[i + 1]!, poly[j]!, poly[j + 1]!)) throw new Error(`seed ${seed} segments ${i},${j}`);
  });
  it('is deterministic', () => expect(makeCut(4, 6, 9)).toEqual(makeCut(4, 6, 9)));
});

const far = (n: number) => Array.from({ length: n }, (_, p): [number, number] => [100 + p * 10, 50]);

describe('clusters', () => {
  it('reaches the same final layout in any join order', () => {
    for (let seed = 0; seed < 200; seed++) {
      const rng = makeRng(seed), t = new ClusterTable(4, 6, far(24));
      for (let guard = 0; t.clusters.size > 1; guard++) {
        if (guard > 5000) throw new Error('stuck');
        const p = Math.floor(rng() * 24), ns = t.neighbours(p), q = ns[Math.floor(rng() * ns.length)]!;
        const a = t.clusterOf(p), b = t.clusterOf(q);
        if (a === b) continue;
        t.move(a, b.x + (rng() - 0.5) * 0.2, b.y + (rng() - 0.5) * 0.2);
        expect(t.release(a).joined).toBeGreaterThan(0);
      }
      const c = t.clusterOf(0);
      expect(new Set(c.members).size).toBe(24);
      expect(t.complete).toBe(false);
      t.move(c, 0.1, -0.1);
      expect(t.release(c).set).toBe(true);
      expect(t.complete).toBe(true);
      expect([c.x, c.y]).toEqual([0, 0]);
    }
  });
  it('does not join non-neighbours or pieces outside tolerance', () => {
    const t = new ClusterTable(4, 6, far(24)), a = t.clusterOf(0);
    t.move(a, t.clusterOf(8).x, t.clusterOf(8).y);
    expect(t.release(a).joined).toBe(0);
    t.move(a, t.clusterOf(1).x + 0.23, t.clusterOf(1).y);
    expect(t.release(a).joined).toBe(0);
  });
  it('does not move set clusters, and moving alone never joins', () => {
    const t = new ClusterTable(4, 6, far(24)), a = t.clusterOf(0);
    t.move(a, 0, 0);
    expect(a.locked).toBe(false);
    t.release(a);
    t.move(a, 5, 5);
    expect([a.x, a.y, a.locked]).toEqual([0, 0, true]);
  });
  it('joining a piece to the board through a neighbour locks it there', () => {
    const t = new ClusterTable(4, 6, far(24));
    t.move(t.clusterOf(0), 0, 0); t.release(t.clusterOf(0));
    t.move(t.clusterOf(1), 0.15, 0.1);
    const r = t.release(t.clusterOf(1));
    expect(r.set && r.cluster.locked && r.cluster.members.length === 2).toBe(true);
  });
});
