// Ideas on trial: each one bends the rules a little, and each can be switched on or off.

export type TwistId = 'commission' | 'museum' | 'abyme' | 'briefs';
export interface Twist { id: TwistId; name: string; text: string }

export const TWISTS: Twist[] = [
  { id: 'museum', name: 'Your museum', text: 'Hang the paintings you won in rooms. Paintings that go well together bring visitors, even while you are away. Their tickets buy help for every campaign.' },
  { id: 'briefs', name: 'Briefs', text: 'Small side goals against the clock come up while you paint: place so many pieces, edge pieces or pieces of the sky, place a group of three at once, or make no mistakes for a while. Each one met pays points and 5 seconds. Each shows in a card under the score, with a bar for the time it has left.' },
];

/** Ideas that are part of every campaign now, no longer on trial. */
export const BUILT_IN: readonly TwistId[] = ['commission', 'abyme'];

export const isTwist = (id: unknown): id is TwistId => TWISTS.some((t) => t.id === id);

/** Which twists a stored list and an address ask for. `?try=all` or `?try=a,b` add to what is stored. */
export function readTwists(stored: unknown, query = ''): Set<TwistId> {
  const on = new Set<TwistId>(Array.isArray(stored) ? stored.filter(isTwist) : []);
  const ask = new URLSearchParams(query).get('try');
  if (ask) for (const id of ask === 'all' ? TWISTS.map((t) => t.id) : ask.split(',')) if (isTwist(id)) on.add(id);
  return on;
}
