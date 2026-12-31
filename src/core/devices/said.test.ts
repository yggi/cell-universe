// A device as its page says it (decision 212): read from the page's text, laid over a driver, and read as any driver is.
import { describe, expect, it } from 'vitest';
import type { DevicePage } from '../format/library';
import { FORMAT, migrateLibrary, readEntry, readLibrary } from '../format/library';
import { readPage, writePage } from '../format/page';
import { heardFrom, heardSays } from '../agent/heard';
import { controlsWith, learnedControls } from '../midi/controls';
import { deviceKnobs } from '../perform/device-knobs';
import { panelOf } from '../perform/device-faces';
import { deviceNet, type DeviceStageKnows } from '../perform/device-net';
import { channelWords, deviceGraph, deviceGraphProblems, driverFor, driverOf, follow, jackPorts, namerOf, programsOf, saidOf, UNKNOWN_STATE, valueWords, voicesOf } from './index';

const text = `---
kind: device
title: Attic synth
driver: midi-device
jacks:
  - id: midi-in
    label: MIDI In
    connector: 5-pin DIN
    in: midi
  - label: MIDI Thru
    out: midi
    thru: midi-in
  - id: main
    label: Main out
    out: audio
    channels: 2
  - id: drums-out
    label: Drums out
    out: audio
    channels: 1
parts:
  - id: synth1
    channel: 1
    out: main
  - id: bass
    channel: 2
    out: main
  - id: drums
    channel: 10
    plays: pads
    out: drums-out
    notes:
      - note: 38
        name: snare
      - note: 36
        name: kick
programs:
  - part: synth1
    program: 1
    name: epiano
  - part: synth1
    program: 2
    name: strings
  - part: synth1
    bank: 1
    program: 1
    name: glass pad
  - part: drums
    program: 1
    name: 808
controls:
  - name: level
    part: synth1
    cc: 7
  - name: waveform
    part: synth1
    cc: 10
    values:
      - name: sine
        from: 0
        to: 25
      - name: square
        from: 26
        to: 50
  - name: tone
    part: synth1
    cc: 42
    when: 1
  - name: bow
    part: synth1
    cc: 42
    when: 2
  - name: attack
    part: synth1
    cc: 73
    reads:
      from: 0
      to: 5
      unit: s
---
`;
const pageOf = (t: string): DevicePage => {
  const r = readEntry('devices/x', t);
  if ('problems' in r) throw new Error(r.problems.map((p) => p.message).join('\n'));
  return r.page as DevicePage;
};
const page = pageOf(text);
const attic = driverFor(page)!;
const parameter = (id: string, d = attic) => d.parameters!.find((p) => p.id === id)!;
const knows = (values: Record<string, number>): DeviceStageKnows => ({ id: page.name, value: (p) => values[p], wires: [], title: (e) => e });
const channels = { synth1: 1, bass: 2, drums: 10 };

