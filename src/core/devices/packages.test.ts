import { describe, expect, it } from 'vitest';
import { DRIVER_PACKAGES, DRIVERS } from './packages';
import { flowControls, RECORDS_INTO_LIBRARY } from './flows';
import { streamKey } from './jacks';
import { deviceGraphProblems } from './graph';
import { modelOf } from './model';
import type { Driver } from './driver';
import { faceProblems } from './device-face';
import { isLive } from './remote-control';
import { PanelRuntime } from '@yggi/webmidi/panels';
import { REMOTE_TOOL, toolProblems, toolsOf } from './tools';

/**
 * What every driver of a package holds to (decision 144), so a new one is checked by being listed: its facts each name
 * where they were seen, its jacks, passages and flows name streams it has, its controls are its own, its firmware is
 * folded, and its model, where it brings one, is made and answers on ports of its own.
 */
const drivers = DRIVER_PACKAGES.flatMap((p) => p.drivers.map((d) => [`${p.id}: ${d.id}`, d] as const));

/** Every stream key a driver's jacks have, in any of their modes. */
const keysOf = (d: Driver) => new Set((d.jacks ?? []).flatMap((j) => j.modes.flatMap((m) => m.streams.map((s) => streamKey(j.id, s)))));

describe('every driver of a package (decision 144)', () => {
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
    expect(d.ports.length || d.identity || d.audio?.length || d.host, 'found by a port, an identity or its audio, or the computer itself').toBeTruthy();
  });

  it.each(drivers.filter(([, d]) => !d.host))('%s is folded from a firmware line on MIDI 1.0', (_, d) => {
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
    // a recorder onto one of its jacks' media, or into the library (decision 167)
    if (d.recorder && d.recorder.onto !== RECORDS_INTO_LIBRARY) expect(d.jacks?.some((j) => j.id === d.recorder!.onto)).toBe(true);
  });

  it.each(drivers)('%s, where it declares its inside, a graph that stands, of its own jacks, parts and parameters (decision 207)', (_, d) => {
    expect(deviceGraphProblems(d)).toEqual([]);
    if (d.graph && d.graph !== 'setup') expect(d.graph.seen).toBeTruthy();
    for (const id of d.transport ? [d.transport.play, d.transport.silence, d.transport.source, ...d.transport.controls.map((c) => c.parameter)] : [])
      expect(id === undefined || d.parameters?.some((p) => p.id === id), id).toBe(true);
  });

  it.each(drivers)('%s brings a model that is made, on ports of its own, or none', (_, d) => {
    const model = modelOf(d);
    if (!d.model) return expect(model).toBeUndefined();
    expect(model?.driver).toBe(d.id);
    expect(model!.ports.length + model!.audio.length).toBeGreaterThan(0);
  });

  it.each(drivers)('%s, where it has a remote control, has a face that stands and sends only live messages (decisions 020, 047)', (_, d) => {
    const control = d.remoteControl;
    if (!control) return;
    const face = control.face?.({});
    expect(face, 'a face as the device stands').toBeTruthy();
    expect(faceProblems(face!)).toEqual([]);
    for (const panel of [control.panel({}), ...Object.values(face!.parts), ...(control.more?.({}) ?? []).map((m) => m.panel)]) {
      const r = new PanelRuntime(panel);
      expect(r.panel.errors).toEqual([]);
      const sent = r.panel.controls.flatMap((c) => [
        ...r.move(c.key, { x: 1 }),
        ...r.move(c.key, { x: 0 }),
        ...c.notes.flatMap((n) => [...r.strike(c.key, n), ...r.unstrike(c.key, n)]),
      ]);
      expect(sent.filter((m) => !isLive(m))).toEqual([]);
    }
  });

  it.each(drivers)('%s has a look of its own, its tools each declared once, its parts opening only those (decision 146)', (_, d) => {
    expect(d.look, 'a look of its own').toBeTruthy();
    expect(toolProblems(d)).toEqual([]);
  });

  it.each(DRIVER_PACKAGES.map((p) => [p.id, p] as const))('%s: its models are of one hardware family, or each a family of one', (_, p) => {
    expect(new Set(p.drivers.map((d) => d.family)).size).toBe(1);
  });
});

describe('a driver’s tools (decision 146)', () => {
  it('are gathered from every layer, the remote control first where it has one', () => {
    const ct = DRIVERS.find((d) => d.id === 'circuit-tracks')!;
    expect(toolsOf(ct).map((t) => t.id)).toEqual([REMOTE_TOOL.id, 'patches', 'patch-editor']);
    const l6max = DRIVERS.find((d) => d.id === 'zoom-livetrak-l6max')!;
    expect(toolsOf(l6max).map((t) => t.id)).toEqual(['mixer']);
  });

  it('are refused where declared twice, and a part may open only one declared', () => {
    const look = { aspect: 1, body: '#000', ink: '#fff', seen: 'a test', parts: [{ kind: 'screen' as const, x: 0, y: 0, w: 1, h: 1, tool: 'nothing' }] };
    const tool = { id: 'x', label: 'X', group: 'edit' as const, roles: [] };
    expect(toolProblems({ id: 't', tools: [tool, tool], look })).toEqual(['t: its tool x is declared twice', "t: its look's part 1 opens nothing, a tool it doesn't declare"]);
  });
});
