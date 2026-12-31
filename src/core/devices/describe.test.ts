import { describe, expect, it } from 'vitest';
import { readEntry, type DevicePage } from '../format/library';
import { readPage } from '../format/page';
import { describedPage, driverFor, entryProblem, goesWith, saidOf, saidRows, withEntry, withoutEntry } from './index';

const file = describedPage(
  {
    title: ' Attic synth ',
    jacks: [
      { label: 'MIDI In', connector: undefined, in: 'midi' },
      { label: 'Main out', out: 'audio', channels: 2 },
    ],
    parts: [
      { name: 'synth1', channel: 1 },
      { name: 'drums', channel: 10, plays: 'pads' },
    ],
  },
  (n) => n === 'devices/attic-synth',
  '2026-12-31T12:00:00.000Z',
);
const start = file.data as string;
const meta = (t: string) => {
  const p = readPage(t);
  if ('problems' in p) throw new Error('unread');
  return p.frontmatter;
};
const ok = (r: { readonly text: string } | { readonly problem: string }) => {
  if ('problem' in r) throw new Error(r.problem);
  return r.text;
};
const device = (t: string) => (readEntry('devices/x', t) as { page: DevicePage }).page;

describe('a device described by hand (decision 213)', () => {
  it('has a page of its own, its jacks and its channels on it, and no port it was not given', () => {
    expect(file.path).toBe('devices/attic-synth-2.md');
    const p = device(start);
    expect([p.title, p.driver, p.port]).toEqual(['Attic synth', 'midi-device', undefined]);
    expect(driverFor(p)!.jacks!.map((j) => [j.id, j.label])).toEqual([
      ['midi-in', 'MIDI In'],
      ['main-out', 'Main out'],
    ]);
    expect(driverFor(p)!.remoteControl!.parts.map((x) => [x.id, x.channel])).toEqual([
      ['synth1', 1],
      ['drums', 10],
    ]);
  });

  it('takes an entry added, changed and taken out, every other as it was written', () => {
    const odd = start.replace('parts:\n', 'parts:\n  - colour: blue\n');
    const added = ok(withEntry(odd, 'programs', { part: 'synth1', program: 1, name: 'epiano' }));
    expect(saidOf(meta(added)).programs).toEqual([{ part: 'synth1', program: 1, name: 'epiano' }]);
    const row = saidRows(meta(added), 'programs')[0]!;
    const changed = ok(withEntry(added, 'programs', { ...row.entry, name: '808' }, row));
    expect(saidOf(meta(changed)).programs[0]!.name).toBe('808');
    expect(ok(withoutEntry(changed, 'programs', saidRows(meta(changed), 'programs')[0]!))).toBe(odd);
    expect(saidRows(meta(odd), 'parts').map((r) => [r.at, r.read])).toEqual([
      [0, false],
      [1, true],
      [2, true],
    ]);
    expect(withEntry(changed, 'programs', row.entry, row)).toEqual({ problem: 'it changed meanwhile: look again' });
  });

  it('keeps the id of a jack or a channel renamed, and takes what is named on a channel out with it', () => {
    const named = ok(withEntry(start, 'controls', { part: 'synth1', cc: 42, name: 'tone', when: 1 }));
    const row = saidRows(meta(named), 'parts')[0]!;
    const renamed = ok(withEntry(named, 'parts', { ...row.entry, name: 'Lead' }, row));
    expect(saidOf(meta(renamed)).parts[0]).toMatchObject({ id: 'synth1', name: 'Lead' });
    expect(driverFor(device(renamed))!.parameters!.find((p) => p.name === 'tone')?.address).toMatchObject({ part: 'synth1' });
    const lead = saidRows(meta(renamed), 'parts')[0]!;
    expect(goesWith(meta(renamed), lead)).toEqual({ programs: 0, controls: 1 });
    const out = saidOf(meta(ok(withoutEntry(renamed, 'parts', lead, true))));
    expect([out.parts.map((p) => p.id), out.controls]).toEqual([['drums'], []]);
  });

  it('says why an entry can’t stand', () => {
    const m = meta(ok(withEntry(start, 'programs', { part: 'synth1', program: 1, name: 'epiano' })));
    const cc = { part: 'synth1', cc: 10, name: 'waveform' };
    expect(entryProblem(m, 'jacks', { label: 'MIDI Out' })).toBe('Say what it carries, in or out');
    expect(entryProblem(m, 'jacks', { label: 'MIDI in', in: 'midi' })).toBe('One goes by that name already');
    expect(entryProblem(m, 'parts', { name: 'pad', channel: 17 })).toBe('A channel is 1 to 16');
    expect(entryProblem(m, 'programs', { part: 'synth1', program: 1, name: 'organ' })).toBe('That program has a name already');
    expect(entryProblem(m, 'programs', { part: 'synth1', program: 1, name: 'organ' }, 0)).toBe(null);
    expect(entryProblem(m, 'controls', { ...cc, name: ' ' })).toBe('Give it a name');
    expect(entryProblem(m, 'controls', { ...cc, values: [{ from: 0, to: 25, name: 'sine' }, { from: 25, to: 50, name: 'square' }] })).toBe('square begins inside sine'); // prettier-ignore
    expect(entryProblem(m, 'controls', { ...cc, values: [{ from: 0, to: 25, name: 'sine' }, { from: 26, to: 50, name: 'square' }] })).toBe(null); // prettier-ignore
  });
});
