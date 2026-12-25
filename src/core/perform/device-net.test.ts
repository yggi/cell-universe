// What a device's net says from what is known of it and of its setup (decision 207).
import { describe, expect, it } from 'vitest';
import { CIRCUIT_TRACKS_DRIVER as CT, driverOf } from '../devices';
import { COMPUTER } from '../format/library';
import type { Wire } from '../setups/setup';
import { cellOf, deviceNet, heardNow, pluggedIn, type DeviceStageKnows } from './device-net';

const PROTOCELL = driverOf('microcell-protocell')!;
const L6MAX = driverOf('zoom-livetrak-l6max')!;
const knows = (values: Record<string, number> = {}, more: Partial<DeviceStageKnows> = {}): DeviceStageKnows => ({
  id: 'devices/ct',
  value: (id) => values[id],
  wires: [],
  title: (x) => (x === COMPUTER ? 'This computer' : x),
  ...more,
});

describe('a cell of a device’s net', () => {
  it('stands where its parameter does, a pan from the middle, or says nothing told it', () => {
    const k = knows({ 'project.mix.Synth 1 level': 127, 'project.mix.Synth 1 pan': 0 });
    expect(cellOf(CT, { is: 'level' }, 'project.mix.Synth 1 level', k)).toEqual({ is: 'bar', share: 1 });
    expect(cellOf(CT, { is: 'pan' }, 'project.mix.Synth 1 pan', k)).toEqual({ is: 'bar', share: 0, centre: true });
    expect(cellOf(CT, { is: 'level' }, 'project.mix.Synth 2 level', k)).toEqual({ is: 'unread' });
    expect(cellOf(L6MAX, { is: 'switch' }, 'mute-4', knows({ 'mute-4': 127 }))).toEqual({ is: 'switch', on: true });
  });
  it('names an instrument by its slot, and says where that is only how it ships', () => {
    const k = knows({ 'cells.instrument': 13 * 129 }, { programs: { 'cells.instrument': { 13: 'My lead' } } });
    expect(cellOf(PROTOCELL, { is: 'patch' }, 'cells.instrument', k)).toEqual({ is: 'words', words: 'My lead' });
    expect(cellOf(PROTOCELL, { is: 'patch' }, 'cells.instrument', knows())).toMatchObject({ is: 'words', ships: true });
  });
  it('says the channel a part is on, as it ships or as its page has it', () => {
    expect(cellOf(CT, { is: 'channel' }, 'drums', knows())).toEqual({ is: 'words', words: '10' });
    expect(cellOf(CT, { is: 'channel' }, 'drums', knows({}, { channels: { drums: 7 } }))).toEqual({ is: 'words', words: '7' });
    expect(cellOf(PROTOCELL, { is: 'channel' }, 'ch3', knows())).toEqual({ is: 'words', words: '3' });
  });
});

describe('a device’s places now', () => {
  it('a channel without an instrument of its own is channel 1 by another name, till it is given one', () => {
    const alias = (values: Record<string, number>) => deviceNet(PROTOCELL, knows(values)).alias;
    expect(alias({})['ch4']).toBe('ch1');
    expect('ch10' in alias({})).toBe(false);
    expect('ch4' in alias({ 'ch4.program': 0 })).toBe(false);
  });
  it('names what a driver reads: a user unit in its type’s place, a processor’s piece, an effect of a patch', () => {
    const k = knows({}, { voices: { voice: 'Wavy' }, effects: { delay: { title: 'Delay', sub: 'Shimmer' } } });
    expect(deviceNet(driverOf('nts-1-mk2')!, k).words).toEqual({ 'voices/voice/program': 'Wavy', 'delay/audio/type': 'Shimmer' });
    const p = deviceNet(PROTOCELL, knows({}, { processors: { ch1: { title: 'Sequencer', steps: true } } }));
    expect([p.words, [...p.columns]]).toEqual([{ 'processors/ch1/processor': 'Sequencer' }, ['processors/steps']]);
  });
  it('hears one of two by its switch', () => {
    const jack = { parameter: 'usb-1-2', on: false };
    const usb = { parameter: 'usb-1-2', on: true };
    const heard = (k: DeviceStageKnows) => [heardNow(L6MAX, jack, k), heardNow(L6MAX, usb, k), heardNow(L6MAX, undefined, k)];
    expect(heard(knows())).toEqual([true, false, true]);
    expect(heard(knows({ 'usb-1-2': 127 }))).toEqual([false, true, true]);
  });
  it('says what the setup has at a jack, and the controllers this computer plays into it', () => {
    const wires = [
      { from: COMPUTER, to: 'devices/ct', signal: 'midi', out: 'usb.midi.out', in: 'usb.midi.in' },
      { from: 'devices/ct', to: 'devices/l6max', signal: 'audio', out: 'outputs.audio.out', in: 'input-5.audio.in' },
    ] as unknown as Wire[];
    const k = knows({}, { wires, controllers: [{ from: 'devices/keystep', channel: 1 }] });
    expect(pluggedIn(CT, 'usb', 'in', k)).toEqual([{ title: 'This computer' }, { title: 'devices/keystep', page: 'devices/keystep' }]);
    expect(pluggedIn(CT, 'outputs', 'out', k)).toEqual([{ title: 'devices/l6max', page: 'devices/l6max' }]);
    expect(pluggedIn(CT, 'midi-in', 'in', k)).toEqual([]);
  });
});
