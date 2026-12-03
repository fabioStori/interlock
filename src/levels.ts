// What happens around the levels of a painting, the same in the campaign and in custom games.
import { sounds } from './audio/sounds';
import { num } from './cards';
import type { LevelEnd, Round } from './core/round';
import type { Picture } from './view/picture';
import type { TableView } from './view/table';

interface Stage {
  view: TableView;
  banner: (text: string, note: string, seconds: number, aside?: boolean) => void;
  drawLevels: () => void;
}

/** A level is over: says how it went, patches the holes and deals the next one. */
export function levelOver({ view, banner, drawLevels }: Stage, r: Round, e: LevelEnd, opening: () => string): void {
  view.blocked = true;
  view.release();
  const same = () => view.round === r && !r.over, goal = r.spec.target;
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
  view.after(1.1, () => { if (same()) view.apply(() => r.patch()); });
  view.after(2.4, () => {
    if (!same()) return;
    view.apply(() => r.nextLevel());
    drawLevels();
    view.blocked = false;
    banner(`Level ${r.level + 1} of ${r.spec.levels!.length}`, opening(), 1.6, true);
  });
  view.after(3, () => { if (same() && !r.between) r.running = true; });
}

/** The painting is over: the holes are patched, then the result may be told. */
export function paintingOver(view: TableView, r: Round, then: () => void): void {
  view.after(1, () => view.apply(() => r.patch()));
  view.after(1.7, then);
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