describe('a device described on its page', () => {
  it('is written in the format the library keeps, and reads back the same', () => {
    const p = readPage(text);
    if ('problems' in p) throw new Error('unread');
    expect(writePage(p).replace('808', '"808"')).toContain('- note: 38');
    expect(saidOf(pageOf(writePage(p)).meta)).toEqual(saidOf(page.meta));
  });

  it('has its jacks, its channels and its voices, played by keys or by named pads', () => {
    expect(attic.jacks!.map((j) => j.id)).toEqual(['midi-in', 'midi-thru', 'main', 'drums-out']);
    expect(voicesOf(attic.remoteControl).map((v) => [v.label, v.channel, v.role])).toEqual([['synth1', 1, 'pitched'], ['bass', 2, 'pitched'], ['drums', 10, 'drums']]); // prettier-ignore
    expect(voicesOf(attic.remoteControl)[2]!.pads).toEqual([{ key: 36, label: 'kick' }, { key: 38, label: 'snare' }]); // prettier-ignore
    expect(programsOf(attic.parameters!, channels).map((p) => [p.id, p.channel])).toEqual([['synth1.program', 1], ['bass.program', 2], ['drums.program', 10], ['synth1.program-bank1', 1]]); // prettier-ignore
  });

  it('has an inside that stands: a mix where a level or several channels meet, its jacks around it', () => {
    expect(deviceGraphProblems(attic)).toEqual([]);
    const g = deviceGraph(attic)!;
    expect(g.nodes.map((n) => n.title)).toEqual(['Thru', 'Channels', 'Voices', 'Mix']);
    expect(g.wires).toContain('thru-midi-in/to-midi-thru > #midi-thru');
    expect(g.wires).toContain('voices/drums > #drums-out');
    expect(deviceNet(attic, knows({ 'synth1.program': 0 }))).toBeDefined();
  });

  it('shows on a face what is named, and of one number the name of the program that plays', () => {
    const face = (values: Record<string, number>) =>
      panelOf(attic, deviceGraph(attic)!, { node: 'voices', row: 'synth1' }, knows(values)).groups.flatMap((g) => g.params.map((p) => [p.label, p.value]));
    expect(face({ 'synth1.program': 0, 'synth1.cc10': 26, 'synth1.cc73': 127 })).toEqual([['plays', 'epiano'], ['waveform', 'square'], ['tone', 63.5], ['attack', 5]]); // prettier-ignore
    expect(face({ 'synth1.program': 0 }).map(([l]) => l)).toContain('tone');
    expect(face({ 'synth1.program': 1 }).map(([l]) => l)).toEqual(['plays', 'waveform', 'bow', 'attack']);
    expect(face({}).map(([l]) => l)).toEqual(['plays', 'waveform', 'attack']);
  });

  it('reads a value by its range, and one between ranges as the number it is', () => {
    const wave = parameter('synth1.cc10');
    expect([0, 25, 26, 50, 51, 127].map((v) => valueWords(wave, v))).toEqual(['sine', 'sine', 'square', 'square', '51', '127']);
    expect(valueWords(parameter('synth1.cc73'), 127)).toBe('5 s');
    expect(valueWords(parameter('drums.program'), 0)).toBe('808');
  });

  it('follows a number to the name of the program heard, by its bank, and guesses none before', () => {
    const hear = (...messages: number[][]) => messages.reduce((s, m) => follow(s, attic.parameters!, m, channels, 'heard', ''), UNKNOWN_STATE);
    const values = (s: ReturnType<typeof hear>) => Object.fromEntries(Object.entries(s.values).map(([k, v]) => [k, v.value]));
    expect(values(hear([0xb0, 42, 88]))).toEqual({});
    expect(values(hear([0xc0, 0], [0xb0, 42, 88]))).toEqual({ 'synth1.program': 0, 'synth1.cc42-program-1': 88 });
    expect(values(hear([0xc0, 0], [0xb0, 42, 88], [0xc0, 1], [0xb0, 42, 5]))).toEqual({ 'synth1.program': 1, 'synth1.cc42-program-2': 5 });
    expect(values(hear([0xb0, 0, 1], [0xc0, 0]))).toEqual({ 'synth1.program-bank1': 0 });
    // a bank nothing names: what plays is not known any more
    expect(values(hear([0xc0, 0], [0xb0, 0, 9], [0xc0, 0]))).toEqual({});
    expect(values(hear([0xb0, 10, 60]))).toEqual({ 'synth1.cc10': 60 });
  });

  it('keeps the cable it is seen by beside the jacks named', () => {
    const seen = driverFor(pageOf(text.replace('driver: midi-device', 'driver: midi-device\nport: Attic')))!;
    expect(seen.jacks!.map((j) => j.id)).toEqual(['usb', 'midi-in', 'midi-thru', 'main', 'drums-out']);
    expect(deviceGraphProblems(seen)).toEqual([]);
  });

  it('stands with channels alone, and with sound on its USB', () => {
    const only = driverFor(pageOf('---\nkind: device\ntitle: T\ndriver: midi-device\nport: T\naudio: T\nparts:\n  - id: a\n    channel: 3\n---\n'))!;
    expect(deviceGraphProblems(only)).toEqual([]);
    expect(jackPorts(only).map((j) => j.id)).toEqual(['usb']);
    expect(deviceGraphProblems(driverFor(pageOf('---\nkind: device\ntitle: T\ndriver: midi-device\nparts:\n  - id: a\n    channel: 3\n---\n'))!)).toEqual([]);
  });
});

