/**
 * Pure helpers behind the cash-out destination picker, kept out of the screen so
 * they can be unit-tested. A country can have dozens of banks (Nigeria has 100+),
 * so the screen shows only a handful as quick-pick badges and puts the rest
 * behind a searchable "Others" list.
 */
export interface PickableDestination {
  code: string;
  name: string;
  type?: string;
  /** Set by the server on the options worth showing as quick-pick badges (the most-used banks and mobile money), so a country's badges aren't just its alphabetically-first banks. Absent on an older server. */
  featured?: boolean;
}

/**
 * One entry per code. Flutterwave's lists repeat a code under two names (e.g.
 * Nigeria 090176, Kenya 63 and 74), and a code is all a transfer sends, so they're
 * the same destination. Badges and list rows are keyed by code, so a repeat is a
 * React "two children with the same key" error. The server de-duplicates too;
 * this keeps the app safe against a server that hasn't been updated yet. Keeps the
 * fuller name, and the position of the first occurrence.
 */
export function uniqueByCode<T extends PickableDestination>(all: T[]): T[] {
  const byCode = new Map<string, T>();
  for (const destination of all) {
    const existing = byCode.get(destination.code);
    if (!existing || destination.name.length > existing.name.length) {
      byCode.set(destination.code, destination);
    }
  }

  return Array.from(byCode.values());
}

/** How many destinations show as badges before the rest move behind "Others". */
export const MAX_QUICK_PICKS = 10;

/** The options that belong in the badge row: the ones the server flagged `featured`, or - for an older server that doesn't - simply the first `max`. */
function baseQuickPicks<T extends PickableDestination>(all: T[], max: number): T[] {
  const featured = all.filter((d) => d.featured);

  return (featured.length > 0 ? featured : all).slice(0, max);
}

/**
 * The badges to show, in the order the list is in (A to Z from the server). If the
 * member picked something from the "Others" list that isn't a badge, it's added
 * in its own place in that order so their choice stays visible instead of
 * disappearing into the list they just closed.
 */
export function quickPicks<T extends PickableDestination>(all: T[], selectedCode: string, max: number = MAX_QUICK_PICKS): T[] {
  const base = baseQuickPicks(all, max);
  if (!selectedCode || base.some((d) => d.code === selectedCode) || !all.some((d) => d.code === selectedCode)) {
    return base;
  }
  const keep = new Set([...base.map((d) => d.code), selectedCode]);

  return all.filter((d) => keep.has(d.code));
}

/** Whether there are destinations beyond the badges, i.e. whether to show "Others". */
export function hasMore<T extends PickableDestination>(all: T[], max: number = MAX_QUICK_PICKS): boolean {
  return all.length > baseQuickPicks(all, max).length;
}

/**
 * Mobile money first, then everything else, each group A to Z (case-insensitive).
 * The server already sends this order; the app re-applies it to the full "Others"
 * list so that list is orderly even against a server that hasn't been updated.
 */
export function sortAlphabetically<T extends PickableDestination>(all: T[]): T[] {
  const group = (d: T) => (d.type === 'mobile-money' ? 0 : 1);

  return [...all].sort((a, b) => {
    if (group(a) !== group(b)) {
      return group(a) - group(b);
    }
    const nameA = a.name.toLowerCase();
    const nameB = b.name.toLowerCase();

    return nameA < nameB ? -1 : nameA > nameB ? 1 : 0;
  });
}

function normalize(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Case-insensitive "contains" search on the name. An empty query returns everything. */
export function filterDestinations<T extends PickableDestination>(all: T[], query: string): T[] {
  const needle = normalize(query);
  if (!needle) {
    return all;
  }

  return all.filter((d) => normalize(d.name).includes(needle));
}
