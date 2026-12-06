/**
 * A MIDI message told in words (decision 027): webmidi's (`describeMessage`, at v0.17.0, its decision 016), which this
 * app first wrote here and gave to the family's MIDI layer; the names this app's code reads it by, and a trace's hex read
 * back to bytes.
 */
import { describeMessage, hexBytes, sysexMaker, type MessageWords } from '@yggi/webmidi/core';

export { isStream, noteName, type MessageKind } from '@yggi/webmidi/core';
export type Described = MessageWords;
export const describe = describeMessage;
export const hex = hexBytes;
/** A SysEx's maker, by its one- or three-byte ID. */
export const makerOf = sysexMaker;

export function fromHex(text: string): Uint8Array {
  const parts = text.trim().split(/\s+/).filter(Boolean);
  return Uint8Array.from(parts.map((p) => parseInt(p, 16)));
}
