import { describe, expect, it } from 'vitest';
import { driverFor } from '../devices';
import type { DeviceParameter } from '../devices/state';
import { readEntry, type DevicePage, type LibraryPage, type SetupPage } from '../format/library';
import { graphOf } from './index';
import { edgeOf, feedbackLimits, holds, nextSendAt, StreamClamp } from './limit';
import type { ParameterRange } from './ranges';

const page = (name: string, text: string) => (readEntry(name, text) as { page: LibraryPage }).page;
const device = (name: string, driver: string, extra = ''): DevicePage =>
  page(`devices/${name}`, `---\nkind: device\ntitle: ${name}\ndriver: ${driver}\n${extra}---\n`) as DevicePage;
const ct = device('ct', 'circuit-tracks', 'port: Circuit Tracks\n');
const mixer = device('l6max', 'zoom-livetrak-l6max', 'port: L6max Mixer Control Port\naudio: ZOOM L6max\n');
const pages = new Map([ct, mixer].map((d) => [d.name, d]));
const graph = (s: Pick<SetupPage, 'devices' | 'routes'>) => graphOf(s, (n) => pages.get(n), driverFor);

const cc = (id: string, n: number): DeviceParameter =>
  ({ id, name: id, aspect: 'sound', domain: { kind: 'range', lo: 0, hi: 127 }, address: { kind: 'cc', part: 'a', number: n }, seen: 'test' }) as DeviceParameter;
const nrpn = (id: string): DeviceParameter =>
  ({ id, name: id, aspect: 'sound', domain: { kind: 'range', lo: 0, hi: 127 }, address: { kind: 'nrpn', part: 'a', msb: 0, lsb: 4 }, seen: 'test' }) as DeviceParameter;
const res = cc('res', 71);
const decay = nrpn('decay');
const range = (parameter: DeviceParameter, max: number, act: 'limit' | 'warn' = 'limit'): ParameterRange => ({ device: 'd', parameter, max, act });

describe('a setup limits its ranges (decision 169)', () => {
  it('holds only a range to limit on a parameter a message sets', () => {
    expect(holds(range(res, 64))).toBe(true);
    expect(holds(range(res, 64, 'warn'))).toBe(false);
    expect(holds({ ...range(res, 64), parameter: { ...res, address: { kind: 'menu', where: 'x' } } as DeviceParameter })).toBe(false);
    expect([edgeOf({ max: 64 }, 90), edgeOf({ min: 10 }, 3), edgeOf({ min: 10, max: 64 }, 30)]).toEqual([64, 10, undefined]);
  });

  it('sends a value back within 100 ms, at most ten times a second', () => {
    expect(nextSendAt(undefined, 1000)).toBe(1000);
    expect(nextSendAt(1000, 1030)).toBe(1100);
    expect(nextSendAt(1000, 1500)).toBe(1500);
  });

  it('clamps a control change and an NRPN passing through to the edge, and lets the rest by', () => {
    const s = new StreamClamp();
    const limits = [range(res, 64), range(decay, 100)];
    const ch = { a: 1 };
    expect(s.clamp('d', [0xb0, 71, 90], [res, decay], ch, limits)).toEqual([[0xb0, 71, 64]]);
    expect(s.clamp('d', [0xb0, 71, 40], [res, decay], ch, limits)).toEqual([[0xb0, 71, 40]]);
    expect(s.clamp('d', [0xb0, 74, 127], [res, decay], ch, limits)).toEqual([[0xb0, 74, 127]]);
    // an NRPN: its selection passes, its value past the edge goes on as the edge, selected again
    expect(s.clamp('d', [0xb0, 99, 0], [res, decay], ch, limits)).toEqual([[0xb0, 99, 0]]);
    expect(s.clamp('d', [0xb0, 98, 4], [res, decay], ch, limits)).toEqual([[0xb0, 98, 4]]);
    expect(s.clamp('d', [0xb0, 6, 120], [res, decay], ch, limits)).toEqual([
      [0xb0, 99, 0],
      [0xb0, 98, 4],
      [0xb0, 6, 100],
    ]);
    // another device's messages are its own
    expect(s.clamp('other', [0xb0, 71, 90], [res], ch, limits)).toEqual([[0xb0, 71, 90]]);
  });

  it("holds a mixer's send at silence where its return comes back on a strip through the setup's routes", () => {
    const g = graph({
      devices: ['devices/l6max', 'devices/ct'],
      routes: [
        { from: 'devices/l6max', to: 'devices/ct', signal: 'audio', out: 'AUX SEND 1', in: 'Inputs 1 and 2' },
        { from: 'devices/ct', to: 'devices/l6max', signal: 'audio', out: 'Outputs L/Mono and R', in: 'INPUT 3' },
      ],
    });
    expect(feedbackLimits(g)).toEqual([{ device: 'devices/l6max', parameter: 'aux-1-3', max: 0, act: 'limit' }]);
    // with no way back, nothing is held
    expect(
      feedbackLimits(
        graph({ devices: ['devices/l6max', 'devices/ct'], routes: [{ from: 'devices/l6max', to: 'devices/ct', signal: 'audio', out: 'AUX SEND 1', in: 'Inputs 1 and 2' }] }),
      ),
    ).toEqual([]);
  });
});
