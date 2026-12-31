import { describe, expect, it } from 'vitest';
import { driverFor } from '../devices';
import { writePage } from '../format/page';
import { COMPUTER, readEntry, readLibrary, FORMAT, slotOfControl, slotTarget, type DevicePage, type LibraryPage, type SetupPage } from '../format/library';
import { currentSetup, graphOf, heard, listenPath, narrow, peakDb, routeEnd, setupFrontmatter, stateOf, type Plugged } from './index';

const page = (name: string, text: string) => (readEntry(name, text) as { page: LibraryPage }).page;
const device = (name: string, driver: string, extra = ''): DevicePage =>
  page(`devices/${name}`, `---\nkind: device\ntitle: ${name}\ndriver: ${driver}\n${extra}---\n`) as DevicePage;

const ct = device('ct', 'circuit-tracks', 'port: Circuit Tracks\n');
const ep = device('ep', 'ep-133', 'port: EP-133 KO II\n');
const card = device('card', 'soundcard', 'audio: Scarlett 2i2 USB\n');
const mixer = device('l6max', 'zoom-livetrak-l6max', 'port: L6max Mixer Control Port\naudio: ZOOM L6max\n');
const nts = device('nts', 'nts-1-mk2', 'port: NTS-1 digital kit mkII\n');
const pages = new Map([ct, ep, card, mixer, nts].map((d) => [d.name, d]));
const graph = (s: Pick<SetupPage, 'devices' | 'routes' | 'modes'>) => graphOf(s, (n) => pages.get(n), driverFor);
const title = (n: string) => (n === COMPUTER ? 'the computer' : (pages.get(n)?.title ?? n));

const EPCT = 'audio:cable:devices/ep>devices/ct:output.audio.out>inputs.audio.in';
// the Scarlett is one of the computer's own interfaces (cell-universe#80): a cable into it ends at the computer, at its port
const CTCARD = 'audio:cable:devices/ct>computer:outputs.audio.out>devices/card#inputs.audio.in';

const studio = {
  devices: ['devices/ct', 'devices/ep', 'devices/card'],
  routes: [
    { from: 'devices/ep', to: 'devices/ct', signal: 'audio' as const, out: 'main' },
    { from: 'devices/ct', to: 'devices/card', signal: 'audio' as const, in: 'inputs 1/2' },
  ],
};

