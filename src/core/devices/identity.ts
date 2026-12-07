/**
 * The MIDI 1.0 Universal Device Inquiry (non-real-time, sub-ID 06 01) and its reply (06 02): the manufacturer's id
 * (one byte, or three when the first is 00), a family and a model (two bytes each, LSB first) and four bytes of version.
 * Sent automatically only to a device whose driver has seen it answered (decision 013); the generic driver sends it on the person's Read alone (decision 081).
 */

export const INQUIRY = Uint8Array.from([0xf0, 0x7e, 0x7f, 0x06, 0x01, 0xf7]);

export interface Identity {
  readonly manufacturer: readonly number[];
  readonly family: number;
  readonly model: number;
  readonly version: readonly number[];
}

export const isIdentityReply = (b: Uint8Array): boolean => b.length >= 15 && b[0] === 0xf0 && b[1] === 0x7e && b[3] === 0x06 && b[4] === 0x02;

export function readIdentity(b: Uint8Array): Identity | null {
  if (!isIdentityReply(b)) return null;
  let at = 5;
  const manufacturer = b[at] === 0 ? [...b.subarray(at, at + 3)] : [b[at]!];
  at += manufacturer.length;
  if (b.length < at + 9) return null;
  return {
    manufacturer,
    family: b[at]! | (b[at + 1]! << 7),
    model: b[at + 2]! | (b[at + 3]! << 7),
    version: [...b.subarray(at + 4, at + 8)],
  };
}

const hex = (bytes: readonly number[]) => bytes.map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' ');

export function identityFacts(id: Identity): { label: string; value: string }[] {
  return [
    { label: 'Manufacturer id', value: hex(id.manufacturer) },
    { label: 'Family · model', value: `${id.family} · ${id.model}` },
    { label: 'Version bytes', value: hex(id.version) },
  ];
}
