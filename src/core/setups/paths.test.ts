import { describe, expect, it } from 'vitest';
import { driverFor } from '../devices';
import { COMPUTER, readEntry, type DevicePage, type LibraryPage, type SetupPage } from '../format/library';
import { graphOf, signalPaths, type Wire, type WireState } from './index';

const page = (name: string, text: string) => (readEntry(name, text) as { page: LibraryPage }).page;
const device = (name: string, driver: string, extra = ''): DevicePage =>
  page(`devices/${name}`, `---\nkind: device\ntitle: ${name}\ndriver: ${driver}\n${extra}---\n`) as DevicePage;

const ct = device('ct', 'circuit-tracks', 'port: Circuit Tracks\n');
const ep = device('ep', 'ep-133', 'port: EP-133 KO II\n');
const card = device('card', 'soundcard', 'audio: Scarlett 2i2 USB\n');
const keys = device('keys', 'nothing-known');
const mixer = device('l6max', 'zoom-livetrak-l6max', 'port: L6max Mixer Control Port\naudio: ZOOM L6max\n');
const pages = new Map([ct, ep, card, keys, mixer].map((d) => [d.name, d]));
const graph = (s: Pick<SetupPage, 'devices' | 'routes'>) => graphOf(s, (n) => pages.get(n), driverFor);
const all =
  (s: WireState, except: Record<string, WireState> = {}) =>
  (w: Wire) =>
    except[w.key] ?? s;

describe('the ways a signal goes (decision 064)', () => {
  it('finds a declared MIDI path, each wire’s state and the first that blocks it', () => {
    const g = graph({ devices: ['devices/ep', 'devices/ct'], routes: [{ from: 'devices/ep', to: 'devices/ct', signal: 'midi' }] });
    const cable = g.wires.find((w) => w.via === 'cable')!;
    const p = signalPaths(g, all('unverified', { [cable.key]: 'failed' }), { from: 'devices/ep', to: 'devices/ct', signal: 'midi' });
    expect(p.paths[0]!.steps.map((s) => [s.says, s.state])).toEqual([['ep MIDI out (3.5 mm TRS) to ct MIDI In (5-pin DIN)', 'failed']]);
    expect(p.paths[0]!.blocked).toBe(0);
    // through the computer is no live path; a cable is proposed beside the failed one only where a jack is free
    expect(p.paths).toHaveLength(1);
    expect(p.proposals).toEqual([]);
  });

  it('proposes cables between free jacks the drivers declare, through a device that passes the signal by its guide', () => {
    const g = graph({ devices: ['devices/ep', 'devices/ct', 'devices/card'], routes: [] });
    const p = signalPaths(g, all('unverified'), { from: 'devices/ep', to: COMPUTER, signal: 'audio', via: 'devices/ct' });
    expect(p.problems).toEqual([]);
    const first = p.proposals[0]!;
    expect(first.steps.map((s) => s.says)).toEqual([
      'ep Output (3.5 mm stereo) to ct Inputs 1 and 2 (¼″ TS ×2, unbalanced)',
      // the Scarlett is the computer's own (cell-universe#80): a cable into it reaches the computer
      'ct Outputs L/Mono and R (¼″ TS ×2) to card Inputs (its own)',
    ]);
    expect(first.adds).toBe(2);
    expect(first.passes).toHaveLength(1);
    expect(first.passes[0]).toMatchObject({ node: 'devices/ct', seen: expect.stringContaining('mixed with the internally-generated sounds') });
  });

  it('says what no jack carries, and a way through the computer that isn’t live', () => {
    const g = graph({ devices: ['devices/ep', 'devices/ct', 'devices/keys'], routes: [] });
    // the Circuit Tracks' USB carries no audio: through the EP-133, whose driver doesn't say what its input reaches, said so
    const viaEp = signalPaths(g, all('unverified'), { from: 'devices/ct', to: COMPUTER, signal: 'audio' });
    expect(viaEp.proposals[0]!.passes).toEqual([{ node: 'devices/ep', from: 'input.audio.in', to: 'usb.audio.out' }]);
    expect(signalPaths(graph({ devices: ['devices/ct'], routes: [] }), all('unverified'), { from: 'devices/ct', to: COMPUTER, signal: 'audio' }).problems).toEqual([
      'no way for audio from ct to This computer within 5 cables, by the jacks the drivers declare: ct’s USB carries no audio, and no other device here takes it on',
    ]);
    expect(signalPaths(g, all('unverified'), { from: 'devices/keys', to: 'devices/ct', signal: 'midi' }).problems).toEqual([
      'keys has no MIDI output (its driver declares no jacks)',
    ]);
    expect(signalPaths(g, all('unverified'), { from: 'devices/nope', to: 'devices/ct', signal: 'midi' }).problems).toEqual(['devices/nope isn’t in the setup']);
    const ep2 = signalPaths(graph({ devices: ['devices/ep', 'devices/l6max'], routes: [] }), all('unverified'), { from: 'devices/ep', to: 'devices/l6max', signal: 'audio' });
    expect(ep2.offline).toMatch(/^Not live: a take recorded from ep/);
    // the computer's own interface asked by its page is the computer: a cable straight into it
    const toCard = signalPaths(graph({ devices: ['devices/ep', 'devices/card'], routes: [] }), all('unverified'), { from: 'devices/ep', to: 'devices/card', signal: 'audio' });
    expect(toCard.problems).toEqual([]);
    expect(toCard.paths.map((p) => p.steps.map((x) => x.says))).toEqual([['ep to This computer over ep’s USB cable']]);
    // and answers by its own jacks: no MIDI from a Scarlett, though the computer sends it
    expect(
      signalPaths(graph({ devices: ['devices/ct', 'devices/card'], routes: [] }), all('unverified'), { from: 'devices/card', to: 'devices/ct', signal: 'midi' }).problems,
    ).toEqual(['card has no MIDI output (its jacks: Inputs, Outputs)']);
  });
});
