// The moments of attention (decision 175): as conditions begin and end, each a moment in its own words. Pure: the
// conditions held before and now in, the moments out, so the store's rules are tested without a browser.
import type { Attention } from '../contrib/types';

/** A condition begun or ended, when, in its words. */
export interface Moment {
  readonly key: string;
  readonly subject?: string;
  readonly domain: Attention['domain'];
  readonly says: string;
  readonly at: number;
  /** Whether the condition began (`began`) or ended (`ended`). */
  readonly how: 'began' | 'ended';
  readonly lamp?: string;
  readonly role?: Attention['role'];
}

/** How long a moment is said, in ms: drawn fresh on its tile, its plate and its row. */
export const FRESH_MS = 8000;
/** How long a condition must hold before its end is a moment, and how often one subject says one: at most 1 a second. */
export const QUIET_MS = 1000;
/** How many moments are kept, the newest first. */
export const KEPT = 50;

const strip = (a: Attention) => ({
  key: a.key,
  domain: a.domain,
  ...(a.subject ? { subject: a.subject } : {}),
  ...(a.lamp ? { lamp: a.lamp } : {}),
  ...(a.role ? { role: a.role } : {}),
});

/**
 * The moments between the conditions held before and those held now, at `at`: each begun and each ended that has words
 * for it, none for a subject that said one within `QUIET_MS` (`last`, when each subject last said one).
 */
export function momentsBetween(before: readonly Attention[], now: readonly Attention[], at: number, last: ReadonlyMap<string, number> = new Map()): Moment[] {
  const was = new Map(before.map((a) => [a.key, a]));
  const is = new Map(now.map((a) => [a.key, a]));
  const out: Moment[] = [];
  const quiet = new Set<string>();
  const say = (a: Attention, how: Moment['how'], says: string | undefined) => {
    if (!says) return;
    const who = a.subject ?? a.key;
    if (quiet.has(who) || at - (last.get(who) ?? -Infinity) < QUIET_MS) return;
    quiet.add(who);
    out.push({ ...strip(a), says, at, how });
  };
  for (const a of now) if (!was.has(a.key)) say(a, 'began', a.began);
  for (const a of before) if (!is.has(a.key)) say(a, 'ended', a.ended);
  return out;
}

/** Whether a moment is still said, at `now`. */
export const fresh = (m: Moment, now: number): boolean => now - m.at < FRESH_MS;
