// A short walk through a busy screen: everything is dimmed but one part, with a line about it and Next. Used where a
// screen has more to read than one look takes in, such as the shop the first time.
export interface Stop {
  /** What to light: a selector, the first match. A stop whose target is missing is passed over. */
  at: string;
  /** One or two short lines. */
  html: string;
}

let ending: (() => void) | null = null;

/** Walks through the stops, one at a time. Returns a function that ends the walk early. */
export function tour(stops: readonly Stop[], done?: () => void): () => void {
  ending?.();
  const shown = stops.filter((s) => document.querySelector(s.at));
  if (!shown.length) { done?.(); return () => {}; }
  const root = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'tour' }));
  root.innerHTML = `<div class="hole"></div><div class="tip" role="dialog" aria-live="polite"><p></p><div class="row"><span class="dots"></span><button class="quiet" id="tour-skip">Skip</button><button class="big-btn" id="tour-next"></button></div></div>`;
  const hole = root.querySelector<HTMLElement>('.hole')!, tip = root.querySelector<HTMLElement>('.tip')!, next = root.querySelector<HTMLButtonElement>('#tour-next')!;
  let i = 0, target: HTMLElement | null = null;

  const place = () => {
    if (!target) return;
    const pad = 6;
    let r = target.getBoundingClientRect();
    // what is in sight: a phone may be zoomed in or turned, so the part shown can be less than the page
    const vv = window.visualViewport, L = vv?.offsetLeft ?? 0, T = vv?.offsetTop ?? 0, W = vv?.width ?? innerWidth, H = vv?.height ?? innerHeight;
    if (r.bottom < T + 20 || r.top > T + H - 20) { target.scrollIntoView({ block: 'center' }); r = target.getBoundingClientRect(); } // scrolled away under the veil, as by a button taking focus: back in sight
    Object.assign(hole.style, { left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
    tip.style.maxWidth = `${Math.round(W - 16)}px`;
    const w = tip.offsetWidth, h = tip.offsetHeight, gap = 14;
    const below = r.bottom + pad + gap + h < T + H - 8, above = r.top - pad - gap - h > T + 8;
    const y = below ? r.bottom + pad + gap : above ? r.top - pad - gap - h : T + Math.max(8, H - h - 8); // too tall for either: over the foot of the screen
    const x = Math.min(Math.max(L + 8, r.left + r.width / 2 - w / 2), L + W - w - 8);
    Object.assign(tip.style, { left: `${Math.round(x)}px`, top: `${Math.round(Math.min(Math.max(y, T + 8), T + H - h - 8))}px` }); // never out of sight
  };
  const show = () => {
    const s = shown[i]!;
    target = document.querySelector<HTMLElement>(s.at);
    target?.scrollIntoView({ block: 'center' });
    tip.querySelector('p')!.innerHTML = s.html;
    tip.querySelector('.dots')!.innerHTML = shown.map((_, k) => `<i class="${k < i ? 'past' : k === i ? 'now' : ''}"></i>`).join('');
    next.textContent = i === shown.length - 1 ? 'Got it' : 'Next';
    place();
    root.classList.remove('on');
    void root.offsetWidth;
    root.classList.add('on');
    next.focus({ preventScroll: true });
  };
  const end = () => {
    if (ending !== end) return;
    ending = null;
    root.remove();
    removeEventListener('resize', place);
    removeEventListener('scroll', place, true);
    window.visualViewport?.removeEventListener('resize', place);
    window.visualViewport?.removeEventListener('scroll', place);
    removeEventListener('keydown', keys, true);
    done?.();
  };
  const go = () => { if (++i >= shown.length) end(); else show(); };
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(); }
    else if (e.key === 'ArrowRight' || ((e.key === 'Enter' || e.key === ' ') && document.activeElement !== root.querySelector('#tour-skip'))) { e.preventDefault(); e.stopPropagation(); go(); }
    else if (e.key === 'ArrowLeft' && i > 0) { e.preventDefault(); e.stopPropagation(); i--; show(); }
  };
  next.onclick = go;
  root.querySelector<HTMLButtonElement>('#tour-skip')!.onclick = end;
  root.onclick = (e) => { if (e.target === root || e.target === hole) go(); }; // a tap anywhere goes on, so nothing under the veil is pressed by mistake
  addEventListener('resize', place);
  addEventListener('scroll', place, true);
  window.visualViewport?.addEventListener('resize', place);
  window.visualViewport?.addEventListener('scroll', place);
  addEventListener('keydown', keys, true);
  ending = end;
  show();
  return end;
}
