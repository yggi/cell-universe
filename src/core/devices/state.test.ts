import { describe, expect, it } from 'vitest';
import { DRIVERS } from './index';
import { midiPartsOf } from './driver';
import { LIVETRAK_L6MAX_DRIVER } from './livetrak/driver';
import { L6MAX_MIX, UNHEARD } from './livetrak/mixer';
import { EP133_PARAMETERS } from './ep-133/parameters';
import {
  UNKNOWN_STATE,
  assign,
  assignmentPlan,
  diff,
  follow,
  knownModes,
  messagesFor,
  modeMismatches,
  strayParts,
  valueWords,
  type DeviceParameter,
  type ParameterState,
} from './state';

const AT = '2026-12-07T10:00:00.000Z';
const LATER = '2026-12-07T10:00:05.000Z';
const ch = { mixer: 1 };
const L6MAX_PARAMETERS = LIVETRAK_L6MAX_DRIVER.parameters!;
const byId = (id: string) => L6MAX_PARAMETERS.find((p) => p.id === id)!;

describe("every driver's parameters", () => {
  for (const d of DRIVERS.filter((x) => x.parameters?.length)) {
    it(`${d.id}: ids unique, each on a part it has, each mode selected one its jack has, each with a source`, () => {
      const ps = d.parameters!;
      expect(new Set(ps.map((p) => p.id)).size).toBe(ps.length);
      expect(strayParts(ps, midiPartsOf(d))).toEqual([]);
      for (const p of ps) {
        expect(p.seen).not.toBe('');
        for (const s of p.selects ?? []) {
          const jack = d.jacks?.find((j) => j.id === s.jack);
          expect(jack, `${p.id} → ${s.jack}`).toBeDefined();
          expect(jack!.modes.map((m) => m.id)).toContain(s.mode);
        }
      }
    });
  }

  it('the L6max declares its 94 controls, its scene and its menus; only the USB buttons and the menus that route are flow', () => {
    expect(L6MAX_PARAMETERS.filter((p) => p.address.kind === 'cc')).toHaveLength(94);
    expect(L6MAX_PARAMETERS.filter((p) => p.aspect === 'flow').map((p) => p.id)).toEqual([
      'usb-1-2',
      'usb-3-4',
      'midi-out-mode',
      'recorder-mode',
      ...[1, 2].flatMap((a) => [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `aux-${a}-point-${n}`)),
      'usb-audio-mode',
      'usb-mix-minus',
      'monitor-point',
      'sub-out-point',
      'pad-clock-source',
    ]);
    expect(L6MAX_PARAMETERS.filter((p) => p.aspect === 'reach').map((p) => p.id)).toEqual([
      'mixer-control-via-midi',
      'midi-channel',
      'battery-type',
      'auto-power-off',
      'pad-1-note',
      'pad-2-note',
      'pad-3-note',
      'pad-4-note',
    ]);
  });
});

describe("every driver's clock (decision 080)", () => {
  for (const d of DRIVERS.filter((x) => x.clock)) {
    it(`${d.id}: its jacks and switches are ones it declares, each with a source`, () => {
      const c = d.clock!;
      const jack = (id: string) => d.jacks?.find((j) => j.id === id);
      const param = (id: string) => d.parameters?.find((p) => p.id === id);
      for (const id of [...(c.takes?.jacks ?? []), ...(c.sends?.jacks ?? []), ...(c.pulses ?? []).map((p) => p.jack)]) expect(jack(id), id).toBeDefined();
      for (const sw of [c.takes?.when, c.sends?.when]) if (sw) expect(param(sw.parameter), sw.parameter).toBeDefined();
      for (const p of c.pulses ?? []) {
        expect(
          jack(p.jack)!.modes.some((m) => m.streams.some((s) => s.signal === 'clock')),
          p.jack,
        ).toBe(true);
        if ('parameter' in p.rate) expect(param(p.rate.parameter), p.rate.parameter).toBeDefined();
      }
      for (const seen of [c.takes?.seen, c.sends?.seen, ...(c.pulses ?? []).map((p) => p.seen)]) if (seen !== undefined) expect(seen).not.toBe('');
    });
  }
});

