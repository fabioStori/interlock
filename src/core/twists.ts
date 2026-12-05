// Ideas on trial: each one bends the rules a little, and each can be switched on or off.

export type TwistId = 'forgeries' | 'living' | 'borrowed' | 'commission' | 'museum' | 'abyme' | 'briefs';
export interface Twist { id: TwistId; name: string; text: string }

export const TWISTS: Twist[] = [
  { id: 'forgeries', name: 'Forgeries', text: 'Some pieces are fakes, a little off in colour. They never join. Drop them in the bin for paint and time; placing one is a mistake. A Loupe shows them.' },
  { id: 'living', name: 'The painting comes alive', text: 'Finish the sky, the water, the greenery or the figures of a level and that part helps you for the rest of it.' },
  { id: 'borrowed', name: 'Borrowed sky', text: 'Before a painting, its sky, water, greenery or figures may be swapped for that part of a painting you have hung: the one that fits best. The reference shows the mix before the clock starts. Borrowed pieces pay double paint: 20 a piece instead of 10.' },
  { id: 'commission', name: 'Commissions', text: 'A patron writes a request on one of the canvases you choose from: this painting, with an area from another one. The area is outlined on the canvas while you hold a piece. Place all of it with no mistakes and nothing grey for a prize of $3.' },
  { id: 'museum', name: 'Your museum', text: 'Hang the paintings you won in rooms. Paintings that go well together bring visitors, even while you are away. Their tickets buy help for every campaign.' },
  { id: 'briefs', name: 'Briefs', text: 'Small side goals against the clock come up while you paint: place so many pieces, edge pieces or pieces of the sky, place a group of three at once, or make no mistakes for a while. Each one met pays points and 5 seconds.' },
  { id: 'abyme', name: 'Mise en abyme', text: 'The last painting of a campaign is a wall of the paintings you hung on the way. Gold ones pay more, grey ones are faded.' },
];

export const isTwist = (id: unknown): id is TwistId => TWISTS.some((t) => t.id === id);

/** Which twists a stored list and an address ask for. `?try=all` or `?try=a,b` add to what is stored. */
export function readTwists(stored: unknown, query = ''): Set<TwistId> {
  const on = new Set<TwistId>(Array.isArray(stored) ? stored.filter(isTwist) : []);
  const ask = new URLSearchParams(query).get('try');
  if (ask) for (const id of ask === 'all' ? TWISTS.map((t) => t.id) : ask.split(',')) if (isTwist(id)) on.add(id);
  return on;
}
