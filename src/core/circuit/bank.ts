/**
 * Lifted from Ghillermo/CIRCUIT-HACKS-RC tools/sd_app.html @ a8be982 (MIT): its `recordOf`, `writeBank` and `Nova`,
 * ported and typed.
 *
 * A patch bank as a Circuit Tracks keeps it (`NN_PATCHBANK.cpb`, decision 225): 8 records of 512 bytes, a patch the first
 * 340 of its record. The 172 after it, and whatever follows the eighth record, are padding to the stock firmware; a
 * firmware built on it may keep its own there, so a patch put in a bank leaves every other byte as it was. A record the
 * device leaves empty is `FF` throughout.
 */
import { PATCH_BYTES, patchOf, type CircuitPatch } from '../engines/circuit';

export const RECORD_BYTES = 512;
export const PER_BANK = 8;
export const BANK_BYTES = RECORD_BYTES * PER_BANK;

const isEmpty = (b: Uint8Array) => b.subarray(0, 16).every((x) => x === 0xff);

/** The bank's record `r` as it stands; its bytes past the file's end `FF`, as the device leaves what is empty. */
function record(bank: Uint8Array, r: number): Uint8Array {
  const out = new Uint8Array(RECORD_BYTES).fill(0xff);
  out.set(bank.subarray(RECORD_BYTES * r, RECORD_BYTES * (r + 1)));
  return out;
}

/** A bank's eight patches, `null` where a record is empty or holds none this reads. */
export const bankPatches = (bank: Uint8Array): (CircuitPatch | null)[] =>
  Array.from({ length: PER_BANK }, (_, r) => {
    const b = record(bank, r).slice(0, PATCH_BYTES);
    const p = isEmpty(b) ? null : patchOf(b);
    return p && 'problem' in p ? null : p;
  });

/** Bytes put in a bank, all others as they were; a bank that isn't there yet is empty. */
export function bankWith(bank: Uint8Array | null, parts: readonly { readonly at: number; readonly bytes: Uint8Array }[]): Uint8Array {
  const out = new Uint8Array(Math.max(BANK_BYTES, bank?.length ?? 0, ...parts.map((p) => p.at + p.bytes.length))).fill(0xff);
  if (bank) out.set(bank);
  for (const p of parts) out.set(p.bytes, p.at);
  return out;
}

/** A bank with a patch in its record `r`, or none there, its padding kept. */
export const putPatch = (bank: Uint8Array | null, r: number, patch: Uint8Array | null): Uint8Array =>
  bankWith(bank, [{ at: RECORD_BYTES * r, bytes: patch ? patch.subarray(0, PATCH_BYTES) : new Uint8Array(PATCH_BYTES).fill(0xff) }]);

/** What a record holds past its patch: 172 bytes the stock firmware doesn't read. */
export const paddingOf = (bank: Uint8Array, r: number): Uint8Array => record(bank, r).slice(PATCH_BYTES);
