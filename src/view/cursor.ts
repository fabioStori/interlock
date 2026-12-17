// The painted hand as the mouse cursor, on screens with a mouse only: never on touch.
// One small canvas follows the pointer (moved by transform, so the fingertip never lags and moving costs no drawing);
// it is drawn only while the hand changes pose, and the loop stops once the springs land.
// It takes no clicks: pointer-events none, above everything.
import { drawFx, drawHand, HandRig, STYLES, type HandInput, type LookId } from './hand';
import { quality } from './quality';

/** The hand's size on screen: close to a normal cursor (14 Dec 2026: the big hand felt heavy). */
const SIZE = 0.42;
/** The canvas, in CSS pixels, and where the fingertip sits in it: room for the hand at any tilt, its shadow and its paint marks. */
const W = 112, H = 108, OX = 38, OY = 32;
/** Moving this far with the button down turns a press into a grab. */
const DRAG = 6;
/** What can be pressed: the finger points at it. */
const PRESSABLE = 'button, a[href], [role=button], [role=link], [role=tab], input[type=range], input[type=checkbox], input[type=radio], input[type=button], input[type=submit], label, select, summary, .thing:not(div), [data-thing], .link, .plainbtn, .chip.eye, #ticket, .sizes b, .offer.pick, .check';
/** Where the system's text cursor serves better: the hand steps aside. */
const TEXT = 'textarea, [contenteditable=""], [contenteditable="true"], input:not([type=range], [type=checkbox], [type=radio], [type=button], [type=submit], [type=color], [type=file])';
/** Boards that draw their own cursor (the find board's loupe): the hand steps aside and nothing shows over them. */
const OWN = '.find-board';

const CSS = `html.painted-hand, html.painted-hand * { cursor: none !important; }
html.painted-hand :is(${TEXT}) { cursor: text !important; }
#painted-hand { position: fixed; left: 0; top: 0; width: ${W}px; height: ${H}px; pointer-events: none; z-index: 2147483647; will-change: transform; contain: strict; }`;

