// Where each subject is in a painting, drawn once on the uncropped image and read for any cut.
import type { Layout } from './layout.ts';

export type Subject = 'face' | 'tree';
export const SUBJECTS: Subject[] = ['face', 'tree'];
/** Rectangles [column, row, width, height] on a 24 × 18 grid over the whole image; halves are allowed. */
export type MarkRect = readonly [number, number, number, number];
export type Marks = Partial<Record<Subject, MarkRect[]>>;
export const MARK_COLS = 24, MARK_ROWS = 18;
const COVER: Record<Subject, number> = { face: 0.06, tree: 0.18 };
/** Above this share an Eye lights only the fullest cells; below the lower one the painting does not count. */
export const MOST = 0.45, LEAST = 0.1;

/** The part of an image that fills a board, as used when the picture is prepared: cover, centred, a little high. */
export function cropOf(iw: number, ih: number, rows: number, cols: number): { x: number; y: number; w: number; h: number } {
  const cell = Math.min(iw / cols, ih / rows), w = cell * cols, h = cell * rows;
  return { x: (iw - w) / 2, y: (ih - h) * 0.4, w, h };
}

/** The pieces that show a subject. */
export function markedPieces(rects: readonly MarkRect[], subject: Subject, iw: number, ih: number, layout: Layout): number[] {
  const { rows, cols } = layout, k = cropOf(iw, ih, rows, cols), S = 6;
  const hit = (x: number, y: number) => rects.some(([c, r, w, h]) => x >= c && x < c + w && y >= r && y < r + h);
  const cover = layout.cells.map((p) => {
    let n = 0;
    for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) {
      const x = k.x + ((p % cols) + (i + 0.5) / S) / cols * k.w, y = k.y + (Math.floor(p / cols) + (j + 0.5) / S) / rows * k.h;
      if (hit((x / iw) * MARK_COLS, (y / ih) * MARK_ROWS)) n++;
    }
    return { p, n: n / (S * S) };
  });
  return cover.filter((c) => c.n >= COVER[subject]).sort((a, b) => b.n - a.n || a.p - b.p)
    .slice(0, Math.floor(layout.cells.length * MOST)).map((c) => c.p).sort((a, b) => a - b);
}
