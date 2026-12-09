/**
 * A score's controllers and program changes on a device's voice (decision 132, cells' decision 125): a part's own, as
 * cells writes `ccN=` and `program=` into a piece's MIDI, sent on the voice's channel; what the performer sets on the
 * voice wins (a knob's controller, a picked patch over the score's program and bank); a controller that moves is thinned
 * to one message a sixteenth, its last, as a knob is (decision 117). Pure.
 */
import type { MidiControl } from '../midi/smf';
import { notesOfPart, type ScorePart } from '../midi/parts';

/** A control as sent: its tick in the score and its message on the voice's channel. */
export interface PartControl {
  readonly tick: number;
  readonly data: readonly number[];
}

const BANK = new Set([0, 32]);

/**
 * A part's controls for a voice on `channel` (1–16): those the performer's own messages (`performer`, its knobs and
 * patch as they are sent) don't set, a moving controller at most one a sixteenth of `ppq`.
 */
export function partControls(
  controls: readonly MidiControl[] | undefined,
  part: Pick<ScorePart, 'track' | 'channel'>,
  channel: number,
  ppq: number,
  performer: readonly (readonly number[])[] = [],
): PartControl[] {
  const own = new Set(performer.filter((m) => (m[0]! & 0xf0) === 0xb0).map((m) => m[1]!));
  const patch = performer.some((m) => (m[0]! & 0xf0) === 0xc0);
  const sixteenth = Math.max(1, ppq / 4);
  const out: PartControl[] = [];
  // (the last of each controller in each sixteenth: a key of controller and step, its place in `out`)
  const at = new Map<string, number>();
  for (const c of notesOfPart(controls ?? [], part)) {
    const kind = c.data[0]! & 0xf0;
    const data = [kind | (channel - 1), ...c.data.slice(1)];
    if (kind === 0xc0) {
      if (!patch) out.push({ tick: c.tick, data });
      continue;
    }
    const cc = c.data[1]!;
    if (own.has(cc) || (patch && BANK.has(cc))) continue;
    const key = `${cc} ${Math.floor(c.tick / sixteenth)}`;
    const i = at.get(key);
    // (a bank select is sent as it is, before its program: never thinned away)
    if (i !== undefined && !BANK.has(cc)) out[i] = { tick: out[i]!.tick, data };
    else at.set(key, out.push({ tick: c.tick, data }) - 1);
  }
  return out;
}

/** Whether a part's controls change the device's patch: a program change among them, asked for as a picked patch is (decision 119). */
export const changesPatch = (controls: readonly PartControl[]): boolean => controls.some((c) => (c.data[0]! & 0xf0) === 0xc0);
