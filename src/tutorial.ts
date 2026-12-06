// The tutorial, played like the first act of a campaign: three paintings. The first teaches placing, joining and how a
// placement scores; the second the bonus pieces; then the shop, and the start of an act, with a clock, a goal and its
// boss's rule. Each step is shown on the table, no step can be a dead end, and Next does any step for you.
import type { Cluster } from './core/clusters';
import { GRADES, type GameEvent, type Grade, type Round, type Special } from './core/round';
import { say } from './device';
import type { TableView } from './view/table';

export type StepId = 'place' | 'join' | 'palette' | 'quick' | 'score' | 'finish' | 'block' | 'splash' | 'stroke' | 'swatch' | 'crows' | 'supply' | 'goal';
export interface Part { title: string; /** For the title's tutorial menu. */ about: string; art: string; rows: number; cols: number; /** Seconds on the clock; 0 for none. */ time: number; target: number; steps: readonly StepId[] }

/** The three paintings. The third is the start of an act whose boss is the Crows. */
export const PARTS: readonly Part[] = [
  { title: 'First strokes', about: 'Placing, joining, and how a placement scores', art: 'water-pitcher', rows: 3, cols: 4, time: 0, target: Infinity, steps: ['place', 'join', 'palette', 'quick', 'score', 'finish'] },
  { title: 'Bonus pieces', about: 'The Splash, the Stroke and the Swatch', art: 'sunflowers', rows: 4, cols: 5, time: 0, target: Infinity, steps: ['block', 'splash', 'stroke', 'swatch'] },
  { title: 'An act begins', about: 'The shop, then a painting with a rule, a clock and a goal', art: 'wheat-field', rows: 4, cols: 5, time: 120, target: 1000, steps: ['crows', 'supply', 'goal'] },
];
/** The act the third painting begins, and the strength of its rule there: a practice painting's. */
export const ACT_BOSS = 'crows', ACT_STRENGTH = 0.5;

/** The names of the speed bonus, as the guide gives them. */
export const GRADE_NAMES: Record<Exclude<Grade, ''>, string> = { masterstroke: 'Masterstroke', brilliant: 'Brilliant', quick: 'Quick' };
const limit = (g: Grade) => GRADES.find(([, n]) => n === g)![0];
/** The speed bonus in a line: names, times and paint. */
export const speedLine = (): string => GRADES.map(([s, g, paint]) => `<b>${GRADE_NAMES[g as Exclude<Grade, ''>]}</b> within ${s}s, +${paint} paint`).reverse().join('; ');

const num = (v: number) => v.toLocaleString('en');
interface Step { title: string; text: (r: Round) => string; /** Nothing to do on the table: Next goes on. */ read?: boolean }
const STEPS: Record<StepId, Step> = {
  place: { title: 'Place a piece', text: () => 'Drag the glowing piece onto its outline on the canvas. <b>Placing</b> pieces scores points. While you hold one, words and marks fade so you can see.' },
  join: { title: 'Join two pieces', text: () => 'Stay off the canvas this time: drag the glowing piece to the outline <b>beside the other</b>. A <b>join</b> puts paint on the <b>palette</b>, under the score.' },
  palette: { title: 'Place them together', text: () => 'Now place the joined pieces. A placement scores <b>all the paint on the palette</b>, and each piece after the first raises the <b>multiplier</b>.' },
  quick: { title: 'Be quick', text: () => `Each join or placement soon after the last earns paint: <b>Quick</b> within ${limit('quick')}s, <b>Brilliant</b> within ${limit('brilliant')}s, a <b>Masterstroke</b> within ${limit('masterstroke')}s. Fit two pieces in a row, fast.` },
  score: { read: true, title: 'How a placement scores', text: () => `<b>Paint × multiplier.</b> Paint: the palette, 10 a piece, the speed bonus. Multiplier: the <b>flow</b>, which grows with each fit and dries when you stop, and +1 a piece after the first. ${say('The card beside the score shows your last placement counted.', 'Tap the score to see your last one counted.')}` },
  finish: { title: 'Finish the painting', text: () => 'Place the rest. A wrong drop costs the palette, half the flow and a few seconds; parking a piece on clear table is free.' },
  block: { title: 'Earn a Splash', text: () => '<b>Bonus pieces</b> paint in others for you. For a <b>Splash</b>, join four pieces into a <b>2×2 block</b> beside the canvas, then place the block.' },
  splash: { title: 'Set off the Splash', text: () => 'The Splash mark landed on a loose piece. Place that piece: <b>every piece around its place</b> is painted in, and each adds its paint.' },
  stroke: { title: 'A Stroke', text: (r) => `Every ${r.mods.strokeEvery} joins or placements earn a <b>Stroke</b>. Place the piece with the arrow: it paints in the <b>row or column</b> the arrow points along.` },
  swatch: { title: 'A Swatch', text: () => 'Placing 5 or more pieces at once earns a <b>Swatch</b>. Here is one: place it, and up to 6 pieces that <b>look like it</b> are painted in. Every bonus piece set off adds <b>+2</b> to the multiplier.' },
  crows: { read: true, title: 'The Crows', text: (r) => `This painting’s rule: every ${r.rules.thief ?? 10} seconds a flock crosses the table, then a crow takes a single loose piece back to the box, <b>even the one in your hand</b>. Joined pieces are safe.` },
  supply: { title: 'Use a supply', text: () => `Your supplies are under <b>One use</b>. ${say('Click one, or press its number', 'Tap one')}: each works once.` },
  goal: { title: 'Reach the goal', text: (r) => `Reach <b>${num(r.spec.target)}</b> points before the clock runs out. In a campaign, a missed goal ends it, and once the goal is reached the rest of the painting <b>places itself</b>.` },
};
const MARKS: Partial<Record<StepId, readonly Special[]>> = { splash: ['bomb'], stroke: ['row', 'col'], swatch: ['prism'] };

