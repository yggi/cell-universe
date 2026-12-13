import { describe, expect, it } from 'vitest';
import { readEntry, type LibraryPage } from '../format/library';
import { cratedIn, isListed, type RemotePlace } from './listed';

const page = (name: string, text: string) => (readEntry(name, text) as { page: LibraryPage }).page;
const seed = page('repositories/cells/fragments/bass/root', '---\nid: root\n---\n\n```cells\n&a 0\n```\n');
const mine = page('cells/bass/root-mine', '---\nid: root_mine\n---\n\n```cells\n&a 0\n```\n');
const repository = { name: 'repositories/cells', access: 'read' as const, editable: [] as string[] };
const cells: RemotePlace = { repository, adapter: { writes: false, lists: [] } };
const at = (place: RemotePlace | undefined, crated: string[] = []) => ({
  remote: (n: string) => (n.startsWith('repositories/cells/') ? place : undefined),
  crated: new Set(crated),
});

describe('a page listed or for reference (decision 043)', () => {
  it('is listed at home, and for reference in a repository the person only reads', () => {
    expect(isListed(mine, at(cells))).toBe(true);
    expect(isListed(seed, at(cells))).toBe(false);
  });

  it('leaves a kept performance out of the lists, read on its score’s page; an arpeggiator stays (#272)', () => {
    const performed = page('processors/band-performed', '---\nkind: processor\ntitle: Band, performed\nengine: perform\nstream: events\nsource: "[[scores/band]]"\n---\n');
    const arp = page('processors/arp', '---\nkind: processor\ntitle: Arp\nengine: arpeggiator\nstream: events\n---\n');
    expect(isListed(performed, at(undefined))).toBe(false);
    expect(isListed(arp, at(undefined))).toBe(true);
  });

  it('is listed where the person may write it, the adapter lists its kind, or a crate of theirs holds it', () => {
    expect(isListed(seed, at({ repository: { ...repository, access: 'write' }, adapter: { writes: true } }))).toBe(true);
    expect(isListed(seed, at({ repository: { ...repository, access: 'write', editable: ['pieces/'] }, adapter: { writes: true } }))).toBe(false);
    expect(isListed(seed, at({ repository: { ...repository, access: 'write' }, adapter: { writes: true }, made: true }))).toBe(false);
    expect(isListed(seed, at({ repository, adapter: { writes: false, lists: ['score'] } }))).toBe(true);
    expect(isListed(seed, at(cells, [seed.name]))).toBe(true);
  });

  it('takes the repository’s own lists over its adapter’s (decision 044)', () => {
    expect(isListed(seed, at({ repository: { ...repository, lists: ['score'] }, adapter: { writes: false, lists: [] } }))).toBe(true);
    expect(isListed(seed, at({ repository: { ...repository, lists: [] }, adapter: { writes: false, lists: ['score'] } }))).toBe(false);
    expect(isListed(seed, at({ repository: { ...repository, lists: ['instrument'] }, adapter: { writes: false } }))).toBe(false);
  });

  it('takes a crate’s members as chosen', () => {
    const crate = page('crates/fav', '---\nkind: crate\nmembers: ["[[repositories/cells/fragments/bass/root]]"]\n---\n');
    expect([...cratedIn([crate, mine])]).toEqual([seed.name]);
  });
});
