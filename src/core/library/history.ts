/**
 * The library's history kept (decision 176): each change and each moment of attention a line of JSON in a file a
 * month, `.history/2026-12.jsonl`, in the library's hidden `.history/`, synced with it where its mirror is; what it did,
 * when, who, the pages it touched; never its bytes, so a change kept is read, not undone. The newest `HISTORY_SHOWN` are
 * read as the library opens. Pure: lines in and out.
 */

/** Where the history is kept: the one hidden folder that is the library's own and travels with it. */
export const HISTORY_FOLDER = '.history';
/** How many entries are read back as the library opens: this month's and the last's, the newest so many. */
export const HISTORY_SHOWN = 500;

/** A line of the history. */
export interface HistoryEntry {
  /** When, as an ISO time. */
  readonly at: string;
  /** A change to the library or a device (decision 062), or a moment of attention (decision 175). */
  readonly kind: 'change' | 'moment';
  readonly what: string;
  /** Who made a change. */
  readonly by?: 'person' | 'agent';
  /** The library's paths a change touched. */
  readonly paths?: readonly string[];
  /** The page a moment is about. */
  readonly subject?: string;
}

/** The month's file an entry goes in, by its time: `.history/2026-12.jsonl`. */
export const historyPath = (at: string): string => `${HISTORY_FOLDER}/${at.slice(0, 7)}.jsonl`;

/** The month before a month's file's: where the history is read on from. */
export function previousHistoryPath(at: string): string {
  const [y, m] = at.slice(0, 7).split('-').map(Number) as [number, number];
  const p = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
  return `${HISTORY_FOLDER}/${p}.jsonl`;
}

/** An entry as its line. */
export const historyLine = (e: HistoryEntry): string => JSON.stringify(e);

const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');

/** A file's entries, the oldest first: a line that doesn't read (a hand's edit, a write cut short) is left out. */
export function readHistory(text: string): HistoryEntry[] {
  const out: HistoryEntry[] = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try {
      const o = JSON.parse(line) as Record<string, unknown>;
      if (typeof o.at !== 'string' || typeof o.what !== 'string' || (o.kind !== 'change' && o.kind !== 'moment')) continue;
      out.push({
        at: o.at,
        kind: o.kind,
        what: o.what,
        ...(o.by === 'person' || o.by === 'agent' ? { by: o.by } : {}),
        ...(strings(o.paths) ? { paths: o.paths } : {}),
        ...(typeof o.subject === 'string' ? { subject: o.subject } : {}),
      });
    } catch {
      // a line that doesn't read is skipped
    }
  }
  return out;
}

/** A file's text with entries added at its end. */
export const appendHistory = (text: string, entries: readonly HistoryEntry[]): string =>
  `${text}${text && !text.endsWith('\n') ? '\n' : ''}${entries.map((e) => `${historyLine(e)}\n`).join('')}`;
