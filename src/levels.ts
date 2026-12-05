// What happens around the levels of a painting, the same in the campaign and in custom games.
import { sounds } from './audio/sounds';
import { num } from './cards';
import type { Art } from './core/campaign';
import type { LevelEnd, Round, Settled } from './core/round';
import type { Picture } from './view/picture';
import type { Flourish } from './view/finale';
import type { TableView } from './view/table';

interface Stage {
  view: TableView;
  banner: (text: string, note: string, seconds: number, aside?: boolean) => void;
  drawLevels: () => void;
}

/** The steps between levels that change the game. While two play, the host takes them and sends them on. */
export type Step = 'patch' | 'next' | 'run';
/** Patches the holes, deals the next level, or starts its clock. */
export function step({ view, banner, drawLevels }: Stage, r: Round, s: Step, opening: () => string): void {
  if (view.round !== r || r.over) return;
  if (s === 'patch') view.apply(() => r.patch());
  else if (s === 'next') {
    view.apply(() => r.nextLevel());
    drawLevels();
    view.blocked = false;
    banner(`Level ${r.level + 1} of ${r.spec.levels!.length}`, opening(), 1.6, true);
  } else if (!r.between) r.running = true;
}

/** A level is over: says how it went, patches the holes and deals the next one. `go` takes each step. */
export function levelOver(stage: Stage, r: Round, e: LevelEnd, opening: () => string, go: (s: Step) => void = (s) => step(stage, r, s, opening)): void {
  const { view, banner } = stage;
  view.blocked = true;
  if (view.duo) view.letGo(); else view.release(); // two players' hands are let go of by the game itself
  const goal = r.spec.target;
  const notes = [
    e.missing ? `${e.missing} ${e.missing === 1 ? 'piece' : 'pieces'} left grey` : `Level +${num(e.bonus)}`,
    ...(e.paid ? [`${e.seconds} seconds left +${num(e.paid)}`] : []),
    ...(e.pace ? ['On pace: +$1'] : []),
    ...(Number.isFinite(goal) ? [r.targetHit ? 'Goal reached!' : `${num(r.score)} of ${num(goal)}`] : []),
  ];
  view.after(0.45, () => {
    if (e.missing) sounds.lose(); else sounds.complete();
    banner(e.missing ? 'Time!' : e.flawless ? 'Flawless!' : r.spec.levels!.length > 1 ? `Level ${e.index + 1} done!` : 'Finished!', notes.join('\n'), e.last ? 1.5 : 1.9);
  });
  if (e.last) return;
  view.after(1.1, () => go('patch'));
  view.after(2.4, () => go('next'));
  view.after(3, () => go('run'));
}

/** The painting is over: the holes are patched, a painting that is won is varnished, then the result may be told. */
/** `flourish` is how the painting celebrates once it is met; gold and clean are worked out here. */
export function paintingOver({ view, banner }: Stage, r: Round, art: Art, then: () => void, flourish?: Omit<Flourish, 'gold' | 'clean'>): void {
  view.after(r.settled ? view.gliding : 1, () => {
    view.apply(() => r.patch());
    const met = Number.isFinite(r.spec.target) ? r.targetHit : !r.patched.length;
    if (!met) { view.after(0.7, then); return; }
    const varnish = () => { banner(art.title, `${art.artist}, ${art.date}`, 3, true); view.unveil(() => view.after(0.2, then), flourish && { ...flourish, gold: !r.patched.length, clean: r.mistakesThisPainting === 0 }); };
    if (r.settled) varnish(); else view.after(0.6, varnish);
  });
}

/** The goal is reached: what is left places itself. */
export function settling({ banner, drawLevels }: Stage, e: Settled): void {
  drawLevels();
  sounds.target();
  const lines = ['The rest of the painting places itself', ...(e.bonus ? [`Level +${num(e.bonus)}`] : []), ...(e.paid && e.seconds > 1 ? [`${e.seconds} seconds left +${num(e.paid)}`] : [])];
  banner('Goal reached!', lines.join('\n'), 3, true);
}

/** The painting as it was left, grey patches and all. */
export function snapshot(picture: Picture, r: Round): string {
  const p = picture.canvas, { rows, cols } = r.board, w = 640, h = Math.round((w * p.height) / p.width);
  const el = document.createElement('canvas'), g = el.getContext('2d')!;
  el.width = w;
  el.height = h;
  g.drawImage(p, 0, 0, w, h);
  const cell = (q: number) => [((q % cols) * w) / cols, (Math.floor(q / cols) * h) / rows, w / cols + 0.5, h / rows + 0.5] as const;
  g.fillStyle = '#9a948c';
  for (const q of r.patched) g.fillRect(...cell(q));
  for (let q = 0; q < rows * cols; q++) if (!r.layout.has(q)) g.clearRect(...cell(q));
  return el.toDataURL('image/png');
}
