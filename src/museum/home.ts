// The home menu: the one way in to every part of the game (14 Dec 2026: a real menu again, not only things in rooms).
// The painting on the easel fills the hero, half painted and half still its underdrawing; the campaign is the big button.
// Then the other ways to play, the museum itself with its Open / Closed sign, and a quiet row for the rest.
import type { Art } from '../core/campaign';

export interface HomeFacts {
  /** The painting on the easel, if any. */
  art: Art | undefined;
  base: string;
  /** The campaign's short words: "Continue · 3 of 10" or "Start a campaign". */
  campaign: string;
  daily: string;
  arcade: string;
  /** Restoration steps ready. */
  ready: number;
  /** Letters still sealed. */
  sealed: number;
  /** The doors are open for an hour now. */
  open: boolean;
  hung: number;
  of: number;
  box: number;
}

const ICON = {
  play: '<svg viewBox="0 0 24 24" class="fill"><path d="M8 5l11 7-11 7z"/></svg>',
  daily: '<svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>',
  restore: '<svg viewBox="0 0 24 24"><path d="M4 20l6-6M14 4l6 6-8 8-6-6z"/></svg>',
  arcade: '<svg viewBox="0 0 24 24"><path d="M12 3v4M12 17v4M3 12h4M17 12h4"/><circle cx="12" cy="12" r="4"/></svg>',
  duo: '<svg viewBox="0 0 24 24"><circle cx="8" cy="9" r="3"/><circle cx="16" cy="9" r="3"/><path d="M3 19c1-3 3-4 5-4s4 1 5 4M11 19c1-3 3-4 5-4s4 1 5 4"/></svg>',
  museum: '<svg viewBox="0 0 24 24"><path d="M3 9l9-5 9 5M5 9v9M9 9v9M15 9v9M19 9v9M3 20h18"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
  out: '<svg viewBox="0 0 24 24"><path d="M10 4H5v16h5M14 8l-4 4 4 4M10 12h10"/></svg>',
} as const;
export const homeIcon = (k: keyof typeof ICON): string => ICON[k];

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
/** "Daily · best 1,240" → "Best 1,240": the mode's name is already on the button. */
const after = (note: string, fallback: string) => { const s = note.split(' · ').slice(1).join(' · '); return s ? s[0]!.toUpperCase() + s.slice(1) : fallback; };

export function homeHtml(f: HomeFacts): string {
  const going = f.campaign.startsWith('Continue');
  const pic = f.art ? `${f.base}${f.art.file}` : '';
  const way = (id: string, icon: keyof typeof ICON, name: string, sub: string, extra = '') =>
    `<button class="home-way" id="${id}"${extra}>${ICON[icon]}<span><b>${name}</b><small>${esc(sub)}</small></span></button>`;
  return `<div class="home-top"><div><h1 class="home-title">Interlock</h1><p class="home-sub">Your museum · ${f.hung} of ${f.of} hung</p></div>
      <span class="home-box" title="The donation box"><i class="coin" aria-hidden="true"></i>${f.box}</span></div>
    <section class="home-hero" aria-label="The campaign">
      <div class="home-canvas">${pic ? `<div class="home-art"><img src="${pic}" alt="" draggable="false"><img class="under" src="${pic}" alt="" draggable="false"></div>` : ''}</div>
      <div class="home-foot"><div><span class="home-kicker">${esc(going ? `Campaign · painting ${f.campaign.replace(/^Continue · /, '')}` : 'Campaign · ten paintings')}</span>
        ${f.art ? `<h2>On the easel: ${esc(f.art.title)}${f.art.artist ? ` <span>· ${esc(f.art.artist)}</span>` : ''}</h2>` : ''}</div>
        <button class="big-btn home-go" id="campaign">${ICON.play}${going ? 'Continue the campaign' : 'Start the campaign'}</button></div>
    </section>
    <nav class="home-ways" aria-label="Ways to play">
      ${way('daily', 'daily', 'Daily', after(f.daily, 'New every day'))}
      ${way('home-restore', 'restore', 'Restoration', f.ready ? `${f.ready} ready in the cellar` : 'In the cellar')}
      ${way('arcade', 'arcade', 'Arcade', after(f.arcade, 'Quick rounds'))}
      ${way('duo', 'duo', 'With a friend', 'Two players')}
    </nav>
    <button class="home-way home-visit" id="museum-visit">${ICON.museum}<span><b>Your museum</b><small>Hang paintings, welcome visitors</small></span><span class="open-sign${f.open ? ' open' : ''}">${f.open ? 'Open' : 'Closed'}</span></button>
    <div class="home-more">
      <button class="quiet" id="home-board">Collections</button>
      <button class="quiet" id="home-letters">Letters${f.sealed ? ` <i class="home-badge">${f.sealed}</i>` : ''}</button>
      <button class="quiet" data-guide>Guide</button>
      <button class="quiet" id="prefs">Settings</button>
    </div>`;
}

/** The painting in the hero as big as its box allows, whole; both images the same size, one over the other. */
export function fitHeroArt(root: HTMLElement): void {
  const box = root.querySelector<HTMLElement>('.home-canvas'), art = box?.querySelector<HTMLElement>('.home-art'), img = art?.querySelector('img');
  if (!box || !art || !img) return;
  const place = () => {
    if (!img.naturalWidth) return;
    const r = img.naturalWidth / img.naturalHeight, w = Math.min(box.clientWidth - 34, (box.clientHeight - 30) * r);
    // a short screen with large text: no room for the painting, so the words and the button keep it
    art.hidden = w / r < 48;
    art.style.setProperty('--w', `${Math.round(w)}px`);
    art.style.setProperty('--h', `${Math.round(w / r)}px`);
  };
  if (img.complete) place(); else img.addEventListener('load', place, { once: true });
}
