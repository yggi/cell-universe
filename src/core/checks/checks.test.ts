import { describe, expect, it } from 'vitest';
import { driverOf } from '../devices';
import { hearingValues, silentValues } from '../devices/mixer';
import type { Plugged, Wire } from '../setups/setup';
import {
  devicesCheck,
  FeedbackGuard,
  inputSteps,
  loopsIn,
  loopsOf,
  pointSteps,
  proposedRoutes,
  resultOf,
  routingLines,
  routingMapOf,
  routingVerified,
  sendSteps,
  wiresCheck,
  worst,
  type Observation,
  type ProbeSource,
  type ProbeStep,
  type ProbeTap,
} from './index';

const L6 = driverOf('zoom-livetrak-l6max')!.mixer!;

describe('a check (decision 098)', () => {
  it('is the worst of its lines, the most urgent first', () => {
    expect(worst([])).toBe('clear');
    expect(worst(['clear', 'look', 'clear'])).toBe('look');
    const r = resultOf('wire', 'verify', [
      { verdict: 'clear', says: 'a' },
      { verdict: 'warn', says: 'b' },
      { verdict: 'look', says: 'c' },
    ]);
    expect(r.verdict).toBe('warn');
    expect(r.lines.map((l) => l.says)).toEqual(['b', 'c', 'a']);
  });

  it('verifies a setup: a device away warns on the Device tier, a wire failed on the Wire tier, a wire unchecked is to look at', () => {
    const wire = (from: string, to: string, signal: 'midi' | 'audio' = 'audio'): Wire => ({ key: `${signal}:cable:${from}>${to}`, from, to, signal, via: 'cable', cable: from });
    const wires = [wire('ct', 'l6'), wire('ep', 'l6'), wire('nts', 'ct')];
    const on = new Set(['ct', 'l6', 'ep']);
    const plugged: Plugged = { midi: (d) => on.has(d), audioIn: () => false, audioOut: () => false };
    const checks = { [wires[0]!.key]: { ok: false, how: 'signal' as const, at: '', detail: '' } };
    const o = { devices: ['ct', 'l6', 'ep', 'nts'], wires, plugged, checks, title: (n: string) => n.toUpperCase() };
    const d = devicesCheck('verify', o);
    expect(d).toMatchObject({ tier: 'device', verdict: 'warn' });
    expect(d.lines.map((l) => l.says)).toEqual(['Not plugged in: NTS.', '3 devices plugged in.']);
    const w = wiresCheck('verify', o);
    expect(w).toMatchObject({ tier: 'wire', verdict: 'warn' });
    expect(w.lines.map((l) => l.says)).toEqual(['1 wire failed: CT → L6 (audio).', '1 wire not checked yet: EP → L6 (audio).']);
    expect(wiresCheck('evaluate', { ...o, wires: [wires[1]!], checks: {} }).verdict).toBe('clear');
  });
});

describe("the L6max's mixer as a probe sees it (decision 099)", () => {
  it('has eight strips, each heard on its input jack, and three sends by their jacks', () => {
    expect(L6.strips.map((s) => s.jack)).toEqual(['input-1', 'input-2', 'input-3', 'input-4', 'input-5', 'input-6', 'input-7', 'input-8']);
    expect(L6.strips[2]).toMatchObject({ level: 'level-3', mute: 'mute-3', sends: { 'aux-1': 'aux-1-3', 'aux-2': 'aux-2-3', 'sub-mix': 'sub-mix-3' } });
    expect(L6.sends.map((s) => s.jack)).toEqual(['aux-1', 'aux-2', 'sub-out']);
    const quiet = silentValues(L6);
    expect(quiet['level-1']).toBe(0);
    expect(quiet['aux-2-8']).toBe(0);
    expect(quiet['pan-4']).toBe(64);
    expect(quiet['mute-6']).toBe(0);
    expect(hearingValues(L6)['level-5']).toBe(L6.hear);
    // every value is a control the map knows: nothing unnamed sent
    expect(L6.messages(quiet, 1).length).toBe(Object.keys(quiet).length);
    expect(L6.recall!(1, 1)).toEqual([0xc0, 1]);
  });
});

/**
 * The owner's setup, simulated: the Circuit Tracks on CH 1 with the NTS-1 into its input; the EP-133 on CH 2; AUX 1
 * into the Circuit Tracks, AUX 2 into the EP-133, SUB OUT into an MS-70CDR back on CH 7; a Scarlett hears nothing but
 * the NTS-1's headphones. AUX 1 is taken before the fader, AUX 2 after.
 */
