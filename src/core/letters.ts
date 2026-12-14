// Letters from the museum's patron, Agnes Hale: one comes to the mailbox after each campaign, and each asks for
// something the game can check. A letter answered gives a paintbox point, once. Pure, so it can be tested.

/** What the letters can ask about. */
export interface Facts {
  /** Paintings with at least one restoration step done. */
  restored: number;
  /** Paintings hanging. */
  hung: number;
  /** Paintings hanging in gold frames. */
  gold: number;
  /** Collections won. */
  won: number;
  /** Things done in the museum, such as reading a plaque. */
  seen: readonly string[];
  /** Opening hours held. */
  hours?: number;
  /** Talks given to visitors at the lectern. */
  talks?: number;
  /** The most wishes met in one opening hour. */
  bestWishes?: number;
  /** Paintings with every restoration step done. */
  fullyRestored?: number;
  /** Paintings joined side by side on the great hall's wall. */
  cords?: number;
  /** The rooms built with donations. */
  built?: readonly string[];
  /** Henry's crate: opened, and its painting restored, and hanging in the great hall. */
  crate?: { opened: boolean; restored: boolean; inGreatHall: boolean };
}

/** The critic's stars, each for one thing the museum does well, in the order they are told. */
export const STARS: readonly { id: string; says: string; has: (f: Facts) => boolean }[] = [
  { id: 'walls', says: '10 paintings hanging', has: (f) => f.hung >= 10 },
  { id: 'care', says: 'A painting fully restored', has: (f) => (f.fullyRestored ?? 0) >= 1 },
  { id: 'hang', says: '3 gold cords on the great hall’s wall', has: (f) => (f.cords ?? 0) >= 3 },
  { id: 'talk', says: 'A talk given to visitors', has: (f) => (f.talks ?? 0) >= 1 },
  { id: 'welcome', says: '5 wishes met in one opening hour', has: (f) => (f.bestWishes ?? 0) >= 5 },
];
/** How many of the critic's stars the museum has. */
export const stars = (f: Facts): number => STARS.filter((s) => s.has(f)).length;
/** The next star still to earn, if any. */
export const nextStar = (f: Facts): (typeof STARS)[number] | null => STARS.find((s) => !s.has(f)) ?? null;

export interface Letter {
  id: string;
  /** The chapter it belongs to, from 1. */
  chapter: number;
  title: string;
  /** The letter, paragraph by paragraph, after "Dear curator,". */
  lines: string[];
  /** What it asks for, in a line. */
  ask: string;
  done: (f: Facts) => boolean;
}

export const FROM = 'Agnes Hale';

/** The chapters: what each is about. */
export const CHAPTERS = ['The house opens', 'The critic', 'Henry’s crate', 'Agnes visits'] as const;

/** Chapter 1, the house opens: letters that teach the museum. Chapter 2, a critic comes to write about it. Chapter 3,
 * Henry's last painting turns up in the attic. Chapter 4, Agnes comes to see it. */
