// Choose what opens next (v0.109): the choice after every campaign, on its last card or later from Your progress.
import { sounds } from './audio/sounds';
import { chooseHtml } from './cards';
import type { Art } from './core/campaign';
import { chooseOpen, gallery, offerAfter, type OpenChoice } from './store';

/** The choice a campaign's end gives, ready for its card; empty when nothing is closed. */
export function choiceAfter(seed: number, won: boolean, art: readonly Art[], base: string): string {
  const o = offerAfter(seed, won);
  return o ? chooseHtml(o, art, base, gallery()) : '';
}
/** The choice as it stands, drawn again in place. */
const redraw = (root: HTMLElement, o: OpenChoice, art: readonly Art[], base: string, focus: string, after?: (o: OpenChoice) => void): void => {
  const sec = root.querySelector('.choose-open');
  if (!sec) return;
  sec.outerHTML = chooseHtml(o, art, base, gallery(), (sec as HTMLElement).dataset.title === 'h2' ? 'h2' : 'h3');
  bindChoice(root, art, base, after);
  root.querySelector<HTMLElement>(`[data-open-pick="${focus}"]`)?.focus({ preventScroll: true });
};
/** Wires the tiles of a choice: each opens its thing, once, while choices are left. */
export function bindChoice(root: HTMLElement, art: readonly Art[], base: string, after?: (o: OpenChoice) => void): void {
  for (const b of root.querySelectorAll<HTMLButtonElement>('.choose-open [data-open-pick]')) b.onclick = () => {
    const id = b.dataset.openPick!, o = chooseOpen(id);
    if (!o) return;
    sounds.pick();
    redraw(root, o, art, base, id, after);
    after?.(o);
  };
}
