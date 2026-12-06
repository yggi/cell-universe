import { describe, expect, it } from 'vitest';
import { driverOf } from '../devices';
import { writePage } from '../format/page';
import { COMPUTER, readEntry, readLibrary, FORMAT, type DevicePage, type LibraryPage, type SetupPage } from '../format/library';
import { currentSetup, graphOf, heard, listenPath, narrow, peakDb, setupFrontmatter, stateOf, type Plugged } from './index';

const page = (name: string, text: string) => (readEntry(name, text) as { page: LibraryPage }).page;
const device = (name: string, driver: string, extra = ''): DevicePage =>
  page(`devices/${name}`, `---\nkind: device\ntitle: ${name}\ndriver: ${driver}\n${extra}---\n`) as DevicePage;

const ct = device('ct', 'circuit-tracks', 'port: Circuit Tracks\n');
const ep = device('ep', 'ep-133', 'port: EP-133 KO II\n');
const card = device('card', 'soundcard', 'audio: Scarlett 2i2 USB\n');
const pages = new Map([ct, ep, card].map((d) => [d.name, d]));
const graph = (s: Pick<SetupPage, 'devices' | 'routes'>) => graphOf(s, (n) => pages.get(n), driverOf);
const title = (n: string) => (n === COMPUTER ? 'the computer' : (pages.get(n)?.title ?? n));

const studio = {
  devices: ['devices/ct', 'devices/ep', 'devices/card'],
  routes: [
    { from: 'devices/ep', to: 'devices/ct', signal: 'audio' as const, out: 'main' },
    { from: 'devices/ct', to: 'devices/card', signal: 'audio' as const, in: 'inputs 1/2' },
  ],
};