describe('a state followed', () => {
  it('agrees with the mixer followed (decision 055) control by control, and says how and when each was known', () => {
    const messages = [
      [0xb0, 81, 100],
      [0xb0, 93, 127],
      [0xb0, 117, 30],
      [0xb1, 82, 5], // another channel
      [0xb0, 90, 64], // no control of the map
    ];
    let mixer = UNHEARD;
    let state: ParameterState = UNKNOWN_STATE;
    for (const m of messages) {
      mixer = L6MAX_MIX.follow(mixer, m, 1);
      state = follow(state, L6MAX_PARAMETERS, m, ch, 'heard', AT);
    }
    expect(Object.fromEntries(Object.entries(state.values).map(([id, k]) => [id, k.value]))).toEqual({ ...mixer.values, 'mute-1': 127, 'efx-type': 21 });
    expect(state.values['level-1']).toEqual({ value: 100, how: 'heard', at: AT });
    expect(valueWords(byId('mute-1'), 127)).toBe('on');
    expect(valueWords(byId('efx-type'), 30)).toBe('Hall');
  });

  it('forgets what MIDI reaches when a scene is recalled, keeping what the person said of a menu but what the scene holds', () => {
    let state = assign(UNKNOWN_STATE, L6MAX_PARAMETERS, { 'usb-audio-mode': 1, 'hall-decay': 40, 'aux-1-point-2': 1 }, 'said', AT);
    state = follow(state, L6MAX_PARAMETERS, [0xb0, 81, 100], ch, 'heard', AT);
    state = follow(state, L6MAX_PARAMETERS, [0xc0, 1], ch, 'heard', LATER);
    expect(state.values).toEqual({ 'usb-audio-mode': { value: 1, how: 'said', at: AT }, scene: { value: 1, how: 'heard', at: LATER } });
  });

  it("knows the EP-133's knob X once heard, on its part's channel", () => {
    const state = follow(UNKNOWN_STATE, EP133_PARAMETERS, [0xb2, 12, 90], { ep133: 3 }, 'heard', AT);
    expect(state.values['fx-x']?.value).toBe(90);
    expect(follow(UNKNOWN_STATE, EP133_PARAMETERS, [0xb0, 12, 90], { ep133: 3 }, 'heard', AT).values).toEqual({});
  });
});

describe('an assignment applied as a diff', () => {
  const state = follow(follow(UNKNOWN_STATE, L6MAX_PARAMETERS, [0xb0, 81, 100], ch, 'heard', AT), L6MAX_PARAMETERS, [0xb0, 82, 40], ch, 'heard', AT);
  const preset = { 'level-1': 90, 'level-2': 40, 'pan-1': 64, 'usb-audio-mode': 1, nonsense: 3 };

  it("gives the way back of what was heard and the unheard, as the mixer's overwrites, leaving out what stays", () => {
    const d = diff(state, L6MAX_PARAMETERS, preset);
    const mixer = L6MAX_MIX.overwrites({ values: { 'level-1': 100, 'level-2': 40 } }, { 'level-1': 90, 'level-2': 40, 'pan-1': 64 });
    expect(d.back).toEqual({ 'level-1': 100 });
    expect(mixer.back).toEqual({ 'level-1': 100, 'level-2': 40 });
    expect(d.same).toEqual(['level-2']);
    expect(d.unknown).toEqual(['pan-1', 'usb-audio-mode']);
    expect(d.unsendable).toEqual(['usb-audio-mode']);
    expect(d.changes.map((c) => c.parameter.id)).toEqual(['pan-1', 'level-1', 'usb-audio-mode']); // in the map's order, as setMessages
  });

  it('sends what MIDI reaches as the mixer would, and nothing for a menu', () => {
    const d = diff(UNKNOWN_STATE, L6MAX_PARAMETERS, { 'level-1': 90, 'pan-1': 64, 'usb-audio-mode': 1 });
    expect(messagesFor(d.changes, { mixer: 4 })).toEqual(L6MAX_MIX.setMessages({ 'level-1': 90, 'pan-1': 64 }, 4));
    expect(messagesFor(diff(UNKNOWN_STATE, L6MAX_PARAMETERS, { scene: 2 }).changes, ch)).toEqual([[0xc0, 2]]);
  });
});

describe("a jack's mode as the state knows it", () => {
  const jacks = LIVETRAK_L6MAX_DRIVER.jacks!;

  it("USB 1/2 lit puts the computer in INPUT 7's place; a setup expecting the jack is told", () => {
    const state = follow(UNKNOWN_STATE, L6MAX_PARAMETERS, [0xb0, 113, 127], ch, 'heard', AT);
    expect(knownModes(state, L6MAX_PARAMETERS).map((k) => [k.jack, k.mode])).toEqual([['input-7', 'usb-1-2']]);
    const [m] = modeMismatches(state, L6MAX_PARAMETERS, jacks, {});
    expect(m).toMatchObject({ jack: 'input-7', expected: 'input', known: { mode: 'usb-1-2', known: { how: 'heard' } } });
    expect(modeMismatches(state, L6MAX_PARAMETERS, jacks, { 'input-7': 'usb-1-2' })).toEqual([]);
  });

  it('a menu the person said selects its mode; what nobody knows disagrees with nothing', () => {
    const state = assign(UNKNOWN_STATE, L6MAX_PARAMETERS, { 'usb-audio-mode': 1, 'midi-out-mode': 1 }, 'said', AT);
    expect(modeMismatches(state, L6MAX_PARAMETERS, jacks, { usb: 'stereo-mix' }).map((m) => [m.jack, m.expected, m.known.mode])).toEqual([['midi-out', 'out', 'thru']]);
    expect(modeMismatches(UNKNOWN_STATE, L6MAX_PARAMETERS, jacks, { usb: 'files' })).toEqual([]);
  });
});

