// Shared by the tests that look for words cut off.
import type { Page } from '@playwright/test';

/** Words cut off: a box that hides what overflows it, with more text than room, and no ellipsis to say so; or words past the screen's edge. */
export const cut = (page: Page) => page.evaluate(() => {
  const out: string[] = [];
  const CAMERA = '.bld-view';
  // Something still sliding or fading in is measured once it has settled, not on its way.
  const moving = new Set(document.getAnimations().filter((a) => (a.playState === 'running' || a.pending) && a.effect?.getTiming().iterations !== Infinity).map((a) => (a.effect as KeyframeEffect | null)?.target).filter(Boolean));
  const settling = (e: Element) => { for (let p: Element | null = e; p; p = p.parentElement) if (moving.has(p)) return true; return false; };
  const name = (e: Element) => `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).join('.') : ''}`;
  for (const e of document.querySelectorAll<HTMLElement>('body *')) {
    if (!e.offsetParent && getComputedStyle(e).position !== 'fixed') continue;
    if (settling(e)) continue;
    const s = getComputedStyle(e), b = e.getBoundingClientRect();
    if (!b.width || !b.height || s.visibility === 'hidden' || Number(s.opacity) === 0) continue;
    const text = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
    const hidesX = /hidden|clip/.test(s.overflowX), hidesY = /hidden|clip/.test(s.overflowY);
    const clamp = (s as any).webkitLineClamp, told = s.textOverflow === 'ellipsis' || (clamp && clamp !== 'none');
    // The museum's camera: the building is larger than its window by design, and is dragged, pinched or wheeled into view.
    const camera = e.matches(CAMERA);
    if (!told && !camera && (e.textContent ?? '').trim()) {
      if ((hidesY && e.scrollHeight > e.clientHeight + 2) || (hidesX && e.scrollWidth > e.clientWidth + 2)) out.push(`${name(e)} ${e.scrollWidth}x${e.scrollHeight} in ${e.clientWidth}x${e.clientHeight}: ${(e.textContent ?? '').trim().slice(0, 40)}`);
    }
    if (text && (b.right > innerWidth + 1 || b.left < -1 || b.bottom > innerHeight + 1 || b.top < -1)) {
      // inside something that scrolls, it can be reached
      let p = e.parentElement, scrolls = false;
      while (p) { if (p.matches(CAMERA) || /auto|scroll/.test(getComputedStyle(p).overflowY + getComputedStyle(p).overflowX)) { scrolls = true; break; } p = p.parentElement; }
      if (!scrolls) out.push(`${name(e)} off screen: ${(e.textContent ?? '').trim().slice(0, 40)}`);
    }
  }
  return out;
});
