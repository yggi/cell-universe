import { describe, expect, it } from 'vitest';
import { readEntry, type LibraryPage, type SetupPage } from '../format/library';
import { COMPUTER } from '../format/library';
import { chainsOf, chainWords, takesChannel, type EndKind } from './chains';

const kinds: Record<string, EndKind> = {
  'devices/launchkey': 'device',
  'devices/ct': 'device',
  'processors/seed/keys-arpeggio': 'processor',
  'processors/other': 'processor',
  'instruments/seed/saw-bass': 'instrument',
  'instruments/seed/fm-piano': 'instrument',
  'notes/plan': 'other',
};
const kindOf = (p: string): EndKind => kinds[p] ?? 'missing';
const title = (p: string) => p.split('/').pop()!;

describe("a setup's chains (decision 133)", () => {
  it('reads a crossing into a page of cells, its channel as played where it has none', () => {
    const text =
      '---\nkind: setup\npatch:\n  - from: "[[devices/launchkey]]"\n    to: "[[processors/seed/keys-arpeggio]]"\n    channel: 0\n  - from: "[[processors/seed/keys-arpeggio]]"\n    to: "[[instruments/seed/saw-bass]]"\n---\n';
    const page = (readEntry('setups/chain', text) as { page: LibraryPage }).page as SetupPage;
    expect(page.patch).toEqual([
      { from: 'devices/launchkey', to: 'processors/seed/keys-arpeggio', channel: 0 },
      { from: 'processors/seed/keys-arpeggio', to: 'instruments/seed/saw-bass', channel: 0 },
    ]);
    const { chains, problems } = chainsOf(page.patch!, kindOf, title);
    expect(problems).toEqual([]);
    expect(chains).toEqual([{ from: 'devices/launchkey', channel: 0, through: ['processors/seed/keys-arpeggio'], to: 'instruments/seed/saw-bass' }]);
    expect(chainWords(chains[0]!, title)).toBe('launchkey → keys-arpeggio → saw-bass');
  });

  it('follows the keys straight into an instrument, a processor into two, and passes by device to device', () => {
    const { chains, problems } = chainsOf(
      [
        { from: COMPUTER, to: 'instruments/seed/fm-piano', channel: 1 },
        { from: 'devices/launchkey', to: 'devices/ct', channel: 2 },
        { from: 'devices/launchkey', to: 'processors/seed/keys-arpeggio', channel: [1, 2] },
        { from: 'processors/seed/keys-arpeggio', to: 'instruments/seed/saw-bass', channel: 0 },
        { from: 'processors/seed/keys-arpeggio', to: 'instruments/seed/fm-piano', channel: 0 },
      ],
      kindOf,
      title,
    );
    expect(problems).toEqual([]);
    expect(chains.map((c) => chainWords(c, title))).toEqual(['This computer’s keys → fm-piano', 'launchkey → keys-arpeggio → saw-bass', 'launchkey → keys-arpeggio → fm-piano']);
    expect([1, 2, 3].map((ch) => takesChannel(chains[1]!, ch))).toEqual([true, true, false]);
    expect(takesChannel(chains[0]!, 2)).toBe(false);
  });

  it('says what stops a chain', () => {
    const { chains, problems } = chainsOf(
      [
        { from: 'devices/launchkey', to: 'processors/gone', channel: 0 },
        { from: 'devices/launchkey', to: 'notes/plan', channel: 0 },
        { from: 'devices/launchkey', to: 'processors/other', channel: 0 },
        { from: 'processors/seed/keys-arpeggio', to: 'devices/ct', channel: 0 },
        { from: 'processors/seed/keys-arpeggio', to: 'processors/other', channel: 0 },
        { from: 'instruments/seed/saw-bass', to: 'instruments/seed/fm-piano', channel: 0 },
      ],
      kindOf,
      title,
    );
    expect(chains).toEqual([]);
    expect(problems).toEqual([
      'gone isn’t in the library.',
      'plan is no device, processor or instrument: nothing goes into it.',
      'keys-arpeggio runs in cells: it passes into an instrument or a device, not on into other.',
      'saw-bass is an instrument: it plays what goes into it, and passes nothing on.',
      'other passes to nothing: cross it into an instrument.',
    ]);
  });

  it('runs through up to three processors, into a device where each runs here (decision 183)', () => {
    const live = (p: string) => p.startsWith('processors/live/');
    const k = (p: string): EndKind => (p.startsWith('processors/live/') ? 'processor' : kindOf(p));
    const { chains, problems } = chainsOf(
      [
        { from: COMPUTER, to: 'processors/live/chord', channel: 0 },
        { from: 'processors/live/chord', to: 'processors/live/up', channel: 0 },
        { from: 'processors/live/up', to: 'processors/seed/keys-arpeggio', channel: 0 },
        { from: 'processors/seed/keys-arpeggio', to: 'instruments/seed/saw-bass', channel: 0 },
        { from: 'processors/live/up', to: 'devices/ct', channel: 0 },
      ],
      k,
      title,
      live,
    );
    expect(problems).toEqual([]);
    expect(chains.map((c) => chainWords(c, title))).toEqual(['This computer’s keys → chord → up → keys-arpeggio → saw-bass', 'This computer’s keys → chord → up → ct']);
    expect(chains[1]!.through).toEqual(['processors/live/chord', 'processors/live/up']);
  });

  it('says a fourth processor in a row, a loop, and a processor of cells before another', () => {
    const live = (p: string) => p.startsWith('processors/live/');
    const k = (p: string): EndKind => (p.startsWith('processors/live/') ? 'processor' : kindOf(p));
    const four = chainsOf(
      [
        { from: 'devices/launchkey', to: 'processors/live/a', channel: 0 },
        { from: 'processors/live/a', to: 'processors/live/b', channel: 0 },
        { from: 'processors/live/b', to: 'processors/live/c', channel: 0 },
        { from: 'processors/live/c', to: 'processors/live/d', channel: 0 },
        { from: 'processors/live/d', to: 'instruments/seed/saw-bass', channel: 0 },
      ],
      k,
      title,
      live,
    );
    expect(four.chains).toEqual([]);
    expect(four.problems).toEqual(['a → b → c → d: a chain runs through 3 processors at most.']);
    const loop = chainsOf(
      [
        { from: 'devices/launchkey', to: 'processors/live/a', channel: 0 },
        { from: 'processors/live/a', to: 'processors/live/b', channel: 0 },
        { from: 'processors/live/b', to: 'processors/live/a', channel: 0 },
      ],
      k,
      title,
      live,
    );
    expect(loop.problems).toEqual(['a passes back into itself.']);
    const cellsFirst = chainsOf(
      [
        { from: 'devices/launchkey', to: 'processors/seed/keys-arpeggio', channel: 0 },
        { from: 'processors/seed/keys-arpeggio', to: 'processors/live/a', channel: 0 },
        { from: 'processors/live/a', to: 'instruments/seed/saw-bass', channel: 0 },
      ],
      k,
      title,
      live,
    );
    expect(cellsFirst.chains).toEqual([]);
    expect(cellsFirst.problems).toEqual(['keys-arpeggio runs in cells: it passes into an instrument or a device, not on into a.']);
  });

  it('runs a processor of cells last into a device, its notes played out there (decision 188)', () => {
    const live = (p: string) => p.startsWith('processors/live/');
    const k = (p: string): EndKind => (p.startsWith('processors/live/') ? 'processor' : kindOf(p));
    const { chains, problems } = chainsOf(
      [
        { from: COMPUTER, to: 'processors/live/up', channel: 0 },
        { from: 'processors/live/up', to: 'processors/seed/keys-arpeggio', channel: 0 },
        { from: 'processors/seed/keys-arpeggio', to: 'devices/ct', channel: 0 },
      ],
      k,
      title,
      live,
    );
    expect(problems).toEqual([]);
    expect(chains.map((c) => chainWords(c, title))).toEqual(['This computer’s keys → up → keys-arpeggio → ct']);
  });

  it('hands a chain of processors of cells in a row to a device that runs that many, and says one too long (decision 217)', () => {
    const live = (p: string) => p.startsWith('processors/live/');
    const k = (p: string): EndKind => (p.startsWith('processors/live/') ? 'processor' : kindOf(p));
    const runsOn = (d: string) => (d === 'devices/ct' ? 2 : 0);
    const two = chainsOf(
      [
        { from: 'devices/launchkey', to: 'processors/live/a', channel: 1 },
        { from: 'processors/live/a', to: 'processors/seed/keys-arpeggio', channel: 0 },
        { from: 'processors/seed/keys-arpeggio', to: 'processors/other', channel: 0 },
        { from: 'processors/other', to: 'devices/ct', channel: 0 },
      ],
      k,
      title,
      live,
      runsOn,
    );
    expect(two.problems).toEqual([]);
    expect(two.chains).toEqual([
      { from: 'devices/launchkey', channel: 1, through: ['processors/live/a', 'processors/seed/keys-arpeggio', 'processors/other'], to: 'devices/ct', there: true },
    ]);
    // (into an instrument, or a device that runs none, a processor of cells is still a chain's last)
    const none = chainsOf(
      [
        { from: 'devices/launchkey', to: 'processors/seed/keys-arpeggio', channel: 1 },
        { from: 'processors/seed/keys-arpeggio', to: 'processors/other', channel: 0 },
        { from: 'processors/other', to: 'devices/launchkey', channel: 0 },
      ],
      k,
      title,
      live,
      runsOn,
    );
    expect(none.chains).toEqual([]);
    expect(none.problems).toEqual(['keys-arpeggio runs in cells: it passes into an instrument or a device, not on into other.']);
    // (one run here after one of cells: not handed over, the device runs only cells')
    const mixed = chainsOf(
      [
        { from: 'devices/launchkey', to: 'processors/seed/keys-arpeggio', channel: 1 },
        { from: 'processors/seed/keys-arpeggio', to: 'processors/live/a', channel: 0 },
        { from: 'processors/live/a', to: 'devices/ct', channel: 0 },
      ],
      k,
      title,
      live,
      runsOn,
    );
    expect(mixed.chains).toEqual([]);
    expect(mixed.problems).toEqual([
      'keys-arpeggio runs in cells: it passes into an instrument or a device, not on into a (the device runs 2 of cells in a row, none after one run here).',
    ]);
  });
});
