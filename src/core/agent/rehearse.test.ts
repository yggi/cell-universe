// A sequence rehearsed against its devices' models (decisions 063 and 112): planned as run_sequence plans it, played into
// models, nothing sent anywhere.
import { describe, expect, it } from 'vitest';
import { CIRCUIT_TRACKS_DRIVER } from '../devices/circuit-tracks/driver';
import { channelsFor, controlsOn, midiPartsOf, type Driver } from '../devices/driver';
import { ALLOWANCES } from '../devices/impacts';
import { LIVETRAK_L6MAX_DRIVER } from '../devices/livetrak/driver';
import { modelOf } from '../devices/model';
import { assign, UNKNOWN_STATE } from '../devices/state';
import { rehearse, type RehearsalDevice } from './rehearse';
import { planSequence, type SequenceDevice, type SequenceStep } from './sequence';

const DRIVERS: Record<string, Driver> = { 'devices/circuit-tracks': CIRCUIT_TRACKS_DRIVER, 'devices/l6max': LIVETRAK_L6MAX_DRIVER };
const info = (name: string): SequenceDevice | string => {
  const d = DRIVERS[name];
  if (!d) return name === 'devices/ep-133' ? { title: 'EP-133', controls: [], classes: [], plays: (s) => s } : `No device ${name}`;
  const ch = channelsFor(d);
  return { title: d.name, parts: midiPartsOf(d).map((p) => ({ id: p.id, label: p.label, channel: ch[p.id]! })), controls: controlsOn(d, ch), classes: [] };
};
const known = assign(UNKNOWN_STATE, LIVETRAK_L6MAX_DRIVER.parameters!, { 'level-1': 40 }, 'heard', '2026-12-08T00:00:00Z');
const deviceOf = (name: string): RehearsalDevice | string => {
  const d = DRIVERS[name];
  if (!d) return 'its driver brings no model yet';
  return { title: d.name, model: modelOf(d)!, parameters: d.parameters ?? [], ...(d === LIVETRAK_L6MAX_DRIVER ? { known } : {}) };
};
const plan = (steps: SequenceStep[]) => {
  const p = planSequence(steps, info, ALLOWANCES.person);
  if ('problem' in p) throw new Error(p.problem);
  return p;
};

describe('a sequence rehearsed against its devices’ models', () => {
  it('says what each would hold, when each would sound and which takes would hear it', () => {
    const r = rehearse(
      plan([
        { at: 0, do: 'set', device: 'devices/l6max', control: 'LEVEL CH 1', value: 100 },
        { at: 100, do: 'note', device: 'devices/circuit-tracks', note: 60, part: 'synth1', length: 400 },
        { at: 200, do: 'record', length: 100 },
        { at: 1000, do: 'record', length: 100 },
      ]),
      deviceOf,
    );
    const l6 = r.devices.find((d) => d.device === 'devices/l6max')!;
    expect(l6).toMatchObject({ sent: 1, answers: 0, holds: [{ id: 'level-1', name: 'LEVEL CH 1', value: 100, words: '100', was: 40 }], sounded: [] });
    const ct = r.devices.find((d) => d.device === 'devices/circuit-tracks')!;
    expect(ct.sent).toBe(2);
    expect(ct.sounded).toEqual([{ from: 100, to: 500, jacks: ['outputs', 'headphones'], keys: [60] }]);
    expect(ct.unmodelled.length).toBeGreaterThan(0);
    expect(r.takes).toEqual([
      { at: 200, length: 100, hears: ['Circuit Tracks'] },
      { at: 1000, length: 100, hears: [] },
    ]);
    expect(r.unrehearsed).toEqual([]);
  });

  it('says what it could not rehearse: a device with no model, a slot on a speaker', () => {
    const r = rehearse(plan([{ at: 0, do: 'slot', device: 'devices/ep-133', slot: '1' }]), deviceOf);
    expect(r.devices).toEqual([]);
    expect(r.unrehearsed).toEqual(['devices/ep-133: its driver brings no model yet']);
  });
});
