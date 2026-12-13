import { describe, expect, it } from 'vitest';
import type { DevicePage } from '../format/library';
import { byMatch, matchOf, NOW, nowPage } from './match';

const device = (name: string): DevicePage => ({ kind: 'device', name, title: name, tags: [], meta: {}, body: '', driver: 'x' });
const setup = (name: string, devices: string[]) => ({ name, title: name, devices });
const online = (n: string) => n === 'devices/ct' || n === 'devices/card';

describe('which setups match what is plugged in', () => {
  it('draws the current setup as a page of its own, of the devices online', () => {
    const p = nowPage([device('devices/ct')]);
    expect(p).toMatchObject({ kind: 'setup', name: NOW, devices: ['devices/ct'], routes: [] });
    expect(matchOf(p, online).match).toBe('now');
  });

  it('matches where every device is here, partly where some are, and not where none is', () => {
    expect(matchOf(setup('setups/a', ['devices/ct', 'devices/card']), online)).toEqual({ match: 'matches', here: ['devices/ct', 'devices/card'], away: [] });
    expect(matchOf(setup('setups/b', ['devices/ct', 'devices/l6']), online)).toEqual({ match: 'partly', here: ['devices/ct'], away: ['devices/l6'] });
    expect(matchOf(setup('setups/c', ['devices/l6']), online).match).toBe('away');
    // the computer is always here, and a setup of it alone matches nothing plugged in
    expect(matchOf(setup('setups/d', ['computer']), online).match).toBe('away');
  });

  it('lists the current setup first, then those that match, partly, and the rest, each by title', () => {
    const list = [setup('setups/z', ['devices/l6']), setup('setups/b', ['devices/ct', 'devices/l6']), setup('setups/a', ['devices/ct']), setup(NOW, ['devices/ct'])];
    expect(byMatch(list, online).map((s) => s.name)).toEqual([NOW, 'setups/a', 'setups/b', 'setups/z']);
  });
});
