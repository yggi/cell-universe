import { describe as group, expect, it } from 'vitest';
import { CIRCUIT_TRACKS_CONTROL } from '../devices/circuit-tracks/remote';
import { EP_133_CONTROL } from '../devices/ep-133-control';
import { readPage } from '../format/page';
import { addressOf, addressOfMessage, controlsValue, indexControls, learnedControls, Learner, type NamedControl } from './controls';
import { describe, fromHex, hex, makerOf, noteName } from './describe';
import { newTrace, readTrace, traced, writeTrace } from './trace';

group('describe', () => {
  it('tells channel messages as a manual counts them', () => {
    expect(describe([0x90, 60, 100])).toMatchObject({ kind: 'note-on', channel: 1, number: 60, value: 100, text: 'Note on C4 (60) velocity 100' });
    expect(describe([0x99, 36, 0])).toMatchObject({ kind: 'note-off', channel: 10, number: 36 });
    expect(describe([0xb1, 74, 12])).toMatchObject({ kind: 'cc', channel: 2, number: 74, value: 12, text: 'CC 74 = 12' });
    expect(describe([0xcf, 0])).toMatchObject({ kind: 'program', channel: 16, number: 0, text: 'Program 1' });
    expect(describe([0xe0, 0, 64]).text).toBe('Bend +0');
  });
  it('tells system messages and a SysEx by its maker', () => {
    expect(describe([0xf8]).kind).toBe('clock');
    expect(describe([0xfa]).text).toBe('Start');
    expect(describe([0xf0, 0x00, 0x20, 0x29, 0x01, 0xf7])).toMatchObject({ kind: 'sysex', maker: 'Novation' });
    expect(makerOf([0xf0, 0x00, 0x20, 0x76, 0xf7])).toBe('Teenage Engineering');
    expect(makerOf([0xf0, 0x7e, 0x7f, 0x06, 0x01, 0xf7])).toBe('Universal non-real-time');
  });
  it('names notes with 60 as C4, and reads hex both ways', () => {
    expect(noteName(36)).toBe('C2');
    expect(noteName(61)).toBe('C#4');
    expect(hex(fromHex('f0 7e 7f f7'))).toBe('F0 7E 7F F7');
  });
});

group('traces', () => {
  it('round-trip a midi-trace/1', () => {
    const t = newTrace('cell-universe', '2026-12-05T10:00:00Z', [traced('tx', [0xf0, 0x7e, 0x7f, 0x06, 0x01, 0xf7], 0, 'Circuit Tracks'), traced('rx', [0xb0, 1, 2], 12.345)]);
    const text = writeTrace(t);
    expect(JSON.parse(text).messageCount).toBe(2);
    const back = readTrace(text);
    expect(back).toMatchObject({
      schema: 'midi-trace/1',
      app: 'cell-universe',
      messages: [
        { dir: 'tx', port: 'Circuit Tracks', hex: 'F0 7E 7F 06 01 F7' },
        { t: 12.3, dir: 'rx', hex: 'B0 01 02' },
      ],
    });
  });
  it('read a ko133.trace/1 capture as it is', () => {
    const ko = JSON.stringify({
      schema: 'ko133.trace/1',
      capturedAt: '2026-01-01T00:00:00Z',
      app: 'ko-multitool',
      transport: 'webmidi',
      messageCount: 1,
      messages: [{ t: 0, dir: 'tx', events: [], hex: 'f0 00 20 76 33 40 f7' }],
    });
    expect(readTrace(ko)).toMatchObject({ schema: 'ko133.trace/1', messages: [{ t: 0, dir: 'tx', hex: 'F0 00 20 76 33 40 F7' }] });
  });
  it('say what is wrong with a file that is not one', () => {
    expect(readTrace('nope')).toEqual({ problem: 'it is not JSON' });
    expect(readTrace('{"schema":"x/1","messages":[]}')).toHaveProperty('problem');
    expect(readTrace('{"schema":"midi-trace/1","messages":[{"t":0,"dir":"tx","hex":"zz"}]}')).toEqual({ problem: 'message 1 is not { t, dir, hex }' });
  });
});

