// The tutorial, played like the first act of a campaign: three paintings. The first teaches placing, joining and fitting
// fast; the second the bonus pieces; then the shop, and the start of an act, with a clock, a goal and its boss's rule.
// Players learn by doing: each step is one thing to do, with its target on the table and one short line. Anything done
// at any time counts (src/core/teach.ts), the table is dealt so the step can be done, and no button has to be pressed.
import type { Cluster } from './core/clusters';
import { GRADES, type GameEvent, type Grade, type Round } from './core/round';
import { blocks, Lessons, LESSONS, line, MARKS, marked, need, nudge, partners, TITLES, type LessonId, type Nudge } from './core/teach';
import { touch } from './device';
import type { TableView } from './view/table';

export interface Part { title: string; /** For the title's tutorial menu. */ about: string; art: string; rows: number; cols: number; /** Seconds on the clock; 0 for none. */ time: number; target: number; lessons: readonly LessonId[] }

/** The three paintings. The third is the start of an act whose boss is the Crows. */
export const PARTS: readonly Part[] = [
  { title: 'First strokes', about: 'Placing, joining, and fitting fast', art: 'water-pitcher', rows: 3, cols: 4, time: 0, target: Infinity, lessons: LESSONS[0]! },
  { title: 'Bonus pieces', about: 'The Splash, the Stroke and the Swatch', art: 'sunflowers', rows: 4, cols: 5, time: 0, target: Infinity, lessons: LESSONS[1]! },
  { title: 'An act begins', about: 'The shop, then a painting with a rule, a clock and a goal', art: 'wheat-field', rows: 4, cols: 5, time: 120, target: 1000, lessons: LESSONS[2]! },
];
/** The act the third painting begins, and the strength of its rule there: a practice painting's. */
export const ACT_BOSS = 'crows', ACT_STRENGTH = 0.5;

/** The names of the speed bonus, as the guide gives them. */
export const GRADE_NAMES: Record<Exclude<Grade, ''>, string> = { masterstroke: 'Masterstroke', brilliant: 'Brilliant', quick: 'Quick' };
/** The speed bonus in a line: names, times and paint. */
export const speedLine = (): string => GRADES.map(([s, g, paint]) => `<b>${GRADE_NAMES[g as Exclude<Grade, ''>]}</b> within ${s}s, +${paint} paint`).reverse().join('; ');

const num = (v: number) => (Number.isInteger(v) ? v.toLocaleString('en') : v.toFixed(1));
/** Seconds with nothing done before the hand shows the step again. */
export const IDLE = 20;
/** The same, on steps that are hard to guess from the table alone: building the block, and using a supply. */
export const IDLE_HARD = 6;

export interface TutorHost {
  /** Every step of this painting is done. */
  done: () => void;
  /** Puts out a new board, because this one has nothing left to show the step with. */
  redeal: () => void;
  /** Uses the first supply held, for Show me. */
  supply: () => void;
  /** Supplies held. */
  supplies: () => number;
}
const $ = (id: string) => document.getElementById(id)!;
const replay = (el: Element | null, cls: string) => { if (!el) return; el.classList.remove(cls); void (el as HTMLElement).offsetWidth; el.classList.add(cls); };

export class Tutor {
  done = false;
  readonly part: number;
  /** What the player has shown they know. */
  private readonly lessons: Lessons;
  get known(): ReadonlySet<LessonId> { return this.lessons.known; }
  /** A word after a slip, or praise, under the step's line, and until when. */
  private note = '';
  private notes = 0;
  private waiting = false; // for a new board or a bonus mark
  /** Lessons whose hand has been shown. */
  private readonly shown = new Set<LessonId>();
  /** When the player last did anything. */
  private last = performance.now();
  private readonly idle: number;
  private readonly hand: HTMLElement;
  private handGoing: Animation | null = null;
  private readonly view: TableView;
  private readonly round: Round;
  private readonly host: TutorHost;
  private readonly touched = () => { this.last = performance.now(); this.stopHand(); };

  constructor(view: TableView, round: Round, part: number, host: TutorHost) {
    this.view = view;
    this.round = round;
    this.part = part;
    this.lessons = new Lessons(part);
    this.host = host;
    $('coach-next').onclick = () => { this.show(); };
    document.body.classList.add('coached');
    document.body.dataset.part = String(part + 1);
    this.hand = document.getElementById('hand') ?? document.body.appendChild(Object.assign(document.createElement('div'), { id: 'hand', ariaHidden: 'true' }));
    this.hand.hidden = true;
    addEventListener('pointerdown', this.touched, true);
    addEventListener('keydown', this.touched, true);
    this.idle = window.setInterval(() => this.tick(), 250);
    this.refresh();
  }
  /** The lesson shown. Null once all are learned. */
  get id(): LessonId | null { return this.lessons.id; }

