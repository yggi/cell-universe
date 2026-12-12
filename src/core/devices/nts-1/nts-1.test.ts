import { describe, expect, it } from 'vitest';
import { firmwareKnown, switchOn, pulseRate, messageImpact, NTS_1_CONTROL, NTS_1_MK2_DRIVER, NTS_1_PARAMETERS, ntsRelease, updateFor, type Link } from '../index';
import { isLive, modelLink, modelOf } from '../index';
import { decode7, encode7, readProgram } from './program';
import { follow } from '../state';

describe('the NTS-1 digital kit mkII from Korg’s MIDI implementation 1.00 (cell-universe#107)', () => {
  it('names every CC Korg documents as both sent and recognised, each a parameter of its sound on its channel', () => {
    const ccs = NTS_1_PARAMETERS.map((p) => (p.address.kind === 'cc' ? p.address.number : -1)).sort((a, b) => a - b);
    // the MSB numbers of 2-1, data entry and NRPN aside
    expect(ccs).toEqual([7, 14, 16, 19, 20, 21, 24, 26, 28, 29, 30, 31, 33, 34, 35, 36, 42, 43, 44, 45, 46, 53, 54, 55, 88, 89, 90, 117, 118, 119]);
    expect(NTS_1_PARAMETERS.every((p) => p.aspect === 'sound' && p.address.kind === 'cc' && p.address.part === 'nts-1')).toBe(true);
    const osc = NTS_1_PARAMETERS.find((p) => p.id === 'osc.type')!;
    expect(osc.domain).toEqual({
      kind: 'choice',
      choices: ['OFF', 'SAW', 'TRI', 'SQR', 'VPM', 'NOISE', 'WAVES'].map((label, i) => ({ from: [0, 18, 36, 54, 72, 90, 107][i], label })),
    });
    const delay = NTS_1_PARAMETERS.find((p) => p.id === 'delay.type')!;
    expect(delay.domain.kind === 'choice' && delay.domain.choices.map((c) => c.label).slice(-2)).toEqual(['TAPE BPM', 'DOUBLING']);
  });

  it('is played and set on the channel set on the unit: notes and its CCs, each CC a parameter the unit forgets', () => {
    const panel = NTS_1_CONTROL.panel({ 'nts-1': 5 });
    expect(panel.channel).toBe(5);
    const cutoff = NTS_1_CONTROL.controls!({ 'nts-1': 5 }).find((c) => c.name === 'Filter · CUTOFF');
    expect(cutoff).toMatchObject({ channel: 5, kind: 'cc', number: 43 });
    const classes = NTS_1_CONTROL.impacts!({ 'nts-1': 5 });
    expect(messageImpact([0xb4, 43, 90], classes).impact).toBe('parameter');
    expect(messageImpact([0xb4, 43, 90], classes).classes.map((c) => c.id)).toEqual(['nts-1-cc']);
    expect(messageImpact([0xb0, 43, 90], classes).classes).toEqual([]);
    expect(NTS_1_CONTROL.voices!({ 'nts-1': 5 })).toMatchObject([{ channel: 5, role: 'pitched' }]);
  });

  it('follows its cutoff as it sends it, a type by the span its value falls in', () => {
    const at = '2026-12-08T10:00:00Z';
    const state = follow({ values: {} }, NTS_1_PARAMETERS, [0xb0, 43, 100], { 'nts-1': 1 }, 'heard', at);
    expect(state.values['filter.cutoff']).toEqual({ value: 100, how: 'heard', at });
  });

  it('reads the release it runs from its identity reply’s version bytes, minor then major', async () => {
    expect(ntsRelease([3, 0, 1, 0])).toBe('korg-nts-1-mk2@1.3');
    expect(ntsRelease([1, 0])).toBeUndefined();
    const reply = Uint8Array.from([0xf0, 0x7e, 0x00, 0x06, 0x02, 0x42, 0x73, 0x01, 0x01, 0x00, 0x03, 0x00, 0x01, 0x00, 0xf7]);
    const sent: number[][] = [];
    const link: Link = { send: (b) => sent.push([...b]), request: async (b) => (sent.push([...b]), reply), pause: async () => {} };
    const state = await NTS_1_MK2_DRIVER.read!(link);
    // the inquiry, then its current program's dump request on its default channel 1 (1-4 (1))
    expect(sent).toEqual([
      [0xf0, 0x7e, 0x7f, 0x06, 0x01, 0xf7],
      [0xf0, 0x42, 0x30, 0x00, 0x01, 0x73, 0x10, 0xf7],
    ]);
    expect(state.firmware).toBe('korg-nts-1-mk2@1.3');
    expect(state.facts.find((f) => f.label === 'Product')?.value).toBe('NTS-1 digital kit mkII');
    const known = firmwareKnown(NTS_1_MK2_DRIVER, {}, state.firmware)!;
    expect([known.how, known.note]).toEqual(['read', undefined]);
    expect(updateFor(NTS_1_MK2_DRIVER, known)?.words).toBe('1.3 read: the latest announced');
  });

  it('follows a clock on its USB and MIDI In when its source is on auto, and sends its own; its sync pulses’ rate is not known', () => {
    const clock = NTS_1_MK2_DRIVER.clock!;
    const parameters = NTS_1_MK2_DRIVER.parameters!;
    expect(clock.takes!.jacks).toEqual(['usb', 'midi-in']);
    expect(clock.sends!.jacks).toEqual(['usb', 'midi-out']);
    expect(switchOn(clock.takes!.when, parameters, undefined)).toBe(true);
    expect(switchOn(clock.takes!.when, parameters, { values: { 'clock-source': { value: 0, how: 'sent', at: 't' } } })).toBe(false);
    expect(clock.pulses!.map((p) => pulseRate(p.rate, parameters, undefined))).toEqual([undefined, undefined]);
  });
});

