import { describe, expect, it } from 'vitest';
import { FORMAT, readLibrary } from '../format/library';
import { withKey } from '../library/pages';
import { changesBetween, historyOf, holdsOf, holdsTheSame, snapshotsOf } from './history';
import { devicePage, discover, snapshotFiles } from './index';

const sha256 = async (bytes: Uint8Array) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>))].map((b) => b.toString(16).padStart(2, '0')).join('');

describe("a device's history (decision 087)", () => {
  it('keeps parameters in a snapshot, moves until where nothing changed, and tells what changed between spans', async () => {
    const [found] = discover({ inputs: [{ id: 'i', name: 'Circuit Tracks MIDI' }], outputs: [{ id: 'o', name: 'Circuit Tracks MIDI' }] });
    const page = devicePage({ midi: found! }, '2026-12-05T15:00:00Z');
    const texts: Record<string, string> = { 'universe.md': `---\nformat: ${FORMAT}\n---\n`, [page.path]: page.data as string };
    const device = () => readLibrary(texts).pages.get('devices/circuit-tracks') as never;
    const state = (name: string) => ({ facts: [{ label: 'Firmware', value: '1.0' }], held: [], placements: [{ slot: 'synth-1', name }], problems: [] });
    const keep = async (taken: string, name: string, parameters: Record<string, number>) => {
      const snap = await snapshotFiles(device(), state(name), { taken, sha256, known: new Set(), keep: true, parameters });
      for (const f of snap.files) texts[f.path] = f.data as string;
      return snap;
    };

    const first = await keep('2026-12-05T15:01:00Z', 'Bass One', { 'synth1.cutoff': 64 });
    const read = () => snapshotsOf('devices/circuit-tracks', readLibrary(texts).pages.values());
    expect(read()[0]).toMatchObject({ taken: '2026-12-05T15:01:00Z', parameters: { 'synth1.cutoff': 64 } });
    expect(readLibrary(texts).problems).toEqual([]);

    // the same again: nothing changed, so only the last snapshot's until moves
    const again = await snapshotFiles(device(), state('Bass One'), { taken: '2026-12-05T15:05:00Z', sha256, known: new Set(), keep: true, parameters: { 'synth1.cutoff': 64 } });
    expect(holdsTheSame(holdsOf(read()[0]!), again.held)).toBe(true);
    const moved = withKey(texts[`${first.name}.md`]!, 'until', '2026-12-05T15:05:00Z');
    if (!('text' in moved)) throw new Error(moved.problem);
    texts[`${first.name}.md`] = moved.text;
    expect(read()).toHaveLength(1);
    expect(read()[0]!.until).toBe('2026-12-05T15:05:00Z');

    // another patch and the cutoff turned: a new span, its changes against the one before
    await keep('2026-12-05T15:09:00Z', 'Pad Two', { 'synth1.cutoff': 90 });
    const spans = historyOf(read());
    expect(spans.map((s) => [s.from, s.until])).toEqual([
      ['2026-12-05T15:09:00Z', '2026-12-05T15:09:00Z'],
      ['2026-12-05T15:01:00Z', '2026-12-05T15:05:00Z'],
    ]);
    expect(spans[0]!.changes).toEqual([
      { kind: 'slot', slot: 'synth-1', was: { slot: 'synth-1', name: 'Bass One' }, now: { slot: 'synth-1', name: 'Pad Two' } },
      { kind: 'parameter', id: 'synth1.cutoff', was: 64, now: 90 },
    ]);
    expect(spans[1]!.changes).toEqual([]);
  });

  it('takes a parameter no longer known for no change, and a slot gone or a fact said otherwise for one', () => {
    const was = { facts: { OS: '2.0' }, placements: [{ slot: 'a', name: 'kick' }], parameters: { x: 1 } };
    expect(changesBetween(was, { facts: { OS: '2.0' }, placements: [{ slot: 'a', name: 'kick' }], parameters: {} })).toEqual([]);
    expect(changesBetween(was, { facts: { OS: '2.1' }, placements: [], parameters: {} })).toEqual([
      { kind: 'slot', slot: 'a', was: { slot: 'a', name: 'kick' } },
      { kind: 'fact', label: 'OS', was: '2.0', now: '2.1' },
    ]);
  });
});

describe("a driver's documents (cell-universe#81)", () => {
  it('keeps a document as a data page for each device of its driver', async () => {
    const { CIRCUIT_TRACKS_DRIVER, documentFiles, documentOf } = await import('./index');
    const { relationsOf } = await import('../library/relations');
    const doc = CIRCUIT_TRACKS_DRIVER.documents!.find((d) => d.kind === 'midi')!;
    const kept = await documentFiles('circuit-tracks', doc, new Uint8Array([37, 80, 68, 70]), { sha256, added: '2026-12-07T10:00:00Z' });
    expect(kept.name).toBe('documents/circuit-tracks/programmers-reference');
    const [found] = discover({ inputs: [{ id: 'i', name: 'Circuit Tracks MIDI' }], outputs: [{ id: 'o', name: 'Circuit Tracks MIDI' }] });
    const device = devicePage({ midi: found! }, '2026-12-05T15:00:00Z');
    const texts: Record<string, string> = { 'universe.md': `---\nformat: ${FORMAT}\n---\n`, [device.path]: device.data as string };
    for (const f of kept.files) if (typeof f.data === 'string') texts[f.path] = f.data;
    const library = readLibrary(texts, ['documents/circuit-tracks/programmers-reference.pdf']);
    expect(library.problems).toEqual([]);
    const page = library.pages.get(kept.name)!;
    expect(page).toMatchObject({ kind: 'data', format: 'pdf', title: doc.title });
    expect(documentOf(page)).toEqual({ driver: 'circuit-tracks', id: 'programmers-reference' });
    expect(
      relationsOf(library)
        .to('devices/circuit-tracks')
        .map((e) => [e.key, e.from]),
    ).toContainEqual(['for', kept.name]);
  });
});