export const LETTERS: readonly Letter[] = [
  {
    id: 'opens', chapter: 1, title: 'The house opens',
    lines: [
      'This house was my late husband’s, and the museum was his dream. My knees no longer manage the stairs, so I will write to you instead.',
      'The bench in the cellar has waited a long time for a steady hand.',
    ],
    ask: 'Restore one step of a painting at the bench in the cellar.',
    done: (f) => f.restored >= 1,
  },
  {
    id: 'rooms', chapter: 1, title: 'A room for each',
    lines: [
      'Henry always said a collection needs a room of its own, and a plaque by the door to say why its paintings belong together.',
      'I cannot see the rooms any more. Read one of the plaques for me.',
    ],
    ask: 'Read the plaque of a collection room.',
    done: (f) => f.seen.includes('plaque'),
  },
  {
    id: 'hooks', chapter: 1, title: 'Empty hooks',
    lines: [
      'Empty hooks make a house feel sad. Every painting you hang fills one, and Henry put up a great many hooks.',
    ],
    ask: 'Have 10 paintings hanging in the museum.',
    done: (f) => f.hung >= 10,
  },
  {
    id: 'gold', chapter: 1, title: 'A little gold leaf',
    lines: [
      'Henry kept a little gold leaf in a drawer, for the paintings that came out just right.',
      'The drawer is still full. Please use some.',
    ],
    ask: 'Hang a painting in a gold frame.',
    done: (f) => f.gold >= 1,
  },
  {
    id: 'brass', chapter: 1, title: 'The first brass plaque',
    lines: [
      'When a whole collection is won, its plaque turns to brass. Henry polished his every Sunday.',
      'I would so like to hear that one shines again.',
    ],
    ask: 'Win a campaign in one of the collections.',
    done: (f) => f.won >= 1,
  },
  {
    id: 'critic', chapter: 2, title: 'A critic in town',
    lines: [
      'The newspaper is sending its art critic to write about the museum. She gives stars, from none to five, and Henry never got past two.',
      'She will want to see the doors open and visitors inside.',
    ],
    ask: 'Ring the bell and hold an opening hour.',
    done: (f) => (f.hours ?? 0) >= 1,
  },
  {
    id: 'cords', chapter: 2, title: 'Paintings that belong together',
    lines: [
      'Henry hung the great hall the old way, frame to frame up to the ceiling. Two paintings that belong together side by side, he said, talk to each other.',
    ],
    ask: 'Join two paintings with a gold cord on the great hall’s wall.',
    done: (f) => (f.cords ?? 0) >= 1,
  },
  {
    id: 'talk', chapter: 2, title: 'A few words at the lectern',
    lines: [
      'The critic writes that a museum should be talked about inside its own walls. Henry was too shy for it. You are not, I think.',
    ],
    ask: 'Give a talk at the lectern to visitors during an opening hour.',
    done: (f) => (f.talks ?? 0) >= 1,
  },
  {
    id: 'wishes', chapter: 2, title: 'What visitors come for',
    lines: [
      'Visitors come with a painting in mind. Show them the way, and they leave something in the box, and tell their friends.',
    ],
    ask: 'Meet 5 visitors’ wishes in one opening hour.',
    done: (f) => (f.bestWishes ?? 0) >= 5,
  },
  {
    id: 'review', chapter: 2, title: 'The review',
    lines: [
      'The review is out. I had it read to me twice. Three stars would be one more than Henry ever had.',
      'The card at the end of an opening hour shows her stars, and what she still wants to see.',
    ],
    ask: 'Earn 3 of the critic’s stars.',
    done: (f) => stars(f) >= 3,
  },
  {
    id: 'attic', chapter: 3, title: 'Up under the roof',
    lines: [
      'There is one room in the house I have not been in since Henry died: the attic. His things are up there, and a crate he never let anyone open.',
      'Build the attic room, and see what is in it.',
    ],
    ask: 'Build the attic with what is in the donation box.',
    done: (f) => (f.built ?? []).includes('attic'),
  },
  {
    id: 'crate', chapter: 3, title: 'Henry’s crate',
    lines: [
      'The crate is nailed shut and marked in his hand. He said it was the last painting he bought, and the best.',
    ],
    ask: 'Open Henry’s crate in the attic.',
    done: (f) => !!f.crate?.opened,
  },
  {
    id: 'henry', chapter: 3, title: 'His last painting',
    lines: [
      'Years in a crate are hard on a painting. It will need every treatment the bench can give it.',
      'Take your time. Henry always said a restorer should never hurry.',
    ],
    ask: 'Restore Henry’s painting from the crate, every step.',
    done: (f) => !!f.crate?.restored,
  },
  {
    id: 'hanging', chapter: 3, title: 'A place of honour',
    lines: [
      'Henry’s painting should hang where everyone can see it, in the great hall, among the others.',
    ],
    ask: 'Hang Henry’s painting on the great hall’s wall.',
    done: (f) => !!f.crate?.inGreatHall,
  },
  {
    id: 'visit', chapter: 4, title: 'I will come myself',
    lines: [
      'I have decided. Stairs or no stairs, I am coming to see Henry’s painting on the wall. Ring the bell, and I will be among the visitors.',
    ],
    ask: 'Hold an opening hour, and Agnes comes to see the painting.',
    done: (f) => f.seen.includes('agnes'),
  },
  {
    id: 'five', chapter: 4, title: 'Five stars',
    lines: [
      'I stood in front of it a long time. Thank you, curator.',
      'Henry would have liked one more thing: the critic’s fifth star. I think this museum deserves all of them.',
    ],
    ask: 'Earn all 5 of the critic’s stars.',
    done: (f) => stars(f) >= 5,
  },
];

/** At most this many letters wait unanswered; the next comes once one is answered. */
export const MOST_WAITING = 2;

export interface Letters {
  /** How many letters have come, in order. */
  sent: number;
  /** Letters whose seal is broken. */
  opened: string[];
  /** Letters answered, each worth a paintbox point. */
  answered: string[];
  /** Things done in the museum that letters ask about. */
  seen: string[];
}

const ids = (x: unknown): string[] => (Array.isArray(x) ? [...new Set(x.filter((s): s is string => typeof s === 'string'))] : []);
export function readLetters(x: unknown): Letters {
  const o = (x && typeof x === 'object' ? x : {}) as Partial<Record<keyof Letters, unknown>>;
  const sent = Number.isInteger(o.sent) ? Math.min(LETTERS.length, Math.max(0, o.sent as number)) : 0, come = LETTERS.slice(0, sent).map((l) => l.id);
  return { sent, opened: ids(o.opened).filter((id) => come.includes(id)), answered: ids(o.answered).filter((id) => come.includes(id)), seen: ids(o.seen) };
}

/** The letters come so far. */
export const arrived = (s: Letters): Letter[] => LETTERS.slice(0, s.sent);
/** Come and not yet answered. */
export const waiting = (s: Letters): Letter[] => arrived(s).filter((l) => !s.answered.includes(l.id));
/** Come and still sealed. */
export const sealed = (s: Letters): Letter[] => arrived(s).filter((l) => !s.opened.includes(l.id));

/** The first letter is waiting the first time the museum opens. */
export const welcome = (s: Letters): Letters => (s.sent ? s : { ...s, sent: 1 });
/** After a campaign: the next letter comes, unless too many wait or none are left. Only once the museum has opened. */
export const deliver = (s: Letters): Letters => (s.sent && s.sent < LETTERS.length && waiting(s).length < MOST_WAITING ? { ...s, sent: s.sent + 1 } : s);
export const open = (s: Letters, id: string): Letters => (arrived(s).some((l) => l.id === id) && !s.opened.includes(id) ? { ...s, opened: [...s.opened, id] } : s);
/** Answers a letter whose request is met; unchanged otherwise. */
export function answer(s: Letters, id: string, f: Facts): Letters {
  const l = waiting(s).find((x) => x.id === id);
  return l && s.opened.includes(id) && l.done(f) ? { ...s, answered: [...s.answered, id] } : s;
}
export const see = (s: Letters, what: string): Letters => (s.seen.includes(what) ? s : { ...s, seen: [...s.seen, what] });
