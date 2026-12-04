// Ideas on trial: each one bends the rules a little, and each can be switched on or off.

export type TwistId = 'forgeries' | 'living' | 'pastiche' | 'museum' | 'abyme';
export interface Twist { id: TwistId; name: string; text: string }

export const TWISTS: Twist[] = [
  { id: 'forgeries', name: 'Forgeries', text: 'Some pieces are fakes, a little off in colour. They never join. Drop them in the bin for paint and time; placing one is a mistake. A Loupe shows them.' },
  { id: 'living', name: 'The painting comes alive', text: 'Finish the sky, the water, the greenery or the figures of a level and that part helps you for the rest of it.' },
  { id: 'pastiche', name: 'Pastiche', text: 'Two paintings cut the same way. Some pieces come from the second one: tap a piece to turn it over. A piece from the second painting pays more where its colours are close, and less where they clash. The mix is what gets hung.' },
  { id: 'museum', name: 'Your museum', text: 'Hang the paintings you won in rooms. Paintings that go well together bring visitors, even while you are away. Their tickets buy help for every campaign.' },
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
