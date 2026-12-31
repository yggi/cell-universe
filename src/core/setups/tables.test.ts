import { describe, expect, it } from 'vitest';
import { driverFor } from '../devices';
import { COMPUTER, readEntry, type DevicePage, type LibraryPage, type SetupPage } from '../format/library';
import { deviceRows, freeEnds, graphOf, groupRoutes, ofDevice, routeRows, settingRows, type LoadPlan, type Wire } from './index';

const page = (name: string, text: string) => (readEntry(name, text) as { page: LibraryPage }).page;
const device = (name: string, driver: string, extra = ''): DevicePage =>
  page(`devices/${name}`, `---\nkind: device\ntitle: ${name}\ndriver: ${driver}\n${extra}---\n`) as DevicePage;

// the owner's studio (cell-universe#233): the Circuit Tracks and the EP-133 into the L6max, the MS-70CDR on its first send
const ct = device('Circuit Tracks', 'circuit-tracks', 'port: Circuit Tracks\n');
const ep = device('EP-133', 'ep-133', 'port: EP-133 KO II\n');
const ms = device('MS-70CDR', 'zoom-ms-70cdr', 'port: ZOOM MS Series\n');
const l6 = device('L6max', 'zoom-livetrak-l6max', 'port: L6max Mixer Control Port\naudio: ZOOM L6max\n');
const nts = device('NTS-1', 'nts-1-mk2', 'port: NTS-1 digital kit mkII\n');
const pages = [ct, ep, ms, l6, nts];
const byName = new Map(pages.map((p) => [p.name, p]));
const title = (n: string) => (n === COMPUTER ? 'This computer' : (byName.get(n)?.title ?? n));

const studio: Pick<SetupPage, 'devices' | 'routes'> = {
  devices: [ct.name, ep.name, ms.name, l6.name],
  routes: [
    { from: ct.name, to: l6.name, signal: 'audio', out: 'Outputs L/Mono and R', in: 'INPUT 5 (L/R)' },
    { from: ep.name, to: l6.name, signal: 'audio', out: 'Output', in: 'INPUT 6 (L/R)' },
    { from: l6.name, to: ms.name, signal: 'audio', out: 'AUX SEND 1', in: 'INPUT (L/MONO, R)' },
    { from: ms.name, to: l6.name, signal: 'audio', out: 'OUTPUT (L/MONO, R)', in: 'INPUT 7 (L/R)' },
    { from: ct.name, to: ep.name, signal: 'clock', out: 'Sync', in: 'Sync in' },
  ],
};
const graph = graphOf(studio, (n) => byName.get(n), driverFor);

describe("a setup's devices as a table", () => {
  // the MS-70CDR away, the NTS-1 plugged in and left out
  const online = (n: string) => n !== ms.name;
  const rows = deviceRows(studio, graph, pages, online, driverFor);

  it('lists the setup first, then what is online outside it, then the rest', () => {
    expect(rows.map((r) => [r.title, r.standing])).toEqual([
      ['Circuit Tracks', 'here'],
      ['EP-133', 'here'],
      ['MS-70CDR', 'away'],
      ['L6max', 'here'],
      ['NTS-1', 'outside'],
    ]);
  });

  it('counts the jacks a route takes, USB aside', () => {
    const l6row = rows.find((r) => r.name === l6.name)!;
    // INPUT 5, 6 and 7 and AUX SEND 1
    expect(l6row.jacks.used).toBe(4);
    expect(l6row.jacks.of).toBeGreaterThan(10);
    expect(rows.find((r) => r.name === ct.name)!.jacks.used).toBe(2);
  });

  it('marks a name the setup holds with no page as undeclared', () => {
    const r = deviceRows({ ...studio, devices: [...studio.devices, 'devices/gone'] }, graph, pages, () => true, driverFor);
    expect(r.find((x) => x.name === 'devices/gone')).toMatchObject({ declared: false, standing: 'here', title: 'gone' });
  });
});

describe("a setup's routes as a table", () => {
  const stateOf = (w: Wire) => (w.via === 'usb' ? 'verified' : w.signal === 'clock' ? 'absent' : 'unverified');

  it('says each route in its own words, its kind and its state', () => {
    const rows = routeRows(graph, stateOf);
    const send = rows.find((r) => r.from === l6.name && r.to === ms.name)!;
    expect(send).toMatchObject({ kind: 'audio', out: 'AUX SEND 1', in: 'INPUT (L/MONO, R)', state: 'declared' });
    expect(rows.find((r) => r.kind === 'sync')!.state).toBe('missing');
    const usb = rows.filter((r) => r.kind === 'usb');
    // a cable a device, whatever it carries
    expect(usb).toHaveLength(4);
    expect(usb.every((r) => r.state === 'heard')).toBe(true);
    expect(usb.find((r) => r.from === ep.name)!.carries).toBe('MIDI both ways, Audio both ways');
  });

  it('marks a route a check found and the page lacks', () => {
    const extra = graphOf(
      { ...studio, routes: [...studio.routes, { from: l6.name, to: ct.name, signal: 'audio', out: 'MONITOR', in: 'Inputs 1 and 2' }] },
      (n) => byName.get(n),
      driverFor,
    );
    const found = extra.wires.find((w) => w.route?.out === 'MONITOR')!;
    expect(routeRows(extra, stateOf, new Set([found.key])).find((r) => r.key === found.key)!.state).toBe('found');
  });

  it('groups by kind in a fixed order, or by the pair either way round', () => {
    const rows = routeRows(graph, stateOf);
    expect(groupRoutes(rows, 'kind', title).map((g) => g.label)).toEqual(['Audio', 'Sync', 'USB']);
    const pairs = groupRoutes(rows, 'pair', title);
    // the send and the return are one pair; the computer last in each pair's words
    expect(pairs.find((g) => g.label === 'L6max · MS-70CDR')!.rows).toHaveLength(2);
    expect(pairs.some((g) => g.label === 'Circuit Tracks · This computer')).toBe(true);
  });
});

