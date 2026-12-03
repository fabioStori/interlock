// The practice round: four things to do, each shown by doing it. Nothing is timed.
import { COACH_STEPS } from './guide';
import type { GameEvent, Round } from './core/round';
import type { TableView } from './view/table';

export class Coach {
  done = false;
  private step = 0;
  private readonly view: TableView;
  private readonly round: Round;
  private readonly onDone: () => void;

  constructor(view: TableView, round: Round, onDone: () => void) {
    this.view = view;
    this.round = round;
    this.onDone = onDone;
    this.refresh();
  }

  /** Reacts to what the player just did. */
  see(events: GameEvent[]): void {
    if (this.done) return;
    for (const e of events) {
      if (e.type !== 'slam') continue;
      if (this.step === 0) this.step = 1;
      else if (this.step === 2 && e.size >= 2) this.step = 3;
      else if (this.step === 3 && e.blasts.length) { this.finish(); this.onDone(); return; }
    }
    this.refresh();
  }

  finish(): void {
    this.done = true;
    this.view.hint = [];
    document.getElementById('coach')!.hidden = true;
  }

  /** Any order of play is allowed, so the hint always follows from the table as it is. */
  refresh(): void {
    const { round, view } = this, loose = round.loose(), joined = loose.find((c) => c.members.length > 1);
    if (this.step === 1 && joined) this.step = 2;
    if (this.step === 2 && !joined) this.step = 1;
    view.hint = [];
    if (this.step === 1) {
      const all = new Set(loose.flatMap((c) => c.members));
      for (const p of all) {
        const q = round.table.neighbours(p).find((n) => all.has(n));
        if (q !== undefined) { view.hint = [p, q]; break; }
      }
    } else if (this.step === 2) view.hint = [...joined!.members];
    else if (this.step === 3) {
      view.hint = loose.flatMap((c) => c.members).filter((p) => round.specials.has(p));
      if (!view.hint.length) view.after(0.7, () => { if (!this.done && this.step === 3 && !round.specials.size) view.apply(() => round.use('wand')); });
    }
    const el = document.getElementById('coach')!;
    el.hidden = false;
    el.querySelector('span')!.innerHTML = `<i>${this.step + 1}/${COACH_STEPS.length}</i> ${COACH_STEPS[this.step]!}`;
  }
}
