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
    expect(chains).toEqual([{ from: 'devices/launchkey', channel: 0, through: 'processors/seed/keys-arpeggio', to: 'instruments/seed/saw-bass' }]);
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
      'other passes to nothing: cross it into an instrument.',
      'keys-arpeggio passes to ct, a device: a processor passes into an instrument of cells.',
      'keys-arpeggio passes into other: a chain runs through one processor.',
      'saw-bass is an instrument: it plays what goes into it, and passes nothing on.',
    ]);
  });
});