export interface TutorHost {
  /** Every step of this painting is done. */
  done: () => void;
  /** Puts out a new board, because this one has nothing left to show the step with. */
  redeal: () => void;
  /** Uses the first supply held, for the Next button. */
  supply: () => void;
}
const $ = (id: string) => document.getElementById(id)!;

export class Tutor {
  done = false;
  private step = 0;
  private nudge = '';
  /** Praise for what was just done, before the next step. */
  private cheer = '';
  private waiting = false; // for the board or the brush
  readonly part: number;
  private readonly steps: readonly StepId[];
  private readonly view: TableView;
  private readonly round: Round;
  private readonly host: TutorHost;

  constructor(view: TableView, round: Round, part: number, host: TutorHost) {
    this.view = view;
    this.round = round;
    this.part = part;
    this.steps = PARTS[part]!.steps;
    this.host = host;
    $('coach-next').onclick = () => { this.show(); };
    document.body.classList.add('coached');
    document.body.dataset.part = String(part + 1);
    this.refresh();
  }
  get id(): StepId { return this.steps[this.step]!; }

  /** Reacts to what the player just did. */
  see(events: GameEvent[]): void {
    if (this.done) return;
    const at = this.step;
    this.nudge = '';
    if (events.length) this.cheer = '';
    for (const e of events) {
      if (this.done) return;
      const id = this.id;
      if (e.type === 'mistake') { if (!e.forgiven) this.nudge = 'Not there. Drop it right on the yellow outline.'; }
      else if (e.type === 'join') {
        if (id === 'join') this.next();
        else if (id === 'quick' && e.grade) this.praise(e.grade);
        else if (id === 'place') this.nudge = 'That was a join, which comes next. First, place one on the canvas.';
        else if (id === 'palette') this.nudge = 'Bigger still! Now place them.';
      } else if (e.type === 'slam') {
        const kinds = MARKS[id];
        if (id === 'place') this.next();
        else if (id === 'join') this.nudge = 'That was a placement. This time, join two pieces <b>beside</b> the canvas.';
        else if (id === 'palette') { if (e.size >= 2) this.next(); else this.nudge = 'That was one piece. Place the <b>joined</b> ones together.'; }
        else if (id === 'quick' && e.grade) this.praise(e.grade);
        else if (kinds && e.blasts.some((b) => kinds.includes(b.kind))) this.next();
        else if (kinds) this.nudge = 'Good one, but the piece with the <b>mark</b> is the one to place.';
        else if (id === 'block' && !e.blasts.length && e.size !== 4) this.nudge = 'Good, but a Splash takes a <b>2×2 block</b>: four pieces joined in a square.';
      } else if (e.type === 'special' && id === 'block' && e.kind === 'bomb') this.next();
      else if (e.type === 'target' && this.steps.includes('goal')) { this.step = this.steps.length - 1; this.next(); } // the goal ends it, whatever is left
      else if ((e.type === 'taken' && id === 'crows') || (e.type === 'painting' && id === 'finish')) this.next();
    }
    if (!events.length && !STEPS[this.id].read) this.nudge = this.id === 'join' || this.id === 'block' ? 'Close. Drop it right on the yellow outline, beside the other piece.' : 'Parked: that is free. Drop it right on the yellow outline.';
    if (this.step > at && !this.done) { const el = $('coach'); el.classList.remove('yes'); void el.offsetWidth; el.classList.add('yes'); }
    this.refresh();
  }
  /** A supply was used. */
  used(): void { if (!this.done && this.id === 'supply') { this.next(); this.refresh(); } }