const taps: ProbeTap[] = [
  ...L6.strips.map((s) => ({ id: `l6#${s.label}`, device: 'l6', label: `Input ${s.n}`, jack: s.jack, strip: s.n })),
  { id: 'card#Stereo', device: 'card', label: 'Stereo' },
];
const sources: ProbeSource[] = [
  { id: 'ct', label: 'Circuit Tracks', takesInput: true },
  { id: 'ep', label: 'EP-133', takesInput: true },
  { id: 'nts', label: 'NTS-1', takesInput: false },
];
const DIRECT: Record<string, number[]> = { ct: [1], ep: [2], nts: [1] };
const RETURNS: Record<string, number> = { 'aux-1': 1, 'aux-2': 2, 'sub-mix': 7 };
const PRE: Record<string, boolean> = { 'aux-1': true, 'aux-2': false, 'sub-mix': true };

function simulate(steps: readonly ProbeStep[], values: Record<string, number>): Observation[] {
  const out: Observation[] = [];
  for (const s of steps) {
    if (s.kind === 'set') {
      Object.assign(values, s.values);
      continue;
    }
    const loud: Record<number, number> = {};
    const strips = DIRECT[s.source] ?? [];
    for (const n of strips) loud[n] = -12;
    for (const n of strips) {
      const st = L6.strips[n - 1]!;
      for (const [send, id] of Object.entries(st.sends)) {
        if (!(values[id]! > 0) || (!PRE[send] && !(values[st.level]! > 0))) continue;
        const back = RETURNS[send]!;
        loud[back] = back === n ? -6 : -20;
      }
    }
    out.push({
      tag: s.tag,
      source: s.source,
      heard: [
        ...L6.strips.map((st) => ({ tap: `l6#${st.label}`, before: -80, peak: loud[st.n] ?? -80 })),
        { tap: 'card#Stereo', before: -80, peak: s.source === 'nts' ? -20 : -80 },
      ],
    });
  }
  return out;
}

