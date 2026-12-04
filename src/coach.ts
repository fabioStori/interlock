// The practice round: four things to do, each shown on the table. Nothing is timed, and no step can be a dead end.
import { COACH_STEPS } from './guide';
import type { Cluster } from './core/clusters';
import type { GameEvent, Round } from './core/round';
import type { TableView } from './view/table';

export interface CoachHost {
  /** All four steps are done. */
  done: () => void;
  /** Puts out a new board, because this one has nothing left to show the step with. */
  redeal: () => void;
}
const $ = (id: string) => document.getElementById(id)!;

export class Coach {
  done = false;
  private step = 0;
  private nudge = '';
  private waiting = false; // for the board or the brush
  private readonly view: TableView;
  private readonly round: Round;
  private readonly host: CoachHost;

  constructor(view: TableView, round: Round, host: CoachHost) {
    this.view = view;
    this.round = round;
    this.host = host;
    $('coach-next').onclick = () => { this.show(); };
    document.body.classList.add('coached');
    this.refresh();
  }

  /** Reacts to what the player just did. */
  see(events: GameEvent[]): void {
    if (this.done) return;
    const at = this.step;
    this.nudge = '';
    for (const e of events) {
      if (e.type === 'mistake') this.nudge = 'Not there. Drop it right on the yellow outline.';
      else if (e.type === 'join') {
        if (this.step === 1) this.step = 2;
        else if (this.step === 2) this.nudge = 'Bigger still! Now place them.';
        else if (this.step === 0) this.nudge = 'That was a join, which comes next. First, place one on the canvas.';
        else this.nudge = 'Good join. Now place the piece with the mark.';
      } else if (e.type === 'slam') {
        if (this.step === 0) this.step = 1;
        else if (this.step === 1) this.nudge = 'That was a placement. This time, join two pieces <b>beside</b> the canvas.';
        else if (this.step === 2) { if (e.size >= 2) this.step = 3; else this.nudge = 'That was one piece. Place the <b>joined</b> ones together.'; }
        else if (e.blasts.length) { this.finish(); this.host.done(); return; } else this.nudge = 'Good one, but the piece with the <b>mark</b> is the one to place.';
      }
    }
    if (!events.length && this.step !== 3) this.nudge = this.step === 1 ? 'Close. Drop it right on the yellow outline, beside the other piece.' : 'Parked: that is free. Drop it right on the yellow outline.';
    if (this.step > at) { const el = $('coach'); el.classList.remove('yes'); void el.offsetWidth; el.classList.add('yes'); }
    this.refresh();
  }

  finish(): void {
    this.done = true;
    this.view.hint = [];
    this.view.aim = null;
    document.body.classList.remove('coached');
    delete document.body.dataset.step;
    $('coach').hidden = true;
  }

  /** The clearest loose neighbour to join a cluster to, on the table. */
  private partner(c: Cluster): { to: Cluster; cost: number } | null {
    let best: { to: Cluster; cost: number } | null = null;
    for (const p of c.members) for (const q of this.round.table.neighbours(p)) {
      const to = this.round.table.clusterOf(q);
      if (to === c || to.locked || this.round.hidden(q)) continue;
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
  private marked(): Cluster | null { return this.round.loose().find((c) => c.members.some((p) => this.round.specials.has(p))) ?? null; }

  /** The cluster this step is about, and where it goes. Follows whatever is held, if that will do. */
  private aim = (held: Cluster | null): { cluster: Cluster; x: number; y: number } | null => {
    if (this.done || this.view.blocked) return null;
    const loose = this.round.loose(), mine = held && !held.locked ? held : null;
    if (this.step === 1) {
      const pairs = (mine && this.partner(mine) ? [mine] : loose).flatMap((c) => { const b = this.partner(c); return b ? [{ c, ...b }] : []; });
      const best = pairs.sort((a, b) => a.cost - b.cost)[0];
      return best ? { cluster: best.c, x: best.to.x, y: best.to.y } : null;
    }
    const c = this.step === 0 ? mine ?? loose[0]
      : this.step === 2 ? (mine && mine.members.length > 1 ? mine : loose.find((x) => x.members.length > 1))
        : mine?.members.some((p) => this.round.specials.has(p)) ? mine : this.marked();
    return c ? { cluster: c, x: 0, y: 0 } : null;
  };

  /** A new board is out. Loading it dropped whatever was waited for. */
  fresh(): void { this.waiting = false; this.nudge = ''; this.refresh(); }

  /** Any order of play is allowed, so what is shown always follows from the table as it is. */
  refresh(): void {
    if (this.done) return;
    const { round, view } = this;
    if (this.step === 1 && round.loose().some((c) => c.members.length > 1)) this.step = 2;
    if (this.step === 2 && !round.loose().some((c) => c.members.length > 1)) this.step = 1;
    view.aim = this.aim;
    if (!round.complete) this.unstick();
    const to = this.aim(null);
    view.hint = to ? [...to.cluster.members, ...(this.step === 1 ? this.partner(to.cluster)!.to.members : [])] : [];
    this.draw();
  }

  /** Nothing to join, or nothing to mark: the table is given what the step needs. */
  private unstick(): void {
    const { round, view } = this;
    const brush = this.step === 3 && !this.marked(), stuck = this.step === 1 && !this.aim(null);
    if ((!brush && !stuck) || this.waiting) return;
    this.waiting = true;
    view.after(0.7, () => {
      this.waiting = false;
      if (this.done || round.complete || view.blocked) return;
      if (this.step === 3 && !this.marked() && view.apply(() => round.use('wand'))) return; // the marks are shown by see()
      if ((this.step === 1 && !this.aim(null)) || (this.step === 3 && !this.marked())) this.host.redeal();
    });
  }

  /** Does the step for the player, and so goes on to the next. */
  private show(): void {
    const to = this.aim(null);
    if (this.done || !to || this.view.blocked) return;
    this.view.release();
    this.view.onGrab();
    this.view.apply(() => {
      this.round.table.move(to.cluster, to.x, to.y);
      return this.round.drop(to.cluster);
    });
  }

  private draw(): void {
    const el = $('coach'), s = COACH_STEPS[this.step]!;
    el.hidden = false;
    $('coach-dots').innerHTML = COACH_STEPS.map((_, i) => `<i class="${i < this.step ? 'past' : i === this.step ? 'now' : ''}"></i>`).join('');
    $('coach-title').textContent = `Step ${this.step + 1} of ${COACH_STEPS.length}: ${s.title}`;
    $('coach-text').innerHTML = this.nudge ? `<em>${this.nudge}</em>` : s.text;
    $('coach-next').textContent = this.step === COACH_STEPS.length - 1 ? 'Finish' : 'Next ▸';
    document.body.dataset.step = String(this.step + 1);
  }
}