describe('a setup (decision 047)', () => {
  it('is a page of version 4: its devices and its routes, a route from a device or the computer', () => {
    const text = writePage({ frontmatter: setupFrontmatter('Studio', '2026-12-06T12:00:00Z', studio), body: '' });
    expect(text).toContain('kind: setup');
    expect(text).toContain('from: "[[devices/ep]]"');
    const read = page('setups/studio', text) as SetupPage;
    expect(read.devices).toEqual(studio.devices);
    expect(read.routes).toEqual(studio.routes);
    const lib = readLibrary({ 'universe.md': `---\nformat: ${FORMAT}\n---\n`, 'setups/studio.md': text, 'devices/ct.md': '---\nkind: device\ndriver: circuit-tracks\n---\n' });
    expect(lib.problems.map((p) => p.message)).toEqual([expect.stringContaining('devices/ep'), expect.stringContaining('devices/card')]);
  });

  it('names what is wrong with a route, and is refused in a library of version 3', () => {
    const bad = readEntry('setups/x', '---\nkind: setup\nroutes:\n  - from: "[[devices/a]]"\n    to: devices/b\n    signal: light\n---\n');
    expect('problems' in bad && bad.problems.map((p) => p.message)).toEqual([expect.stringContaining('`to`'), expect.stringContaining('`signal`')]);
    const old = readEntry('setups/x', '---\nkind: setup\n---\n', 'cell-universe/3');
    expect('problems' in old && old.problems[0]!.message).toContain('upgrade');
    expect('page' in readEntry('repositories/r', '---\nkind: repository\nadapter: folder\n---\n', 'cell-universe/3')).toBe(true);
  });

  it('derives each device’s USB wires from its page and driver, and adds the routes as cables', () => {
    const { nodes, wires } = graph(studio);
    expect(nodes.map((n) => n.id)).toEqual([COMPUTER, 'devices/ct', 'devices/ep', 'devices/card']);
    expect(wires.map((w) => w.key)).toEqual([
      'midi:usb:computer>devices/ct',
      'midi:usb:devices/ct>computer',
      'midi:usb:computer>devices/ep',
      'midi:usb:devices/ep>computer',
      'audio:usb:devices/ep>computer',
      'audio:usb:computer>devices/ep',
      'audio:usb:devices/card>computer',
      'audio:usb:computer>devices/card',
      'audio:cable:devices/ep>devices/ct',
      'audio:cable:devices/ct>devices/card',
    ]);
    expect(currentSetup([ct, card])).toEqual({ devices: ['devices/ct', 'devices/card'], routes: [] });
  });

  it('states each wire as plugged and checked', () => {
    const { wires } = graph(studio);
    const plugged: Plugged = { midi: (d) => d === 'devices/ct', audioIn: (d) => d === 'devices/card', audioOut: () => false };
    const of = (key: string) => wires.find((w) => w.key === key)!;
    expect(stateOf(of('midi:usb:computer>devices/ct'), plugged, undefined)).toBe('unverified');
    expect(stateOf(of('midi:usb:computer>devices/ep'), plugged, undefined)).toBe('absent');
    expect(stateOf(of('audio:cable:devices/ct>devices/card'), plugged, { ok: false, how: 'signal', at: 't', detail: '' })).toBe('failed');
    expect(stateOf(of('audio:cable:devices/ep>devices/ct'), plugged, undefined)).toBe('absent');
  });

  it('finds the way a sound is heard: on through the routes to an interface’s input', () => {
    const { wires } = graph(studio);
    const of = (key: string) => wires.find((w) => w.key === key)!;
    expect(listenPath(wires, of('audio:cable:devices/ep>devices/ct'))!.map((w) => w.key)).toEqual([
      'audio:cable:devices/ep>devices/ct',
      'audio:cable:devices/ct>devices/card',
      'audio:usb:devices/card>computer',
    ]);
    expect(listenPath(wires, of('audio:usb:devices/ep>computer'))!.map((w) => w.key)).toEqual(['audio:usb:devices/ep>computer']);
    expect(listenPath(wires, of('midi:usb:computer>devices/ct'))).toBeUndefined();
    // what the computer plays to the interface needs a cable from its output to be heard again
    expect(listenPath(wires, of('audio:usb:computer>devices/card'))).toBeUndefined();
    // a cable to a device that leads nowhere the computer hears
    const lone = graph({ devices: [], routes: [{ from: 'devices/ct', to: 'devices/ep', signal: 'audio' }] }).wires.filter((w) => w.via === 'cable');
    expect(listenPath(lone, lone[0]!)).toBeUndefined();
  });

  it('narrows a failed check to the wire where the signal stops: x answers MIDI, y hears nothing from it', () => {
    const { wires } = graph(studio);
    const path = listenPath(
      wires,
      wires.find((w) => w.key === 'audio:cable:devices/ep>devices/ct')!,
    )!;
    // the EP-133 isn't heard; the Circuit Tracks is: the cable from the EP-133 to the Circuit Tracks
    const a = narrow(path, [false, true, undefined], title, true);
    expect(a.failed?.key).toBe('audio:cable:devices/ep>devices/ct');
    expect(a.verified.map((w) => w.key)).toEqual(['audio:cable:devices/ct>devices/card', 'audio:usb:devices/card>computer']);
    expect(a.sentence).toBe(
      "ep answers MIDI and was played, but no sound from ep reached card; ct's own does, so the signal stops between ep and ct: the cable, ep's output (main) or ct's input.",
    );
    // neither is heard, and the interface can't be played: somewhere on the way
    const b = narrow(path, [false, false, undefined], title, true);
    expect(b.failed).toBeUndefined();
    expect(b.sentence).toContain('somewhere from ep to card');
    expect(narrow(path, [true], title).verified).toHaveLength(3);
    // the interface can't be played, but the way on from it was checked before: the cable into it
    const c = narrow(path.slice(1), [false, 'earlier'], title, true);
    expect(c.failed?.key).toBe('audio:cable:devices/ct>devices/card');
    expect(c.sentence).toContain('card on to the computer was checked before, so the signal stops between ct and card');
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