describe('the probe', () => {
  const values: Record<string, number> = {};
  const observations: Observation[] = [];
  const run = (steps: ProbeStep[]) => observations.push(...simulate(steps, values));
  const map = () => routingMapOf({ taps, sources, observations });

  it('plays each source with every strip heard, then each send from a strip one source owns, then its fader down', () => {
    const first = inputSteps(L6, sources);
    expect(first[0]).toMatchObject({ kind: 'set', values: { 'level-1': L6.hear, 'aux-1-1': 0 } });
    expect(first.filter((s) => s.kind === 'play').map((s) => (s.kind === 'play' ? s.source : ''))).toEqual(['ct', 'ep', 'nts']);
    run(first);
    const m1 = map();
    expect(m1.heard).toEqual({ ct: ['l6#CH 1'], ep: ['l6#CH 2'], nts: ['l6#CH 1', 'card#Stereo'] });
    expect(m1.strips).toEqual([
      { strip: 1, tap: 'l6#CH 1', sources: ['ct', 'nts'], via: 'ct' },
      { strip: 2, tap: 'l6#CH 2', sources: ['ep'] },
    ]);

    // CH 1 is shared, so each send is raised from CH 2, the EP-133's alone
    const second = sendSteps(L6, m1, sources);
    const plays = second.filter((s) => s.kind === 'play');
    expect(plays.map((s) => (s.kind === 'play' ? [s.tag, s.source] : []))).toEqual([
      ['send:aux-1:2', 'ep'],
      ['send:aux-2:2', 'ep'],
      ['send:sub-mix:2', 'ep'],
    ]);
    expect(second[0]).toMatchObject({ kind: 'set', values: { 'aux-1-2': L6.probe, 'aux-2-2': 0 } });
    run(second);
    const m2 = map();
    expect(m2.sends).toEqual([
      { send: 'aux-1', from: 2, returns: ['l6#CH 1'], self: false },
      { send: 'aux-2', from: 2, returns: [], self: true },
      { send: 'sub-mix', from: 2, returns: ['l6#CH 7'], self: false },
    ]);

    const third = pointSteps(L6, m2, sources);
    expect(third[0]).toMatchObject({ kind: 'set', values: { 'level-2': 0, 'aux-1-2': L6.probe } });
    run(third);
    const m3 = map();
    expect(m3.sends.map((s) => [s.send, s.point])).toEqual([
      ['aux-1', 'pre'],
      ['aux-2', undefined],
      ['sub-mix', 'pre'],
    ]);
  });

  it('finds the loops: AUX 2 back on the EP-133 itself, AUX 1 if raised on the Circuit Tracks, and those a preset would close', () => {
    const m = map();
    expect(loopsOf(m, taps)).toEqual([
      { send: 'aux-1', strip: 1 },
      { send: 'aux-2', strip: 2 },
      { send: 'sub-mix', strip: 7 },
    ]);
    // a preset with AUX 1 raised on CH 1 (it returns there), and SUB MIX raised on CH 7 (it returns there)
    expect(loopsIn(L6, m, taps, { ...silentValues(L6), 'aux-1-1': 80, 'sub-mix-7': 50 })).toEqual([
      { strips: [1], sends: ['aux-1'] },
      { strips: [7], sends: ['sub-mix'] },
    ]);
    // across two sends: CH 1 into AUX 2 (back on CH 2), CH 2 into AUX 1 (back on CH 1)
    expect(loopsIn(L6, m, taps, { ...silentValues(L6), 'aux-2-1': 80, 'aux-1-2': 80 })).toEqual([{ strips: [1, 2], sends: ['aux-2', 'aux-1'] }]);
    expect(loopsIn(L6, m, taps, { ...silentValues(L6), 'aux-1-2': 80 })).toEqual([]);
  });

  it('says the map in words and proposes the routes it shows', () => {
    const m = map();
    const lines = routingLines(m, { taps, title: (id) => ({ ct: 'Circuit Tracks', ep: 'EP-133', nts: 'NTS-1', l6: 'L6max', card: 'Scarlett' })[id] ?? id, mixer: L6 });
    const says = lines.map((l) => l.says);
    expect(says).toContain('NTS-1 plays through Circuit Tracks.');
    expect(says).toContain('AUX 1 returns on L6max Input 1, taken before the fader.');
    expect(says).toContain('AUX 2 from CH 2 comes back on CH 2 itself: a feedback loop as it stands.');
    expect(says).toContain('Raising AUX 1 on CH 1 would feed back: AUX 1 returns there.');
    expect(lines.find((l) => l.says.startsWith('AUX 2 from'))!.verdict).toBe('warn');

    const routes = proposedRoutes(m, { taps, mixer: { device: 'l6', spec: L6 }, has: [{ from: 'ep', to: 'l6', signal: 'audio' }] });
    expect(routes).toEqual([
      { from: 'ct', to: 'l6', signal: 'audio', in: 'input-1' },
      { from: 'nts', to: 'ct', signal: 'audio' },
      { from: 'nts', to: 'card', signal: 'audio' },
      { from: 'l6', to: 'ct', signal: 'audio', out: 'aux-1' },
      // AUX 2 came back on CH 2 itself: through the EP-133 that plays there
      { from: 'l6', to: 'ep', signal: 'audio', out: 'aux-2' },
    ]);
  });

  it('verifies a map against one kept: a source moved or gone is a warning', () => {
    const was = map();
    expect(routingVerified(was, was, { taps, title: (s) => s }).verdict).toBe('clear');
    const moved = { ...was, heard: { ...was.heard, ep: ['l6#CH 3'], ct: [] } };
    const r = routingVerified(was, moved, { taps, title: (s) => s });
    expect(r.verdict).toBe('warn');
    expect(r.lines.slice(0, 2).map((l) => l.says)).toEqual(['ct is heard nowhere; it was on l6 Input 1.', 'ep moved: no longer on l6 Input 2; now on l6 Input 3.']);
  });

  it('proposes an instrument into an interface where there is no mixer', () => {
    const t: ProbeTap[] = [{ id: 'card#Stereo', device: 'card', label: 'Stereo' }];
    const m = routingMapOf({
      taps: t,
      sources: [{ id: 'ct', label: 'Circuit Tracks' }],
      observations: [{ tag: 'input', source: 'ct', heard: [{ tap: 'card#Stereo', before: -90, peak: -18 }] }],
    });
    expect(inputSteps(undefined, [{ id: 'ct', label: 'ct' }])).toEqual([{ kind: 'play', source: 'ct', tag: 'input', says: 'ct played' }]);
    expect(proposedRoutes(m, { taps: t, has: [] })).toEqual([{ from: 'ct', to: 'card', signal: 'audio' }]);
  });
});

describe('the feedback guard', () => {
  it('trips on a tap that grows after the release, or holds there, and not on one that rings down', () => {
    const g = new FeedbackGuard();
    g.released(1000, { a: -20, b: -20, c: -70 });
    expect(g.feed(1100, { a: -25, b: -13, c: -50 })).toEqual(['b']);
    expect(g.feed(1500, { a: -30, b: -20 })).toEqual([]);
    expect(g.feed(1900, { a: -21, b: -40 })).toEqual(['a']);
  });
});
