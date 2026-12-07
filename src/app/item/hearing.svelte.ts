// A page heard from wherever it is shown (a pill, a card, a page's head): a recording's file, a MIDI score through the
// browser's voices; one at a time, the same button stopping it. Everything goes out through the app's one output
// (`audio.ts`), so it is heard where the person chose.
import { isItem, type LibraryPage } from '../../core';
import { play as playWav, stop as stopWav } from '../audio';
import { isMidiScore, midiOf } from '../auditions.svelte';
import { notify } from '../notify.svelte';
import { fileOf } from '../page-file';
import { play as playNotes, timed } from '../player';

/** Whether a page can be heard as it is: a WAV recording, or a score kept as MIDI. */
export const audible = (p: LibraryPage | undefined): p is LibraryPage =>
  !!p && isItem(p) && !!p.attachment && ((p.kind === 'recording' && (p.format ?? 'wav') === 'wav') || isMidiScore(p));

class Hearing {
  /** The page sounding, by name, or null. */
  name = $state<string | null>(null);
  #stop: (() => void) | null = null;
  #call = 0;

  /** Hear a page, or stop it when it is the one sounding. */
  async toggle(page: LibraryPage): Promise<void> {
    const was = this.name;
    this.stop();
    if (was === page.name || !audible(page)) return;
    const call = ++this.#call;
    this.name = page.name;
    const done = () => call === this.#call && (this.name = null);
    try {
      if (page.kind === 'recording') {
        const p = await playWav(await fileOf(page));
        if (call !== this.#call) return;
        this.#stop = stopWav;
        void (p ? p.ended.then(done) : done());
      } else {
        const file = await midiOf(page as Parameters<typeof midiOf>[0]);
        if (call !== this.#call) return;
        const p = playNotes(timed(file, 1, 0.5));
        this.#stop = () => p.stop();
        void p.ended.then(done);
      }
    } catch (e) {
      done();
      notify(`${page.title} can't be heard: ${e instanceof Error ? e.message : String(e)}`, 'warn');
    }
  }

  stop(): void {
    this.#call++;
    this.#stop?.();
    this.#stop = null;
    this.name = null;
  }
}

export const hearing = new Hearing();
