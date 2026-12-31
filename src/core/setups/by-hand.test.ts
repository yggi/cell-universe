import { describe, expect, it } from 'vitest';
import { driverFor, driverOf } from '../devices';
import { assign, UNKNOWN_STATE, type ParameterState } from '../devices/state';
import { readEntry, COMPUTER, type DevicePage, type LibraryPage, type SetupPage } from '../format/library';
import { graphOf, handChecks } from './index';

const page = (name: string, text: string) => (readEntry(name, text) as { page: LibraryPage }).page;
const device = (name: string, driver: string, extra = ''): DevicePage =>
  page(`devices/${name}`, `---\nkind: device\ntitle: ${name}\ndriver: ${driver}\n${extra}---\n`) as DevicePage;

const ct = device('ct', 'circuit-tracks', 'port: Circuit Tracks\n');
const ep = device('ep', 'ep-133', 'port: EP-133 KO II\n');
const pages = new Map([ct, ep].map((d) => [d.name, d]));
const graph = (s: Pick<SetupPage, 'devices' | 'routes' | 'modes'>) => graphOf(s, (n) => pages.get(n), driverFor);
const state = (driver: string, values: Record<string, number>, how: 'said' | 'read'): ParameterState =>
  assign(UNKNOWN_STATE, driverOf(driver)!.parameters ?? [], values, how, '2026-12-12T10:05:00Z');

describe('what a setup needs set by hand (decision 153)', () => {
  const s = { devices: ['devices/ct', 'devices/ep'], routes: [{ from: 'devices/ct', to: 'devices/ep', signal: 'midi' as const }] };

  it('lists the clock switches along its path, each unchecked while only the factory’s value is assumed', () => {
    const lines = handChecks(graph(s), { leader: 'devices/ct', followers: ['devices/ep'] });
    expect(lines.map((l) => [l.device, l.parameter.id, l.needsWords, l.verdict])).toEqual([
      ['devices/ct', 'clock-tx', 'on', 'unchecked'],
      ['devices/ep', 'midi-clock', expect.any(String), 'unchecked'],
    ]);
    expect(lines[0]!.why).toEqual(['sends the clock to This computer', 'sends the clock to ep']);
    expect(lines[0]!.where).toBe('Setup View, pad 32');
    expect(lines[0]!.known).toEqual({ value: 1, how: 'assumed' });
  });

  it('stands as said once the person says it, and differs where it is known otherwise', () => {
    const epNeeds = handChecks(graph(s), { leader: 'devices/ct', followers: ['devices/ep'] })[1]!.needs;
    const lines = handChecks(graph(s), { leader: 'devices/ct', followers: ['devices/ep'] }, (n) =>
      n === 'devices/ct' ? state('circuit-tracks', { 'clock-tx': 0 }, 'said') : state('ep-133', { 'midi-clock': epNeeds[0] }, 'said'),
    );
    expect(lines.map((l) => l.verdict)).toEqual(['differs', 'said']);
    expect(lines[1]!.known?.at).toBe('2026-12-12T10:05:00Z');
  });

  it('follows the computer’s clock over USB to each device, and needs nothing where there is no clock', () => {
    const usb = handChecks(graph({ devices: ['devices/ct'], routes: [] }), { leader: COMPUTER, followers: ['devices/ct'] });
    expect(usb.map((l) => [l.parameter.id, l.why])).toEqual([['clock-rx', ['follows This computer’s clock']]]);
    expect(handChecks(graph(s), undefined)).toEqual([]);
  });
});