  /** Reacts to what the player just did. */
  see(events: GameEvent[]): void {
    if (this.done) return;
    const before = this.id, outline = this.outlined();
    let slip: Nudge | null = null, praise = '';
    this.last = performance.now();
    for (const e of events) {
      if (e.type === 'mistake' && !e.forgiven && !e.forgery) slip = 'miss';
      else if (e.type === 'taken') slip = 'crow';
      else if (e.type === 'slam') {
        replay(document.getElementById('ticket'), 'taught'); // the score card shows how it counted
        if (this.part === 0) praise = `<b>+${num(e.gained)}</b>: ${num(e.chips)} paint × ${num(e.mult)}.`;
        const kinds = before ? MARKS[before] : undefined;
        if (kinds && !e.blasts.some((b) => kinds.includes(b.kind))) slip = 'mark';
        else if (before === 'block' && e.size < 4) slip = 'early'; // placed before the block was built
      }
      if (this.lessons.see([e]).includes('quick') && 'grade' in e && e.grade) praise = `That was ${e.grade === 'masterstroke' ? 'a ' : ''}<b>${GRADE_NAMES[e.grade as Exclude<Grade, ''>]}</b>!`;
    }
    if (!events.length && before && this.drags(before)) slip = 'park';
    if (this.complete()) return;
    const said = slip ? nudge(slip, { outline }) : null;
    if (said) this.say(said, 4);
    else if (praise) this.say(praise, 3);
    else if (events.length) this.note = ''; // a good move clears the last slip
    if (this.id !== before) { replay($('coach'), 'yes'); this.stopHand(); }
    else if (slip === 'miss' || slip === 'park' || slip === 'mark' || slip === 'early') this.view.after(0.4, () => this.showHand());
    else if (before === 'block' && events.some((e) => e.type === 'join')) this.view.after(0.5, () => { if (this.id === 'block') this.showHand(); }); // the next join of the block
    this.refresh();
  }
  /** A supply was used. */
  used(): void { if (this.done) return; this.lessons.used(); if (!this.complete()) this.refresh(); }

  /** A new board is out. Loading it dropped whatever was waited for. */
  fresh(): void { this.waiting = false; this.note = ''; this.refresh(); }

  finish(): void {
    this.done = true;
    this.view.hint = [];
    this.view.aim = null;
    this.stopHand();
    clearInterval(this.idle);
    removeEventListener('pointerdown', this.touched, true);
    removeEventListener('keydown', this.touched, true);
    document.body.classList.remove('coached');
    delete document.body.dataset.step;
    delete document.body.dataset.part;
    $('coach').hidden = true;
  }

  /** Everything learned: the painting's lessons are over. */
  private complete(): boolean {
    if (this.id) return false;
    this.finish();
    this.host.done();
    return true;
  }
  private say(html: string, seconds: number): void {
    this.note = html;
    const n = ++this.notes;
    this.view.after(seconds, () => { if (!this.done && n === this.notes) { this.note = ''; this.draw(); } });
  }

  // ---- where each step points

  /** Lessons done by dragging a piece somewhere. */
  private drags(id: LessonId): boolean { return id !== 'supply'; }
  /** The yellow outline is on the table. */
  private outlined(): boolean { return !this.done && !!this.aim(null); }

