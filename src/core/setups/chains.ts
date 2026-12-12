/**
 * A setup's chains (decision 133, cell-universe#202 rung 5): its patch followed where a crossing passes notes into a page
 * of cells, from a device or this computer's keys (the head) through at most one processor to an instrument. A chain is
 * what the app plays while it runs on the setup; what can't be followed is said, a problem in words. Pure.
 */
import { isHost, hostWords, type PatchRoute } from '../format/library';

/** What a patch's end is: a device, a page of cells the notes go into, something else of the library, or missing. */
export type EndKind = 'device' | 'processor' | 'instrument' | 'other' | 'missing';

/** A chain: the notes a device plays (`from`, or `COMPUTER`) on `channel`, through a processor where one is, into an instrument. */
export interface Chain {
  readonly from: string;
  /** The channel its notes are taken from: 0 every one, a number that one, a list those. */
  readonly channel: number | readonly number[];
  readonly through?: string;
  readonly to: string;
}

/** Whether a message on a channel 1–16 is one a chain takes. */
export function takesChannel(chain: Pick<Chain, 'channel'>, channel: number): boolean {
  const c = chain.channel;
  return c === 0 || (typeof c === 'number' ? c === channel : c.includes(channel));
}

const isPage = (k: EndKind) => k === 'processor' || k === 'instrument';

/**
 * The chains a patch makes, and what stops one: an end missing from the library or of no kind notes go into, a
 * processor passing to nothing or to a device, two processors in a row, an instrument passing on. `title` names a page.
 */
export function chainsOf(
  patch: readonly PatchRoute[],
  kindOf: (page: string) => EndKind,
  title: (page: string) => string = (p) => p,
): { readonly chains: Chain[]; readonly problems: string[] } {
  const kind = (p: string): EndKind => (isHost(p) ? 'device' : kindOf(p));
  const chains: Chain[] = [];
  const problems = new Set<string>();
  const onward = (page: string) => patch.filter((r) => r.from === page);
  for (const r of patch) {
    const from = kind(r.from);
    const to = kind(r.to);
    if (from !== 'device' && !isPage(from)) problems.add(`${title(r.from)} ${from === 'missing' ? 'isn’t in the library' : 'is no device, processor or instrument'}.`);
    if (to === 'missing') problems.add(`${title(r.to)} isn’t in the library.`);
    else if (to === 'other') problems.add(`${title(r.to)} is no device, processor or instrument: nothing goes into it.`);
    if (from === 'instrument') problems.add(`${title(r.from)} is an instrument: it plays what goes into it, and passes nothing on.`);
    if (from === 'processor' && to === 'device') problems.add(`${title(r.from)} passes to ${title(r.to)}, a device: a processor passes into an instrument of cells.`);
    if (from === 'processor' && to === 'processor') problems.add(`${title(r.from)} passes into ${title(r.to)}: a chain runs through one processor.`);
    if (from !== 'device' || !isPage(to)) continue;
    if (to === 'instrument') {
      chains.push({ from: r.from, channel: r.channel, to: r.to });
      continue;
    }
    const next = onward(r.to).filter((n) => kind(n.to) === 'instrument');
    if (!onward(r.to).length) problems.add(`${title(r.to)} passes to nothing: cross it into an instrument.`);
    for (const n of next) chains.push({ from: r.from, channel: r.channel, through: r.to, to: n.to });
  }
  return { chains, problems: [...problems] };
}

/** A chain in words: `Launchkey → Arpeggio → Saw bass`. */
export const chainWords = (c: Chain, title: (page: string) => string): string =>
  [isHost(c.from) ? `${hostWords()}’s keys` : title(c.from), ...(c.through ? [title(c.through)] : []), title(c.to)].join(' → ');
