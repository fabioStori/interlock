// Restoration: pieces placed in one-player games ready steps of work on a hung painting.
// Each painting has two steps, always in this order. They change only how it hangs in the gallery.
// Mend the canvas was a third step until v0.85; saves with it done read as restored.

export const STEPS = ['clean', 'find'] as const;
export type Step = (typeof STEPS)[number];
export const STEP_NAMES: Record<Step, string> = { clean: 'Clean the varnish', find: 'Find the details' };
/** What the gallery label says once a step is done. */
export const STEP_MARKS: Record<Step, string> = { clean: 'Cleaned', find: 'Details found' };
/** Steps a painting takes to be restored. */
export const RESTORED = STEPS.length;
/** Whether a painting has every step done. */
export const isRestored = (s: RestoreState, id: string): boolean => doneOf(s, id) >= RESTORED;
/** Pieces placed for one step to be ready. */
export const PIECES_PER_STEP = 40;
/** Ready steps wait, up to this many; placing more adds nothing until one is used. */
export const MAX_READY = 3;

/** Stable per painting, so its varnish and tear are the same on every visit. */
export const seedOf = (id: string): number => [...id].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7) >>> 0;

export interface Restoration {
  /** Steps done, 0 to 3. */
  done: number;
  /** The places found in Find the details, as cells of a cols × rows grid. */
  details?: { cols: number; rows: number; cells: number[] };
}
export interface RestoreState {
  /** Pieces placed toward the next ready step. */
  pieces: number;
  ready: number;
  paintings: Record<string, Restoration>;
}

export const emptyRestore = (): RestoreState => ({ pieces: 0, ready: 0, paintings: {} });
const whole = (v: unknown, lo: number, hi: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.floor(v))) : lo);

function readDetails(v: unknown): Restoration['details'] {
  if (!v || typeof v !== 'object') return undefined;
  const d = v as Record<string, unknown>, cols = whole(d.cols, 0, 12), rows = whole(d.rows, 0, 12);
  if (!cols || !rows || !Array.isArray(d.cells)) return undefined;
  const cells = [...new Set(d.cells.filter((c): c is number => Number.isInteger(c) && c >= 0 && c < cols * rows))].slice(0, 3);
  return cells.length ? { cols, rows, cells } : undefined;
}

/** A stored value made safe: anything missing or malformed counts as no work done. */
export function readRestore(value: unknown): RestoreState {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return emptyRestore();
  const raw = value as Record<string, unknown>, ready = whole(raw.ready, 0, MAX_READY);
  const paintings: Record<string, Restoration> = {};
  if (raw.paintings && typeof raw.paintings === 'object') {
    for (const [id, p] of Object.entries(raw.paintings as Record<string, unknown>)) {
      const done = whole((p as Restoration | null)?.done, 0, STEPS.length), details = readDetails((p as Restoration | null)?.details);
      if (done) paintings[id] = details ? { done, details } : { done };
    }
  }
  return { pieces: ready >= MAX_READY ? 0 : whole(raw.pieces, 0, PIECES_PER_STEP - 1), ready, paintings };
}

/** Pieces placed: whole steps become ready, and the rest is kept toward the next. */
export function gain(s: RestoreState, pieces: number): RestoreState {
  if (!Number.isFinite(pieces) || pieces <= 0 || s.ready >= MAX_READY) return s;
  const total = s.pieces + Math.floor(pieces), ready = Math.min(MAX_READY, s.ready + Math.floor(total / PIECES_PER_STEP));
  return { ...s, ready, pieces: ready >= MAX_READY ? 0 : total % PIECES_PER_STEP };
}

/** How far the next step is along, 0 to 1; full while the most steps wait. */
export const share = (s: RestoreState): number => (s.ready >= MAX_READY ? 1 : s.pieces / PIECES_PER_STEP);
export const doneOf = (s: RestoreState, id: string): number => s.paintings[id]?.done ?? 0;
/** The step a painting waits for, or null once it is restored. */
export const nextStep = (s: RestoreState, id: string): Step | null => STEPS[doneOf(s, id)] ?? null;
/** Hung paintings with work left, in the order given. */
export const unrestored = (s: RestoreState, hung: readonly string[]): string[] => hung.filter((id) => doneOf(s, id) < STEPS.length);

/** A grid of near-square places over a painting w × h, about `across` on its long side. */
export function gridFor(w: number, h: number, across: number): { cols: number; rows: number } {
  const wide = w >= h, short = Math.max(2, Math.round((across * Math.min(w, h)) / Math.max(w, h)));
  return wide ? { cols: across, rows: short } : { cols: short, rows: across };
}

/** The `n` places that stand out most (scores: how busy each cell looks), never side by side when that can be helped. */
export function pickDetails(scores: readonly number[], cols: number, n = 3): number[] {
  const order = scores.map((s, i) => [s, i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(([, i]) => i);
  const near = (a: number, b: number) => Math.abs((a % cols) - (b % cols)) <= 1 && Math.abs(Math.floor(a / cols) - Math.floor(b / cols)) <= 1;
  const out: number[] = [];
  for (const i of order) if (out.length < n && !out.some((j) => near(i, j))) out.push(i);
  for (const i of order) if (out.length < n && !out.includes(i)) out.push(i);
  return out;
}

/** A step finished: it uses one ready step. */
export function finish(s: RestoreState, id: string, details?: Restoration['details']): RestoreState {
  const done = doneOf(s, id);
  if (s.ready < 1 || done >= STEPS.length) return s;
  const was = s.paintings[id], next: Restoration = { done: done + 1 };
  const kept = details ?? was?.details;
  if (kept) next.details = kept;
  return { pieces: s.ready >= MAX_READY ? 0 : s.pieces, ready: s.ready - 1, paintings: { ...s.paintings, [id]: next } };
}