  private praise(g: Grade): void {
    this.next();
    this.cheer = `That was ${g === 'masterstroke' ? 'a ' : ''}<b>${GRADE_NAMES[g as Exclude<Grade, ''>]}</b>! `;
  }
  private next(): void {
    this.step++;
    if (this.step < this.steps.length) return;
    this.step = this.steps.length - 1;
    this.finish();
    this.host.done();
  }

  finish(): void {
    this.done = true;
    this.view.hint = [];
    this.view.aim = null;
    document.body.classList.remove('coached');
    delete document.body.dataset.step;
    delete document.body.dataset.part;
    $('coach').hidden = true;
  }

  // ---- where each step points

  /** The clearest loose neighbour to join a cluster to, on the table. */
  private partner(c: Cluster, within?: ReadonlySet<number>): { to: Cluster; cost: number } | null {
    let best: { to: Cluster; cost: number } | null = null;
    for (const p of c.members) for (const q of this.round.table.neighbours(p)) {
      const to = this.round.table.clusterOf(q);
      if (to === c || to.locked || this.round.hidden(q) || (within && !within.has(q))) continue;
      const cost = this.clutter(c, to);
      if (!best || cost < best.cost) best = { to, cost };
    }
    return best;
  }
  /** How much the spot beside the other cluster is in the way of something, or out of sight. */
  private clutter(c: Cluster, to: Cluster): number {
    const { round, view } = this, { cellPx: px, canvasRect: r, insets } = view, cols = round.layout.cols;
    const others = round.loose().filter((o) => o !== c && o !== to).flatMap((o) => o.members).map((p) => view.screen(p));
    let cost = Math.hypot(to.x - c.x, to.y - c.y) < 0.8 ? 2 : 0; // an outline under the piece itself says nothing
    for (const p of c.members) {
      const x = r.x + (to.x + (p % cols) + 0.5) * px, y = r.y + (to.y + Math.floor(p / cols) + 0.5) * px;
      if (x < insets.left + px / 2 || y < insets.top + px / 2 || x > innerWidth - insets.right - px / 2 || y > innerHeight - insets.bottom - px / 2) cost += 5;
      if (x > r.x - px / 2 && x < r.x + r.w + px / 2 && y > r.y - px / 2 && y < r.y + r.h + px / 2) cost += 3;
      cost += others.filter((o) => Math.hypot(o.x - x, o.y - y) < px * 0.9).length;
    }
    return cost;
  }
  private marked(kinds: readonly Special[]): Cluster | null {
    return this.round.loose().find((c) => c.members.some((p) => kinds.includes(this.round.specials.get(p)!))) ?? null;
  }
  /** The 2×2 block closest to done: four loose places whose clusters lie inside it. */
  private block(): Cluster[] | null {
    const { round } = this, { cols, rows } = round.board;
    let best: { cs: Cluster[]; cost: number } | null = null;
    for (let y = 0; y < rows - 1; y++) for (let x = 0; x < cols - 1; x++) {
      const cells = [y * cols + x, y * cols + x + 1, (y + 1) * cols + x, (y + 1) * cols + x + 1];
      if (!cells.every((p) => round.isLoose(p))) continue;
      const cs = [...new Set(cells.map((p) => round.table.clusterOf(p)))];
      if (cs.some((c) => c.members.some((p) => !cells.includes(p)))) continue;
      const cost = cs.length * 10 + (cs.length > 1 ? Math.min(...cs.map((c) => this.partner(c, new Set(cells))?.cost ?? 99)) : 0);
      if (!best || cost < best.cost) best = { cs, cost };
    }
    return best?.cs ?? null;
  }

