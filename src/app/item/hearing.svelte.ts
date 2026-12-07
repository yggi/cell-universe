// A page heard from wherever it is shown (a pill, a card, a page's head): a recording's file, a MIDI score through the
// browser's voices, as the app's one playback (decisions 067 and 072): one at a time, the transport saying it, the same button
// stopping it, heard through the output the person chose.
import { isItem, type LibraryPage } from '../../core';
import { play as playWav } from '../audio';
import { isMidiScore, midiOf } from '../auditions.svelte';
import { notify } from '../notify.svelte';
import { fileOf } from '../page-file';
import { playback } from '../playback.svelte';
import { play as playNotes, timed } from '../player';

/** Whether a page can be heard as it is: a WAV recording, or a score kept as MIDI. */
export const audible = (p: LibraryPage | undefined): p is LibraryPage =>
  !!p && isItem(p) && !!p.attachment && ((p.kind === 'recording' && (p.format ?? 'wav') === 'wav') || isMidiScore(p));

export const hearing = {
  /** Whether this page is what plays now. */
  playing: (page: LibraryPage): boolean => playback.playing(page.name),

  /** Hear a page, or stop it when it is what plays. */
  async toggle(page: LibraryPage): Promise<void> {
    if (playback.playing(page.name)) return playback.stop();
    if (!audible(page)) return;
    const said = { key: page.name, title: page.title, page: page.name };
    try {
      if (page.kind === 'recording') await playWav(await fileOf(page), 0, said);
      else playNotes(timed(await midiOf(page as Parameters<typeof midiOf>[0]), 1, 0.5), undefined, said);
    } catch (e) {
      notify(`${page.title} can't be heard: ${e instanceof Error ? e.message : String(e)}`, 'warn');
    }
  },
};
