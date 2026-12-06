import { makeLayout, type Layout } from './layout.ts';

// A cluster's position is where its picture origin sits, so piece p draws at position + p's cell.
// Two clusters line up exactly when their positions match, and members can never drift.
export interface Cluster {
  id: number;
  x: number;
  y: number;
  members: number[];
  /** Set on the board; it no longer moves. */
  locked: boolean;
}

export interface ReleaseResult {
  /** Cluster that now holds the released pieces. */
  cluster: Cluster;
  /** Number of clusters absorbed. */
  joined: number;
  /** The release placed pieces on the board. */
  set: boolean;
}

export class ClusterTable {
  readonly clusters = new Map<number, Cluster>();
  private readonly owner: number[] = [];

  readonly rows: number;
  readonly cols: number;
  readonly tolerance: number;
  readonly layout: Layout;
  /** Pieces that never join anything: fakes. */
  apart: ReadonlySet<number> = new Set();
  /** Pieces in a hand, which nothing joins while two play. */
  aloft: (piece: number) => boolean = () => false;
  /** The id the next group taken apart gets: past every piece, so ids never repeat. */
  private fresh: number;

  constructor(rows: number, cols: number, positions: ReadonlyArray<readonly [number, number]>, tolerance = 0.22, layout: Layout = makeLayout(rows, cols)) {
    this.rows = rows;
    this.cols = cols;
    this.tolerance = tolerance;
    this.layout = layout;
    this.fresh = rows * cols;
    for (const p of layout.cells) {
      const [x, y] = positions[p]!;
      this.clusters.set(p, { id: p, x, y, members: [p], locked: false });
      this.owner[p] = p;
    }
  }

  /** Every group as it lies, and the next id, for a round kept mid-level. */
  snapshot(): { groups: Cluster[]; fresh: number } { return { groups: [...this.clusters.values()].map((c) => ({ ...c, members: [...c.members] })), fresh: this.fresh }; }
  restore(s: { groups: Cluster[]; fresh: number }): void {
    this.clusters.clear();
    for (const c of s.groups) { this.clusters.set(c.id, { ...c, members: [...c.members] }); for (const p of c.members) this.owner[p] = c.id; }
    this.fresh = s.fresh;
  }

  clusterOf(piece: number): Cluster {
    return this.clusters.get(this.owner[piece]!)!;
  }

  neighbours(p: number): number[] {
    return this.layout.neighbours(p);
  }

  move(cluster: Cluster, x: number, y: number): void {
    if (cluster.locked) return;
    cluster.x = x;
    cluster.y = y;
  }

  /** Joins and board snapping are only ever evaluated here, so sweeping a piece around reveals nothing. */
  release(start: Cluster): ReleaseResult {
    let cluster = start, joined = 0, set = false;
    for (;;) {
      if (!cluster.locked && Math.hypot(cluster.x, cluster.y) <= this.tolerance) {
        cluster.x = 0;
        cluster.y = 0;
        cluster.locked = true;
        set = true;
      }
      const other = this.joinable(cluster);
      if (!other) return { cluster, joined, set };
      if (other.locked) set = true;
      cluster = this.merge(cluster, other);
      joined++;
    }
  }

  /** Takes a piece out of its group, set or not, to lie alone at x, y. The rest of the group stays as it is. */
  detach(p: number, x: number, y: number): Cluster {
    const from = this.clusterOf(p), alone: Cluster = { id: this.fresh++, x, y, members: [p], locked: false };
    from.members.splice(from.members.indexOf(p), 1);
    if (!from.members.length) this.clusters.delete(from.id);
    this.clusters.set(alone.id, alone);
    this.owner[p] = alone.id;
    return alone;
  }

  get complete(): boolean {
    for (const c of this.clusters.values()) if (!c.locked) return false;
    return true;
  }

  private joinable(cluster: Cluster): Cluster | null {
    let best: Cluster | null = null, bestDistance = this.tolerance;
    for (const p of cluster.members)
      for (const q of this.neighbours(p)) {
        const other = this.clusterOf(q);
        if (other === cluster || this.apart.has(p) || this.apart.has(q) || this.aloft(q)) continue;
        const d = Math.hypot(other.x - cluster.x, other.y - cluster.y);
        if (d <= bestDistance) {
          bestDistance = d;
          best = other;
        }
      }
    return best;
  }

  /** The locked cluster keeps its place; otherwise the larger one does. */
  private merge(a: Cluster, b: Cluster): Cluster {
    const keep = a.locked !== b.locked ? (a.locked ? a : b) : a.members.length > b.members.length ? a : b;
    const gone = keep === a ? b : a;
    for (const p of gone.members) this.owner[p] = keep.id;
    keep.members.push(...gone.members);
    this.clusters.delete(gone.id);
    return keep;
  }
}
