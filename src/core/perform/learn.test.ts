import { describe, expect, it } from 'vitest';
import { plainPerformance } from './performance';
import { bindingsOf, controlName, controlOf, latest, voicesTurned, withBinding, withoutBinding, type KnobBinding } from './learn';

const cc = (channel: number, n: number, value: number) => new Uint8Array([0xb0 | (channel - 1), n, value]);
const bound = (cc: number, knob: string, port = 'Faderfox'): KnobBinding => ({ part: '0:0', to: 'instruments/seed/fm-piano', knob, control: { port, channel: 1, cc } });

describe('a controller knob bound to a performance knob (decision 115)', () => {
  it('reads a control change, and nothing else, as a control and a share', () => {
    expect(controlOf(cc(2, 74, 127), 'Faderfox')).toEqual({ control: { port: 'Faderfox', channel: 2, cc: 74 }, share: 1 });
    expect(controlOf(cc(1, 1, 0), 'p')?.share).toBe(0);
    expect(controlOf(new Uint8Array([0x90, 60, 100]), 'p')).toBeUndefined();
    expect(controlOf(new Uint8Array([0xf8]), 'p')).toBeUndefined();
  });

  it('gives a knob one control and a control one knob', () => {
    let b = withBinding([], bound(74, 'tone'));
    b = withBinding(b, bound(71, 'tone'));
    expect(b.map((x) => x.control.cc)).toEqual([71]);
    b = withBinding(b, bound(71, 'decay'));
    expect(b.map((x) => x.knob)).toEqual(['decay']);
    b = withBinding(b, bound(71, 'decay', 'Other'));
    expect(b).toHaveLength(1);
    b = withBinding(b, bound(72, 'tone'));
    expect(withoutBinding(b, b[0]!).map((x) => x.knob)).toEqual(['tone']);
  });

  it('turns every voice of its part on its instrument, wherever an edit moved them', () => {
    const p = plainPerformance([
      { part: '0:1', to: 'instruments/seed/fm-piano' },
      { part: '0:0', to: 'browser' },
      { part: '0:0', to: 'instruments/seed/fm-piano' },
    ]);
    expect(voicesTurned(p, bound(74, 'tone'))).toEqual([2]);
    expect(voicesTurned({ ...p, voicings: p.voicings.slice(1) }, bound(74, 'tone'))).toEqual([1]);
  });

  it('reads back what was kept, leaving out what is not whole', () => {
    const b = [bound(74, 'tone')];
    expect(bindingsOf(JSON.parse(JSON.stringify(b)))).toEqual(b);
    expect(bindingsOf([{ ...b[0], control: { port: 'p', channel: 17, cc: 1 } }, { part: '0:0' }, 3, null])).toEqual([]);
    expect(bindingsOf('nope')).toEqual([]);
    expect(controlName(b[0]!.control)).toBe('CC 74 · ch 1 · Faderfox');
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
