import { describe, expect, it } from 'vitest';
import {
  changed,
  closingCcs,
  devicePlanProblem,
  deviceProfileOf,
  deviceVerified,
  deviceLines,
  findSteps,
  NEVER_SWEPT,
  soundOf,
  soundingChannel,
  programSteps,
  ccSteps,
  sweepProgram,
  SWEEPABLE,
  verifyPlan,
  profileRoutes,
  type DeviceObservation,
  type DeviceProfile,
  type DevicePlan,
} from './device';

const RATE = 48000;
const sine = (hz: number, amp: number) => Float32Array.from({ length: 4800 }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / RATE));
const plan: DevicePlan = { as: 'synthesizer', channels: [1, 2, 3], programs: 4, ccs: [7, 74], excite: 'note', key: 60 };

/** A fake synth on channel 3, heard on `card#Stereo`: programs 2 and 3 an octave up, program 3 silent; CC 74 its brightness. */
function observe(tag: string): DeviceObservation {
  const quiet = { tap: 'card#Stereo', before: -90 };
  const silent = { ...quiet, sound: soundOf(new Float32Array(4800), RATE) };
  const at = (hz: number, amp = 0.1) => ({ ...quiet, sound: soundOf(sine(hz, amp), RATE) });
  if (tag.startsWith('channel:')) return { tag, heard: [tag === 'channel:3' ? at(250) : silent] };
  if (tag === 'program:3') return { tag, heard: [silent] };
  if (tag.startsWith('program:')) return { tag, heard: [at(Number(tag.slice(8)) >= 1 ? 500 : 250)] };
  if (tag === 'cc:74:127') return { tag, heard: [at(2000)] };
  return { tag, heard: [at(250)] };
}