describe('the jacks a route can still take', () => {
  it('offers only what no cable takes', () => {
    const ins = freeEnds(graph, l6.name, 'audio', 'in').map((e) => e.words);
    expect(ins).toContain('INPUT 8 (L/R)');
    expect(ins).not.toContain('INPUT 5 (L/R)');
    expect(ins).not.toContain('INPUT 7 (L/R)');
    const outs = freeEnds(graph, l6.name, 'audio', 'out').map((e) => e.words);
    expect(outs).toContain('AUX SEND 2');
    expect(outs).not.toContain('AUX SEND 1');
  });

  it("offers one of the computer's own interfaces' jacks by its page", () => {
    const card = device('Scarlett', 'soundcard', 'audio: Scarlett 2i2 USB\n');
    const index = new Map([...byName, [card.name, card]]);
    const g = graphOf({ devices: [ct.name, card.name], routes: [] }, (n) => index.get(n), driverFor);
    expect(freeEnds(g, card.name, 'audio', 'in').map((e) => e.words)).toEqual(['Inputs']);
    const taken = graphOf({ devices: [ct.name, card.name], routes: [{ from: ct.name, to: card.name, signal: 'audio', in: 'Inputs' }] }, (n) => index.get(n), driverFor);
    expect(freeEnds(taken, card.name, 'audio', 'in')).toEqual([]);
    expect(deviceRows({ devices: [ct.name, card.name], routes: [] }, taken, [ct, card], () => true, driverFor).find((r) => r.name === card.name)!.jacks.used).toBe(1);
  });

  it('never offers USB, nor a node the setup lacks', () => {
    expect(freeEnds(graph, ct.name, 'midi', 'out').map((e) => e.words)).not.toContain('USB');
    expect(freeEnds(graph, 'devices/none', 'audio', 'in')).toEqual([]);
  });
});

describe("a setup's settings", () => {
  it('lists the loads in their order, then the captures', () => {
    const plan = (device: string, part?: string): LoadPlan => ({
      device,
      load: { device, ...(part ? { part } : {}), slot: 3 },
      changes: [],
      same: [],
      messages: [],
      back: {},
      unknown: [],
      unsendable: [],
      problems: [],
    });
    const rows = settingRows([plan(ct.name, 'synth1'), plan(ms.name)], [{ page: 'setups/studio/routing', says: 'routing map, 2026-12-10' }], (p) => `${title(p.device)} recalls`);
    expect(rows.map((r) => [r.kind, r.device ?? '', r.part ?? ''])).toEqual([
      ['load', ct.name, 'synth1'],
      ['load', ms.name, ''],
      ['capture', '', ''],
    ]);
  });
});

describe('the bound', () => {
  it('builds 20 devices and 60 routes into rows in under 50 ms', () => {
    const many = Array.from({ length: 20 }, (_, i) => device(`d${i}`, i % 2 ? 'circuit-tracks' : 'zoom-livetrak-l6max', `port: P${i}\n`));
    const index = new Map(many.map((p) => [p.name, p]));
    const routes = Array.from({ length: 60 }, (_, i) => ({ from: many[i % 20]!.name, to: many[(i + 1 + Math.floor(i / 20)) % 20]!.name, signal: 'audio' as const }));
    const setup = { devices: many.map((p) => p.name), routes };
    const t0 = performance.now();
    const g = graphOf(setup, (n) => index.get(n), driverFor);
    const d = deviceRows(setup, g, many, () => true, driverFor);
    const r = routeRows(g, () => 'unverified');
    groupRoutes(r, 'pair', (n) => n);
    for (const p of many.slice(0, 5)) freeEnds(g, p.name, 'audio', 'in');
    const ms = performance.now() - t0;
    expect(d).toHaveLength(20);
    expect(r.filter((x) => x.kind === 'audio')).toHaveLength(60);
    expect(r.filter((x) => x.kind === 'usb')).toHaveLength(20);
    expect(ms).toBeLessThan(50);
  });

  it('gives a device its share of the tables: the routes at either end of it, the loads for it (decision 156)', () => {
    const routes = routeRows(graph, () => 'unverified');
    const settings = settingRows(
      [{ device: ct.name, load: { device: ct.name, slot: 3 } } as unknown as LoadPlan, { device: l6.name, load: { device: l6.name, slot: 1 } } as unknown as LoadPlan],
      [],
      (p) => p.device,
    );
    const mine = ofDevice(ms.name, routes, settings);
    // its two cables to the L6max and its USB to the computer
    expect(mine.routes.map((r) => [r.from, r.to])).toEqual([
      [l6.name, ms.name],
      [ms.name, l6.name],
      [ms.name, COMPUTER],
    ]);
    expect(mine.settings).toEqual([]);
    expect(ofDevice(ct.name, routes, settings).settings.map((s) => s.device)).toEqual([ct.name]);
    expect(ofDevice(ct.name, routes, settings).routes.every((r) => r.from === ct.name || r.to === ct.name)).toBe(true);
  });
});