group('named controls', () => {
  it('are kept on a device page and read back', () => {
    const mine: NamedControl[] = [
      { name: 'Filter', part: 'Synth 1', channel: 1, kind: 'cc', number: 74, source: 'learned' },
      { name: 'Reverb send', channel: 16, kind: 'nrpn', number: 2 * 128 + 5, source: 'learned' },
      { name: 'Pad', channel: 10, kind: 'note', number: 60, source: 'learned' },
      { name: 'Patch', channel: 1, kind: 'program', source: 'learned' },
    ];
    const value = controlsValue(mine);
    expect(value).toContainEqual({ name: 'Reverb send', channel: 16, nrpn: '2:5' });
    expect(learnedControls({ controls: value })).toEqual(mine);
    expect(learnedControls({ controls: [{ name: 'x', channel: 17, cc: 1 }, { name: 'y', channel: 1, cc: 200 }, 'z'] })).toEqual([]);
    const page = readPage(`---\nkind: device\ncontrols:\n  - name: Filter\n    channel: 1\n    cc: 74\n---\n`);
    expect('problems' in page ? [] : learnedControls(page.frontmatter)).toEqual([{ name: 'Filter', channel: 1, kind: 'cc', number: 74, source: 'learned' }]);
  });
  it('keep every kind webmidi names: a 14-bit CC, an RPN, the bend and pressure', () => {
    const more: NamedControl[] = [
      { name: 'Mod', channel: 2, kind: 'cc14', number: 1, source: 'learned' },
      { name: 'Bend range', channel: 2, kind: 'rpn', number: 0, source: 'learned' },
      { name: 'Pitch', part: 'Lead', channel: 2, kind: 'bend', source: 'learned' },
      { name: 'Squeeze', channel: 2, kind: 'pressure', source: 'learned' },
    ];
    const value = controlsValue(more);
    expect(value).toEqual([
      { name: 'Mod', channel: 2, cc14: 1 },
      { name: 'Bend range', channel: 2, rpn: '0:0' },
      { name: 'Pitch', part: 'Lead', channel: 2, bend: true },
      { name: 'Squeeze', channel: 2, pressure: true },
    ]);
    expect(learnedControls({ controls: value })).toEqual(more);
    // a 14-bit CC's MSB is 0–31; an RPN's halves are 7-bit; a flag is true
    expect(
      learnedControls({
        controls: [
          { name: 'a', channel: 1, cc14: 32 },
          { name: 'b', channel: 1, rpn: '128:0' },
          { name: 'c', channel: 1, bend: 1 },
        ],
      }),
    ).toEqual([]);
  });
  it('name a channel by a learned part before the driver’s', () => {
    const driver = CIRCUIT_TRACKS_CONTROL.controls!({});
    expect(indexControls(driver, [{ part: 'Synth 1', channel: 1 }]).parts.get(1)).toBe('Synth 1');
    const mine: NamedControl = { name: 'Wobble', part: 'Bass', channel: 1, kind: 'cc', number: 74, source: 'learned' };
    expect(indexControls([...driver, mine], [{ part: 'Synth 1', channel: 1 }]).parts.get(1)).toBe('Bass');
    // a channel no driver part is on takes its learned part
    expect(indexControls([{ ...mine, channel: 9 }]).parts.get(9)).toBe('Bass');
  });
  it('label a message, a learned name over a driver’s', () => {
    const driver = CIRCUIT_TRACKS_CONTROL.controls!({});
    const index = indexControls(driver);
    const cutoff = index.controls.get(addressOf(addressOfMessage({ type: 'control_change', channel: 0, code: 74, value: 64 })!));
    expect(cutoff?.part).toBe('Synth 1');
    expect(cutoff?.source).toBe('driver');
    const over = indexControls([...driver, { name: 'My cutoff', channel: 1, kind: 'cc', number: 74, source: 'learned' }]);
    expect(over.controls.get('1:cc:74')?.name).toBe('My cutoff');
  });
  it('come from the EP-133’s driver: its CCs and every pad', () => {
    const c = EP_133_CONTROL.controls!({});
    expect(c.find((x) => x.kind === 'cc' && x.number === 64)?.name).toBe('Sustain');
    expect(c.filter((x) => x.kind === 'note')).toHaveLength(48);
    expect(indexControls(CIRCUIT_TRACKS_CONTROL.controls!({})).controls.get('1:cc:80')?.name).toBe('Macro 1 · Oscillator');
  });
  it('are learned: a knob as one CC with its range, an NRPN folded', () => {
    const l = new Learner();
    for (const v of [10, 40, 20]) l.take([0xb0, 74, v], 'A');
    for (const b of [
      [0xbf, 99, 2],
      [0xbf, 98, 5],
      [0xbf, 6, 100],
    ])
      l.take(b, 'A');
    l.take([0x90, 60, 90], 'A');
    const heard = l.heard();
    expect(heard.map((h) => h.kind)).toEqual(['note', 'nrpn', 'cc']);
    // webmidi's learner keeps an NRPN's 14-bit value: its data entry's MSB, 100, is 100 × 128
    expect(heard[1]).toMatchObject({ channel: 16, number: 2 * 128 + 5, last: 100 << 7 });
    expect(heard[2]).toMatchObject({ number: 74, count: 3, low: 10, high: 40, last: 20 });
    l.clear();
    expect(l.heard()).toEqual([]);
  });
});

group('trace pages', () => {
  it('keep a trace as a data page beside its file, linked to its device, a name never taken twice', async () => {
    const { tracePages } = await import('../library/traces');
    const trace = newTrace('cell-universe', '2026-12-05T10:00:00Z', [traced('tx', [0xf0, 0x00, 0x20, 0x29, 0x01, 0xf7], 0), traced('rx', [0xb0, 1, 2], 1500)]);
    const got = await tracePages(trace, { title: 'Identity', dir: 'traces', sha256: async () => 'ab', taken: (n) => n === 'traces/identity', device: 'devices/circuit-tracks' });
    expect(got.name).toBe('traces/identity-2');
    expect(got.files.map((f) => f.path)).toEqual(['traces/identity-2.midi-trace.json', 'traces/identity-2.md']);
    const page = got.files[1]!.data as string;
    expect(page).toContain('format: midi-trace');
    expect(page).toContain('source: "[[devices/circuit-tracks]]"');
    expect(page).toContain('SysEx 1 from Novation');
  });
});
