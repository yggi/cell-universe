import { describe, expect, it } from 'vitest';
import { driverOf } from '../devices';
import { inp, outp } from '../devices/jacks';
import { writePage } from '../format/page';
import { readEntry, type DevicePage, type LibraryPage, type Route, type SetupPage } from '../format/library';
import { channelChoices, channelPlan, graphOf, listenPath, setupFrontmatter, signalPaths } from './index';

const page = (name: string, text: string) => (readEntry(name, text) as { page: LibraryPage }).page;
const device = (name: string, driver: string, extra = ''): DevicePage =>
  page(`devices/${name}`, `---\nkind: device\ntitle: ${name}\ndriver: ${driver}\n${extra}---\n`) as DevicePage;

const stereoOut = outp('audio', 2);
const monoOut = outp('audio', 1);
const stereoIn = inp('audio', 2);
const monoIn = inp('audio', 1);
const numbered = { ...inp('audio', 2), names: ['1', '2'] };

describe('a route’s channels (cell-universe#204)', () => {
  it('meets by the owner’s rules: each to its own, a stereo output into a mono input summed, a mono output into a stereo input doubled', () => {
    expect(channelPlan(stereoOut, stereoIn, undefined)).toEqual({ out: [1, 2], in: [1, 2], how: 'pairs', words: '' });
    expect(channelPlan(monoOut, monoIn, undefined)).toEqual({ out: [1], in: [1], how: 'pairs', words: '' });
    expect(channelPlan(stereoOut, monoIn, undefined)).toEqual({ out: [1, 2], in: [1], how: 'sum', words: 'L+R → 1' });
    expect(channelPlan(monoOut, stereoIn, undefined)).toEqual({ out: [1], in: [1, 2], how: 'double', words: '1 → L R' });
  });

  it('splits a stereo input into two mono inputs, and a stereo output into two mono outputs, a channel a route', () => {
    expect(channelPlan(monoOut, numbered, { in: [1] })).toMatchObject({ out: [1], in: [1], how: 'pairs', words: '1 → 1' });
    expect(channelPlan(stereoOut, numbered, { in: [2] })).toMatchObject({ how: 'sum', words: 'L+R → 2' });
    expect(channelPlan(stereoOut, monoIn, { out: [2] })).toMatchObject({ how: 'pairs', words: 'R → 1' });
    expect(channelPlan(stereoOut, stereoIn, { out: [1], in: [2] })).toMatchObject({ words: 'L → R' });
  });

  it('says what can’t be: a channel the jack hasn’t, or several into several of another count', () => {
    expect(channelPlan(monoOut, numbered, { in: [3] })?.problem).toBe('it takes channel in 3 of 2');
    expect(channelPlan(outp('audio', 3), stereoIn, undefined)?.problem).toBe('3 channels into 2: say which go where in two routes');
    expect(channelPlan(undefined, undefined, undefined)).toBeUndefined();
  });

  it('offers every way a route may take its ends, the default first', () => {
    expect(channelChoices(stereoOut, numbered).map((c) => c.words)).toEqual([
      'each to its own',
      'L+R → 1, summed',
      'L+R → 2, summed',
      'L → 1 2, the same on each',
      'L → 1',
      'L → 2',
      'R → 1 2, the same on each',
      'R → 1',
      'R → 2',
    ]);
    expect(channelChoices(monoOut, monoIn)).toEqual([{ channels: undefined, words: 'each to its own' }]);
  });

  it('is kept on a route as `out` and `in`, one channel or a list, one that can’t be read passed by', () => {
    const routes: Route[] = [
      { from: 'devices/l6max', to: 'devices/tracks', signal: 'audio', out: 'aux-1', in: 'inputs', channels: { in: [1] } },
      { from: 'devices/tracks', to: 'devices/l6max', signal: 'audio', channels: { out: [1, 2], in: [1] } },
    ];
    const text = writePage({ frontmatter: setupFrontmatter('Studio', '2026-12-09T12:00:00Z', { devices: [], routes }), body: '' });
    expect(text).toContain('channels:');
    expect((page('setups/studio', text) as SetupPage).routes).toEqual(routes);
    const odd = page(
      'setups/odd',
      '---\nkind: setup\nroutes:\n  - from: "[[devices/a]]"\n    to: "[[devices/b]]"\n    signal: audio\n    channels:\n      in: 2\n  - from: "[[devices/a]]"\n    to: "[[devices/b]]"\n    signal: audio\n    channels:\n      in: left\n---\n',
    ) as SetupPage;
    expect(odd.routes.map((r) => r.channels)).toEqual([{ in: [2] }, undefined]);
  });
});

