// Settings: how loud the game is, how much it moves, how much it draws, and how much it explains. Kept between visits.
import { music } from './audio/music';
import { setVolume, sounds } from './audio/sounds';
import { MUSIC, store, stored } from './store';
import { GRAPHICS, type Graphics } from './view/quality';

export interface Settings { all: number; music: number; effects: number; still: boolean; graphics: Graphics; /** Pictures of a painting's rules before it starts. */ lessons: boolean; /** How large the words are: 1, 1.15 or 1.3. */ text: number; /** Marks and patterns wherever a colour alone tells things apart. */ marks: boolean; /** The pointer: the painted hand, or the computer's own. */ cursor: Cursor }
/** The pointers offered. */
export const CURSORS = ['hand', 'system'] as const;
export type Cursor = (typeof CURSORS)[number];
/** The text sizes offered. */
export const TEXT_SIZES = [[1, 'Usual'], [1.15, 'Large'], [1.3, 'Largest']] as const;
const KEY = 'interlock.settings', EFFECTS = 0.6;
const share = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : fallback);

/** What was kept, or the defaults. The music starts off (16 Dec 2026): a player turns it up if they want it; music switched on with the old switch stays on. */
export function readSettings(): Settings {
  const s = stored<Partial<Settings> | null>(KEY, null);
  return {
    all: share(s?.all, 1),
    music: share(s?.music, stored(MUSIC, false) ? 1 : 0),
    effects: share(s?.effects, 1),
    still: typeof s?.still === 'boolean' ? s.still : matchMedia('(prefers-reduced-motion: reduce)').matches,
    graphics: GRAPHICS.includes(s?.graphics as Graphics) ? s!.graphics! : 'auto',
    lessons: typeof s?.lessons === 'boolean' ? s.lessons : true,
    text: TEXT_SIZES.find(([v]) => v === s?.text)?.[0] ?? 1,
    marks: typeof s?.marks === 'boolean' ? s.marks : false,
    cursor: CURSORS.includes(s?.cursor as Cursor) ? s!.cursor! : 'hand',
  };
}

let now: Settings = { all: 1, music: 0, effects: 1, still: false, graphics: 'auto', lessons: true, text: 1, marks: false, cursor: 'hand' };
/** Whether colours come with marks and patterns. */
export const marksOn = (): boolean => now.marks;
/** Whether a painting's rules are shown in pictures before it starts. */
export const lessonsOn = (): boolean => now.lessons;
let motion: (still: boolean) => void = () => {}, looked: () => void = () => {}, shown = { text: 1, marks: false };
let drawing: (graphics: Graphics) => void = () => {}, pointing: (cursor: Cursor) => void = () => {};
function apply(): void {
  setVolume(EFFECTS * now.all * now.effects);
  music.volume(now.all * now.music);
  motion(now.still);
  drawing(now.graphics);
  pointing(now.cursor);
  document.documentElement.style.setProperty('--ts', String(now.text));
  document.body.classList.toggle('marks', now.marks);
  document.body.classList.toggle('big-text', now.text > 1.2); // the largest words: the column beside the table tightens
  if (shown.text !== now.text || shown.marks !== now.marks) { shown = { text: now.text, marks: now.marks }; looked(); }
}
/** Reads the settings and puts them in force. `onLook` is told when the text size or the colour marks change, `onGraphics` the graphics chosen, `onCursor` the pointer. */
export function startSettings(onMotion: (still: boolean) => void, onLook: () => void = () => {}, onGraphics: (graphics: Graphics) => void = () => {}, onCursor: (cursor: Cursor) => void = () => {}): void {
  motion = onMotion;
  looked = onLook;
  drawing = onGraphics;
  pointing = onCursor;
  now = readSettings();
  apply();
}

const SLIDERS = [['all', 'All sound'], ['music', 'Music'], ['effects', 'Effects']] as const;
const DRAWN: Record<Graphics, string> = { auto: 'Auto', full: 'Full', light: 'Light' };
const POINTERS: Record<Cursor, string> = { hand: 'Painted hand', system: 'Usual pointer' };
/** The pointer can be chosen only where there is a mouse: a finger has none. */
const mouse = () => !!globalThis.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
const percent = (v: number) => `${Math.round(v * 100)}%`;
/** A group of settings under a small spaced label. */
const group = (name: string, rows: string) => `<div class="set-group" role="group" aria-label="${name}"><span class="kit-label" aria-hidden="true">${name}</span>${rows}</div>`;
const check = (k: 'still' | 'lessons' | 'marks', name: string, about: string) => `<label class="check"><span><b>${name}</b><small>${about}</small></span><input type="checkbox" data-set="${k}" ${now[k] ? 'checked' : ''}></label>`;
export const settingsHtml = (): string => `<div class="settings">${group('Sound', SLIDERS.map(([k, name]) =>
  `<label class="slider"><span>${name}</span><input type="range" min="0" max="100" step="5" value="${Math.round(now[k] * 100)}" data-set="${k}" style="--f:${now[k]}"><output>${percent(now[k])}</output></label>`).join(''))}
  ${group('Comfort', check('still', 'Less motion', 'Fewer sparks, and no shaking, bouncing or swaying')
    + check('lessons', 'Picture lessons', 'Before each painting or boss, its rules in pictures')
    + check('marks', 'Colour marks', 'A sign or pattern wherever colour alone tells things apart: the Eyes’ places, fakes, and each player’s side'))}
  ${group('Look', `<div class="sizes" role="radiogroup" aria-label="Text size"><span>Text size</span>${TEXT_SIZES.map(([v, name]) => `<label><input type="radio" name="text-size" data-set="text" value="${v}" ${now.text === v ? 'checked' : ''}><b style="font-size:${Math.round(13 * v)}px">${name}</b></label>`).join('')}</div>
  <div class="sizes" role="radiogroup" aria-label="Graphics"><span>Graphics</span>${GRAPHICS.map((g) => `<label><input type="radio" name="graphics" data-set="graphics" value="${g}" ${now.graphics === g ? 'checked' : ''}><b>${DRAWN[g]}</b></label>`).join('')}<small>Light draws fewer pixels, smaller pieces and fewer sparks, for slower devices. Auto turns it on when the game runs slowly. Smooth edges change after a reload.</small></div>${mouse() ? `
  <div class="sizes" role="radiogroup" aria-label="Cursor"><span>Cursor</span>${CURSORS.map((c) => `<label><input type="radio" name="cursor" data-set="cursor" value="${c}" ${now.cursor === c ? 'checked' : ''}><b>${POINTERS[c]}</b></label>`).join('')}</div>` : ''}`)}</div>`;

/** Makes the controls of settingsHtml work. */
export function bindSettings(root: HTMLElement): void {
  for (const el of root.querySelectorAll<HTMLInputElement>('[data-set]')) {
    const k = el.dataset.set as keyof Settings;
    el.oninput = () => {
      if (k === 'still' || k === 'lessons' || k === 'marks') now[k] = el.checked;
      else if (k === 'text') now.text = Number(el.value);
      else if (k === 'graphics') { if (el.checked) now.graphics = el.value as Graphics; }
      else if (k === 'cursor') { if (el.checked) now.cursor = el.value as Cursor; }
      else { now[k] = Number(el.value) / 100; el.style.setProperty('--f', String(now[k])); el.nextElementSibling!.textContent = percent(now[k]); }
      apply();
      store(KEY, now);
    };
    if (k === 'all' || k === 'effects') el.onchange = () => sounds.drop(); // a sample of the new level
  }
}
