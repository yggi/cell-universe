/**
 * Lifted from Ghillermo/CIRCUIT-HACKS-RC tools/sd_app.html @ a8be982 (MIT): its `fwQuery`, `ctmState`, `ctmName`,
 * `Custom` and `xlSum`, ported and typed.
 *
 * Circuit Hacks as a firmware line on the Circuit Tracks' stock one (decision 225): everything the stock line does, the
 * same card and the same file protocol, and what the mod keeps in places the stock firmware doesn't read. Read in its
 * source, not yet run on the owner's unit, which runs it (cell-universe#60).
 *
 * - **Which build runs:** `F0 7D 43 54 00 23 <7 × 0> F7` is answered by `F0 7D 43 54 40 23 01 <6 ASCII> F7`, its marker
 *   (`RC6.01`). Stock, and a build older than Beta 5.47, say nothing, so silence is no answer to which of them it is.
 * - **An own-synth patch**, what MIDI 1 and 2 play where the mod's synths take them: the 172 bytes of padding after a
 *   bank's patch, `CTM1`, its parameters, the sum of bytes 4 to 39 at byte 40 and a name of 16 characters at 44; an
 *   8-operator FM one has a record of 224 bytes more, past the bank's eighth. As a file it is those bytes, `.ctm`.
 * - **A project** may be longer: after the stock's bytes `XLN1`, with more automation lanes for MIDI 1 and 2 and, at 8, the
 *   sum of those tracks' patterns as 32-bit words. Where the sum doesn't match the device drops the lanes, so a project
 *   edited here is summed again.
 */
import { BANK_BYTES, bankWith, paddingOf, PER_BANK, RECORD_BYTES } from '../../circuit/bank';
import { PROJECT_BYTES } from '../../circuit/pack';
import { NOTE_PATTERN, patternAt } from '../../circuit/project';
import { PATCH_BYTES } from '../../engines/circuit';
import type { Link } from '../sdk';

export const HACKS_LINE = 'circuit-hacks';
/** The layer a unit has that keeps own-synth patches beside a bank's. */
export const OWN_PATCHES = 'own-patches';

const HACKS = [0xf0, 0x7d, 0x43, 0x54] as const;
export const HACKS_QUERY = Uint8Array.of(...HACKS, 0x00, 0x23, 0, 0, 0, 0, 0, 0, 0, 0xf7);
const isHacksReply = (m: Uint8Array) => m.length >= 14 && HACKS.every((b, i) => m[i] === b) && m[4] === 0x40 && m[5] === 0x23;

/** The mod's build by its marker, as a release of its line; undefined where nothing answers. */
export async function readHacks(link: Link): Promise<string | undefined> {
  const m = await link.request(HACKS_QUERY, isHacksReply, 800);
  if (!m || m[6] !== 1) return undefined;
  const marker = String.fromCharCode(...m.subarray(7, 13))
    .replace(/[^\x21-\x7e]+/g, ' ')
    .trim()
    .replace(/[ @]+/g, '-');
  return marker ? `${HACKS_LINE}@${marker}` : undefined;
}

const PADDING = RECORD_BYTES - PATCH_BYTES;
const FM_RECORD = 224;
const NAME_AT = 44;
const starts = (b: Uint8Array, text: string, at = 0) => [...text].every((c, i) => b[at + i] === c.charCodeAt(0));

/** An own-synth patch of a bank: its name, whether its sum stands, and its bytes as a `.ctm` file has them. */
export interface OwnPatch {
  readonly name: string;
  readonly sound: boolean;
  readonly bytes: Uint8Array;
}

/** An own-synth patch's bytes read, or null where they hold none. */
export function readOwnPatch(bytes: Uint8Array): OwnPatch | null {
  if (bytes.length < PADDING || !starts(bytes, 'CTM1')) return null;
  const sum = bytes.subarray(4, 40).reduce((a, b) => a + b, 0) & 0xff;
  const name = bytes.subarray(NAME_AT, NAME_AT + 16);
  return { name: name.every((c) => c >= 32 && c < 127) ? String.fromCharCode(...name).trimEnd() : '', sound: sum === bytes[40], bytes };
}

/** A bank's eight own-synth patches, `null` where there is none. */
export const ownPatches = (bank: Uint8Array): (OwnPatch | null)[] =>
  Array.from({ length: PER_BANK }, (_, r) => {
    const padding = paddingOf(bank, r);
    const at = BANK_BYTES + RECORD_BYTES * r;
    const fm = bank.slice(at, at + FM_RECORD);
    if (fm.length < FM_RECORD || fm.every((b) => b === 0xff)) return readOwnPatch(padding);
    const both = new Uint8Array(PADDING + FM_RECORD);
    both.set(padding);
    both.set(fm, PADDING);
    return readOwnPatch(both);
  });

/** A bank with an own-synth patch beside its patch `r`, or none there; the patch itself stays. */
export function putOwnPatch(bank: Uint8Array | null, r: number, patch: Uint8Array | null): Uint8Array {
  const fm = patch && patch.length >= PADDING + FM_RECORD ? patch.slice(PADDING, PADDING + FM_RECORD) : null;
  const at = BANK_BYTES + RECORD_BYTES * r;
  const had = !!bank && bank.length > at;
  return bankWith(bank, [
    { at: RECORD_BYTES * r + PATCH_BYTES, bytes: patch ? patch.slice(0, PADDING) : new Uint8Array(PADDING).fill(0xff) },
    // (its FM record written where it has one, and cleared where the slot had another's)
    ...(fm || had ? [{ at, bytes: fm ?? new Uint8Array(FM_RECORD).fill(0xff) }] : []),
  ]);
}

/** A project summed again after an edit, where the mod keeps its lanes after it; any other as it is. */
export function summedProject(ncs: Uint8Array): Uint8Array {
  if (ncs.length < PROJECT_BYTES + 16 || !starts(ncs, 'XLN1', PROJECT_BYTES)) return ncs;
  const out = ncs.slice();
  const view = new DataView(out.buffer);
  const from = patternAt(2, 0);
  let sum = 0;
  for (let i = from; i < from + 16 * NOTE_PATTERN; i += 4) sum = (sum + view.getUint32(i, true)) >>> 0;
  view.setUint32(PROJECT_BYTES + 8, sum, true);
  return out;
}
