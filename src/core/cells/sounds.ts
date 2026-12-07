// The library's recordings handed to cells (decision 071, cells' decision 115): a piece's voice plays one by
// `s=sound(…)`, named by its bytes' hash, `sound(sha256:…)`, as a recording's page keeps it, or by a name, a recording's
// page's own (`sound(kick)` the recording `…/kick`, or titled so), where one recording alone has it; the bytes are the
// host's to hand in. What a piece names is found in its text, each name to a WAV of the library or why not. Pure.
import { readSoundRef } from '@yggi/cells';
import { isItem, isWav, type ItemPage, type LibraryPage } from '../format/library';
import { slug } from '../format/names';

/** What a text's `s=sound(…)` voices name, each once, as written inside the parentheses. */
export function soundRefsOf(text: string): string[] {
  return [...new Set([...text.matchAll(/\bs=sound\(\s*([^)\s]+)\s*\)/g)].map((m) => m[1]!))];
}

/** The recording a sound's name finds in the library, or why none does, in words. */
export function recordingFor(ref: string, pages: Iterable<LibraryPage>): ItemPage | { readonly problem: string } {
  const r = readSoundRef(ref);
  if (!r) return { problem: `sound(${ref}) names no recording: a hash, sha256:…, or a name` };
  if (r.kind === 'uri') return { problem: `sound(${ref}) is fetched from elsewhere, which this app doesn't do` };
  const recordings = [...pages].filter((p): p is ItemPage => isItem(p as ItemPage) && p.kind === 'recording');
  const found =
    r.kind === 'hash'
      ? recordings.filter((p) => p.hash === r.ref)
      : recordings.filter((p) => p.name.split('/').pop() === r.ref || slug(p.title, '') === r.ref || p.title === r.ref);
  if (!found.length) return { problem: `sound(${ref}) is no recording of the library` };
  // (one recording kept on two pages is one sound: the same hash)
  const one = r.kind === 'hash' ? found.slice(0, 1) : found;
  if (one.length > 1) return { problem: `sound(${ref}) names ${one.length} recordings (${one.map((p) => p.name).join(', ')}): name one by its hash` };
  const page = one[0]!;
  if (!isWav(page)) return { problem: `sound(${ref}) is ${page.name}, which isn't a WAV` };
  return page;
}
