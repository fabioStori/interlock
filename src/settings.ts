// Settings: how loud the game is, how much it moves, and how much it explains. Kept between visits.
import { music } from './audio/music';
import { setVolume, sounds } from './audio/sounds';
import { MUSIC, store, stored } from './store';

export interface Settings { all: number; music: number; effects: number; still: boolean; /** Pictures of a painting's rules before it starts. */ lessons: boolean }
const KEY = 'interlock.settings', EFFECTS = 0.6;
const share = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : fallback);

/** What was kept, or the defaults. Music that was switched off before stays off. */
export function readSettings(): Settings {
  const s = stored<Partial<Settings> | null>(KEY, null);
  return {
    all: share(s?.all, 1),
    music: share(s?.music, stored(MUSIC, true) ? 1 : 0),
    effects: share(s?.effects, 1),
    still: typeof s?.still === 'boolean' ? s.still : matchMedia('(prefers-reduced-motion: reduce)').matches,
    lessons: typeof s?.lessons === 'boolean' ? s.lessons : true,
  };
}

let now: Settings = { all: 1, music: 1, effects: 1, still: false, lessons: true };
/** Whether a painting's rules are shown in pictures before it starts. */
export const lessonsOn = (): boolean => now.lessons;
let motion: (still: boolean) => void = () => {};
function apply(): void {
  setVolume(EFFECTS * now.all * now.effects);
  music.volume(now.all * now.music);
  motion(now.still);
}
/** Reads the settings and puts them in force. */
export function startSettings(onMotion: (still: boolean) => void): void {
  motion = onMotion;
  now = readSettings();
  apply();
}

const SLIDERS = [['all', 'All sound'], ['music', 'Music'], ['effects', 'Effects']] as const;
const percent = (v: number) => `${Math.round(v * 100)}%`;
export const settingsHtml = (): string => `<div class="settings">${SLIDERS.map(([k, name]) =>
  `<label class="slider"><span>${name}</span><input type="range" min="0" max="100" step="5" value="${Math.round(now[k] * 100)}" data-set="${k}"><output>${percent(now[k])}</output></label>`).join('')}
  <label class="check"><input type="checkbox" data-set="still" ${now.still ? 'checked' : ''}><span><b>Less motion</b><small>Fewer sparks, and no shaking, bouncing or swaying</small></span></label>
  <label class="check"><input type="checkbox" data-set="lessons" ${now.lessons ? 'checked' : ''}><span><b>Picture lessons</b><small>Before each painting or boss, its rules in pictures</small></span></label></div>`;

/** Makes the controls of settingsHtml work. */
export function bindSettings(root: HTMLElement): void {
  for (const el of root.querySelectorAll<HTMLInputElement>('[data-set]')) {
    const k = el.dataset.set as keyof Settings;
    el.oninput = () => {
      if (k === 'still' || k === 'lessons') now[k] = el.checked;
      else { now[k] = Number(el.value) / 100; el.nextElementSibling!.textContent = percent(now[k]); }
      apply();
      store(KEY, now);
    };
    if (k === 'all' || k === 'effects') el.onchange = () => sounds.drop(); // a sample of the new level
  }
}
