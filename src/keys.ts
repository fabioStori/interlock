// The keys of the hand at the keyboard, when two play on one computer. Kept between visits, and changed in the settings.
import { store, stored } from './store';

export type Action = 'up' | 'left' | 'down' | 'right' | 'grab' | 'next' | 'act' | 'supply';
export const ACTIONS: readonly (readonly [Action, string, string?])[] = [
  ['up', 'Move up'], ['left', 'Move left'], ['down', 'Move down'], ['right', 'Move right'],
  ['grab', 'Pick up, put down'],
  ['next', 'Next group', 'Jumps to the next group you may pick up'],
  ['act', 'Use', 'Presses too, pins, points with the lamp, or uses the chosen supply'],
  ['supply', 'Choose a supply'],
];
/** Physical keys, so W A S D sit in the same place on every keyboard. */
export type Keys = Record<Action, string>;
export const DEFAULT_KEYS: Readonly<Keys> = { up: 'KeyW', left: 'KeyA', down: 'KeyS', right: 'KeyD', grab: 'KeyJ', next: 'KeyK', act: 'KeyL', supply: 'KeyI' };
const KEY = 'interlock.keys';

/** Escape pauses, Tab moves between buttons, and the rest belong to the browser or the system. */
export const free = (code: string): boolean => /^[A-Za-z0-9]{1,24}$/.test(code) && !/^(Escape|Tab|Meta|OS|ContextMenu|F\d+$)/.test(code);

/** What was kept, or the defaults. Two actions never share a key. */
export function readKeys(): Keys {
  const s = stored<Record<string, unknown> | null>(KEY, null), out: Keys = { ...DEFAULT_KEYS };
  if (s && typeof s === 'object') for (const [id] of ACTIONS) { const v = s[id]; if (typeof v === 'string' && free(v)) out[id] = v; }
  return new Set(Object.values(out)).size === ACTIONS.length ? out : { ...DEFAULT_KEYS };
}
export const keepKeys = (k: Keys): void => store(KEY, k);

/** The action of a key, if it has one. */
export function actionOf(keys: Keys, code: string): Action | null {
  for (const [id] of ACTIONS) if (keys[id] === code) return id;
  return null;
}
/** A key for an action: an action that had the key takes the old one. */
export function bind(keys: Keys, id: Action, code: string): Keys {
  const out = { ...keys }, other = actionOf(keys, code);
  if (other && other !== id) out[other] = keys[id];
  out[id] = code;
  return out;
}

const NAMES: Record<string, string> = {
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Space: 'Space', Enter: 'Enter', Backspace: 'Backspace',
  ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Alt', AltRight: 'Right Alt',
  Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Backquote: '`',
};
export const keyName = (code: string): string => NAMES[code] ?? code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Pad ');

export const keysHtml = (keys: Keys = readKeys()): string => `<div class="keys">${ACTIONS.map(([id, name, hint]) =>
  `<div class="key-row"><span>${name}${hint ? `<small>${hint}</small>` : ''}</span><button class="key" data-bind="${id}">${keyName(keys[id])}</button></div>`).join('')}
  <button class="link" data-keys-reset>Back to W A S D, J K L and I</button></div>`;

/** Makes the buttons of keysHtml work: a click waits for the next key, and Escape leaves the key as it was. */
export function bindKeys(root: HTMLElement, onChange: (keys: Keys) => void = () => {}): void {
  let keys = readKeys(), waiting: HTMLButtonElement | null = null;
  const show = () => { for (const b of root.querySelectorAll<HTMLButtonElement>('[data-bind]')) b.textContent = keyName(keys[b.dataset.bind as Action]); };
  const stop = () => { window.removeEventListener('keydown', press, true); waiting?.classList.remove('waiting'); waiting = null; show(); };
  const set = (k: Keys) => { keys = k; keepKeys(k); onChange(k); };
  function press(e: KeyboardEvent): void {
    if (!waiting?.isConnected) { stop(); return; } // the card was closed while waiting
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.code !== 'Escape' && free(e.code)) set(bind(keys, waiting.dataset.bind as Action, e.code));
    stop();
  }
  for (const b of root.querySelectorAll<HTMLButtonElement>('[data-bind]')) b.onclick = () => {
    stop();
    waiting = b;
    b.classList.add('waiting');
    b.textContent = 'Press a key';
    window.addEventListener('keydown', press, true);
  };
  const reset = root.querySelector<HTMLButtonElement>('[data-keys-reset]');
  if (reset) reset.onclick = () => { stop(); set({ ...DEFAULT_KEYS }); show(); };
}
