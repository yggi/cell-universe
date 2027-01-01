/**
 * A converter (decision 226, decision 010 generalised): how this computer renders a patch written for another engine,
 * by writing it as a voice of an engine it has. What it writes is a rendition: made from the page's file whenever it is
 * asked for, its master the file, never a page of the library. Pure.
 */

/** A parameter a rendition doesn't hold as the patch does, and why, in a phrase that follows its name. */
export interface Unheld {
  /** The parameter's id among its engine's (`osc1.Density`). */
  readonly field: string;
  readonly why: string;
}

/** A patch as a voice's text, and what became of each of its parameters: every one is in exactly one of the three. */
export interface Converted {
  readonly text: string;
  readonly kept: readonly string[];
  readonly approximated: readonly Unheld[];
  readonly dropped: readonly Unheld[];
}

/** What a rendition is made for, where it may be made for less than every key. */
export interface ConvertFor {
  /** The one key it is played at (a MIDI note), as a sample is: what follows the keyboard is then exact. */
  readonly key?: number;
}

export interface Converter {
  /** Its id: `circuit-cells`. */
  readonly id: string;
  /** Raised with any change to what it writes, so a rendition kept by its key is made again. */
  readonly version: number;
  /** The patch file's format it reads (an item's `format:`). */
  readonly format: string;
  /** The engine whose voice it writes. */
  readonly to: 'cells';
  readonly convert: (file: Uint8Array, at?: ConvertFor) => Converted | { readonly problem: string };
}

/** The key a rendition is known by: its source's hash, what made it and what it was made for. */
export const conversionKey = (c: Converter, hash: string, at: ConvertFor = {}): string => `${hash}|${c.id} ${c.version}|${c.to}${at.key === undefined ? '' : `|key ${at.key}`}`;

/** What a rendition doesn't hold, a line a reason: its words, and the parameters it is true of, in their order. */
export function byReason(list: readonly Unheld[]): readonly { readonly why: string; readonly fields: readonly string[] }[] {
  const out = new Map<string, string[]>();
  for (const u of list) out.set(u.why, [...(out.get(u.why) ?? []), u.field]);
  return [...out].map(([why, fields]) => ({ why, fields }));
}