describe('the device probe (decision 101)', () => {
  it('never sweeps bank select, data entry, NRPN, RPN or the channel modes', () => {
    expect(SWEEPABLE).toHaveLength(120 - 8);
    for (const c of NEVER_SWEPT) expect(SWEEPABLE).not.toContain(c);
    expect(devicePlanProblem({ ...plan, ccs: [7, 121] })).toMatch(/CC 121 is never swept/);
    expect(devicePlanProblem({ ...plan, channels: [17] })).toBe('Channels are 1 to 16.');
    expect(devicePlanProblem(plan)).toBeUndefined();
  });

  it('plans its steps: the inquiry, each channel, then each program and each CC at both ends, left at 64', () => {
    expect(findSteps(plan).map((s) => (s.kind === 'excite' ? s.tag : s.kind))).toEqual(['inquiry', 'channel:1', 'channel:2', 'channel:3']);
    const sweep = [...programSteps(plan, 3), ...ccSteps(plan, 3, 1)];
    expect(sweep.map((s) => (s.kind === 'excite' ? s.tag : ''))).toEqual(['program:0', 'program:1', 'program:2', 'program:3', 'cc:7:0', 'cc:7:127', 'cc:74:0', 'cc:74:127']);
    expect(sweep[1]!.kind === 'excite' && sweep[1]!.first).toEqual([[0xc2, 1]]);
    // the CCs swept on a program that sounded, switched back to first
    expect(sweep[4]!.kind === 'excite' && sweep[4]!.first).toEqual([
      [0xc2, 1],
      [0xb2, 7, 0],
    ]);
    expect(sweep[7]!.kind === 'excite' && sweep[7]!.first).toEqual([[0xb2, 74, 127]]);
    expect(closingCcs(plan, 3)).toEqual([
      [0xb2, 7, 64],
      [0xb2, 74, 64],
    ]);
    expect(findSteps({ ...plan, excite: 'through' }).map((s) => (s.kind === 'excite' ? s.tag : s.kind))).toEqual(['inquiry', 'through']);
  });

  it('tells sounds apart by level and by band', () => {
    expect(changed(soundOf(sine(250, 0.1), RATE), soundOf(sine(250, 0.1), RATE))).toBe(false);
    expect(changed(soundOf(sine(250, 0.1), RATE), soundOf(sine(250, 0.03), RATE))).toBe(true);
    expect(changed(soundOf(sine(250, 0.1), RATE), soundOf(sine(2000, 0.1), RATE))).toBe(true);
  });

  it('finds where a synth sounds, which programs and CCs change it, and verifies it later', () => {
    const finds = findSteps(plan).flatMap((s) => (s.kind === 'excite' ? [observe(s.tag)] : []));
    const channel = soundingChannel(plan, finds);
    expect(channel).toBe(3);
    const programs = programSteps(plan, channel).flatMap((s) => (s.kind === 'excite' ? [observe(s.tag)] : []));
    expect(sweepProgram(programs)).toBe(0);
    expect(sweepProgram([{ tag: 'program:0', heard: [] }, observe('program:1')])).toBe(1);
    const sweep = [...programs, ...ccSteps(plan, channel, 0).flatMap((s) => (s.kind === 'excite' ? [observe(s.tag)] : []))];
    const identity = [{ label: 'Maker', value: 'Korg' }];
    const p = deviceProfileOf({ device: 'synth', plan, observations: [...finds, ...sweep], identity, answers: 'It sent 4 messages.', sent: true });
    expect(p.roles).toEqual(['control']);
    expect(p.channels).toEqual([3]);
    expect(p.heardOn).toEqual(['card#Stereo']);
    expect(p.programs).toEqual({ tried: 4, changed: [1, 2], silent: [3] });
    expect(p.ccs?.effective.map((x) => x.cc)).toEqual([74]);
    const says = deviceLines(p, { title: 'Synth', tapWords: () => 'Scarlett Stereo' }).map((l) => l.says);
    expect(says).toContain('Synth says it is Korg.');
    expect(says).toContain('Synth sounds on channel 3, heard on Scarlett Stereo.');
    expect(says).toContain('2 of 4 programs change its sound: 2, 3.');
    expect(says).toContain('1 of 2 CCs change its sound: CC 74.');

    const v = verifyPlan(p, { excite: 'note', key: 60 });
    expect(v).toMatchObject({ channels: [3], programs: 3, ccs: [74] });
    const again = (o: (tag: string) => DeviceObservation) =>
      deviceProfileOf({
        device: 'synth',
        plan: v,
        identity,
        observations: [...findSteps(v), ...programSteps(v, 3), ...ccSteps(v, 3, 0)].flatMap((s) => (s.kind === 'excite' ? [o(s.tag)] : [])),
      });
    const o = { title: 'Synth', tapWords: (t: string) => t };
    expect(deviceVerified(p, again(observe), o).verdict).toBe('clear');
    // CC 74 broken: its brightness gone
    const dull = (tag: string) => (tag === 'cc:74:127' ? observe('cc:74:0') : observe(tag));
    const r = deviceVerified(p, again(dull), o);
    expect(r.verdict).toBe('warn');
    expect(r.lines[0]!.says).toBe('CC 74 no longer changes its sound.');
  });

  it('measures what passes through an effect: its gain and its latency', () => {
    const fx: DevicePlan = { as: 'effect', channels: [1], programs: 0, ccs: [], excite: 'through', key: 60 };
    const p = deviceProfileOf({
      device: 'pedal',
      plan: fx,
      inDb: -20,
      observations: [{ tag: 'through', heard: [{ tap: 'l6#Input 5', before: -90, sound: soundOf(sine(440, 0.05), RATE), onsetMs: 12.4 }] }],
    });
    expect(p.roles).toEqual(['effect']);
    expect(p.through?.latencyMs).toBe(12);
    expect(p.through?.gainDb).toBeCloseTo(-6, 0);
    expect(deviceLines(p, { title: 'Pedal', tapWords: (t) => t }).map((l) => l.says)).toContain('Pedal passes sound, heard on l6#Input 5.');
  });

  it("measures how late an instrument's own notes sound: the middle of their onsets on its loudest tap (decision 106)", () => {
    const synth: DevicePlan = { as: 'synthesizer', channels: [1, 2, 3], programs: 0, ccs: [], excite: 'note', key: 60 };
    const note = (onsetMs?: number, tap = 'l6#Input 1') => ({ tap, before: -90, sound: soundOf(sine(440, 0.05), RATE), ...(onsetMs !== undefined ? { onsetMs } : {}) });
    const p = deviceProfileOf({
      device: 'synth',
      plan: synth,
      observations: [
        { tag: 'channel:1', heard: [note(9.6), note(2, 'l6#Input 2')] },
        { tag: 'channel:2', heard: [note(14.2)] },
        { tag: 'channel:3', heard: [note(11)] },
      ],
    });
    expect(p.latencyMs).toBe(11);
    expect(deviceLines(p, { title: 'Synth', tapWords: (t) => t }).map((l) => l.says)).toContain('Its notes sounded 11 ms after they were sent, this input’s own latency in it.');
    expect(deviceProfileOf({ device: 'synth', plan: synth, observations: [{ tag: 'channel:1', heard: [note()] }] }).latencyMs).toBeUndefined();
  });
});

describe("a device's routes, from its profile (decision 109)", () => {
  const taps = Array.from({ length: 8 }, (_, i) => ({ id: `mixer#CH ${i + 1}`, device: 'mixer', label: `CH ${i + 1}`, jack: `input-${i + 1}` }));
  const profile = (heardOn: string[]): DeviceProfile => ({ device: 'synth', as: 'synthesizer', roles: [], channels: [3], heardOn });

  it('proposes a cable into the input it was heard on, at its jack', () => {
    expect(profileRoutes(profile(['mixer#CH 2']), taps, [])).toEqual([{ from: 'synth', to: 'mixer', signal: 'audio', in: 'input-2' }]);
  });
  it('proposes nothing the setup has, nor what an input heard everywhere, as a microphone does', () => {
    expect(profileRoutes(profile(['mixer#CH 2']), taps, [{ from: 'synth', to: 'mixer', signal: 'audio' }])).toEqual([]);
    expect(profileRoutes(profile(taps.map((t) => t.id)), taps, [])).toEqual([]);
    expect(profileRoutes(profile(['mic#Mono']), [{ id: 'mic#Mono', device: 'mic', label: 'Mono' }], [])).toEqual([{ from: 'synth', to: 'mic', signal: 'audio' }]);
  });
  it('proposes nothing from its own USB audio', () => {
    expect(profileRoutes(profile(['synth#USB']), [{ id: 'synth#USB', device: 'synth', label: 'USB' }], [])).toEqual([]);
  });
});
