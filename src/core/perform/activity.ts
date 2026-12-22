// What plays at a second, part by part (the stage plan of 2026-12-22, step 5): each part's notes laid out once, asked of
// as the readhead moves, so a stage lights the rows and faces of the parts that sound. Pure: the stage reads it each frame.

/** A note of a part, in seconds as it plays. */
export interface PartNote {
  readonly part: string;
  readonly start: number;
  readonly end: number;
}

/** The parts with a note sounding at a second: asked of each frame, laid out once. */
export type Activity = (t: number) => ReadonlySet<string>;

/** Each part's notes laid out by their starts, so a second asks only the few notes about it. */
export function activityOf(notes: readonly PartNote[]): Activity {
  const by = new Map<string, { starts: number[]; ends: number[]; longest: number }>();
  for (const n of [...notes].sort((a, b) => a.start - b.start)) {
    const p = by.get(n.part) ?? { starts: [], ends: [], longest: 0 };
    p.starts.push(n.start);
    p.ends.push(n.end);
    p.longest = Math.max(p.longest, n.end - n.start);
    by.set(n.part, p);
  }
  return (t) => {
    const on = new Set<string>();
    for (const [part, { starts, ends, longest }] of by) {
      // (the last note begun by t, then back while one begun earlier could still sound)
      let lo = 0;
      let hi = starts.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (starts[mid]! <= t) lo = mid + 1;
        else hi = mid;
      }
      for (let i = lo - 1; i >= 0 && starts[i]! >= t - longest; i--)
        if (ends[i]! > t) {
          on.add(part);
          break;
        }
    }
    return on;
  };
}
