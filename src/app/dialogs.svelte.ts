// The app's dialogs (decision 026): the ui layer's (`src/ui/dialogs.svelte.ts`), and pages picked from the library as a
// kind of the app's own, drawn by `PagePick.svelte`.
import type { LibraryPage } from '../core';
import { Dialogs, type AskOptions } from '../ui/dialogs.svelte';

export interface PickOptions extends AskOptions {
  /** Which pages may be picked; the rest are not listed. */
  readonly fits?: (page: LibraryPage) => boolean;
  readonly multiple?: boolean;
  /** Pages already where they would go: shown ticked and not picked again. */
  readonly already?: readonly string[];
}

class LibraryDialogs extends Dialogs {
  /** Pages picked from the library, by name, or null. */
  pick(o: PickOptions): Promise<string[] | null> {
    return this.custom<string[]>({ ...o, kind: 'pick', wide: true });
  }
}

export const dialogs = new LibraryDialogs();