it('takes a channel called as a row of its graph is', () => {
  const d = driverFor(
    pageOf(
      '---\nkind: device\ntitle: T\ndriver: midi-device\njacks:\n  - label: In\n    in: midi\n  - label: Out\n    out: audio\nparts:\n  - name: Main\n    channel: 1\n  - name: MIDI\n    channel: 2\n---\n',
    ),
  )!;
  expect(deviceGraphProblems(d)).toEqual([]);
  expect(d.jacks!.map((j) => j.id)).toEqual(['in', 'out']);
});

describe('a page over a driver of its own', () => {
  const ct = driverOf('circuit-tracks')!;
  const over = (more: string) => driverFor(pageOf(`---\nkind: device\ntitle: CT\ndriver: circuit-tracks\n${more}---\n`))!;

  it('is its driver alone where it says nothing', () => expect(over('')).toBe(ct));

  it('renames a part, its rows and a control, and leaves the rest', () => {
    const cutoff = ct.parameters!.find((p) => p.address.kind === 'cc' && p.address.part === 'synth1' && p.aspect === 'sound')!;
    const cc = (cutoff.address as { number: number }).number;
    const d = over(`parts:\n  - id: synth1\n    name: lead\ncontrols:\n  - name: bright\n    part: synth1\n    cc: ${cc}\n`);
    expect(voicesOf(d.remoteControl).map((v) => v.label)).toEqual(voicesOf(ct.remoteControl).map((v) => (v.id === 'synth1' ? 'lead' : v.label)));
    expect(deviceGraph(d)!.nodes.flatMap((n) => n.rows.map((r) => r.label))).toContain('lead');
    expect(deviceGraphProblems(d)).toEqual([]);
    expect(d.parameters!.length).toBe(ct.parameters!.length);
    expect(parameter(cutoff.id, d)).toEqual({ ...cutoff, name: 'bright', word: 'bright' });
    expect(d.read).toBe(ct.read);
  });

  it('adds a jack and names a program', () => {
    const d = over('jacks:\n  - id: cv\n    label: CV\n    out: clock\nprograms:\n  - part: synth1\n    program: 4\n    name: glass\n');
    expect(d.jacks!.at(-1)!.label).toBe('CV');
    expect(d.jacks!.length).toBe(ct.jacks!.length + 1);
    expect(
      valueWords(
        d.parameters!.find((p) => p.address.kind === 'program' && p.address.part === 'synth1')!,
        3,
      ),
    ).toBe('glass');
  });
});

describe('what a page says that can’t be read', () => {
  it('is passed by, entry by entry', () => {
    const { meta } = pageOf(
      '---\nkind: device\ntitle: T\ndriver: midi-device\njacks: [a]\nparts:\n  - id: "a b"\n    channel: 1\n  - id: b\n    channel: 17\nprograms:\n  - part: b\n    program: 0\n    name: x\n  - part: b\n    program: 1\n    bank: 200\n    name: y\ncontrols:\n  - name: z\n    part: b\n    cc: 1\n    when: soon\n---\n',
    );
    expect(saidOf(meta)).toEqual({ jacks: [], parts: [{ id: 'b', notes: [] }], programs: [], controls: [] });
    expect(driverFor({ driver: 'midi-device', meta })!.parameters!.map((p) => p.id)).toEqual(['program']);
  });
});