  /** The clearest loose neighbour to join a cluster to, on the table. */
  private partner(c: Cluster, within?: ReadonlySet<number>): { to: Cluster; cost: number } | null {
    let best: { to: Cluster; cost: number } | null = null;
    for (const to of partners(this.round, c, within)) {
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
  /** Where to join: the clearest pair, starting from what is held if it will do. */
  private joinAim(mine: Cluster | null): { cluster: Cluster; x: number; y: number } | null {
    const pairs = (mine && this.partner(mine) ? [mine] : this.round.loose()).flatMap((c) => { const b = this.partner(c); return b ? [{ c, ...b }] : []; });
    const best = pairs.sort((a, b) => a.cost - b.cost)[0];
    return best ? { cluster: best.c, x: best.to.x, y: best.to.y } : null;
  }
  /** The 2×2 block to build. */
  private block(): Cluster[] | null { return blocks(this.round)[0] ?? null; }

  /** The cluster this step is about, and where it goes. Follows whatever is held, if that will do. */
  private aim = (held: Cluster | null): { cluster: Cluster; x: number; y: number } | null => {
    const id = this.id;
    if (this.done || this.view.blocked || !id || !this.drags(id)) return null;
    const loose = this.round.loose(), mine = held && !held.locked ? held : null;
    if (id === 'join') return this.joinAim(mine);
    if (id === 'palette') {
      const joined = mine && mine.members.length > 1 ? mine : loose.find((x) => x.members.length > 1);
      return joined ? { cluster: joined, x: 0, y: 0 } : this.joinAim(mine); // none left: join two first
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
      const c = mine?.members.some((p) => kinds.includes(this.round.specials.get(p)!)) ? mine : marked(this.round, kinds);
      return c ? { cluster: c, x: 0, y: 0 } : null;
    }
    const c = mine ?? [...loose].sort((a, b) => b.members.length - a.members.length)[0];
    return c ? { cluster: c, x: 0, y: 0 } : null;
  };
  /** What glows: the cluster to move, and the one to join it to. */
  private glowing(to: { cluster: Cluster; x: number; y: number } | null): number[] {
    if (!to) return [];
    if (this.id === 'block') return this.block()?.flatMap((c) => c.members) ?? [];
    if (to.x !== 0 || to.y !== 0) return [...to.cluster.members, ...(this.partner(to.cluster)?.to.members ?? [])]; // a join
    return [...to.cluster.members];
  }

  /** Any order of play is allowed, so what is shown always follows from the table as it is. */
  refresh(): void {
    if (this.done) return;
    const { round, view } = this;
    this.lessons.look(round, this.host.supplies()); // a join made by hand or by Show me; no supply to use
    if (this.complete()) return;
    view.aim = this.aim;
    if (!round.complete) this.unstick();
    view.hint = this.glowing(this.aim(null));
    this.draw();
    const id = this.id!;
    if (!this.shown.has(id) && (this.aim(null) || id === 'supply')) { this.shown.add(id); view.after(0.9, () => { if (this.id === id) this.showHand(); }); }
  }

  /** The table is dealt what the step needs: a bonus mark, or a new board. */
  private unstick(): void {
    const { round, view } = this, id = this.id!, needs = need(round, id, this.host.supplies());
    if ((needs !== 'mark' && needs !== 'board') || this.waiting) return;
    this.waiting = true;
    view.after(0.7, () => {
      this.waiting = false;
      if (this.done || round.complete || this.id !== id) return;
      if (view.blocked) { this.unstick(); return; } // a slow reveal can still be blocking when the check comes due
      const now = need(round, id, this.host.supplies());
      if (now === 'mark' && view.apply(() => round.grant(MARKS[id]![0]!))) { this.refresh(); return; } // the mark is shown by the table
      if (now === 'mark' || now === 'board') this.host.redeal();
    });
  }

  /** Does the step for the player. Never needed: playing does the same. */
  private show(): void {
    const id = this.id;
    if (this.done || this.view.blocked || !id) return;
    if (id === 'supply') { this.host.supply(); return; }
    this.stopHand();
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

  // ---- the hand: shows the drag, the first time, after a slip, and when nothing has been done for a while

  private tick(): void {
    if (this.done) return;
    if (!$('coach').hidden && $('coach').dataset.outline !== String(this.outlined())) this.draw(); // a board dealt, a piece taken: the line follows
    if (performance.now() - this.last < (this.id === 'block' || this.id === 'supply' ? IDLE_HARD : IDLE) * 1000) return;
    this.last = performance.now();
    this.showHand();
  }
  private showHand(): void {
    const to = this.aim(null), id = this.id;
    if (id === 'supply') { this.tapHand(); return; } // nothing to drag: the hand taps the supply
    if (!to || !id || this.view.blocked || this.round.complete || !$('overlay').hidden || document.querySelector('dialog[open]')) return;
    const { view, round } = this, p = to.cluster.members[0]!, cols = round.layout.cols, r = view.canvasRect, px = view.cellPx;
    const from = view.screen(p), dest = { x: r.x + (to.x + (p % cols) + 0.5) * px, y: r.y + (to.y + Math.floor(p / cols) + 0.5) * px };
    if (![from.x, from.y, dest.x, dest.y].every(Number.isFinite)) return;
    this.stopHand();
    const h = this.hand, still = document.body.classList.contains('calm'), at = (q: { x: number; y: number }, s = 1) => `translate(${Math.round(q.x)}px, ${Math.round(q.y)}px) scale(${s})`;
    h.hidden = false;
    this.handGoing = still
      ? h.animate([{ transform: at(from), opacity: 0 }, { transform: at(from), opacity: 1, offset: 0.15 }, { transform: at(from), opacity: 1, offset: 0.45 }, { transform: at(dest), opacity: 1, offset: 0.55 }, { transform: at(dest), opacity: 1, offset: 0.85 }, { transform: at(dest), opacity: 0 }], { duration: 2200 })
      : h.animate([{ transform: at(from, 1.25), opacity: 0 }, { transform: at(from, 1), opacity: 1, offset: 0.18 }, { transform: at(from, 0.85), opacity: 1, offset: 0.28 }, { transform: at(dest, 0.85), opacity: 1, offset: 0.72, easing: 'ease-in-out' }, { transform: at(dest, 1.1), opacity: 1, offset: 0.82 }, { transform: at(dest, 1.1), opacity: 0 }], { duration: 1800, easing: 'ease-out' });
    h.dataset.at = id;
    this.handGoing.onfinish = () => { h.hidden = true; this.handGoing = null; };
  }
  /** The hand comes down on the first supply and taps it. */
  private tapHand(): void {
    const chip = document.querySelector<HTMLElement>('#boosters .chip');
    replay(chip, 'taught');
    if (!chip || this.view.blocked || this.round.complete || !$('overlay').hidden || document.querySelector('dialog[open]')) return;
    const r = chip.getBoundingClientRect();
    if (!r.width) return;
    this.stopHand();
    const h = this.hand, at = { x: r.left + r.width / 2, y: r.top + r.height / 2 }, still = document.body.classList.contains('calm');
    const t = (dy: number, s: number) => `translate(${Math.round(at.x)}px, ${Math.round(at.y + dy)}px) scale(${s})`;
    h.hidden = false;
    this.handGoing = still
      ? h.animate([{ transform: t(0, 1), opacity: 0 }, { transform: t(0, 1), opacity: 1, offset: 0.2 }, { transform: t(0, 1), opacity: 1, offset: 0.8 }, { transform: t(0, 1), opacity: 0 }], { duration: 1800 })
      : h.animate([{ transform: t(-50, 1.2), opacity: 0 }, { transform: t(-10, 1), opacity: 1, offset: 0.3 }, { transform: t(0, 0.75), opacity: 1, offset: 0.42 }, { transform: t(-6, 1), opacity: 1, offset: 0.54 }, { transform: t(0, 0.75), opacity: 1, offset: 0.66 }, { transform: t(-6, 1), opacity: 1, offset: 0.78 }, { transform: t(-6, 1), opacity: 0 }], { duration: 1900, easing: 'ease-out' });
    h.dataset.at = 'supply';
    this.handGoing.onfinish = () => { h.hidden = true; this.handGoing = null; };
  }
  private stopHand(): void { this.handGoing?.cancel(); this.handGoing = null; this.hand.hidden = true; }

  /** The block as four small squares: those already joined together are filled. */
  private quad(): string {
    const cs = this.block();
    if (!cs) return '';
    const cells = [...new Set(cs.flatMap((c) => c.members))].sort((a, b) => a - b), big = [...cs].sort((a, b) => b.members.length - a.members.length)[0]!;
    const on = big.members.length > 1 ? big.members.length : 0;
    return `<span class="quad" role="img" aria-label="${on} of 4 joined">${cells.map((p) => `<i class="${on && big.members.includes(p) ? 'on' : ''}"></i>`).join('')}</span>`;
  }
  private draw(): void {
    const el = $('coach'), id = this.id;
    if (!id) return;
    const lessons = LESSONS[this.part]!, at = lessons.indexOf(id), outline = this.outlined();
    el.hidden = false;
    $('coach-dots').innerHTML = lessons.map((l, i) => `<i class="${this.known.has(l) ? 'past' : i === at ? 'now' : ''}"></i>`).join('');
    $('coach-title').textContent = TITLES[id];
    if (id === 'block') $('coach-title').insertAdjacentHTML('beforeend', this.quad()); // beside the title, so the line keeps its room
    $('coach-part').textContent = `Painting ${this.part + 1} of ${PARTS.length}: ${PARTS[this.part]!.title}`;
    const said = line(id, { outline, joined: this.round.loose().some((c) => c.members.length > 1), desktop: !touch(), target: this.round.spec.target });
    const note = this.note && (outline || !/outline|glow/i.test(this.note)) ? this.note : ''; // said while the outline was there
    $('coach-text').innerHTML = `${said}${note ? `<em>${note}</em>` : ''}`;
    $('coach-next').textContent = 'Show me';
    el.dataset.outline = String(outline);
    document.body.dataset.step = id;
  }
}