describe('a setup (decision 048)', () => {
  it('is a page of version 4: its devices and its routes, a route from a device or the computer', () => {
    const text = writePage({ frontmatter: setupFrontmatter('Studio', '2026-12-06T12:00:00Z', studio), body: '' });
    expect(text).toContain('kind: setup');
    expect(text).toContain('from: "[[devices/ep#main]]"');
    const read = page('setups/studio', text) as SetupPage;
    expect(read.devices).toEqual(studio.devices);
    expect(read.routes).toEqual(studio.routes);
    const lib = readLibrary({ 'universe.md': `---\nformat: ${FORMAT}\n---\n`, 'setups/studio.md': text, 'devices/ct.md': '---\nkind: device\ndriver: circuit-tracks\n---\n' });
    expect(lib.problems.map((p) => p.message)).toEqual([expect.stringContaining('devices/ep'), expect.stringContaining('devices/card')]);
  });

  it('keeps a control learned to a slot of the front panel as `slot: n` (decision 190 step 6, format 11)', () => {
    const controls = [{ from: 'devices/launchkey', channel: 1, cc: 21, ...slotTarget(3) }];
    const text = writePage({ frontmatter: setupFrontmatter('Studio', '2026-12-09T12:00:00Z', { ...studio, controls }), body: '' });
    expect(text).toContain('slot: 3');
    expect(text).not.toContain('knob: slot3');
    const read = (page('setups/studio', text) as SetupPage).controls!;
    expect(read).toEqual(controls);
    expect(slotOfControl(read[0]!)).toBe(3);
  });
  it('keeps a controller’s controls bound to instruments’ knobs, passing by one it can’t read or that binds twice (decision 129)', () => {
    const controls = [
      { from: 'devices/launchkey', channel: 1, cc: 42, to: 'instruments/seed/saw-bass', knob: 'cutoff' },
      { from: 'devices/launchkey', channel: 1, cc: 43, to: 'devices/ct', voice: 'synth2', knob: 'synth2_cutoff' },
    ];
    const text = writePage({ frontmatter: setupFrontmatter('Studio', '2026-12-09T12:00:00Z', { ...studio, controls }), body: '' });
    expect(text).toContain('to: "[[instruments/seed/saw-bass]]"');
    expect((page('setups/studio', text) as SetupPage).controls).toEqual(controls);
    const odd = page(
      'setups/odd',
      [
        '---',
        'kind: setup',
        'controls:',
        '  - from: "[[devices/k]]"', // no knob
        '    channel: 1',
        '    cc: 1',
        '    to: "[[instruments/a]]"',
        '  - from: "[[devices/k]]"', // a channel mode message, not a control
        '    channel: 1',
        '    cc: 123',
        '    to: "[[instruments/a]]"',
        '    knob: cutoff',
        '  - from: "[[devices/k]]"',
        '    channel: 2',
        '    cc: 7',
        '    to: "[[instruments/a]]"',
        '    knob: cutoff',
        '  - from: "[[devices/k]]"', // the same knob again
        '    channel: 3',
        '    cc: 8',
        '    to: "[[instruments/a]]"',
        '    knob: cutoff',
        '  - from: "[[devices/k]]"', // the same control again
        '    channel: 2',
        '    cc: 7',
        '    to: "[[instruments/b]]"',
        '    knob: res',
        '---',
        '',
      ].join('\n'),
    ) as SetupPage;
    expect(odd.controls).toEqual([{ from: 'devices/k', channel: 2, cc: 7, to: 'instruments/a', knob: 'cutoff' }]);
  });

  it('keeps where its graph’s nodes stand, passing by a place it can’t read (decision 053)', () => {
    const places = [
      { node: COMPUTER, x: 720, y: -46 },
      { node: 'devices/ct', x: 0.4, y: 120 },
    ];
    const text = writePage({ frontmatter: setupFrontmatter('Studio', '2026-12-06T12:00:00Z', { ...studio, places }), body: '' });
    expect(text).toContain('node: computer');
    expect((page('setups/studio', text) as SetupPage).places).toEqual([places[0], { node: 'devices/ct', x: 0, y: 120 }]);
    const odd = page('setups/odd', '---\nkind: setup\nplaces:\n  - node: "[[devices/ct]]"\n    x: 1\n  - nowhere\n  - node: computer\n    x: 1\n    y: 2\n---\n') as SetupPage;
    expect(odd.places).toEqual([{ node: COMPUTER, x: 1, y: 2 }]);
  });

  it('uses a jack in the mode the setup names, its first where none, passing by a mode it can’t read (decision 055)', () => {
    const modes = [
      { device: 'devices/l6max', jack: 'usb', mode: 'stereo-mix' },
      { device: 'devices/l6max', jack: 'midi-out', mode: 'thru' },
    ];
    const text = writePage({ frontmatter: setupFrontmatter('Mix', '2026-12-06T12:00:00Z', { devices: ['devices/l6max'], routes: [], modes }), body: '' });
    const read = page('setups/mix', text) as SetupPage;
    expect(read.modes).toEqual(modes);
    const odd = page(
      'setups/odd',
      '---\nkind: setup\nmodes:\n  - device: "[[devices/l6max]]"\n    jack: usb\n  - nothing\n  - device: "[[devices/l6max]]"\n    jack: usb\n    mode: files\n---\n',
    ) as SetupPage;
    expect(odd.modes).toEqual([{ device: 'devices/l6max', jack: 'usb', mode: 'files' }]);

    const usbOut = (g: ReturnType<typeof graph>) => g.nodes.find((n) => n.id === 'devices/l6max')!.anchors.find((a) => a.key === 'usb.audio.out')?.stream.channels;
    expect(usbOut(graph({ devices: ['devices/l6max'], routes: [] }))).toBe(14);
    expect(usbOut(graph({ devices: ['devices/l6max'], routes: [], modes }))).toBe(2);
    // a mode its jack doesn't have is passed by
    expect(usbOut(graph({ devices: ['devices/l6max'], routes: [], modes: [{ device: 'devices/l6max', jack: 'usb', mode: 'loud' }] }))).toBe(14);
    // in file transfer, its USB cable carries no audio or MIDI to the computer
    const files = graph({ devices: ['devices/l6max'], routes: [], modes: [{ device: 'devices/l6max', jack: 'usb', mode: 'files' }] });
    expect(files.wires.filter((w) => w.via === 'usb')).toEqual([]);
  });

  it('names what is wrong with a route, passes by a signal it doesn’t know, and is refused in a library of version 3', () => {
    const bad = readEntry('setups/x', '---\nkind: setup\nroutes:\n  - from: "[[devices/a]]"\n    to: devices/b\n    signal: light\n---\n');
    expect('problems' in bad && bad.problems.map((p) => p.message)).toEqual([expect.stringContaining('`to`')]);
    // a signal this reader doesn't know is passed by, so the setup still reads; a clock's is known
    const later = page(
      'setups/later',
      '---\nkind: setup\nroutes:\n  - from: "[[devices/a]]"\n    to: "[[devices/b]]"\n    signal: dmx\n  - from: "[[devices/a]]"\n    to: "[[devices/b]]"\n    signal: clock\n---\n',
    ) as SetupPage;
    expect(later.routes).toEqual([{ from: 'devices/a', to: 'devices/b', signal: 'clock' }]);
    const old = readEntry('setups/x', '---\nkind: setup\n---\n', 'cell-universe/3');
    expect('problems' in old && old.problems[0]!.message).toContain('upgrade');
    expect('page' in readEntry('repositories/r', '---\nkind: repository\nadapter: folder\n---\n', 'cell-universe/3')).toBe(true);
  });

  it('derives each device’s USB wires from its page and driver, and adds the routes as cables', () => {
    const { nodes, wires } = graph(studio);
    expect(nodes.map((n) => n.id)).toEqual([COMPUTER, 'devices/ct', 'devices/ep']);
    expect(wires.map((w) => w.key)).toEqual([
      'midi:usb:computer>devices/ct',
      'midi:usb:devices/ct>computer',
      'midi:usb:computer>devices/ep',
      'midi:usb:devices/ep>computer',
      'audio:usb:computer>devices/ep',
      'audio:usb:devices/ep>computer',
      EPCT,
      CTCARD,
    ]);
    expect(currentSetup([ct, card])).toEqual({ devices: ['devices/ct', 'devices/card'], routes: [] });
  });

  it('gives a cable one wire each way a signal goes, however many ports carry it', () => {
    const keys = graph({ devices: ['devices/l6max'], routes: [] }).wires.map((w) => w.key);
    expect(keys).toEqual([...new Set(keys)]);
    expect(keys.filter((k) => k.startsWith('midi:'))).toEqual(['midi:usb:computer>devices/l6max', 'midi:usb:devices/l6max>computer']);
  });

  it('draws the computer once, its own audio interfaces its ports: no node and no USB wires of their own (cell-universe#80)', () => {
    const { nodes, wires } = graph(studio);
    const computer = nodes.find((n) => n.id === COMPUTER)!;
    expect(computer.driver?.id).toBe('local');
    expect(computer.anchors.map((a) => a.label)).toEqual(['USB · MIDI', 'USB · audio', 'USB · MIDI', 'USB · audio', 'card inputs', 'card outputs']);
    expect(computer.ports).toEqual({
      'devices/card#inputs': { device: 'devices/card', title: 'card', jack: 'inputs', label: 'Inputs' },
      'devices/card#outputs': { device: 'devices/card', title: 'card', jack: 'outputs', label: 'Outputs' },
    });
    expect(wires.find((w) => w.key === CTCARD)?.port).toBe('devices/card');
    // where it is known which sides an interface has, only those: a tablet's speaker has no input
    const speaker = graphOf(
      studio,
      (n) => pages.get(n),
      driverFor,
      (d) => (d === 'devices/card' ? { input: false, output: true } : undefined),
    );
    expect(speaker.nodes[0]!.anchors.filter((a) => !a.jack.usb).map((a) => a.label)).toEqual(['card outputs']);
    // a route drawn to the computer's port is written to the interface's page, in its own words
    const into = computer.anchors.find((a) => a.key === 'devices/card#inputs.audio.in')!;
    expect(routeEnd(computer, into)).toEqual({ node: 'devices/card', words: 'Inputs' });
    const usb = computer.anchors.find((a) => a.jack.usb)!;
    expect(routeEnd(computer, usb)).toEqual({ node: COMPUTER, words: 'USB' });
    // a route naming the computer itself still ends at its USB, as before
    const played = graph({ devices: ['devices/ep'], routes: [{ from: COMPUTER, to: 'devices/ep', signal: 'audio' }] });
    expect(played.wires.find((w) => w.via === 'cable')?.out).toBe('usb.audio.out');
  });

  it("anchors the NTS-1 mkII's audio at its audio out, and hears it through the Circuit Tracks", () => {
    const g = graph({
      devices: ['devices/ct', 'devices/nts', 'devices/card'],
      routes: [
        { from: 'devices/nts', to: 'devices/ct', signal: 'audio' as const, in: 'inputs 1/2' },
        { from: 'devices/ct', to: 'devices/card', signal: 'audio' as const, in: 'inputs 1/2' },
      ],
    });
    const wire = g.wires.find((w) => w.from === 'devices/nts' && w.via === 'cable')!;
    expect(wire.out).toBe('audio-out.audio.out');
    expect(listenPath(g.wires, wire, g.nodes)!.map((w) => w.to)).toEqual(['devices/ct', COMPUTER]);
  });

  it('states each wire as plugged and checked', () => {
    const { wires } = graph(studio);
    const plugged: Plugged = { midi: (d) => d === 'devices/ct', audioIn: (d) => d === 'devices/card', audioOut: () => false };
    const of = (key: string) => wires.find((w) => w.key === key)!;
    expect(stateOf(of('midi:usb:computer>devices/ct'), plugged, undefined)).toBe('unverified');
    expect(stateOf(of('midi:usb:computer>devices/ep'), plugged, undefined)).toBe('absent');
    expect(stateOf(of(CTCARD), plugged, { ok: false, how: 'signal', at: 't', detail: '' })).toBe('failed');
    expect(stateOf(of(EPCT), plugged, undefined)).toBe('absent');
    // the computer's port unplugged: its interface's input gone
    expect(stateOf(of(CTCARD), { ...plugged, audioIn: () => false }, undefined)).toBe('absent');
  });

  it('finds the way a sound is heard: on through the routes to where it enters the computer', () => {
    const { wires, nodes } = graph(studio);
    const of = (key: string) => wires.find((w) => w.key === key)!;
    expect(listenPath(wires, of(EPCT))!.map((w) => w.key)).toEqual([EPCT, CTCARD]);
    expect(listenPath(wires, of('audio:usb:devices/ep>computer'))!.map((w) => w.key)).toEqual(['audio:usb:devices/ep>computer']);
    expect(listenPath(wires, of('midi:usb:computer>devices/ct'))).toBeUndefined();
    // what the computer plays from its own output needs a cable on from where it goes to be heard again
    const out = graph({ ...studio, routes: [{ from: 'devices/card', to: 'devices/ct', signal: 'audio' }] });
    const played = out.wires.find((w) => w.via === 'cable')!;
    expect(played).toMatchObject({ from: COMPUTER, to: 'devices/ct', port: 'devices/card', out: 'devices/card#outputs.audio.out' });
    expect(listenPath(out.wires, played, out.nodes)).toBeUndefined();
    // through the Circuit Tracks: its inputs reach its outputs, as its driver declares (decision 053)
    expect(listenPath(wires, of(EPCT), nodes)!.map((w) => w.key)).toEqual([EPCT, CTCARD]);
    const fromPhones = graph({ ...studio, routes: [studio.routes[0]!, { from: 'devices/ct', to: 'devices/card', signal: 'audio', out: 'Headphones' }] });
    const phones = fromPhones.wires.find((w) => w.out === 'headphones.audio.out')!;
    expect(listenPath(fromPhones.wires, phones, fromPhones.nodes)!.map((w) => w.key)).toEqual([phones.key]);
    const lone = graph({ devices: [], routes: [{ from: 'devices/ct', to: 'devices/ep', signal: 'audio' }] }).wires.filter((w) => w.via === 'cable');
    expect(listenPath(lone, lone[0]!)).toBeUndefined();
  });

  it('narrows a failed check to the wire where the signal stops: x answers MIDI, y hears nothing from it', () => {
    const { wires } = graph(studio);
    const path = listenPath(
      wires,
      wires.find((w) => w.key === EPCT)!,
    )!;
    // the EP-133 isn't heard; the Circuit Tracks is: the cable from the EP-133 to the Circuit Tracks
    const a = narrow(path, [false, true], title, true);
    expect(a.failed?.key).toBe(EPCT);
    expect(a.verified.map((w) => w.key)).toEqual([CTCARD]);
    expect(a.sentence).toBe(
      "ep answers MIDI and was played, but no sound from ep reached card; ct's own does, so the signal stops between ep and ct: the cable, ep's output (main) or ct's input.",
    );
    // neither is heard: somewhere on the way, heard at the computer's own interface
    const b = narrow(path, [false, false], title, true);
    expect(b.failed).toBeUndefined();
    expect(b.sentence).toContain('somewhere from ep to card');
    expect(narrow(path, [true], title).verified).toHaveLength(2);
    // the Circuit Tracks can't be played, but the way on from it was checked before: the cable from the EP-133
    const c = narrow(path, [false, 'earlier'], title, true);
    expect(c.failed?.key).toBe(EPCT);
    expect(c.sentence).toContain('ct on to the computer was checked before, so the signal stops between ep and ct');
    // one wire, not heard: that wire
    const one = [wires.find((w) => w.key === 'audio:usb:devices/ep>computer')!];
    expect(narrow(one, [false], title, false).failed?.key).toBe('audio:usb:devices/ep>computer');
  });

  it('hears a source that rises above the input and the floor', () => {
    expect(peakDb([0, 0.5, -1])).toBeCloseTo(0);
    expect(peakDb([0, 0])).toBe(-Infinity);
    expect(heard(-70, -20)).toBe(true);
    expect(heard(-30, -25)).toBe(false);
    expect(heard(-Infinity, -65)).toBe(false);
  });
});
