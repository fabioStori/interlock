// The cards for ideas on trial: switching them on, and your museum.
import { sounds } from './audio/sounds';
import { esc, num, plural } from './cards';
import type { Art } from './core/campaign';
import { buy, collect, hangIn, nextPrice, pair, PERKS, rate, ROOM, waiting, type Museum, type Piece } from './core/museum';
import { TWISTS } from './core/twists';
import { gallery, keepMuseum, keepTwists, museumNow, readMuseumStore, twists } from './store';

const $ = (id: string) => document.getElementById(id)!;
type Show = (html: string) => void;

/** Five ideas, each switched on or off. They reach campaigns and custom games. */
export function ideasCard(card: Show, back: () => void): void {
  const draw = (focus = '#home') => {
    const on = twists();
    card(`<h2>New ideas</h2><p>Ideas on trial. Switch on the ones you want to try: they change campaigns and custom games, never the daily challenge or arcade.</p>
      <div class="ideas">${TWISTS.map((t) => `<button class="idea" data-idea="${t.id}" aria-pressed="${on.has(t.id)}"><b>${esc(t.name)}</b><small>${esc(t.text)}</small><span class="state">${on.has(t.id) ? 'On' : 'Off'}</span></button>`).join('')}</div>
      <div class="row"><button class="big-btn" id="home">Back</button></div>`);
    $('home').onclick = back;
    $('card').querySelector<HTMLElement>(focus)?.focus();
    for (const b of $('card').querySelectorAll<HTMLElement>('[data-idea]')) b.onclick = () => {
      const id = b.dataset.idea as (typeof TWISTS)[number]['id'], now = twists();
      if (!now.delete(id)) now.add(id);
      keepTwists(now);
      sounds.pick();
      draw(`[data-idea="${id}"]`);
    };
  };
  draw();
}

/** Paintings you won hang in rooms; visitors leave tickets that buy help for every campaign. */
export function museumCard(card: Show, back: () => void, art: readonly Art[], base: string): void {
  const m: Museum = readMuseumStore(), byId = new Map(art.map((a) => [a.id, a]));
  const find = (id: string): Piece | undefined => byId.get(id), gold = (id: string) => gallery()[id] === 'gold';
  let chosen: [number, number] | null = null;
  const save = () => keepMuseum(m);
  /** Visitors so far are counted before anything moves, so a change never reaches back. */
  const bank = () => { collect(m, rate(m, find, gold), museumNow()); };
  const draw = (focus = '') => {
    const hung = gallery(), perHour = rate(m, find, gold), now = museumNow(), ready = waiting(m, perHour, now);
    const placed = new Set(m.rooms.flat().filter(Boolean) as string[]), free = art.filter((a) => hung[a.id] && !placed.has(a.id));
    const frame = (id: string) => `<img src="${base}${byId.get(id)!.file}" alt="${esc(byId.get(id)!.title)}" class="${hung[id] === 'gold' ? 'gold' : ''}">`;
    const rooms = m.rooms.map((room, r) => `<h3>Room ${r + 1}</h3><div class="room">${room.map((id, i) => {
      const next = room[i + 1], a = id ? find(id) : undefined, b = next ? find(next) : undefined, why = a && b ? pair(a, b) : null;
      const sel = chosen?.[0] === r && chosen[1] === i;
      return `<button class="place" data-place="${r},${i}" aria-pressed="${sel}" aria-label="${id ? esc(byId.get(id)!.title) : 'An empty place'}">${id && byId.has(id) ? frame(id) : '<span>+</span>'}</button>${i < ROOM - 1 ? `<span class="pair">${why ? `${esc(why.why)}<b>+${why.tickets}</b>` : ''}</span>` : ''}`;
    }).join('')}</div>`).join('');
    const picking = chosen ? `<div class="pick"><p>${m.rooms[chosen[0]]![chosen[1]] ? 'Hang another here, or take it down.' : free.length ? 'Choose a painting to hang here.' : 'Win paintings in the campaign to hang them here.'}</p><div class="wall">${free.map((a) => `<button class="plainbtn" data-hang="${a.id}"><figure class="hung ${hung[a.id]}"><img src="${base}${a.file}" alt="" loading="lazy"><figcaption>${esc(a.title)}, ${esc(a.artist)}</figcaption></figure></button>`).join('')}</div>${m.rooms[chosen[0]]![chosen[1]] ? '<button class="quiet" id="down">Take it down</button>' : ''}</div>` : '';
    const perks = PERKS.map((p) => {
      const price = nextPrice(m, p.id), have = m.perks[p.id] ?? 0;
      return `<button class="perk" data-perk="${p.id}" ${price === null || m.tickets < price ? 'disabled' : ''}><b>${esc(p.name)}${p.prices.length > 1 ? ` ${have}/${p.prices.length}` : have ? ' (yours)' : ''}</b><small>${esc(p.text)}</small><span>${price === null ? 'Bought' : `${num(price)} tickets`}</span></button>`;
    }).join('');
    card(`<h2>Your museum</h2><p>Hang the paintings you won. Each brings a visitor an hour, a gold one two, and paintings side by side bring more: by the same painter, of the same kind, or from the same century. Visitors keep coming while you are away, for up to a day.</p>
      <p class="tickets"><b>${num(m.tickets)}</b> tickets · ${plural(perHour, 'visitor')} an hour <button class="big-btn" id="collect" ${ready ? '' : 'disabled'}>${ready ? `Collect ${num(ready)}` : 'Nothing to collect yet'}</button></p>
      ${rooms}${picking}<h3>Help for every campaign</h3><div class="perks">${perks}</div>
      <div class="row"><button class="big-btn" id="home">Back</button></div>`);
    $('home').onclick = () => { save(); back(); };
    $('collect').onclick = () => { const n = collect(m, perHour, now); save(); if (n) sounds.cash(); draw('#collect'); };
    for (const b of $('card').querySelectorAll<HTMLElement>('[data-place]')) b.onclick = () => {
      const [r, i] = b.dataset.place!.split(',').map(Number) as [number, number];
      chosen = chosen?.[0] === r && chosen[1] === i ? null : [r, i];
      sounds.pick();
      draw(`[data-place="${r},${i}"]`);
    };
    for (const b of $('card').querySelectorAll<HTMLElement>('[data-hang]')) b.onclick = () => {
      const [r, i] = chosen!;
      bank();
      hangIn(m, r, i, b.dataset.hang!);
      chosen = null;
      save();
      sounds.pick();
      draw(`[data-place="${r},${i}"]`);
    };
    document.getElementById('down')?.addEventListener('click', () => {
      const [r, i] = chosen!;
      bank();
      hangIn(m, r, i, null);
      chosen = null;
      save();
      draw(`[data-place="${r},${i}"]`);
    });
    for (const b of $('card').querySelectorAll<HTMLElement>('[data-perk]')) b.onclick = () => {
      if (!buy(m, b.dataset.perk as (typeof PERKS)[number]['id'])) return;
      save();
      sounds.cash();
      draw(`[data-perk="${b.dataset.perk}"]`);
    };
    $('card').querySelector<HTMLElement>(focus || '#home')?.focus();
  };
  draw();
}
