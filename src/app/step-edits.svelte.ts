// A drum score's steps changed and not saved (decision 118), by who plays it, for this visit: the score's view is made
// anew when the library changes, and they outlive it. `of` is the content of the file they changed: one since saved or
// read anew leaves them behind.
import { SvelteMap } from 'svelte/reactivity';

export interface StepEdit {
  readonly of: number;
  readonly bytes: Uint8Array;
}

export const stepEdits = new SvelteMap<string, StepEdit>();

/** A file's content, as a number: what an edit was made of. */
export const contentOf = (bytes: Uint8Array): number => bytes.reduce((h, b) => Math.imul(h ^ b, 16777619) >>> 0, 2166136261) + bytes.length * 2 ** 32;
