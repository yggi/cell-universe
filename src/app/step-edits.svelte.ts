// A drum score's steps changed and not saved (decision 118), by who plays it, kept in this browser (decision 201): the score's view is made
// anew when the library changes, and they outlive it. `of` is the content of the file they changed: one since saved or
// read anew leaves them behind.
import { SvelteMap } from 'svelte/reactivity';

export interface StepEdit {
  readonly of: number;
  readonly bytes: Uint8Array;
}

const KEPT = 'cell-universe.step-edits';
const bytesOf = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const b64Of = (bytes: Uint8Array) => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''));

/** The edits, kept in this browser as they change till saved or reverted (decision 201: a draft outlives a reload). */
class KeptEdits extends SvelteMap<string, StepEdit> {
  constructor() {
    super();
    try {
      const kept = JSON.parse(globalThis.localStorage?.getItem(KEPT) ?? '{}') as Record<string, { of: number; bytes: string }>;
      for (const [k, v] of Object.entries(kept)) super.set(k, { of: v.of, bytes: bytesOf(v.bytes) });
    } catch {
      // (none kept, or unreadable: none)
    }
  }
  #keep(): void {
    try {
      const all = Object.fromEntries([...super.entries()].map(([k, v]) => [k, { of: v.of, bytes: b64Of(v.bytes) }]));
      globalThis.localStorage?.setItem(KEPT, JSON.stringify(all));
    } catch {
      // (a full storage keeps them for the visit alone)
    }
  }
  override set(k: string, v: StepEdit): this {
    super.set(k, v);
    this.#keep();
    return this;
  }
  override delete(k: string): boolean {
    const was = super.delete(k);
    if (was) this.#keep();
    return was;
  }
}

export const stepEdits = new KeptEdits();

/** A file's content, as a number: what an edit was made of. */
export const contentOf = (bytes: Uint8Array): number => bytes.reduce((h, b) => Math.imul(h ^ b, 16777619) >>> 0, 2166136261) + bytes.length * 2 ** 32;
