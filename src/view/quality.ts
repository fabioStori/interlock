// How much the screen draws. Full is the whole game; Light draws fewer pixels, smaller pieces and fewer effects, for slow
// devices. Auto starts Full and turns Light on for the rest of the visit when frames stay slow. Nothing here changes play.

export type Graphics = 'auto' | 'full' | 'light';
export const GRAPHICS: readonly Graphics[] = ['auto', 'full', 'light'];

/** What is in force now. The picture and the piece atlas read it when a board is made. */
export const quality: { light: boolean; mode: Graphics } = { light: false, mode: 'auto' };
/** The mode as the painting log keeps it: Full, Light, or Auto and what it chose. */
export const drawnAs = (): string => (quality.mode === 'auto' ? `auto ${quality.light ? 'light' : 'full'}` : quality.mode);

/** Longest side of the piece atlas, and of one piece in it, in texture pixels. */
export const atlasSize = (): { max: number; cell: number } => (quality.light ? { max: 2048, cell: 128 } : { max: 4096, cell: 256 });
/** How much of the prepared picture is kept for drawing: half its sides on Light (cells of up to 128 px, at most 768 across). */
export const pictureSize = (): { scale: number } => ({ scale: quality.light ? 0.5 : 1 });
/** The drawing resolution: up to twice the screen's pixels on Full, the screen's own on Light. */
export const resolutionFor = (light: boolean, ratio: number): number => (light ? 1 : Math.min(2, ratio));

/** Seconds after a board is out before frames count: building it and its first draws are slow everywhere. */
export const SETTLE = 2;
/** Seconds of play Auto averages over. */
export const WINDOW = 3;
/** Average frame, in ms, above which Auto turns Light on. */
export const SLOW_MS = 25;

/** Frame times of one board, for the painting log, and Auto's watch over them. */
export class Pace {
  /** Milliseconds it took to make the board. */
  build = 0;
  /** Milliseconds from starting the board to its first frame drawn: the build, and sending its pictures to the GPU. */
  ready = 0;
  private began = 0;
  private frames = 0;
  private age = 0;
  private sum = 0;
  private count = 0;
  private worst = 0;
  private span = 0;
  private spanCount = 0;
  /** A new board is out. */
  start(buildMs: number): void {
    this.build = Math.round(buildMs);
    this.began = performance.now() - buildMs;
    this.ready = this.frames = this.age = this.sum = this.count = this.worst = this.span = this.spanCount = 0;
  }
  /** Any frame, played or not: the second after a board starts marks the first one drawn. */
  tick(): void {
    if (++this.frames === 2) this.ready = Math.round(performance.now() - this.began);
  }
  /** One frame of play. Returns true when the last WINDOW seconds averaged slower than SLOW_MS. */
  frame(dt: number): boolean {
    this.age += dt;
    if (this.age < SETTLE) return false;
    this.sum += dt;
    this.count++;
    this.worst = Math.max(this.worst, dt);
    this.span += dt;
    this.spanCount++;
    if (this.span < WINDOW) return false;
    const slow = (this.span / this.spanCount) * 1000 > SLOW_MS;
    this.span = this.spanCount = 0;
    return slow;
  }
  /** What the painting log keeps: average and worst frame in ms, and the build time. */
  report(): { frameMs: number; worstMs: number; buildMs: number; readyMs: number; graphics: string } {
    return { frameMs: this.count ? Math.round((this.sum / this.count) * 10000) / 10 : 0, worstMs: Math.round(this.worst * 1000), buildMs: this.build, readyMs: this.ready, graphics: drawnAs() };
  }
}
