// A controller: the Gamepad API, read every frame. In a painting a hand moves over the table and picks up, places,
// uses supplies and pauses; on cards, in the shop and in the guide it walks between buttons and presses them.
// Its signs show only while a controller is what is being used.
import type { TableView } from './view/table';

export interface PadHooks {
  view: TableView;
  /** A painting is on the table, nothing is over it, and the hand may play. */
  live(): boolean;
  pause(): void;
  /** The pause card is up: Start goes back to the painting. */
  paused(): boolean;
  resume(): void;
  supplies(): number;
  useSupply(i: number): void;
  flipEyes(): void;
  /** Signs the painting early, if that may be done now. */
  sign(): void;
}

/** The standard layout's buttons. */
const A = 0, B = 1, X = 2, Y = 3, LB = 4, RB = 5, RT = 7, BACK = 8, START = 9, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;
const DEAD = 0.25, SPEED = 900, FIRST_REPEAT = 0.32, REPEAT = 0.11;
const FOCUSABLE = 'button, a[href], input, select, summary, [tabindex]:not([tabindex="-1"])';

export function startPad(h: PadHooks): void {
  const was: boolean[] = [];
  const hand = document.createElement('div');
  hand.id = 'pad-hand';
  hand.hidden = true;
  document.body.append(hand);
  let x = innerWidth / 2, y = innerHeight / 2, placed = false, chosen = 0, lastId = -1, at = performance.now();
  /** A direction held down, and the seconds to its next step. */
  let dir = '', wait = 0;

  const using = (on: boolean) => document.body.classList.toggle('pad', on);
  // Mouse, finger and keys take over again: the controller's signs go.
  addEventListener('pointerdown', (e) => { if (e.isTrusted) using(false); }, true);
  addEventListener('keydown', (e) => { if (e.isTrusted) using(false); }, true);

  const showChosen = () => {
    const n = h.supplies();
    if (chosen >= n) chosen = 0;
    for (const b of document.querySelectorAll<HTMLElement>('#boosters [data-slot]')) b.classList.toggle('pad-chosen', +b.dataset.slot! === chosen);
  };
  const moveHand = (nx: number, ny: number) => {
    const r = h.view.canvasRect, m = 8;
    // The table goes a little past the canvas; so does the hand, but never off the screen.
    x = Math.max(m, Math.min(innerWidth - m, nx));
    y = Math.max(m, Math.min(innerHeight - m, ny));
    if (!r.w) return;
    h.view.pad('move', x, y);
  };
  /** The hand goes to the next loose group, or the one before. */
  const jump = (by: number) => {
    const r = h.view.round, list = r.loose().filter((c) => !c.locked).sort((a, b) => a.id - b.id);
    if (!list.length) return;
    const i = list.findIndex((c) => c.id === lastId), c = list[i < 0 ? 0 : (i + by + list.length) % list.length]!;
    lastId = c.id;
    const p = h.view.screen(c.members[0]!);
    moveHand(p.x, p.y);
  };

  /** Where buttons may be chosen: the open dialog, the settings beside the table, or the card. */
  const scope = (): HTMLElement | null => {
    const guide = document.querySelector<HTMLDialogElement>('#guide');
    if (guide?.open) return guide;
    const panel = document.getElementById('settings-panel');
    if (panel && !panel.hidden) return panel;
    const overlay = document.getElementById('overlay');
    if (overlay && !overlay.hidden) return overlay;
    // the museum, which is the start of the game: the pad walks between its things
    const museum = document.getElementById('museum-world');
    return museum && !museum.hidden && !museum.inert ? museum : null;
  };
  const shown = (e: HTMLElement) => {
    if ((e as HTMLButtonElement).disabled || e.closest('[hidden], [inert]')) return false;
    const b = e.getBoundingClientRect(), s = getComputedStyle(e);
    if (!b.width || !b.height || s.visibility === 'hidden') return false;
    const d = e.closest('details');
    return !d || d.open || e.matches('summary') && e.parentElement === d;
  };
  const choices = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(shown);
  /** Focus goes to the nearest button that way: near in the direction counts, sideways counts three times. */
  const step = (root: HTMLElement, d: string) => {
    const list = choices(root), now = document.activeElement as HTMLElement | null;
    if (!list.length) return;
    if (!now || !list.includes(now)) { (['[autofocus]', '#campaign', '#go'].map((q) => list.find((e) => e.matches(q))).find(Boolean) ?? list[0]!).focus(); return; }
    const a = now.getBoundingClientRect(), ax = a.x + a.width / 2, ay = a.y + a.height / 2;
    const [ux, uy] = d === 'left' ? [-1, 0] : d === 'right' ? [1, 0] : d === 'up' ? [0, -1] : [0, 1];
    let best: HTMLElement | null = null, bestD = Infinity;
    for (const e of list) {
      if (e === now) continue;
      const b = e.getBoundingClientRect();
      // the nearest edge along the way, so that a wide button below is reached from a narrow one above
      const bx = Math.max(b.left, Math.min(ax, b.right)), by = Math.max(b.top, Math.min(ay, b.bottom));
      const dx = bx - ax, dy = by - ay, along = dx * ux + dy * uy, side = Math.abs(dx * uy) + Math.abs(dy * ux);
      if (along <= 1) continue;
      const score = along + side * 3;
      if (score < bestD) { bestD = score; best = e; }
    }
    if (!best) return;
    best.focus({ preventScroll: true });
    best.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  const back = (root: HTMLElement) => {
    const out = root.querySelector<HTMLElement>('#home, #back, #close-guide, [data-close]');
    if (out && shown(out)) { out.click(); return; }
    (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
  };

  // the loop runs only while a pad is plugged in: asking for pads every frame costs on some systems
  let idle = true;
  const frame = (now: number) => {
    if (idle && !padNow()) return;
    idle = false;
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - at) / 1000);
    at = now;
    const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p && p.connected);
    if (!pad) { hand.hidden = true; idle = true; return; }
    const down = Array.from(pad.buttons, (b) => b.pressed || b.value > 0.5);
    const before = [...was], pressed = (i: number) => !!down[i] && !before[i];
    const sx = Math.abs(pad.axes[0] ?? 0) > DEAD ? pad.axes[0]! : 0, sy = Math.abs(pad.axes[1] ?? 0) > DEAD ? pad.axes[1]! : 0;
    if (down.some((d, i) => d && !was[i]) || sx || sy) using(true);
    was.length = 0;
    was.push(...down);
    // a direction, with the stick as well, repeating while held
    const d = down[UP] || sy < -0.6 ? 'up' : down[DOWN] || sy > 0.6 ? 'down' : down[LEFT] || sx < -0.6 ? 'left' : down[RIGHT] || sx > 0.6 ? 'right' : '';
    let stepped = '';
    if (d !== dir) { dir = d; wait = FIRST_REPEAT; stepped = d; } else if (d && (wait -= dt) <= 0) { wait = REPEAT; stepped = d; }

    const root = scope(), live = !root && h.live();
    hand.hidden = !live || !document.body.classList.contains('pad');
    if (live) {
      if (!placed) { const r = h.view.canvasRect; x = r.x + r.w / 2; y = r.y + r.h / 2; placed = true; lastId = -1; }
      const holds = h.view.padHolds, cell = h.view.cellPx;
      // The stick moves the hand freely; the pad steps a whole place, which is how a held group is aimed.
      if (sx || sy) moveHand(x + sx * Math.abs(sx) * SPEED * dt, y + sy * Math.abs(sy) * SPEED * dt);
      const dpad = down[UP] || down[DOWN] || down[LEFT] || down[RIGHT];
      if (stepped && dpad) moveHand(x + (stepped === 'left' ? -cell : stepped === 'right' ? cell : 0), y + (stepped === 'up' ? -cell : stepped === 'down' ? cell : 0));
      if (pressed(A)) h.view.pad(holds ? 'up' : 'down', x, y);
      if (pressed(B) && holds) h.view.pad('cancel', x, y);
      if (pressed(RB) && !holds) jump(1);
      if (pressed(LB) && !holds) jump(-1);
      if (pressed(Y) && h.supplies()) { chosen = (chosen + 1) % h.supplies(); }
      if (pressed(X)) h.useSupply(chosen);
      if (pressed(BACK)) h.flipEyes();
      if (pressed(RT)) h.sign();
      if (pressed(START)) h.pause();
      showChosen();
      hand.classList.toggle('holds', h.view.padHolds);
      hand.style.transform = `translate(${x}px, ${y}px)`;
      return;
    }
    if (!h.view.round?.loose || h.view.round.over) placed = false;
    if (!root) return;
    if (stepped) step(root, stepped);
    const focused = document.activeElement as HTMLElement | null;
    if (pressed(A)) {
      if (focused && root.contains(focused) && focused !== root) focused.click();
      else step(root, 'down');
    }
    if (pressed(B)) back(root);
    if (pressed(START)) { if (h.paused()) h.resume(); else if (focused && root.contains(focused)) focused.click(); }
  };
  const wake = () => { if (idle) { idle = false; at = performance.now(); requestAnimationFrame(frame); } };
  addEventListener('gamepadconnected', wake);
  // a pad already plugged in is only reported once a button is pressed: one look at the start, and on focus
  if (padNow()) wake();
  addEventListener('focus', () => { if (padNow()) wake(); });
}

const padNow = () => [...(navigator.getGamepads?.() ?? [])].some((p) => p && p.connected);
