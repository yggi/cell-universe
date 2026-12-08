import { describe, expect, it } from 'vitest';
import { EP_133_CONTROL } from '../devices/ep-133/remote';
import { ALLOWANCES, type Allowance } from '../devices/impacts';
import { GRID_BAR, MAX_STEPS, onGrid, planSequence, type SequenceDevice, type SequenceStep } from './sequence';

const channels = { ep133: 1 };
const ep133: SequenceDevice = {
  title: 'EP-133',
  controls: EP_133_CONTROL.controls!(channels),
  classes: EP_133_CONTROL.impacts!(channels),
  plays: (slot) => (/^\d{1,3}$/.test(slot) ? slot.padStart(3, '0') : undefined),
};
// a synth no driver here knows, its controls as a vendor might document them or the person learned them
const synth: SequenceDevice = {
  title: 'Synth',
  parts: [
    { id: 'lower', label: 'Lower', channel: 2 },
    { id: 'upper', label: 'Upper', channel: 3 },
  ],
  controls: [
    { name: 'Cutoff', channel: 2, kind: 'cc14', number: 19, source: 'learned', impact: 'parameter' },
    { name: 'Mystery', channel: 2, kind: 'cc', number: 90, source: 'learned' },
    { name: 'Delay time', channel: 2, kind: 'nrpn', number: 0x01 * 128 + 0x22, source: 'a guide' },
    { name: 'Bend range', channel: 2, kind: 'rpn', number: 0, source: 'a guide' },
    { name: 'Patch', channel: 2, kind: 'program', source: 'a guide' },
    { name: 'FX type', channel: 2, kind: 'cc', number: 80, values: ['Off', 'Delay', 'Reverb'], source: 'a guide' },
    { name: 'Wheel', channel: 2, kind: 'bend', source: 'a guide' },
  ],
  classes: [],
};
const soundcard: SequenceDevice = { title: 'Soundcard', controls: [], classes: [], input: 'in-1' };
const info = (name: string) => (name === 'devices/ep-133' ? ep133 : name === 'devices/synth' ? synth : name === 'devices/soundcard' ? soundcard : `No device ${name}`);
const plan = (steps: SequenceStep[], allowance: Allowance = ALLOWANCES.agent) => planSequence(steps, info, allowance);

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
    expect(p.asks.map((a) => [a.device, a.id, a.impact])).toEqual([['devices/ep-133', 'ep-133-fx', 'persistent']]);
    expect(p.events.every((e) => e.asked && e.impact === 'persistent')).toBe(true);
    expect(p.events[9]).toMatchObject({ at: 9000, data: [0xb0, 12, 118] });
  });

  it('refuses what the allowance doesn’t reach and asks what is past its free ones, a learned control experimental until classified', () => {
    const refused = plan([{ at: 0, do: 'set', device: 'devices/synth', control: 'Mystery', value: 64 }]);
    expect('problem' in refused && refused.problem).toMatch(/experimental on Synth/);
    const mine = plan([{ at: 0, do: 'set', device: 'devices/synth', control: 'Mystery', value: 64 }], { free: 'parameter', asked: 'experimental' });
    if ('problem' in mine) throw new Error(mine.problem);
    expect(mine.asks.map((a) => a.impact)).toEqual(['experimental']);
    const strict = plan([{ at: 0, do: 'slot', device: 'devices/ep-133', slot: '1' }], { free: 'read', asked: 'read' });
    expect('problem' in strict && strict.problem).toMatch(/trigger/);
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

  it('sets every kind a device declares, a value by its meaning, and a note by number on a part', () => {
    const at = (steps: SequenceStep[]) => {
      const p = plan(steps);
      if ('problem' in p) throw new Error(p.problem);
      return p.events.map((e) => (e.kind === 'midi' ? e.data : e.kind));
    };
    expect(at([{ at: 0, do: 'set', device: 'devices/synth', control: 'cutoff', value14: 0x2000 + 5 }])).toEqual([
      [0xb1, 19, 0x40],
      [0xb1, 51, 5],
    ]);
    expect(at([{ at: 0, do: 'set', device: 'devices/synth', control: 'Delay time', value: 100 }])).toEqual([
      [0xb1, 99, 0x01],
      [0xb1, 98, 0x22],
      [0xb1, 6, 100],
      [0xb1, 38, 0],
    ]);
    expect(at([{ at: 0, do: 'set', device: 'devices/synth', control: 'Bend range', value14: 12 * 128 }])).toEqual([
      [0xb1, 101, 0],
      [0xb1, 100, 0],
      [0xb1, 6, 12],
      [0xb1, 38, 0],
    ]);
    expect(at([{ at: 0, do: 'set', device: 'devices/synth', control: 'Patch', value: 7 }])).toEqual([[0xc1, 7]]);
    expect(at([{ at: 0, do: 'set', device: 'devices/synth', control: 'FX type', value: 'delay' }])).toEqual([[0xb1, 80, 1]]);
    expect(at([{ at: 0, do: 'note', device: 'devices/synth', note: 60, part: 'upper', length: 100 }])).toEqual([
      [0x92, 60, 100],
      [0x82, 60, 0],
    ]);
    expect(at([{ at: 0, do: 'note', device: 'devices/synth', note: 48 }])).toEqual([
      [0x91, 48, 100],
      [0x81, 48, 0],
    ]);
  });

  it('says what is wrong, by step', () => {
    expect(plan([{ at: 0, do: 'set', device: 'devices/synth', control: 'FX type', value: 'Chorus' }])).toMatchObject({
      problem: 'step 1: FX type has no value Chorus; its values: Off, Delay, Reverb',
    });
    expect(plan([{ at: 0, do: 'set', device: 'devices/synth', control: 'Wheel', value: 1 }])).toMatchObject({ problem: "step 1: Wheel is a bend, which the app doesn't send" });
    expect(plan([{ at: 0, do: 'set', device: 'devices/synth', control: 'Patch', value14: 1 }])).toMatchObject({ problem: expect.stringContaining('value14 is for') });
    expect(plan([{ at: 0, do: 'note', device: 'devices/synth', note: 60, part: 'drums' }])).toMatchObject({ problem: 'step 1: Synth has no part drums; its parts: Lower, Upper' });
    expect(plan([{ at: 0, do: 'note', device: 'devices/soundcard', note: 60 }])).toMatchObject({ problem: 'step 1: Soundcard has no MIDI part' });
    expect(plan([{ at: 0, do: 'note', device: 'devices/synth' }])).toMatchObject({ problem: 'step 1: a note needs a control, or a note 0–127' });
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

describe("a sequence on the clock's grid (decision 106)", () => {
  it('takes its steps in quarters at the leader’s tempo, and starts on its next bar past the lead', () => {
    // 120 BPM, tick 0 at 10 s: a quarter 500 ms, a bar 2 s
    const grid = { bpm: 120, origin: 10 };
    const { steps, startMs } = onGrid(
      [
        { at: 0, do: 'note', device: 'd', note: 60, length: 0.5 },
        { at: 1.5, do: 'record', length: 4 },
        { at: 2, do: 'slot', device: 'd', slot: '1' },
      ],
      grid,
      13_900,
      150,
    );
    expect(steps).toEqual([
      { at: 0, do: 'note', device: 'd', note: 60, length: 250 },
      { at: 750, do: 'record', length: 2000 },
      { at: 1000, do: 'slot', device: 'd', slot: '1' },
    ]);
    // 13.9 s + 150 ms is past the bar at 14 s: the next, at 16 s
    expect(startMs).toBe(16_000);
    expect(GRID_BAR).toBe(4);
    expect(onGrid([], grid, 11_000, 150).startMs).toBe(12_000);
  });
});
