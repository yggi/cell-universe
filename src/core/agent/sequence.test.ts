import { describe, expect, it } from 'vitest';
import { EP_133_CONTROL } from '../devices/ep-133/remote';
import { MAX_STEPS, planSequence, type SequenceDevice, type SequenceStep } from './sequence';

const channels = { ep133: 1 };
const ep133: SequenceDevice = {
  title: 'EP-133',
  controls: EP_133_CONTROL.controls!(channels),
  cautions: EP_133_CONTROL.cautions!(channels),
  plays: (slot) => (/^\d{1,3}$/.test(slot) ? slot.padStart(3, '0') : undefined),
};
const soundcard: SequenceDevice = { title: 'Soundcard', controls: [], cautions: [], input: 'in-1' };
const info = (name: string) => (name === 'devices/ep-133' ? ep133 : name === 'devices/soundcard' ? soundcard : `No device ${name}`);
const plan = (steps: SequenceStep[]) => planSequence(steps, info);

describe('a sequence planned', () => {
  it('sets a control the driver declares and plays a pad for its length, the let-go first where one meets the next', () => {
    const p = plan([
      { at: 0, do: 'note', device: 'devices/ep-133', control: 'Pad A 3', length: 250 },
      { at: 250, do: 'note', device: 'devices/ep-133', control: 'pad a 3' },
      { at: 100, do: 'set', device: 'devices/ep-133', control: 'Vibrato', value: 64 },
    ]);
    if ('problem' in p) throw new Error(p.problem);
    expect(p.events.map((e) => [e.at, e.kind === 'midi' ? e.data : e.kind])).toEqual([
      [0, [0x90, 41, 100]],
      [100, [0xb0, 1, 64]],
      [250, [0x80, 41, 0]],
      [250, [0x90, 41, 100]],
      [750, [0x80, 41, 0]],
    ]);
    expect(p.length).toBe(750);
    expect(p.asks).toEqual([]);
  });

  it('gathers what the driver asks first, once for a sweep of knob X', () => {
    const sweep = Array.from({ length: 10 }, (_, i): SequenceStep => ({ at: i * 1000, do: 'set', device: 'devices/ep-133', control: 'FX knob X', value: 10 + i * 12 }));
    const p = plan(sweep);
    if ('problem' in p) throw new Error(p.problem);
    expect(p.asks.map((a) => [a.device, a.caution.id])).toEqual([['devices/ep-133', 'ep-133-fx']]);
    expect(p.events[9]).toMatchObject({ at: 9000, data: [0xb0, 12, 118] });
  });

  it('plays a slot, records a take from a device’s input, and refuses takes that overlap', () => {
    const p = plan([
      { at: 0, do: 'record', length: 2000, input: 'devices/soundcard' },
      { at: 100, do: 'slot', device: 'devices/ep-133', slot: '1' },
    ]);
    if ('problem' in p) throw new Error(p.problem);
    expect(p.events.map((e) => e.kind)).toEqual(['record', 'slot']);
    expect(p.length).toBe(2000);
    expect(
      plan([
        { at: 0, do: 'record' },
        { at: 4000, do: 'record' },
      ]),
    ).toEqual({ problem: 'step 2: a take while another is under way; one input records one take at a time' });
  });

  it('says what is wrong, by step', () => {
    expect(plan([])).toEqual({ problem: 'the sequence has no steps' });
    expect(plan(Array.from({ length: MAX_STEPS + 1 }, () => ({ at: 0, do: 'record' as const })))).toMatchObject({ problem: `${MAX_STEPS + 1} steps: at most ${MAX_STEPS}` });
    expect(plan([{ at: 0, do: 'set', device: 'devices/ep-133', control: 'Filter', value: 1 }])).toMatchObject({
      problem: expect.stringMatching(/^step 1: EP-133 has no control Filter/),
    });
    expect(plan([{ at: 0, do: 'set', device: 'devices/ep-133', control: 'FX knob', value: 1 }])).toMatchObject({
      problem: expect.stringContaining('nearest: FX knob X, FX knob Y'),
    });
    expect(plan([{ at: 0, do: 'set', device: 'devices/ep-133', control: 'Pad A 1', value: 1 }])).toMatchObject({
      problem: expect.stringContaining('is a note, not a control to set'),
    });
    expect(plan([{ at: 0, do: 'set', device: 'devices/ep-133', control: 'Vibrato', value: 200 }])).toMatchObject({ problem: 'step 1: Vibrato takes 0–127, not 200' });
    expect(plan([{ at: 0, do: 'slot', device: 'devices/soundcard', slot: '1' }])).toMatchObject({ problem: 'step 1: Soundcard can’t play a slot on its own speaker' });
    expect(plan([{ at: 0, do: 'record', input: 'devices/ep-133' }])).toMatchObject({ problem: 'step 1: EP-133 has no audio input to record from' });
    expect(plan([{ at: 0, do: 'note', device: 'devices/nope', control: 'x' }])).toMatchObject({ problem: 'step 1: No device devices/nope' });
    expect(plan([{ at: 299_900, do: 'record', length: 1000 }])).toMatchObject({ problem: expect.stringContaining('past 5 minutes') });
  });
});
