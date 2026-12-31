/**
 * A setup's chains (decision 133, cell-universe#202 rung 5): its patch followed where a crossing passes notes into a page
 * of cells, from a device or this computer's keys (the head) through up to three processors to an instrument, or to a
 * device, the processors before the last run here (decisions 183 and 188), or those of cells handed to a device that
 * runs chains of them (decision 217). A chain is
 * what the app plays while it runs on the setup; what can't be followed is said, a problem in words. Pure.
 */
import { isHost, hostWords, type PatchRoute } from '../format/library';

/** What a patch's end is: a device, a page of cells the notes go into, something else of the library, or missing. */
export type EndKind = 'device' | 'processor' | 'instrument' | 'other' | 'missing';

/**
 * A chain: the notes a device plays (`from`, or `COMPUTER`) on `channel`, through up to `MAX_THROUGH` processors in a
 * row where it has any, into an instrument of cells or, where every processor runs here, a device (decision 183).
 */
export interface Chain {
  readonly from: string;
  /** The channel its notes are taken from: 0 every one, a number that one, a list those. */
  readonly channel: number | readonly number[];
  /** Its processors, in the order the notes go through them. */
  readonly through?: readonly string[];
  readonly to: string;
  /** Its processors of cells are handed to the device it ends on and played there, in a row (decision 217). */
  readonly there?: true;
}

/** The processors a chain runs through in a row, at most (decision 183). */
export const MAX_THROUGH = 3;

/** Whether a message on a channel 1–16 is one a chain takes. */
export function takesChannel(chain: Pick<Chain, 'channel'>, channel: number): boolean {
  const c = chain.channel;
  return c === 0 || (typeof c === 'number' ? c === channel : c.includes(channel));
}

const isPage = (k: EndKind) => k === 'processor' || k === 'instrument';

/**
 * The chains a patch makes, and what stops one: an end missing from the library or of no kind notes go into, a
 * processor passing to nothing, more than `MAX_THROUGH` processors in a row, an instrument passing on. A processor
 * runs here (`live`, an autochord) or in cells: one in cells passes into an instrument of cells or a device, never into
 * another processor here, so it is a chain's last; a chain may end on a device (decisions 183 and 188). Into a device
 * that runs chains of processors of cells (`runsOn`, how many in a row; its manifest's `chains`), those after the ones
 * run here may be several in a row, up to that many: handed to it and played there (decision 217). `title` names a page.
 */
export function chainsOf(
  patch: readonly PatchRoute[],
  kindOf: (page: string) => EndKind,
  title: (page: string) => string = (p) => p,
  live: (page: string) => boolean = () => false,
  runsOn: (device: string) => number = () => 0,
): { readonly chains: Chain[]; readonly problems: string[] } {
  const kind = (p: string): EndKind => (isHost(p) ? 'device' : kindOf(p));
  const chains: Chain[] = [];
  const problems = new Set<string>();
  const onward = (page: string) => patch.filter((r) => r.from === page);
  // (whether a page's notes reach a device that runs chains of processors of cells, decision 217)
  const intoChains = (page: string, seen: readonly string[] = []): boolean =>
    !seen.includes(page) && onward(page).some((n) => (kind(n.to) === 'device' ? runsOn(n.to) > 0 : intoChains(n.to, [...seen, page])));
  const cellsOnward = (from: string, to: string, there = 0) =>
    `${title(from)} runs in cells: it passes into an instrument or a device, not on into ${title(to)}${there ? ` (the device runs ${there} of cells in a row, none after one run here)` : ''}.`;
  for (const r of patch) {
    const from = kind(r.from);
    const to = kind(r.to);
    if (from !== 'device' && !isPage(from)) problems.add(`${title(r.from)} ${from === 'missing' ? 'isn’t in the library' : 'is no device, processor or instrument'}.`);
    if (to === 'missing') problems.add(`${title(r.to)} isn’t in the library.`);
    else if (to === 'other') problems.add(`${title(r.to)} is no device, processor or instrument: nothing goes into it.`);
    if (from === 'instrument') problems.add(`${title(r.from)} is an instrument: it plays what goes into it, and passes nothing on.`);
    if (from === 'processor' && !live(r.from) && to === 'processor' && !intoChains(r.to)) problems.add(cellsOnward(r.from, r.to));
  }
  // each crossing from a device into a page of cells followed, processor by processor
  const follow = (head: PatchRoute, page: string, through: readonly string[]): void => {
    if (kind(page) === 'instrument') return void chains.push({ from: head.from, channel: head.channel, ...(through.length ? { through } : {}), to: page });
    if (through.includes(page)) return void problems.add(`${title(page)} passes back into itself.`);
    const next = [...through, page];
    if (next.length > MAX_THROUGH) return void problems.add(`${next.map(title).join(' → ')}: a chain runs through ${MAX_THROUGH} processors at most.`);
    const out = onward(page);
    if (!out.length) problems.add(`${title(page)} passes to nothing: cross it into an instrument.`);
    for (const n of out) {
      const k = kind(n.to);
      if (k === 'instrument') {
        if (next.slice(0, -1).every(live)) follow(head, n.to, next);
        else
          problems.add(
            cellsOnward(
              next.find((t) => !live(t))!,
              next[next.findIndex((t) => !live(t)) + 1]!,
            ),
          );
      } else if (k === 'processor') {
        follow(head, n.to, next);
      } else if (k === 'device') {
        // (the processors before the last run here, the last here or in cells, its notes played out, decision 188; or
        // those of cells after the ones run here handed to the device, as many in a row as it runs, decision 217)
        const cells = next.findIndex((t) => !live(t));
        if (next.slice(0, -1).every(live)) chains.push({ from: head.from, channel: head.channel, through: next, to: n.to });
        else if (next.slice(cells).every((t) => !live(t)) && next.length - cells <= runsOn(n.to))
          chains.push({ from: head.from, channel: head.channel, through: next, to: n.to, there: true });
        else problems.add(cellsOnward(next[cells]!, next[cells + 1]!, runsOn(n.to)));
      }
    }
  };
  for (const r of patch) if (kind(r.from) === 'device' && isPage(kind(r.to))) follow(r, r.to, []);
  return { chains, problems: [...problems] };
}

/** A chain in words: `Launchkey → Arpeggio → Saw bass`. */
export const chainWords = (c: Chain, title: (page: string) => string): string =>
  [isHost(c.from) ? `${hostWords()}’s keys` : title(c.from), ...(c.through ?? []).map(title), title(c.to)].join(' → ');