const calm = () => document.body.classList.contains('calm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const lookOf = (): LookId => { const l = document.body.dataset.look as LookId | undefined; return l && l in STYLES ? l : 'monet'; };

/** Whether the player wants the hand (Settings: Cursor), and how to look again when that changes. */
let wanted = true, recheck: () => void = () => {};
/** The painted hand, or the computer's own pointer (Settings: Cursor). */
export function useHand(on: boolean): void { if (wanted !== on) { wanted = on; recheck(); } }

/** Turns the painted cursor on, now and whenever a mouse that hovers is the main pointer and the hand is wanted. */
export function startCursor(): void {
  const fine = globalThis.matchMedia?.('(hover: hover) and (pointer: fine)');
  if (!fine) return;
  let stop: (() => void) | null = null;
  const check = () => { const on = fine.matches && wanted; if (on && !stop) stop = run(); else if (!on && stop) { stop(); stop = null; } };
  fine.addEventListener('change', check);
  recheck = check;
  check();
}

function run(): () => void {
  const root = document.documentElement;
  const style = document.head.appendChild(Object.assign(document.createElement('style'), { textContent: CSS }));
  const c = document.body.appendChild(Object.assign(document.createElement('canvas'), { id: 'painted-hand' }));
  c.setAttribute('aria-hidden', 'true');
  c.style.visibility = 'hidden';
  const g = c.getContext('2d')!;
  let dpr = 0;
  const fit = () => { const d = quality.light ? 1 : Math.min(3, devicePixelRatio || 1); if (d === dpr) return false; dpr = d; c.width = Math.ceil(W * d); c.height = Math.ceil(H * d); return true; };
  fit();

  const rig = new HandRig(); rig.ambient = false;
  const inp: HandInput = { x: 0, y: 0, down: false, over: null };
  let inside = false, aside = false, stageDrag = false, dragging = false, downX = 0, downY = 0, downOnStage = false;
  let lastTarget: Element | null = null, pressable = false, seenDown = false, upLater = false;
  let raf = 0, tick = 0, last = 0, look = lookOf(), fed = false;

  const show = () => {
    root.classList.toggle('painted-hand', inside && !stageDrag);
    c.style.visibility = inside && !aside && !stageDrag ? 'visible' : 'hidden';
  };
  const place = () => { c.style.transform = `translate3d(${inp.x - OX}px, ${inp.y - OY}px, 0)`; };
  const draw = () => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const st = STYLES[look];
    if (rig.fx.length) drawFx(g, rig.fx.map((f) => ({ ...f, x: f.x - inp.x + OX, y: f.y - inp.y + OY })), st, SIZE);
    drawHand(g, OX, OY, rig.pose, SIZE, { ...st, lw: st.lw * 1.6 }, 3, true);
  };
  const frame = (now: number) => {
    raf = 0;
    const dt = Math.min(1 / 30, Math.max(0, (now - last) / 1000)); last = now;
    rig.update(dt, inp); fed = inp.down;
    if (inp.down) seenDown = true;
    if (upLater && seenDown) { upLater = false; inp.down = false; }
    if (calm()) rig.settle();
    // on Light (a slow device) the springs still run every frame, but the hand is drawn every other one
    const rest = rig.resting() && inp.down === fed;
    if (rest || !quality.light || (tick++ & 1)) draw();
    // keep going while anything moves; a still hand costs nothing
    if (!rest) wake();
  };
  /** Starts the loop if it is not running. */
  const wake = () => {
    if (raf || !inside) return;
    fit();
    if (!last || performance.now() - last > 100) { last = performance.now(); rig.x = inp.x; rig.y = inp.y; rig.vx = rig.vy = 0; }
    raf = requestAnimationFrame(frame);
  };

  /** What is under the pointer, read only when that changes. */
  const under = (t: Element | null) => {
    if (t === lastTarget) return;
    lastTarget = t;
    const p = t?.closest(PRESSABLE);
    pressable = !!p && !(p as HTMLButtonElement).disabled && p.getAttribute('aria-disabled') !== 'true';
    aside = !!t?.closest(`${TEXT}, ${OWN}`);
  };
  const overNow = (t: Element | null): HandInput['over'] => {
    if (inp.down) return 'button'; // a press, until it becomes a drag
    if (pressable) return 'button';
    // the play table says when a piece is under the pointer by its own cursor
    if (t instanceof HTMLElement && t.style.cursor === 'grab') return 'piece';
    return null;
  };

  const moved = (e: PointerEvent) => {
    if (!e.isTrusted) return;
    if (e.pointerType === 'touch') { if (inside) { inside = false; show(); } return; }
    const t = e.target instanceof Element ? e.target : null;
    inp.x = e.clientX; inp.y = e.clientY;
    const wasAside = aside, wasInside = inside;
    inside = true;
    under(t);
    if (inp.down && !dragging && Math.hypot(e.clientX - downX, e.clientY - downY) > DRAG) {
      dragging = true;
      // pieces on the play table show themselves as they are carried: the hand would hide them, so it steps away
      if (downOnStage) { stageDrag = true; cancelAnimationFrame(raf); raf = 0; }
      else { rig.holding = true; rig.phase = 'grab'; rig.since = 0; }
    }
    const over = overNow(t);
    if (!wasInside || wasAside !== aside) show();
    place();
    if (over !== inp.over || !wasInside || (dragging && !stageDrag)) { inp.over = over; wake(); }
  };
  const pressed = (e: PointerEvent) => {
    if (!e.isTrusted || e.pointerType === 'touch' || e.button !== 0) return;
    const t = e.target instanceof Element ? e.target : null;
    inp.x = e.clientX; inp.y = e.clientY; downX = e.clientX; downY = e.clientY;
    downOnStage = !!t?.closest('#stage');
    inside = true; under(t); show(); place();
    inp.down = true; inp.over = 'button'; dragging = false; seenDown = false; upLater = false;
    wake();
  };
  const released = (e: PointerEvent) => {
    if (!e.isTrusted || !inp.down) return;
    // a click quicker than a frame still shows its press
    if (seenDown) inp.down = false; else upLater = true;
    dragging = false;
    if (stageDrag) { stageDrag = false; rig.holding = false; show(); }
    under(e.target instanceof Element ? e.target : null);
    inp.over = pressable ? 'button' : null;
    wake();
  };
  const left = (e: MouseEvent) => { if (!e.relatedTarget && inside) { inside = false; show(); } };
  const blurred = () => { if (inside) { inside = false; inp.down = false; stageDrag = false; show(); } };
  const restyle = () => { const l = lookOf(); if (l !== look) { look = l; wake(); } };
  const resized = () => { if (fit()) wake(); };

  const opts = { capture: true, passive: true } as const;
  addEventListener('pointermove', moved, opts);
  addEventListener('pointerdown', pressed, opts);
  addEventListener('pointerup', released, opts);
  addEventListener('pointercancel', released, opts);
  document.addEventListener('mouseout', left, opts);
  addEventListener('blur', blurred);
  addEventListener('resize', resized);
  const looks = new MutationObserver(restyle);
  looks.observe(document.body, { attributes: true, attributeFilter: ['data-look'] });

  return () => {
    cancelAnimationFrame(raf); raf = 0;
    removeEventListener('pointermove', moved, opts);
    removeEventListener('pointerdown', pressed, opts);
    removeEventListener('pointerup', released, opts);
    removeEventListener('pointercancel', released, opts);
    document.removeEventListener('mouseout', left, opts);
    removeEventListener('blur', blurred);
    removeEventListener('resize', resized);
    looks.disconnect();
    root.classList.remove('painted-hand');
    c.remove(); style.remove();
  };
}
