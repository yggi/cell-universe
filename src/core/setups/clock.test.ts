import { describe, expect, it } from 'vitest';
import { driverFor, driverOf } from '../devices';
import { assign, UNKNOWN_STATE, type ParameterState } from '../devices/state';
import { writePage } from '../format/page';
import { COMPUTER, readEntry, type DevicePage, type LibraryPage, type SetupPage } from '../format/library';
import { clockPaths, clockRoles, graphOf, setupFrontmatter } from './index';

const page = (name: string, text: string) => (readEntry(name, text) as { page: LibraryPage }).page;
const device = (name: string, driver: string, extra = ''): DevicePage =>
  page(`devices/${name}`, `---\nkind: device\ntitle: ${name}\ndriver: ${driver}\n${extra}---\n`) as DevicePage;

const ct = device('ct', 'circuit-tracks', 'port: Circuit Tracks\n');
const ep = device('ep', 'ep-133', 'port: EP-133 KO II\n');
const card = device('card', 'soundcard', 'audio: Scarlett 2i2 USB\n');
const pages = new Map([ct, ep, card].map((d) => [d.name, d]));
const graph = (s: Pick<SetupPage, 'devices' | 'routes' | 'modes'>) => graphOf(s, (n) => pages.get(n), driverFor);
const said = (values: Record<string, number>): ParameterState => {
  const d = driverOf('ep-133')!;
  return assign(UNKNOWN_STATE, d.parameters ?? [], values, 'said', '2026-12-07T12:00:00Z');
};

describe("a setup's clock (decision 080)", () => {
  it('is kept on its page: a leader, its followers and a tempo, passing by what it can’t read', () => {
    const clock = { leader: COMPUTER, followers: ['devices/ct', 'devices/ep'], tempo: 96 };
    const text = writePage({ frontmatter: setupFrontmatter('Jam', '2026-12-07T12:00:00Z', { devices: ['devices/ct', 'devices/ep'], routes: [], clock }), body: '' });
    expect(text).toContain('leader: computer');
    expect(text).toContain('followers: ["[[devices/ct]]", "[[devices/ep]]"]');
    expect((page('setups/jam', text) as SetupPage).clock).toEqual(clock);
    const odd = page(
      'setups/odd',
      '---\nkind: setup\nclock:\n  leader: "[[devices/ct]]"\n  followers:\n    - "[[devices/ct]]"\n    - "[[devices/ep]]"\n    - "[[devices/ep]]"\n    - 7\n  tempo: 999\n---\n',
    ) as SetupPage;
    expect(odd.clock).toEqual({ leader: 'devices/ct', followers: ['devices/ep'] });
    expect((page('setups/none', '---\nkind: setup\nclock: fast\n---\n') as SetupPage).clock).toBeUndefined();
  });

  it('goes from the computer over USB to each device that follows, its switch as it leaves the factory or as said', () => {
    const s = { devices: ['devices/ct', 'devices/ep'], routes: [] };
    const clock = { leader: COMPUTER, followers: ['devices/ct', 'devices/ep'] };
    const off = clockPaths(clock, graph(s));
    expect(off.follows.map((f) => f.node)).toEqual(['devices/ct']);
    expect(off.problems).toEqual(["ep's MIDI clock is off, as it leaves the factory, so it follows no clock"]);
    const on = clockPaths(clock, graph(s), (n) => (n === 'devices/ep' ? said({ 'midi-clock': 1 }) : undefined));
    expect(on.follows.map((f) => f.node).sort()).toEqual(['devices/ct', 'devices/ep']);
    expect(on.problems).toEqual([]);
    expect(clockPaths(undefined, graph(s))).toEqual({ carries: [], follows: [], problems: [] });
  });

  it('goes on from a device that passes it, by a MIDI cable, and says two leaders and a tempo out of range', () => {
    const s = { devices: ['devices/ct', 'devices/ep'], routes: [{ from: 'devices/ct', to: 'devices/ep', signal: 'midi' as const }] };
    const epIn = (n: string) => (n === 'devices/ep' ? said({ 'midi-clock': 1 }) : undefined);
    const led = clockPaths({ leader: 'devices/ct', followers: ['devices/ep'] }, graph(s), epIn);
    expect(led.follows.map((f) => f.node)).toContain('devices/ep');
    expect(led.carries).toContain('midi:cable:devices/ct>devices/ep:midi-out.midi.out>midi-in.midi.in');
    // the EP sending its own clock to the computer while the Circuit Tracks leads it by a cable
    const both = clockPaths(
      { leader: COMPUTER, followers: ['devices/ct'], tempo: 320 },
      graph({ devices: ['devices/ct', 'devices/ep'], routes: [{ from: 'devices/ep', to: 'devices/ct', signal: 'midi' }] }),
      (n) => (n === 'devices/ep' ? said({ 'midi-clock': 2 }) : undefined),
    );
    expect(both.problems).toEqual(
      expect.arrayContaining(["ep sends a clock of its own to ct, which follows This computer's: two leaders", 'ct follows a clock from 30 to 300 BPM, not 320']),
    );
  });

  it('carries pulses where both ends agree on a rate, and says the rate where they don’t', () => {
    const s = { devices: ['devices/ct', 'devices/ep'], routes: [{ from: 'devices/ct', to: 'devices/ep', signal: 'clock' as const }] };
    const clock = { leader: 'devices/ct', followers: ['devices/ep'] };
    const differ = clockPaths(clock, graph(s));
    expect(differ.problems).toEqual(['ct sends 2 pulses a quarter note and ep takes 4, so it would run at 2/4 of the tempo']);
    const agree = clockPaths(clock, graph(s), (n) => (n === 'devices/ep' ? said({ 'sync-in-rate': 0 }) : undefined));
    expect(agree.problems).toEqual([]);
    expect(agree.follows.map((f) => f.node)).toEqual([COMPUTER, 'devices/ep']);
  });

  it('says a follower that is the computer’s own interface (decision 078), and one outside the setup', () => {
    const r = clockPaths({ leader: COMPUTER, followers: ['devices/card', 'devices/gone'] }, graph({ devices: ['devices/card'], routes: [] }));
    expect(r.problems).toEqual(["card is one of this computer's own interfaces: it takes no clock apart from it", "gone follows the clock but isn't in this setup"]);
  });
});

describe("each node's part in the clock (decision 095)", () => {
  it('says who leads at what tempo, who follows, and who waits', () => {
    const paths = { carries: ['w1'], follows: [{ node: 'devices/a', wire: 'w1' }], problems: [] };
    const roles = clockRoles({ leader: COMPUTER, followers: ['devices/a', 'devices/b'], tempo: 96 }, paths);
    expect(roles[COMPUTER]).toEqual({ role: 'leads', words: 'leads · 96 BPM' });
    expect(roles['devices/a']).toEqual({ role: 'follows', words: 'follows' });
    expect(roles['devices/b']).toEqual({ role: 'waits', words: 'no clock reaches it' });
    expect(clockRoles({ leader: 'devices/a', followers: [] }, paths, 101.25)['devices/a']!.words).toBe('leads · 101.3 BPM');
    expect(clockRoles(undefined, paths)).toEqual({});
  });
});
