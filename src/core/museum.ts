// Your museum: paintings you won hang in rooms, bring visitors while you are away, and their tickets buy help for every campaign.

export interface Piece { id: string; artist: string; date: string; tags?: readonly string[] }
export type PerkId = 'framer' | 'guard' | 'giftshop' | 'room';
export interface Perk { id: PerkId; name: string; text: string; prices: readonly number[] }
export interface Museum {
  /** Each room has six places, in a row. */
  rooms: (string | null)[][];
  tickets: number;
  /** When visitors were last counted, in ms. */
  since: number;
  perks: Partial<Record<PerkId, number>>;
}

export const ROOM = 6, MOST_HOURS = 24, OPENING_GIFT = 25, RESTORER = 40;
export const PERKS: Perk[] = [
  { id: 'framer', name: 'Framer', text: 'Every campaign starts with $3 more', prices: [30, 45, 60] },
  { id: 'guard', name: 'Night Guard', text: 'Every level lasts 5 seconds longer', prices: [50, 90] },
  { id: 'giftshop', name: 'Gift Shop', text: 'Every campaign starts with a Paint by Numbers', prices: [35] },
  { id: 'room', name: 'New Room', text: 'Six more places to hang paintings', prices: [60, 120] },
];
export const perk = (id: PerkId): Perk => PERKS.find((p) => p.id === id)!;

export const emptyMuseum = (now: number): Museum => ({ rooms: [Array(ROOM).fill(null)], tickets: OPENING_GIFT, since: now, perks: {} });

/** A stored museum, repaired, or a new one. */
export function readMuseum(raw: unknown, now: number): Museum {
  const m = raw as Partial<Museum> | null;
  if (!m || typeof m !== 'object' || !Array.isArray(m.rooms)) return emptyMuseum(now);
  const rooms = m.rooms.filter(Array.isArray).map((r) => Array.from({ length: ROOM }, (_, i) => (typeof r[i] === 'string' ? (r[i] as string) : null)));
  const perks: Partial<Record<PerkId, number>> = {};
  for (const p of PERKS) { const n = m.perks?.[p.id]; if (typeof n === 'number' && n > 0) perks[p.id] = Math.min(p.prices.length, Math.floor(n)); }
  while (rooms.length < 1 + (perks.room ?? 0)) rooms.push(Array(ROOM).fill(null));
  const since = typeof m.since === 'number' && Number.isFinite(m.since) ? Math.min(now, m.since) : now;
  // The Restorer gave spare canvases, which are gone: its tickets come back.
  const refund = (m.perks as Record<string, unknown> | undefined)?.restorer ? RESTORER : 0;
  return { rooms, tickets: (typeof m.tickets === 'number' && m.tickets >= 0 ? Math.floor(m.tickets) : 0) + refund, since, perks };
}

const century = (date: string): number | null => { const y = /\d{4}/.exec(date); return y ? Math.floor(Number(y[0]) / 100) : null; };
/** What two paintings side by side add each hour, and why. */
export function pair(a: Piece, b: Piece): { tickets: number; why: string } | null {
  if (a.artist === b.artist) return { tickets: 3, why: 'Same painter' };
  const tag = a.tags?.find((t) => b.tags?.includes(t));
  if (tag) return { tickets: 2, why: 'Go together' };
  const c = century(a.date);
  if (c !== null && c === century(b.date)) return { tickets: 1, why: 'Same century' };
  return null;
}

/** Visitors each hour: one for each painting, two for a gold one, and more for paintings that go well side by side. */
export function rate(m: Museum, find: (id: string) => Piece | undefined, gold: (id: string) => boolean): number {
  let n = 0;
  for (const room of m.rooms)
    room.forEach((id, i) => {
      const a = id ? find(id) : undefined;
      if (!a) return;
      n += gold(a.id) ? 2 : 1;
      const next = room[i + 1], b = next ? find(next) : undefined;
      if (b) n += pair(a, b)?.tickets ?? 0;
    });
  return n;
}

/** Tickets waiting to be collected: at most a day's worth. */
export const waiting = (m: Museum, perHour: number, now: number): number => Math.floor((Math.min(MOST_HOURS, Math.max(0, now - m.since) / 3.6e6)) * perHour);
export function collect(m: Museum, perHour: number, now: number): number {
  const n = waiting(m, perHour, now);
  m.tickets += n;
  m.since = now;
  return n;
}

/** Hangs a painting, or takes one down with null. A painting hangs in one place only. */
export function hangIn(m: Museum, room: number, slot: number, id: string | null): void {
  if (id) for (const r of m.rooms) for (let i = 0; i < r.length; i++) if (r[i] === id) r[i] = null;
  const r = m.rooms[room];
  if (r && slot >= 0 && slot < ROOM) r[slot] = id;
}

export const nextPrice = (m: Museum, id: PerkId): number | null => perk(id).prices[m.perks[id] ?? 0] ?? null;
export function buy(m: Museum, id: PerkId): boolean {
  const price = nextPrice(m, id);
  if (price === null || m.tickets < price) return false;
  m.tickets -= price;
  m.perks[id] = (m.perks[id] ?? 0) + 1;
  if (id === 'room') m.rooms.push(Array(ROOM).fill(null));
  return true;
}

/** What the museum gives each new campaign. */
export function perksOf(m: Museum): { coins: number; seconds: number; boosters: string[] } {
  const p = m.perks;
  return { coins: 3 * (p.framer ?? 0), seconds: 5 * (p.guard ?? 0), boosters: p.giftshop ? ['numbers'] : [] };
}
