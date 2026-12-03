// What kind of screen this is. Only the interface follows it: rules, clocks and boards are the same everywhere.
/** Unit tests have no screen. */
const query = (q: string) => globalThis.matchMedia?.(q) ?? ({ matches: false, addEventListener() {} } as unknown as MediaQueryList);
const coarse = query('(pointer: coarse)');
/** Upright and narrow: the phone layout in src/phone.css. */
const upright = query('(max-width: 700px) and (orientation: portrait)');
/** A phone on its side. */
const low = query('(max-height: 500px) and (min-width: 501px) and (orientation: landscape)');

export const touch = (): boolean => coarse.matches;
/** Words for a mouse and keys, or for a finger. */
export const say = (mouse: string, finger: string): string => (touch() ? finger : mouse);
export const phone = (): boolean => upright.matches;
export const short = (): boolean => low.matches;

export function mark(): void {
  const c = document.body.classList;
  c.toggle('touch', touch());
  c.toggle('phone', phone());
  c.toggle('short', short());
}
/** Calls back whenever the answers change. */
export function watch(changed: () => void): void {
  for (const q of [coarse, upright, low]) q.addEventListener('change', () => { mark(); changed(); });
  mark();
}