describe('the owner’s studio, 2026-12-09', () => {
  const pages = new Map(
    [
      device('tracks', 'circuit-tracks', 'port: Circuit Tracks\n'),
      device('ep133', 'ep-133', 'port: EP-133 KO II\n'),
      device('l6max', 'zoom-livetrak-l6max', 'port: L6max Mixer Control Port\naudio: ZOOM L6max\n'),
      device('ms70', 'zoom-ms-70cdr'),
    ].map((d) => [d.name, d]),
  );
  const r = (from: string, out: string, to: string, into: string, channels?: Route['channels']): Route => ({
    from: `devices/${from}`,
    to: `devices/${to}`,
    signal: 'audio',
    out,
    in: into,
    ...(channels ? { channels } : {}),
  });
  // the NTS-1's route waits for the owner's word on where it is patched; the MS-70CDR's jacks are declared (cell-universe#207)
  const studio = {
    devices: [...pages.keys()],
    routes: [
      r('tracks', 'Outputs L/Mono and R', 'l6max', 'INPUT 5 (L/R)'),
      r('ep133', 'Output', 'l6max', 'INPUT 6 (L/R)'),
      r('l6max', 'AUX SEND 1', 'tracks', 'Inputs 1 and 2', { in: [1] }),
      r('l6max', 'AUX SEND 2', 'ep133', 'Input'),
      r('l6max', 'SUB OUT', 'ms70', 'INPUT (L/MONO, R)'),
      r('ms70', 'OUTPUT (L/MONO, R)', 'l6max', 'INPUT 8 (L/R)'),
    ],
  };
  const graph = graphOf(studio, (n) => pages.get(n), driverOf);
  const cables = graph.wires.filter((w) => w.via === 'cable');

  it('anchors each route at its jack and says how its channels meet', () => {
    expect(cables.map((w) => [w.out, w.in, w.channels?.how, w.channels?.words])).toEqual([
      ['outputs.audio.out', 'input-5.audio.in', 'pairs', ''],
      ['output.audio.out', 'input-6.audio.in', 'pairs', ''],
      ['aux-1.audio.out', 'inputs.audio.in', 'pairs', '1 → 1'],
      ['aux-2.audio.out', 'input.audio.in', 'double', '1 → L R'],
      ['sub-out.audio.out', 'inputs.audio.in', 'pairs', ''],
      ['outputs.audio.out', 'input-8.audio.in', 'pairs', ''],
    ]);
    expect(cables.every((w) => !w.channels?.problem)).toBe(true);
  });

  it('hears the MS-70CDR through SUB OUT and back on INPUT 8, as far as the computer (cell-universe#207)', () => {
    const sub = cables.find((w) => w.out === 'sub-out.audio.out')!;
    expect(listenPath(graph.wires, sub, graph.nodes)?.map((w) => w.to)).toEqual(['devices/ms70', 'devices/l6max', 'computer']);
  });

  it('still offers the Circuit Tracks’ Input 2 while AUX SEND 1 takes its Input 1', () => {
    const g = graphOf({ devices: studio.devices, routes: [studio.routes[2]!] }, (n) => pages.get(n), driverOf);
    const paths = signalPaths(g, () => 'unverified', { from: 'devices/ep133', to: 'devices/tracks', signal: 'audio' });
    const into2 = paths.proposals.flatMap((p) => p.steps).find((s) => s.add && s.in === 'inputs.audio.in');
    expect(into2?.channels).toEqual({ in: [2] });
    expect(into2?.says).toContain('tracks Inputs 1 and 2 2 (');
  });

  it('tells two cables into one stereo input apart by the channel each takes', () => {
    const g = graphOf(
      {
        devices: studio.devices,
        routes: [r('l6max', 'AUX SEND 1', 'tracks', 'Inputs 1 and 2', { in: [1] }), r('l6max', 'AUX SEND 1', 'tracks', 'Inputs 1 and 2', { in: [2] })],
      },
      (n) => pages.get(n),
      driverOf,
    );
    expect(g.wires.filter((w) => w.via === 'cable').map((w) => w.channels?.words)).toEqual(['1 → 1', '1 → 2']);
  });
});