  /** The cluster this step is about, and where it goes. Follows whatever is held, if that will do. */
  private aim = (held: Cluster | null): { cluster: Cluster; x: number; y: number } | null => {
    if (this.done || this.view.blocked) return null;
    const id = this.id, loose = this.round.loose(), mine = held && !held.locked ? held : null;
    if (STEPS[id].read && id !== 'crows') return null;
    if (id === 'join') {
      const pairs = (mine && this.partner(mine) ? [mine] : loose).flatMap((c) => { const b = this.partner(c); return b ? [{ c, ...b }] : []; });
      const best = pairs.sort((a, b) => a.cost - b.cost)[0];
      return best ? { cluster: best.c, x: best.to.x, y: best.to.y } : null;
    }
    if (id === 'block') {
      const cs = this.block();
      if (!cs) return null;
      if (cs.length === 1) return { cluster: cs[0]!, x: 0, y: 0 };
      const cells = new Set(cs.flatMap((c) => c.members)), from = mine && cs.includes(mine) ? [mine] : [...cs].sort((a, b) => a.members.length - b.members.length);
      for (const c of from) { const b = this.partner(c, cells); if (b) return { cluster: c, x: b.to.x, y: b.to.y }; }
      return null;
    }
    const kinds = MARKS[id];
    if (kinds) {
      const c = mine?.members.some((p) => kinds.includes(this.round.specials.get(p)!)) ? mine : this.marked(kinds);
      return c ? { cluster: c, x: 0, y: 0 } : null;
    }
    const c = id === 'palette' ? (mine && mine.members.length > 1 ? mine : loose.find((x) => x.members.length > 1))
      : mine ?? [...loose].sort((a, b) => b.members.length - a.members.length)[0];
    return c ? { cluster: c, x: 0, y: 0 } : null;
  };
  /** What glows: the cluster to move, and the one to join it to. */
  private glowing(to: { cluster: Cluster; x: number; y: number } | null): number[] {
    if (!to) return [];
    if (this.id === 'block') return this.block()?.flatMap((c) => c.members) ?? [];
    if (this.id === 'join') return [...to.cluster.members, ...(this.partner(to.cluster)?.to.members ?? [])];
    return [...to.cluster.members];
  }

  /** A new board is out. Loading it dropped whatever was waited for. */
  fresh(): void { this.waiting = false; this.nudge = ''; this.cheer = ''; this.refresh(); }

  /** Any order of play is allowed, so what is shown always follows from the table as it is. */
  refresh(): void {
    if (this.done) return;
    const { round, view } = this;
    if (this.id === 'join' && round.loose().some((c) => c.members.length > 1)) this.step++;
    else if (this.id === 'palette' && !round.loose().some((c) => c.members.length > 1)) this.step--;
    view.aim = this.aim;
    if (!round.complete) this.unstick();
    view.hint = this.glowing(this.aim(null));
    this.draw();
  }

  /** Nothing to join, no block to build, or no mark to place: the table is given what the step needs. */
  private unstick(): void {
    const { round, view } = this, id = this.id, kinds = MARKS[id];
    const need = (id === 'join' || id === 'block' || !!kinds) && !this.aim(null);
    if (!need || this.waiting) return;
    this.waiting = true;
    view.after(0.7, () => {
      this.waiting = false;
      if (this.done || round.complete || view.blocked || this.id !== id || this.aim(null)) return;
      if (kinds && view.apply(() => round.grant(kinds[0]!))) { this.refresh(); return; } // the mark is shown by the table
      this.host.redeal();
    });
  }

  /** Does the step for the player, and so goes on to the next. */
  private show(): void {
    if (this.done || this.view.blocked) return;
    const id = this.id;
    if (STEPS[id].read) { this.cheer = ''; this.next(); this.refresh(); return; }
    if (id === 'supply') { this.host.supply(); return; }
    const move = () => {
      const to = this.aim(null);
      if (!to || this.round.complete) return false;
      this.view.release();
      this.view.onGrab();
      this.view.apply(() => {
        this.round.table.move(to.cluster, to.x, to.y);
        return this.round.drop(to.cluster);
      });
      return true;
    };
    if (move() && id === 'quick' && this.id === 'quick') move(); // two in a row, at once
  }

  private draw(): void {
    const el = $('coach'), id = this.id, s = STEPS[id], n = this.steps.length;
    el.hidden = false;
    $('coach-dots').innerHTML = this.steps.map((_, i) => `<i class="${i < this.step ? 'past' : i === this.step ? 'now' : ''}"></i>`).join('');
    $('coach-title').textContent = s.title;
    $('coach-part').textContent = `Painting ${this.part + 1} of ${PARTS.length}: ${PARTS[this.part]!.title}`;
    $('coach-text').innerHTML = this.nudge ? `<em>${this.nudge}</em>` : this.cheer + s.text(this.round);
    $('coach-next').textContent = s.read ? 'Got it' : this.step === n - 1 && this.part === PARTS.length - 1 ? 'Finish' : 'Show me';
    document.body.dataset.step = id;
  }
}
