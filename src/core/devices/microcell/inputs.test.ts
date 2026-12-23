import { describe, expect, it } from 'vitest';
import { modelLink } from '../model';
import {
  BY_CC,
  CHIPCELL_DRIVER,
  chipcellModel,
  inputsNow,
  knobRoute,
  learnEvery,
  piecePlaying,
  pinsOf,
  pressureTo,
  programControlsOf,
  PROTOCELL_DRIVER,
  PROTOCELL_MANIFEST,
  protocellModel,
  readInputs,
  readRoutes,
  setRoute,
  SOUNDPAL_MANIFEST,
  toWire,
} from './index';

const m = PROTOCELL_MANIFEST;
const pins = pinsOf(m);
const unit = (options = {}) => modelLink(protocellModel(PROTOCELL_DRIVER, options));
type Unit = ReturnType<typeof unit>;
const set = (link: Unit, id: string, v: number) => {
  const c = m.controls.find((x) => x.id === id)!;
  const w = toWire(c, v);
  for (const b of [
    [0xb0, 99, c.nrpn! >> 7],
    [0xb0, 98, c.nrpn! & 0x7f],
    [0xb0, 6, w >> 7],
    [0xb0, 38, w & 0x7f],
  ])
    link.send(Uint8Array.from(b));
};

describe('a microcell device’s bare pins (decision 195)', () => {
  it('are its inputs with the controls that set them; SoundPal’s pads are none', () => {
    expect(pins.map((p) => [p.input, p.source, p.way.id])).toEqual([7, 8, 9, 10, 11, 12, 13].map((n, i) => [i, `pin.${n}`, `pin${n}.way`]));
    expect(pinsOf(SOUNDPAL_MANIFEST)).toEqual([]);
    expect([...programControlsOf(m).keys()].sort((a, b) => a - b)).toEqual(Array.from({ length: 16 }, (_, i) => i + 1));
  });

  it('reads the answer microcell’s own test writes (test/test_controls, test_inputs_as_they_stand)', () => {
    const body = [2, 0, 0, 0x7f, 0, 0, 64, 3, 2, 2, 2, 1, 2, 0, 40];
    expect(readInputs([0xf0, 0x7d, 0x6d, 0x63, 0x37, ...body, 0xf7])).toEqual({
      inputs: [
        { value: 0, held: false, known: false, falls: false, range: 0 },
        { value: 64 / 127, held: true, known: true, falls: false, way: 2, range: 258 },
      ],
      learning: { input: 1, every: false, phase: 'touch', result: 'none', clear: 40 / 127 },
    });
    expect(readInputs([0xf0, 0x7d, 0x6d, 0x63, 0x37, ...body.slice(0, 12), 0xf7])).toBeNull();
    expect(readInputs([0xf0, 0x7d, 0x6d, 0x63, 0x7e, 0x36, 13, 0xf7])).toBeNull();
  });

  it('stand as they are pressed; a device without them doesn’t say', async () => {
    const now = await inputsNow(unit({ pressed: { 2: 0.6 } }));
    expect(now!.inputs).toHaveLength(7);
    expect(now!.inputs[2]).toMatchObject({ held: true, known: true, range: 258 });
    expect(now!.inputs[0]).toMatchObject({ held: false, known: false, value: 0 });
    expect(now!.learning).toMatchObject({ input: null, result: 'none' });
    expect(await inputsNow(modelLink(chipcellModel(CHIPCELL_DRIVER)))).toBeNull();
  });

  it('are learned: hands off, a touch, found; or stopped', async () => {
    const link = unit();
    set(link, 'pins.learn', 3);
    const seen: string[] = [];
    for (let i = 0; i < 7; i++) {
      const { learning } = (await inputsNow(link))!;
      seen.push(`${learning.input} ${learning.phase} ${learning.result}`);
    }
    expect([...new Set(seen)]).toEqual(['2 hands-off none', '2 touch none', 'null none found']);
    expect((await inputsNow(link))!.inputs[2]!.known).toBe(true);
    set(link, 'pins.learn', 1);
    await inputsNow(link);
    set(link, 'pins.learn', 0);
    expect((await inputsNow(link))!.learning).toMatchObject({ input: null, result: 'stopped' });
  });

  it('are learned all at once, untouched; not where one is held, nor by a firmware that can’t', async () => {
    expect(learnEvery(m)).toBe(8);
    expect(learnEvery({ ...m, controls: m.controls.map((c) => (c.id === 'pins.learn' ? { ...c, hi: 7 } : c)) })).toBeNull();
    for (const [options, result] of [
      [{ near: { 1: 0.4 } }, 'found'],
      [{ pressed: { 2: 0.6 } }, 'disturbed'],
    ] as const) {
      const link = unit(options);
      set(link, 'pins.learn', learnEvery(m)!);
      expect((await inputsNow(link))!.learning).toMatchObject({ input: null, every: true, phase: 'hands-off', result: 'none' });
      for (let i = 0; i < 6; i++) await inputsNow(link);
      expect((await inputsNow(link))!.learning).toMatchObject({ input: null, every: false, result });
    }
    expect((await inputsNow(unit({ near: { 1: 0.4 } })))!.inputs[1]).toMatchObject({ held: false, value: 51 / 127 });
  });

  it('have their pressure routed to a knob, and taken off it', async () => {
    const link = unit();
    expect(await readRoutes(link, m)).toEqual([]);
    expect(await setRoute(link, m, 0, pressureTo(pins[2]!, 3, 1, 0.25))).toBeNull();
    expect(await setRoute(link, m, 1, pressureTo(pins[0]!, 1, 0, 0.9))).toBeNull();
    let routes = (await readRoutes(link, m))!;
    expect(routes).toHaveLength(2);
    expect(knobRoute(routes, pins[2]!)).toMatchObject({ index: 0, knob: 1, route: { channel: 3, number: 71, hi: 1 } });
    expect(knobRoute(routes, pins[2]!)!.route.lo).toBeCloseTo(0.25, 3);
    expect(knobRoute(routes, pins[0]!)!.route.hi).toBe(0); // (a knob near its top is turned down)
    expect(knobRoute(routes, pins[1]!)).toBeNull();
    expect(await setRoute(link, m, 0, null)).toBeNull();
    routes = (await readRoutes(link, m))!;
    expect(routes.map((r) => r!.source)).toEqual(['pin.7']);
    expect(await setRoute(link, m, 9, pressureTo(pins[1]!, 1, 0, 0))).toBe('it did not take the route');
  });

  it('play the instrument of their channel, whose knobs and drums it names', async () => {
    const link = unit();
    expect(await piecePlaying(link, 1000, 10)).toMatchObject({ kit: true, name: 'ensemble_kit', drums: [36, 38, 42] });
    expect(await piecePlaying(link, 1000, 3)).toMatchObject({ name: 'ensemble_keys', knobs: [{ nrpn: 0x110 }] }); // (channel 1's)
    set(link, 'ch3.program', 2);
    expect(await piecePlaying(link, 1000, 3)).toMatchObject({ name: 'synthlead', kit: false, knobs: [{ nrpn: BY_CC }] });
  });
});
