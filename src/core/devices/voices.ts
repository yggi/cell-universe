/**
 * Where a device plays a score's notes (decision 068): a driver's voices, each a part of its remote control on the
 * channel set for it, what it is (a voice that plays pitches, drums whose keys are its pads, or a track that only sends its
 * notes on to other gear), and, for drums, which of its keys a General MIDI drum note plays. An audition, a score played
 * and a performance send notes through one; nothing a voice sends changes what the device keeps (notes only, decision 020).
 * Pure.
 */
import { channelsOf, type RemoteControl } from './remote-control';

export interface DeviceVoice {
  /** The part's id (`synth1`), or the part's and a choice within it (`ep133:A`). */
  readonly id: string;
  /** What it is called on the device: `Synth 1`, `Group A`. */
  readonly label: string;
  /** The remote control's part it plays on. */
  readonly part: string;
  /** Its MIDI channel now, 1–16. */
  readonly channel: number;
  /** Pitches; drums on their keys; or notes passed on, sounding only on what its MIDI out reaches. */
  readonly role: 'pitched' | 'drums' | 'passed';
  /** For one passed on: the jack's stream its notes leave by (`midi-out.midi.out`), so what a cable there reaches is played through it (decision 213). */
  readonly sentTo?: string;
  /** What a person should know before choosing it, in a line. */
  readonly about: string;
  /** Where its notes are documented. */
  readonly seen: string;
  /** For drums: the key here that a General MIDI drum note plays (35–81), or undefined where none does. */
  readonly drum?: (key: number) => number | undefined;
  /** For drums: its keys, by what is printed on the device, lowest first. */
  readonly pads?: readonly { readonly key: number; readonly label: string }[];
}

/** The voices of a remote control on the channels given; none where the driver declares none. */
export function voicesOf(control: Pick<RemoteControl, 'parts' | 'voices'> | undefined, given: Readonly<Record<string, unknown>> = {}): DeviceVoice[] {
  if (!control?.voices) return [];
  return [...control.voices(channelsOf(control, given))];
}

/** General MIDI's drum families (Level 1 Percussion Key Map): which a drum note is, for a device with fewer drums than GM. */
export function gmFamily(key: number): 'kick' | 'snare' | 'hat' | 'other' {
  if (key === 35 || key === 36) return 'kick';
  if (key === 37 || key === 38 || key === 39 || key === 40) return 'snare'; // side stick, snares and the clap
  if (key === 42 || key === 44 || key === 46) return 'hat'; // closed, pedal and open
  return 'other';
}

/** A score's notes for a voice: on its channel, its drums mapped to its keys (a note with none dropped), pitches as they are. */
export function forVoice<N extends { readonly key: number; readonly channel: number }>(notes: readonly N[], voice: Pick<DeviceVoice, 'channel' | 'role' | 'drum'>): N[] {
  const out: N[] = [];
  for (const n of notes) {
    const key = voice.role === 'drums' && voice.drum ? voice.drum(n.key) : n.key;
    if (key === undefined || key < 0 || key > 127) continue;
    out.push({ ...n, key, channel: voice.channel - 1 });
  }
  return out;
}
