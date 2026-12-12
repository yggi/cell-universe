/**
 * A score played from a point (#235 item 1, decision 143): where it starts, snapped to a sixteenth so a follower's Song
 * Position lands on it, and the controllers and programs it had sent by then, chased so a device sounds as it would
 * there. Pure.
 */

/** A message at a second of the score: a controller, a program, a bend, a pressure. */
export interface TimedMessage {
  readonly at: number;
  readonly data: readonly number[];
}

/** The sixteenth at or before `seconds`, at `bpm`: where a start from there plays from (Song Position counts sixteenths). */
export function startAt(seconds: number, bpm: number): number {
  if (!(seconds > 0) || !(bpm > 0)) return 0;
  const sixteenth = 60 / bpm / 4;
  return Math.floor(seconds / sixteenth + 1e-9) * sixteenth;
}

/** What a message sets, so a later one of it replaces it: a controller by its number, the rest by their status. */
const settingOf = (data: readonly number[]): string | null => {
  const status = data[0] ?? 0;
  const kind = status & 0xf0;
  if (kind === 0xb0) return `${status} ${data[1]}`;
  if (kind === 0xc0 || kind === 0xd0 || kind === 0xe0) return String(status);
  return null;
};

/**
 * The messages before `from` chased: the last of each setting (a controller by its channel and number, a program, a
 * pressure, a bend), in the order they were sent, so a bank select still comes before its program; and those from
 * `from` on, as they are. A message that sets nothing (a note, a system message) before `from` is dropped.
 */
export function chaseMessages<M extends TimedMessage>(messages: readonly M[], from: number): { readonly chased: readonly M[]; readonly after: readonly M[] } {
  if (!(from > 0)) return { chased: [], after: messages };
  const last = new Map<string, number>();
  messages.forEach((m, i) => {
    const s = m.at < from ? settingOf(m.data) : null;
    if (s !== null) last.set(s, i);
  });
  const keep = new Set(last.values());
  return { chased: messages.filter((_, i) => keep.has(i)), after: messages.filter((m) => m.at >= from) };
}
