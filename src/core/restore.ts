// Restoration: pieces placed in one-player games ready steps of work on a hung painting.
// Each painting has its own treatments, from a pool, told on its condition report, in a restorer's order: setting and
// tacking first, then cleaning, retouching, finding the details, and a fresh coat of varnish last.
// They change only how it hangs in the gallery. Mend the canvas was a step until v0.85; saves with it done read as restored.

/** Every treatment there is, in the order they are done. */
export const TREATMENTS = ['set', 'tack', 'clean', 'retouch', 'find', 'varnish'] as const;
export type Step = (typeof TREATMENTS)[number];
/** The treatments of paintings begun before v0.94, kept so nothing restored then is undone. */
export const STEPS: readonly Step[] = ['clean', 'find'];
export const STEP_NAMES: Record<Step, string> = { set: 'Set the lifting paint', tack: 'Tack the canvas', clean: 'Clean the varnish', retouch: 'Retouch the losses', find: 'Find the details', varnish: 'Varnish the painting' };
/** What the gallery label says once a step is done. */
export const STEP_MARKS: Record<Step, string> = { set: 'Paint set', tack: 'Tacked', clean: 'Cleaned', retouch: 'Retouched', find: 'Details found', varnish: 'Varnished' };
/** What a condition report notes for each treatment. */
export const STEP_WHY: Record<Step, string> = { set: 'Flakes of paint are lifting and could fall.', tack: 'The canvas has come loose from its stretcher and ripples.', clean: 'The varnish has yellowed and gathered dark crusts.', retouch: 'Small losses where the paint has fallen away.', find: 'Its details are still to be found for the catalogue card.', varnish: 'Once clean it needs a fresh coat of varnish, to bring the colours up and keep the dust off.' };
/** The most treatments a painting can need. */
const MOST = TREATMENTS.length;
/** What a painting may need besides cleaning and finding its details. */
const EXTRAS: readonly Step[] = ['set', 'tack', 'retouch'];
/**
 * A painting's treatments: kept once begun, else drawn from the pool by its seed (a third need only cleaning and the
 * details, the rest one more), and a coat of varnish last. Begun before v0.94: the old two. A plan kept from before the
 * varnish came (v0.101) stays as it was, so nothing restored then is undone.
 */
export function planOf(p: Restoration | undefined, id: string): readonly Step[] {
  if (p?.plan) return p.plan;
  if (p) return STEPS;
  const seed = seedOf(id), extra = seed % 3 === 0 ? null : EXTRAS[(seed >>> 3) % EXTRAS.length]!;
  return TREATMENTS.filter((t) => t === extra || t === 'varnish' || STEPS.includes(t));
}
/** Whether a painting has every step done. */
export const isRestored = (s: RestoreState, id: string): boolean => doneOf(s, id) >= planOf(s.paintings[id], id).length;
/** How far a painting is along: steps done, and its treatments. */
export const workOf = (s: RestoreState, id: string): { done: number; plan: readonly Step[] } => ({ done: doneOf(s, id), plan: planOf(s.paintings[id], id) });
/** Pieces placed for one step to be ready. */
export const PIECES_PER_STEP = 40;
/** Ready steps wait, up to this many; placing more adds nothing until one is used. */
export const MAX_READY = 3;

/** Stable per painting, so its varnish and tear are the same on every visit. */
export const seedOf = (id: string): number => [...id].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7) >>> 0;

export interface Restoration {
  /** Steps done, along its treatments. */
  done: number;
  /** Its treatments, kept from the first step on; missing in saves from before v0.94. */
  plan?: Step[];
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

/** A stored list of treatments, if it is one: known ones, each once, in the pool's order. */
function readPlan(v: unknown): Step[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const plan = TREATMENTS.filter((t) => v.includes(t));
  return plan.length >= 2 && plan.length <= MOST ? plan : undefined;
}

/** A stored value made safe: anything missing or malformed counts as no work done. */
export function readRestore(value: unknown): RestoreState {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return emptyRestore();
  const raw = value as Record<string, unknown>, ready = whole(raw.ready, 0, MAX_READY);
  const paintings: Record<string, Restoration> = {};
  if (raw.paintings && typeof raw.paintings === 'object') {
    for (const [id, p] of Object.entries(raw.paintings as Record<string, unknown>)) {
      const plan = readPlan((p as Restoration | null)?.plan), done = whole((p as Restoration | null)?.done, 0, (plan ?? STEPS).length), details = readDetails((p as Restoration | null)?.details);
      if (done || plan) paintings[id] = { done, ...(plan ? { plan } : {}), ...(details ? { details } : {}) };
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
export const nextStep = (s: RestoreState, id: string): Step | null => planOf(s.paintings[id], id)[doneOf(s, id)] ?? null;
/** Hung paintings with work left, in the order given. */
export const unrestored = (s: RestoreState, hung: readonly string[]): string[] => hung.filter((id) => !isRestored(s, id));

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
  const done = doneOf(s, id), was = s.paintings[id], plan = planOf(was, id);
  if (s.ready < 1 || done >= plan.length) return s;
  const next: Restoration = { done: done + 1, plan: [...plan] };
  const kept = details ?? was?.details;
  if (kept) next.details = kept;
  return { pieces: s.ready >= MAX_READY ? 0 : s.pieces, ready: s.ready - 1, paintings: { ...s.paintings, [id]: next } };
}
