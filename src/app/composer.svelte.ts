// The composition being worked on, kept while the person moves between views; opened from a pack, a crate or ticked
// pages, its unsaved changes set aside only when the person says so.
import { addTo, newComposition, slotOf, type Composition, type LibraryPage } from '../core';
import { dialogs } from './dialogs.svelte';
import { route } from './route.svelte';
import { notify } from './notify.svelte';

class Composer {
  current = $state<Composition>(newComposition('New pack'));
  /** Whether it differs from what was last saved or opened. */
  dirty = $state(false);

  set(c: Composition, dirty = true): void {
    this.current = c;
    this.dirty = dirty;
  }
}

export const composer = new Composer();

/** Whether any of these pages fits a pack's slots: a WAV recording, a Circuit Tracks instrument or project. */
export const composable = (pages: readonly LibraryPage[]): boolean => pages.some((p) => !!slotOf(p));

/** Opens `c` in the composer, asking first when unsaved changes to another would be set aside. */
export async function openInComposer(c: Composition, dirty: boolean): Promise<boolean> {
  if (composer.dirty && composer.current.bundle !== c.bundle) {
    const yes = await dialogs.ask({
      title: 'Leave the pack being composed?',
      body: `${composer.current.title} has changes not saved; opening ${c.title} sets them aside.`,
      confirm: 'Open',
      danger: true,
    });
    if (!yes) return false;
  }
  if (composer.current.bundle !== c.bundle || !composer.dirty) composer.set(c, dirty);
  route.go('compose');
  return true;
}

/** A new pack of these pages, each in the next empty slot of its kind; what fits nowhere is said and left out. */
export async function composeFrom(title: string, pages: readonly LibraryPage[]): Promise<void> {
  const { composition, placed, left } = addTo(newComposition(title), pages);
  if (await openInComposer(composition, true))
    notify(`${placed} page${placed === 1 ? '' : 's'} placed in a new pack${left ? `; ${left} fit no slot and ${left === 1 ? 'was' : 'were'} left out` : ''}.`);
}
