// Which cells of the grid exist. A piece keeps the number row × cols + col even when the board has holes.
export interface Layout {
  readonly rows: number;
  readonly cols: number;
  /** The cells that exist, in reading order. */
  readonly cells: readonly number[];
  has(p: number): boolean;
  neighbours(p: number): number[];
  /** Straight outside edges, as [top, right, bottom, left]. */
  edges(p: number): [boolean, boolean, boolean, boolean];
  isBorder(p: number): boolean;
  /** Two straight edges that meet. */
  isCorner(p: number): boolean;
  /** The cell under a point, or -1. */
  inside(x: number, y: number): number;
}

export function makeLayout(rows: number, cols: number, mask: (r: number, c: number) => boolean = () => true): Layout {
  const on = Array.from({ length: rows * cols }, (_, p) => mask(Math.floor(p / cols), p % cols));
  const at = (r: number, c: number): number => (r >= 0 && c >= 0 && r < rows && c < cols && on[r * cols + c] ? r * cols + c : -1);
  const around = (p: number) => { const r = Math.floor(p / cols), c = p % cols; return [at(r - 1, c), at(r, c + 1), at(r + 1, c), at(r, c - 1)] as const; };
  const edges = (p: number) => around(p).map((q) => q < 0) as [boolean, boolean, boolean, boolean];
  return {
    rows, cols,
    cells: on.flatMap((yes, p) => (yes ? [p] : [])),
    has: (p) => !!on[p],
    neighbours: (p) => { const [n, e, s, w] = around(p); return [n, s, w, e].filter((q) => q >= 0); },
    edges,
    isBorder: (p) => edges(p).some(Boolean),
    isCorner: (p) => edges(p).some((e, i, a) => e && a[(i + 1) % 4]),
    inside: (x, y) => at(Math.floor(y), Math.floor(x)),
  };
}

export type Shape = 'rect' | 'frame' | 'cross' | 'steps' | 'tondo' | 'arch' | 'fan' | 'lozenge' | 'triptych';
export const SHAPE_NAMES: Record<Shape, string> = { rect: 'Rectangle', frame: 'Frame', cross: 'Cross', steps: 'Staircase', tondo: 'Tondo', arch: 'Arch', fan: 'Fan', lozenge: 'Lozenge', triptych: 'Triptych' };
/** Odd boards in two sizes; `#` is a cell. */
export const MASKS: Record<Exclude<Shape, 'rect'>, readonly [readonly string[], readonly string[]]> = {
  frame: [['######', '######', '##..##', '##..##', '######', '######'], ['########', '########', '##....##', '##....##', '##....##', '########', '########']],
  cross: [['..##..', '..##..', '######', '######', '..##..', '..##..'], ['..###..', '..###..', '#######', '#######', '#######', '..###..', '..###..']],
  steps: [['##....', '####..', '######', '######', '..####', '....##'], ['####....', '######..', '########', '########', '..######', '....####']],
  tondo: [['..###..', '.#####.', '#######', '#######', '.#####.', '..###..'], ['..#####..', '.#######.', '#########', '#########', '#########', '.#######.', '..#####..']],
  arch: [['..##..', '.####.', '######', '######', '######', '######'], ['..####..', '.######.', '########', '########', '########', '########', '########']],
  fan: [['..####..', '.######.', '########', '###..###', '##....##'], ['...####...', '.########.', '##########', '##########', '####..####', '###....###']],
  lozenge: [['..##..', '.####.', '######', '######', '.####.', '..##..'], ['...##...', '..####..', '.######.', '########', '########', '.######.', '..####..', '...##...']],
  // Three panels that never touch: each is a level.
  triptych: [['##.###.##', '##.###.##', '##.###.##', '##.###.##'], ['##.####.##', '##.####.##', '##.####.##', '##.####.##', '##.####.##', '##.####.##']],
};
export function shapeLayout(shape: Exclude<Shape, 'rect'>, large = false): Layout {
  const m = MASKS[shape][large ? 1 : 0];
  return makeLayout(m.length, m[0]!.length, (r, c) => m[r]![c] === '#');
}
