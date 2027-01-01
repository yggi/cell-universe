import { describe, expect, it } from 'vitest';
import { resolverOf } from '@yggi/cells/library';
import { EMPTY_LAYER } from '@yggi/cells/repository';
import { readMidi, secondsAt } from '../midi/smf';
import { midiIn } from './sections';

describe('a text of cells as a MIDI file (decision 223)', () => {
  it('is as long as it is asked, a rest at its end and a change of tempo in it', () => {
    const text =
      '&bar meter("4/4") step=&tempo\n&tempo step=40..240bpm * &pace\n&pace hold step=1m .4 .1\n&a step=4n 0 ~ ~ ~\n&t1 loop=C4 from ensemble_lead\n&out map=sample [&a * &t1]';
    const bytes = midiIn(text, 'Two bars', 6, { resolve: resolverOf(EMPTY_LAYER) });
    if ('problem' in bytes) throw new Error(bytes.problem);
    const file = readMidi(bytes);
    if ('problem' in file) throw new Error(file.problem);
    // (a bar at 120, one at 60)
    expect([file.notes.length, file.end / file.ppq, Math.round(secondsAt(file, file.end) * 1000) / 1000]).toEqual([2, 8, 6]);
  });
  it('is once round of a piece that loops, the rest it ends on in it (#520)', () => {
    const at = (text: string) => {
      const bytes = midiIn(text, 'x', undefined, { resolve: resolverOf(EMPTY_LAYER) });
      if ('problem' in bytes) throw new Error(bytes.problem);
      const file = readMidi(bytes);
      if ('problem' in file) throw new Error(file.problem);
      return [file.notes.length, Math.round(secondsAt(file, file.end) * 1000) / 1000, file.meters.length];
    };
    expect(at('&bar meter("4/4") step=120bpm\n&a step=4n 0 ~ 3 ~\n&t1 loop=C4 from ensemble_lead\n&out map=sample [&a * &t1]')[1]).toBe(2);
    // (no meter said of one that has none)
    expect(at('&a step=2 0 3 5 ~\n&t1 loop=C4 from ensemble_lead\n&out map=sample [&a * &t1]')).toEqual([3, 2, 0]);
  });
  it('is none where cells can’t read the text', () => {
    expect(midiIn('&a s=nothing( 0', 'x', 1)).toHaveProperty('problem');
  });
});
