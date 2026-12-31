import { describe, expect, it } from 'vitest';
import { FORMAT, readLibrary } from '../format/library';
import { withBelow } from '../format/draft';
import { fencedParts } from '../library/fences';
import { relationsOf } from '../library/relations';
import { blocksText, blockSays, tierPageFile, tierPageName, tierPageOf, tierPagesOf } from './tier-text';

const attic = { name: 'devices/attic', title: 'Attic synth' };
const play = tierPageFile(attic, 'control', 'Play', { body: blocksText([{ fence: 'keys' }]) });
const library = readLibrary({
  'universe.md': `---\nformat: ${FORMAT}\n---\n`,
  'devices/attic.md': '---\nkind: device\ntitle: Attic synth\ndriver: generic-midi\n---\n',
  [play.path]: play.data as string,
  'devices/attic/thoughts.md': 'A note of the person’s.\n',
  'notes/play.md': 'No device’s.\n',
});
const page = (n: string) => library.pages.get(n)!;

describe('a device’s pages as text (decision 221)', () => {
  it('names each below its device, Play by its word', () => {
    expect(tierPageName('devices/attic', 'control')).toBe('devices/attic/play');
    expect(tierPageName('devices/attic', 'edit/voices/samples')).toBe('devices/attic/edit/voices/samples');
  });
  it('knows its own from any other note', () => {
    const of = (n: string) => tierPageOf(page(n), (x) => library.pages.get(x));
    expect(of('devices/attic/play')).toEqual({ device: 'devices/attic', at: 'control' });
    expect([of('devices/attic/thoughts'), of('notes/play')]).toEqual([undefined, undefined]);
    expect(tierPagesOf(library, 'devices/attic').map((p) => p.name)).toEqual(['devices/attic/play']);
  });
  it('writes blocks a page’s reader cuts and reads again', () => {
    const body = blocksText([
      { fence: 'graph', says: { of: 'inside', as: undefined } },
      { fence: 'names', says: { of: 'parts, jacks' }, area: 'wide' },
    ]);
    const parts = fencedParts(body, ['graph', 'names']);
    expect(parts.map((p) => ('fence' in p ? [p.fence, p.args.area, blockSays(p.text)] : p))).toEqual([
      ['graph', undefined, { of: 'inside' }],
      ['names', 'wide', { of: 'parts, jacks' }],
    ]);
  });
  it('goes where its device goes, and stands under it', () => {
    expect(withBelow(library, [page('devices/attic')]).map((p) => p.name)).toEqual(['devices/attic', 'devices/attic/play']);
    expect(relationsOf(library).from('devices/attic/play')).toContainEqual({ from: 'devices/attic/play', key: 'lays out', to: 'devices/attic', derived: true });
  });
});
