// The library's recordings a cells text's voices name, fetched to hand to cells' worker (decision 071): each
// `s=sound(…)` found to a WAV of the library by its hash or its name, its file read as any page's is; one that isn't
// found is said, and cells plays it silent.
import { recordingFor, soundRefsOf } from '../core/cells/sounds';
import type { Sounds } from '../web/cells/client';
import { fileOf } from './page-file';
import { everyPage } from './remotes.svelte';

/** What a text's voices name, as cells' worker takes them, and what isn't there, in words. */
export async function soundsFor(text: string): Promise<{ readonly sounds: Sounds; readonly problems: readonly string[] }> {
  const refs = soundRefsOf(text);
  if (!refs.length) return { sounds: {}, problems: [] };
  const pages = everyPage();
  const sounds: Record<string, Uint8Array> = {};
  const problems: string[] = [];
  for (const ref of refs) {
    const found = recordingFor(ref, pages);
    if ('problem' in found) {
      problems.push(found.problem);
      continue;
    }
    try {
      sounds[ref] = await fileOf(found);
    } catch (e) {
      problems.push(`sound(${ref}), ${found.name}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return { sounds, problems };
}