describe('a control named in the log', () => {
  const wave = learnedControls(page.meta).find((c) => c.name === 'waveform')!;
  it('is on its part’s channel, one for a single program left to the parameters', () => {
    expect(learnedControls(page.meta).map((c) => [c.name, c.channel])).toEqual([['level', 1], ['waveform', 1], ['attack', 1]]); // prettier-ignore
  });
  it('finds its part by the id its name gives', () => {
    const named = learnedControls({ parts: [{ name: 'Drums B', channel: 9 }], controls: [{ name: 'decay', part: 'drums-b', cc: 5 }] });
    expect(named.map((c) => [c.name, c.channel, c.part])).toEqual([['decay', 9, 'Drums B']]);
  });
  it('keeps its values and its part as it is renamed, and every other entry as written', () => {
    const next = controlsWith(page.meta, wave, { ...wave, name: 'shape' }) as { name: string }[];
    const was = page.meta.controls as { name: string }[];
    expect(next.slice(0, 4)).toEqual(was.filter((c) => c.name !== 'waveform'));
    expect(next[4]).toEqual({ ...was[1], name: 'shape' });
    expect(controlsWith(page.meta, wave)).toEqual(next.slice(0, 4));
    expect(controlsWith({ controls: [{ name: 'level', channel: 1, cc: 7 }] }, { channel: 1, kind: 'cc', number: 7 })).toBeUndefined();
  });
  it('takes another part, by the id the page gives it, or none', () => {
    const meta = { parts: [{ name: 'Drums B', channel: 9 }], controls: [{ name: 'x', part: 'Old', channel: 9, cc: 5 }] };
    const x = learnedControls(meta)[0]!;
    expect(controlsWith(meta, x, { ...x, part: 'Drums B' })).toEqual([{ name: 'x', part: 'drums-b', cc: 5 }]);
    expect(controlsWith(meta, x, { ...x, part: 'New' })).toEqual([{ name: 'x', part: 'New', channel: 9, cc: 5 }]);
    const { part: _part, ...none } = x;
    expect(controlsWith(meta, x, none)).toEqual([{ name: 'x', channel: 9, cc: 5 }]);
  });
  it('follows its part to the channel set here', () => {
    expect(learnedControls(page.meta, { synth1: 5 }).map((c) => c.channel)).toEqual([5, 5, 5]);
  });
});

describe('what passes on its wire', () => {
  const ps = attic.parameters!;
  it('is said by the names on its page: a program, its control, a range', () => {
    const says = namerOf(UNKNOWN_STATE, ps, channels);
    const words = (...data: number[]) => {
      const h = says(data);
      return h && [h.name, h.words ?? h.value];
    };
    expect(words(0xb0, 42, 9)).toBeUndefined();
    expect(words(0xc0, 0)).toEqual(['synth1 program', 'epiano']);
    expect(words(0xb0, 42, 9)).toEqual(['tone', 9]);
    expect(words(0xb0, 10, 30)).toEqual(['waveform', 'square']);
    expect(words(0xc0, 1)).toEqual(['synth1 program', 'strings']);
    expect(words(0xb0, 42, 9)).toEqual(['bow', 9]);
    // (one with no name beside named ones is counted as they are)
    expect(words(0xc0, 6)).toEqual(['synth1 program', 'program 7']);
    expect(words(0x90, 60, 100)).toBeUndefined();
  });
  it('is summed up for an agent in the same words', () => {
    const at = (data: number[]) => ({ data, at: 0 });
    const h = heardFrom([at([0xc0, 0]), at([0xb0, 42, 9]), at([0xb0, 10, 30])], learnedControls(page.meta), {
      part: (n) => (n === 1 ? 'synth1' : undefined),
      says: namerOf(UNKNOWN_STATE, ps, channels),
    });
    expect(heardSays('Attic', h)).toBe('Attic sent 3 messages: channel 1 (synth1): controls tone, waveform (square), program 0 (epiano).');
  });
  it('names a channel by its part, and a knob of one program by the program', () => {
    const part = (n: number) => (n === 10 ? 'drums' : undefined);
    expect([0, 3, 10, [3, 4], [3, 10]].map((c) => channelWords(c, part))).toEqual(['as played', 'ch 3', 'drums · ch 10', 'ch 3+4', 'ch 3, drums · ch 10']);
    expect(deviceKnobs(ps, 'synth1', 'synth1').map((k) => k.label)).toEqual(expect.arrayContaining(['tone, on epiano', 'bow, on strings', 'waveform']));
  });
});

describe('version 17', () => {
  it('is version 16 by its library page alone', () => {
    const v16 = { 'universe.md': '---\nformat: cell-universe/16\n---\n', 'plays/a.md': '---\nkind: layer\ntitle: A\n---\n' };
    expect(migrateLibrary(v16)).toEqual([{ path: 'universe.md', data: `---\nformat: ${FORMAT}\n---\n` }]);
    expect(readLibrary(v16).problems).toEqual([]);
  });
});
