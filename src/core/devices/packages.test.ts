import { describe, expect, it } from 'vitest';
import { DRIVER_PACKAGES, DRIVERS } from './packages';
import { flowControls } from './flows';
import { streamKey } from './jacks';
import { modelOf } from './model';
import type { Driver } from './driver';

/**
 * What every driver of a package holds to (decision 143), so a new one is checked by being listed: its facts each name
 * where they were seen, its jacks, passages and flows name streams it has, its controls are its own, its firmware is
 * folded, and its model, where it brings one, is made and answers on ports of its own.
 */
const drivers = DRIVER_PACKAGES.flatMap((p) => p.drivers.map((d) => [`${p.id}: ${d.id}`, d] as const));

/** Every stream key a driver's jacks have, in any of their modes. */
const keysOf = (d: Driver) => new Set((d.jacks ?? []).flatMap((j) => j.modes.flatMap((m) => m.streams.map((s) => streamKey(j.id, s)))));

describe('every driver of a package (decision 143)', () => {
  it('has an id of its own among all drivers', () => {
    const ids = DRIVERS.map((d) => d.id);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  });

  it.each(drivers)('%s names its maker, its recovery and where each fact was seen', (_, d) => {
    expect(d.maker && d.name && d.recovery).toBeTruthy();
    for (const p of [...d.ports, ...(d.audio ?? []), ...(d.siblings ?? []).flatMap((s) => s.ports)]) expect(p.seen, String(p.pattern)).toBeTruthy();
    for (const j of d.jacks ?? []) expect(j.seen, j.id).toBeTruthy();
    for (const c of d.capabilities) expect(c.via, c.what).toBeTruthy();
    if (d.identity) expect(d.identity.seen).toBeTruthy();
    if (d.trigger) expect(d.trigger.seen).toBeTruthy();
    expect(d.ports.length || d.identity || d.audio?.length, 'found by a port, an identity or its audio').toBeTruthy();
  });

  it.each(drivers)('%s is folded from a firmware line on MIDI 1.0', (_, d) => {
    expect(d.firmware?.chain[0], 'its chain starts at the root').toBe('midi@1.0');
  });

  it.each(drivers)('%s passes and flows only between streams of its jacks', (_, d) => {
    const keys = keysOf(d);
    const named = [
      ...(d.through ?? []).flatMap((t) => [t.from, t.to]),
      ...(d.jacks ?? []).flatMap((j) => j.modes.flatMap((m) => (m.through ?? []).flatMap((t) => [t.from, t.to]))),
      ...(d.mix ? [...d.mix.to, ...d.mix.tracks.flatMap((t) => (t.stream ? [t.stream] : []))] : []),
      ...(d.effects ?? []).flatMap((e) => [...e.from, ...e.to]),
    ];
    expect(named.filter((k) => !keys.has(k))).toEqual([]);
    expect(flowControls(d).filter((c) => !c.named)).toEqual([]);
    if (d.recorder) expect(d.jacks?.some((j) => j.id === d.recorder!.onto)).toBe(true);
  });

  it.each(drivers)('%s brings a model that is made, on ports of its own, or none', (_, d) => {
    const model = modelOf(d);
    if (!d.model) return expect(model).toBeUndefined();
    expect(model?.driver).toBe(d.id);
    expect(model!.ports.length + model!.audio.length).toBeGreaterThan(0);
  });

  it.each(DRIVER_PACKAGES.map((p) => [p.id, p] as const))('%s: its models are of one hardware family, or each a family of one', (_, p) => {
    expect(new Set(p.drivers.map((d) => d.family)).size).toBe(1);
  });
});
