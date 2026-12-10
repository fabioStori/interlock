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
}

export interface Letter {
  id: string;
  title: string;
  /** The letter, paragraph by paragraph, after "Dear curator,". */
  lines: string[];
  /** What it asks for, in a line. */
  ask: string;
  done: (f: Facts) => boolean;
}

export const FROM = 'Agnes Hale';

/** Chapter 1, the house opens: letters that teach the museum. */
export const LETTERS: readonly Letter[] = [
  {
    id: 'opens', title: 'The house opens',
    lines: [
      'This house was my late husband’s, and the museum was his dream. My knees no longer manage the stairs, so I will write to you instead.',
      'The studio table at the back has waited a long time for a steady hand.',
    ],
    ask: 'Restore one step of a painting at the studio table.',
    done: (f) => f.restored >= 1,
  },
  {
    id: 'rooms', title: 'A room for each',
    lines: [
      'Henry always said a collection needs a room of its own, and a plaque by the door to say why its paintings belong together.',
      'I cannot see the rooms any more. Read one of the plaques for me.',
    ],
    ask: 'Read the plaque of a collection room.',
    done: (f) => f.seen.includes('plaque'),
  },
  {
    id: 'hooks', title: 'Empty hooks',
    lines: [
      'Empty hooks make a house feel sad. Every painting you hang fills one, and Henry put up a great many hooks.',
    ],
    ask: 'Have 10 paintings hanging in the museum.',
    done: (f) => f.hung >= 10,
  },
  {
    id: 'gold', title: 'A little gold leaf',
    lines: [
      'Henry kept a little gold leaf in a drawer, for the paintings that came out just right.',
      'The drawer is still full. Please use some.',
    ],
    ask: 'Hang a painting in a gold frame.',
    done: (f) => f.gold >= 1,
  },
  {
    id: 'brass', title: 'The first brass plaque',
    lines: [
      'When a whole collection is won, its plaque turns to brass. Henry polished his every Sunday.',
      'I would so like to hear that one shines again.',
    ],
    ask: 'Win a campaign in one of the collections.',
    done: (f) => f.won >= 1,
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