describe('the NTS-1 mkII’s current program, read (MIDI implementation 1.00, 1-4 and TABLE 2)', () => {
  const unit = (options?: Record<string, unknown>) => modelLink(modelOf(NTS_1_MK2_DRIVER, options)!);

  it('round-trips Korg’s 7-bit data (NOTE 1)', () => {
    const bytes = Uint8Array.from({ length: 505 }, (_, i) => (i * 37) & 0xff);
    expect(encode7(bytes)).toHaveLength(578);
    expect(decode7(encode7(bytes))).toEqual(bytes);
  });

  it('recalls what the unit holds into its remote control, asking on its channel', async () => {
    const link = unit({ channel: 5 });
    link.send(Uint8Array.from([0xb4, 43, 100])); // its cutoff
    link.send(Uint8Array.from([0xb4, 42, 36])); // BP2
    link.send(Uint8Array.from([0xb4, 89, 27])); // ping pong
    const sent: number[][] = [];
    const spy = { ...link, request: (b: Uint8Array, fits: (r: Uint8Array) => boolean, ms: number) => (sent.push([...b]), link.request(b, fits, ms)) };
    const got = await NTS_1_CONTROL.recall!(spy, { 'nts-1': 5 });
    expect(sent).toEqual([[0xf0, 0x42, 0x34, 0x00, 0x01, 0x73, 0x10, 0xf7]]);
    expect(got.problems).toEqual([]);
    expect(got.messages).toContainEqual([0xb4, 43, 100]);
    expect(got.messages).toContainEqual([0xb4, 42, 36]);
    expect(got.messages).toContainEqual([0xb4, 89, 27]);
    expect(got.messages.every((m) => isLive(m))).toBe(true);
  });

  it('reads the program it plays by name and units on Read, on the channel set on its page', async () => {
    const state = await NTS_1_MK2_DRIVER.read!(unit({ channel: 5, name: 'Bass 1' }), { channels: { 'nts-1': 5 } });
    expect(state.problems).toEqual([]);
    expect(state.firmware).toBe('korg-nts-1-mk2@1.3');
    expect(state.facts.filter((f) => ['Program', 'Units'].includes(f.label))).toEqual([
      { label: 'Program', value: 'Bass 1' },
      { label: 'Units', value: 'SAW · CHORUS · STEREO · HALL' },
    ]);
  });

  it('says a dump that is not a program, and a unit no type knob names', () => {
    expect(readProgram(new Uint8Array(505))).toEqual({ problem: 'not a program as TABLE 2 lays one out' });
  });
});
