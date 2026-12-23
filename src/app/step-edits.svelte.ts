// A drum score's steps changed and not saved (decision 118), by who plays it, kept in this browser (decision 201): the score's view is made
// anew when the library changes, and they outlive it. `of` is the content of the file they changed: one since saved or
// read anew leaves them behind.
import { SvelteMap } from 'svelte/reactivity';
import { drafts } from './drafts.svelte';

export interface StepEdit {
  readonly of: number;
  readonly bytes: Uint8Array;
}

const bytesOf = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const b64Of = (bytes: Uint8Array) => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''));
/** Where an edit is held among the drafts' states (decision 201): by who plays it. */
const HELD_AS = '#its steps';
const OLD = 'cell-universe.step-edits';

/** The edits, held in this browser as the drafts hold a page's state, till saved or reverted (decision 201: a draft outlives a reload). */
class KeptEdits extends SvelteMap<string, StepEdit> {
  constructor() {
    super();
    for (const h of drafts.heldAll<string>(HELD_AS)) super.set(h.key.slice(0, -HELD_AS.length), { of: Number(h.of), bytes: bytesOf(h.value) });
    // (those this browser kept on a key of their own before, held as the drafts hold them once)
    try {
      const old = JSON.parse(globalThis.localStorage?.getItem(OLD) ?? 'null') as Record<string, { of: number; bytes: string }> | null;
      for (const [k, v] of Object.entries(old ?? {})) this.set(k, { of: v.of, bytes: bytesOf(v.bytes) });
      globalThis.localStorage?.removeItem(OLD);
    } catch {
      // (unreadable: left behind)
    }
  }
  override set(k: string, v: StepEdit): this {
    super.set(k, v);
    drafts.hold(k + HELD_AS, String(v.of), b64Of(v.bytes));
    return this;
  }
  override delete(k: string): boolean {
    const was = super.delete(k);
    if (was) drafts.hold(k + HELD_AS, '', undefined);
    return was;
  }
}

export const stepEdits = new KeptEdits();

/** A file's content, as a number: what an edit was made of. */
export const contentOf = (bytes: Uint8Array): number => bytes.reduce((h, b) => Math.imul(h ^ b, 16777619) >>> 0, 2166136261) + bytes.length * 2 ** 32;
