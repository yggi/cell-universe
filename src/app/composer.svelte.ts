// The composition being worked on, kept while the person moves between views.
import { newComposition, type Composition } from '../core';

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
