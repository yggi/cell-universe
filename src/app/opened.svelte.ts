// The open page's file (decision 037): read once as the page opens, for every block that shows it (a recording's editor,
// a score, a trace, a patch's readout); a recording's kept peaks first, so its waveform is drawn before its file arrives
// (decision 030).
import { attachmentPath, isItem, isWav, type LibraryPage, type Peaks } from '../core';
import { keptPeaks } from '../web/peaks';
import { readBytes } from '../web/store';
import { session } from './session.svelte';

class Opened {
  page = $state.raw<LibraryPage | undefined>();
  file = $state.raw<Uint8Array | null>(null);
  peaks = $state.raw<Peaks | undefined>();
  /** Why its file could not be read, or what was last said of it. */
  note = $state('');

  /** Read a page's file, as it opens; a read for a page no longer open is let go. */
  follow(p: LibraryPage): void {
    this.page = p;
    this.file = null;
    this.peaks = undefined;
    this.note = '';
    if (!session.store || !isItem(p) || !p.attachment) return;
    if (isWav(p) && p.hash)
      void keptPeaks(session.store, p.hash).then((k) => {
        if (p === this.page && !this.file) this.peaks = k;
      });
    readBytes(session.store, attachmentPath(p.name, p.attachment))
      .then((b) => {
        if (p === this.page) this.file = b;
      })
      .catch((e: unknown) => {
        if (p === this.page) this.note = `Its file could not be read: ${e instanceof Error ? e.message : String(e)}`;
      });
  }
}
export const opened = new Opened();
