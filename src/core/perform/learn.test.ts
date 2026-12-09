import { describe, expect, it } from 'vitest';
import { plainPerformance } from './performance';
import { bindingOf, controlFor, controlName, controlOf, controlsHeard, keptBindingsOf, latest, movedBindings, targetOf, voicesTurned, withControl, withoutControl } from './learn';

const cc = (channel: number, n: number, value: number) => new Uint8Array([0xb0 | (channel - 1), n, value]);
const PIANO = 'instruments/seed/fm-piano';
const bound = (n: number, knob: string, from = 'devices/faderfox') => bindingOf(from, { channel: 1, cc: n }, { to: PIANO, knob });

describe('a controller’s control bound to an instrument’s knob, on the setup (decision 129)', () => {
  it('reads a control change, and nothing else, as a control and a share', () => {
    expect(controlOf(cc(2, 74, 127), 'Faderfox')).toEqual({ control: { port: 'Faderfox', channel: 2, cc: 74 }, share: 1 });
    expect(controlOf(cc(1, 1, 0), 'p')?.share).toBe(0);
    expect(controlOf(cc(1, 123, 0), 'p')).toBeUndefined();
    expect(controlOf(new Uint8Array([0x90, 60, 100]), 'p')).toBeUndefined();
    expect(controlOf(new Uint8Array([0xf8]), 'p')).toBeUndefined();
  });

  it('gives a knob one control and a control one knob', () => {
    let b = withControl([], bound(74, 'tone'));
    b = withControl(b, bound(71, 'tone'));
    expect(b.map((x) => x.cc)).toEqual([71]);
    b = withControl(b, bound(71, 'decay'));
    expect(b.map((x) => x.knob)).toEqual(['decay']);
    b = withControl(b, bound(71, 'decay', 'devices/other'));
    expect(b).toHaveLength(1);
    b = withControl(b, bound(72, 'tone'));
    expect(controlFor(b, { to: PIANO, knob: 'tone' })?.cc).toBe(72);
    expect(withoutControl(b, { to: PIANO, knob: 'decay' }).map((x) => x.knob)).toEqual(['tone']);
    expect(controlsHeard(b, 'devices/other', { channel: 1, cc: 71 }).map((x) => x.knob)).toEqual(['decay']);
    expect(controlsHeard(b, 'devices/faderfox', { channel: 1, cc: 71 })).toEqual([]);
    expect(controlName(b[0]!, 'Faderfox')).toBe('CC 71 · ch 1 · Faderfox');
  });

  it('names a device’s voice by its page and its voice', () => {
    expect(targetOf('devices/ct#synth2')).toEqual({ to: 'devices/ct', voice: 'synth2' });
    expect(bindingOf('devices/k', { channel: 3, cc: 9 }, { to: 'devices/ct#synth2', knob: 'synth2_cutoff' })).toEqual({
      from: 'devices/k',
      channel: 3,
      cc: 9,
      to: 'devices/ct',
      voice: 'synth2',
      knob: 'synth2_cutoff',
    });
  });

  it('turns every voice on its instrument, whatever part each plays (the owner, 2026-12-09)', () => {
    const p = plainPerformance([
      { part: '0:1', to: PIANO },
      { part: '0:0', to: 'browser' },
      { part: '0:0', to: PIANO },
    ]);
    expect(voicesTurned(p, bound(74, 'tone'))).toEqual([0, 2]);
    expect(voicesTurned({ ...p, voicings: p.voicings.slice(1) }, bound(74, 'tone'))).toEqual([1]);
  });

  it('moves the bindings kept in this browser onto a setup, those of a port that is no device’s left', () => {
    const kept = keptBindingsOf({
      'scores/a': [{ part: '0:0', to: PIANO, knob: 'tone', control: { port: 'Faderfox', channel: 1, cc: 74 } }, { part: '0:0' }],
      'scores/b': [
        { part: '0:1', to: PIANO, knob: 'tone', control: { port: 'Faderfox', channel: 1, cc: 75 } },
        { part: '0:1', to: PIANO, knob: 'decay', control: { port: 'Unknown', channel: 1, cc: 1 } },
        { part: '0:1', to: PIANO, knob: 'decay', control: { port: 'Faderfox', channel: 17, cc: 1 } },
      ],
    });
    expect(kept).toHaveLength(3);
    const r = movedBindings([], kept, (port) => (port === 'Faderfox' ? 'devices/faderfox' : undefined));
    expect(r.controls).toEqual([bound(75, 'tone')]);
    expect(r.moved).toBe(2);
    expect(r.left.map((b) => b.port)).toEqual(['Unknown']);
    expect(keptBindingsOf('nope')).toEqual([]);
  });

  it('turns a knob moved at 30 Hz for 10 s one turn at a time, ending on its last value', async () => {
    const turned: number[] = [];
    let inFlight = 0;
    let most = 0;
    const push = latest(async (v: number) => {
      most = Math.max(most, ++inFlight);
      await new Promise((r) => setTimeout(r, 5));
      turned.push(v);
      inFlight--;
    });
    for (let i = 0; i < 300; i++) {
      push(i / 299);
      if (i % 3 === 0) await new Promise((r) => setTimeout(r, 1));
    }
    await new Promise((r) => setTimeout(r, 60));
    expect(most).toBe(1);
    expect(turned.at(-1)).toBe(1);
    expect(turned.length).toBeLessThan(300);
    expect([...turned].sort((a, b) => a - b)).toEqual(turned);
  });
});