describe('an NRPN, and a recall on one part of several', () => {
  const two: readonly import('./state').DeviceParameter[] = [
    { id: 'a.cutoff', name: 'Cutoff', aspect: 'sound', domain: { kind: 'range', lo: 0, hi: 127 }, address: { kind: 'cc', part: 'a', number: 74 }, seen: 'test' },
    { id: 'a.decay', name: 'Decay', aspect: 'sound', domain: { kind: 'range', lo: 0, hi: 127 }, address: { kind: 'nrpn', part: 'a', msb: 0, lsb: 4 }, seen: 'test' },
    { id: 'a.patch', name: 'Patch', aspect: 'sound', domain: { kind: 'range', lo: 0, hi: 63 }, address: { kind: 'program', part: 'a' }, recalls: true, seen: 'test' },
    { id: 'b.cutoff', name: 'Cutoff', aspect: 'sound', domain: { kind: 'range', lo: 0, hi: 127 }, address: { kind: 'cc', part: 'b', number: 74 }, seen: 'test' },
  ];
  const channels = { a: 1, b: 2 };
  const take = (s: ParameterState, ...ms: number[][]) => ms.reduce((x, m) => follow(x, two, m, channels, 'heard', AT), s);

  it('follows an NRPN by its selection on the channel, then Data Entry; sends it the same way', () => {
    const s = take(UNKNOWN_STATE, [0xb0, 99, 0], [0xb0, 98, 4], [0xb0, 6, 90]);
    expect(s.values['a.decay']?.value).toBe(90);
    // a Data Entry on the other channel, or with another NRPN selected, sets nothing
    expect(take(UNKNOWN_STATE, [0xb0, 99, 0], [0xb0, 98, 5], [0xb0, 6, 90]).values).toEqual({});
    expect(take(UNKNOWN_STATE, [0xb0, 99, 0], [0xb0, 98, 4], [0xb1, 6, 90]).values).toEqual({});
    expect(messagesFor(diff(UNKNOWN_STATE, two, { 'a.decay': 7 }).changes, channels)).toEqual([
      [0xb0, 99, 0],
      [0xb0, 98, 4],
      [0xb0, 6, 7],
    ]);
  });

  it('forgets on a recall only what its part reaches', () => {
    const s = take(UNKNOWN_STATE, [0xb0, 74, 10], [0xb1, 74, 20], [0xc0, 3]);
    expect(Object.keys(s.values).sort()).toEqual(['a.patch', 'b.cutoff']);
    expect(s.values['a.patch']?.value).toBe(3);
  });
});

describe('an assignment planned with its way back (decision 153)', () => {
  it('sends a recall first, and its way back holds what the recall resets', () => {
    const params: DeviceParameter[] = [
      { id: 'cut', name: 'Cutoff', aspect: 'sound', domain: { kind: 'range', lo: 0, hi: 127 }, address: { kind: 'cc', part: 'a', number: 74 }, seen: 't' },
      { id: 'prog', name: 'Program', aspect: 'sound', domain: { kind: 'range', lo: 0, hi: 127 }, address: { kind: 'program', part: 'a' }, recalls: true, seen: 't' },
      { id: 'clk', name: 'Clock', aspect: 'flow', domain: { kind: 'switch', on: 1 }, address: { kind: 'menu', where: 'menu' }, seen: 't' },
    ];
    const known = assign(UNKNOWN_STATE, params, { cut: 10, prog: 3 }, 'heard', 't');
    const plan = assignmentPlan(known, params, { cut: 20, prog: 5, clk: 127 }, { a: 2 });
    expect(plan.messages).toEqual([
      [0xc1, 5],
      [0xb1, 74, 20],
    ]);
    expect(plan.back).toEqual({ cut: 10, prog: 3 });
    expect(plan.unsendable).toEqual(['clk']);
  });
});
