// A recording's outline for its icon (decision 023): read from its WAV once, when the icon is first seen, two at a time,
// and kept in this browser by the file's hash, so a list of a thousand samples draws without reading them again.
import { SvelteMap } from 'svelte/reactivity';
import { attachmentPath, decodeWav, isItem, outline, type LibraryPage } from '../core';
import { readBytes } from '../web/store';
import { session } from './session.svelte';

export const COLUMNS = 24;
const KEY = 'cell-universe.waveicons';
const MAX_KEPT = 3000;

/** By the file's hash: its outline, or null when it couldn't be read. */
const outlines = new SvelteMap<string, Uint8Array | null>();
const kept: Record<string, string> = (() => {
  try {
    return JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '{}') ?? {};
  } catch {
    return {};
  }
})();
for (const [hash, b64] of Object.entries(kept))
  outlines.set(
    hash,
    Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)),
  );

let saving: ReturnType<typeof setTimeout> | undefined;
function keep(hash: string, o: Uint8Array): void {
  kept[hash] = btoa(String.fromCharCode(...o));
  clearTimeout(saving);
  saving = setTimeout(() => {
    const keys = Object.keys(kept);
    for (const k of keys.slice(0, Math.max(0, keys.length - MAX_KEPT))) delete kept[k];
    try {
      globalThis.localStorage?.setItem(KEY, JSON.stringify(kept));
    } catch {
      // kept for this visit
    }
  }, 1000);
}

/** Whether a page has a waveform to draw: a recording with a WAV beside it. */
export const hasWave = (page: LibraryPage): boolean => page.kind === 'recording' && isItem(page) && !!page.attachment && !!page.hash && (page.format ?? 'wav') === 'wav';

const queue: LibraryPage[] = [];
const asked = new Set<string>();
let running = 0;

async function next(): Promise<void> {
  if (running >= 2) return;
  const page = queue.shift();
  if (!page || !isItem(page) || !session.store) return;
  running++;
  try {
    const decoded = decodeWav(await readBytes(session.store, attachmentPath(page.name, page.attachment!)));
    const o = 'problem' in decoded ? null : outline(decoded.channels, COLUMNS);
    outlines.set(page.hash!, o);
    if (o) keep(page.hash!, o);
  } catch {
    outlines.set(page.hash!, null);
  } finally {
    running--;
    void next();
  }
}

/** A page's outline when it is known; asks for it otherwise (undefined until it is read). */
export function outlineOf(page: LibraryPage): Uint8Array | null | undefined {
  if (!hasWave(page) || !isItem(page)) return null;
  const o = outlines.get(page.hash!);
  if (o !== undefined) return o;
  if (!asked.has(page.hash!)) {
    asked.add(page.hash!);
    queue.push(page);
    queueMicrotask(() => void next());
  }
  return undefined;
}
