/**
 * A Circuit Tracks synth patch: 340 bytes, carried in one SysEx message.
 *
 * Novation's Circuit Tracks Programmer's Reference Guide v3, pp. 13–15 (read): bytes 0–15 the name (ASCII), 16 the
 * category, 17 the genre, 32–123 the parameters, 124–203 the mod matrix (20 × 4), 204–339 the macros (8 × 17).
 * "Replace Current Patch" is `F0 00 20 29 01 64 00 <synth 0|1> 00 <340> F7`, 350 bytes: the form a pack's files use
 * (spiffomatic64/circuit-tracks-to-og @ 14290fa, GuinanNo1/RosettaGM @ 7a0edce, both read). Some packs hold a 352-byte
 * form, `F0 00 20 29 01 64 01 <a> <b> <c> 00 <340> F7` (FalseP0sitiv3/Circuit-Toolz `sysex.js` @ 06247d7, read), which
 * is read here and never written.
 */

/**
 * A patch's category, by its byte 16, as Novation Components names them (Ghillermo/CIRCUIT-HACKS-RC tools/sd_app.html,
 * lines 142–150, @ a79a2df, read): 0 none, 14 voice.
 */
export const CATEGORIES = ['None', 'Arp', 'Bass', 'Bell', 'Classic', 'Drum', 'Keyboard', 'Lead', 'Movement', 'Pad', 'Poly', 'SFX', 'String', 'User', 'Voc'] as const;

/** A category's name, or undefined for a number Components doesn't name. */
export const categoryName = (category: number): string | undefined => CATEGORIES[category];

export const PATCH_BYTES = 340;
/** The start of every Circuit Tracks SysEx message: F0, Novation's id 00 20 29, the product type 01 64. */
export const NOVATION = [0xf0, 0x00, 0x20, 0x29, 0x01, 0x64] as const;

/** A patch read: its 340 bytes, and what they say of themselves. */
export interface CircuitPatch {
  readonly body: Uint8Array;
  readonly name: string;
  /** Its category, a number; `CATEGORIES` names it. */
  readonly category: number;
  readonly genre: number;
}

/** A patch's 340 bytes from its SysEx message, either form, or why it isn't one. */
export function readPatchSysex(bytes: Uint8Array): CircuitPatch | { readonly problem: string } {
  if (!NOVATION.every((b, i) => bytes[i] === b)) return { problem: 'not a Circuit Tracks patch: no Novation header F0 00 20 29 01 64' };
  if (bytes[bytes.length - 1] !== 0xf7) return { problem: 'the message does not end in F7' };
  let start: number;
  if (bytes.length === 350 && bytes[6] === 0x00 && bytes[8] === 0x00) start = 9;
  else if (bytes.length === 352 && bytes[6] === 0x01 && bytes[10] === 0x00) start = 11;
  else return { problem: `${bytes.length} bytes: a patch message is 350 (Replace Current Patch) or 352` };
  return patchOf(bytes.slice(start, start + PATCH_BYTES));
}

/** What a patch's bytes say of themselves. */
export function patchOf(body: Uint8Array): CircuitPatch | { readonly problem: string } {
  if (body.length !== PATCH_BYTES) return { problem: `${body.length} bytes: a patch is ${PATCH_BYTES}` };
  const bad = body.findIndex((b) => b > 0x7f);
  if (bad >= 0) return { problem: `byte ${bad} is ${body[bad]}: a patch's bytes are 7-bit` };
  const name = String.fromCharCode(...body.subarray(0, 16)).replace(/[\0 ]+$/, '');
  return { body, name, category: body[16]!, genre: body[17]! };
}

/** The 350-byte "Replace Current Patch" message of a patch, for synth 1 (0) or 2 (1): a pack's file, or RAM only on the device. */
export function patchSysex(body: Uint8Array, synth: 0 | 1 = 0): Uint8Array {
  if (body.length !== PATCH_BYTES) throw new RangeError(`a patch is ${PATCH_BYTES} bytes, not ${body.length}`);
  const out = new Uint8Array(350);
  out.set([...NOVATION, 0x00, synth, 0x00]);
  out.set(body, 9);
  out[349] = 0xf7;
  return out;
}

/**
 * Whether two patches sound the same: every byte but the name's first 16 (cell-universe#220). Category and genre (bytes 16
 * and 17) are compared too: they sound nothing, but a page that differs in them is another page of the person's.
 */
export const sameSound = (a: Uint8Array, b: Uint8Array): boolean => a.length === PATCH_BYTES && b.length === PATCH_BYTES && a.every((x, i) => i < 16 || x === b[i]);

/** The most patch pages a synth's patch is compared with by sound when no page's file is its exact bytes (#220). */
export const SOUND_MATCH_LIMIT = 200;

/**
 * The candidate whose patch is `body` exactly, name and all, else the first of `candidates` that sounds as `body` does,
 * in their order; none where there are more than `limit` to compare, `over` then saying how many there were.
 */
export function soundMatch<T extends { readonly body: Uint8Array }>(
  body: Uint8Array,
  candidates: readonly T[],
  limit = SOUND_MATCH_LIMIT,
): { readonly match?: T; readonly over?: number } {
  if (candidates.length > limit) return { over: candidates.length };
  const match = candidates.find((c) => c.body.length === body.length && c.body.every((x, i) => x === body[i])) ?? candidates.find((c) => sameSound(body, c.body));
  return match ? { match } : {};
}
