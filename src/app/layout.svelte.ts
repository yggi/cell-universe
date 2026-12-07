// How the app lays itself out (decision 017, after 016): three panes, the library's tree, the open view and its context.
// A pane the screen has no room for slides in over the view as a drawer: both below 900 px (the tablet in portrait, a
// phone); above it the tree and the side pane stand beside the view, each sized by its splitter (decision 076).
import { MediaQuery } from 'svelte/reactivity';
import { keepText, keptText } from './kept';

/** Room for the tree beside the view. */
export const treeFixed = new MediaQuery('(min-width: 900px)');

/** Room for the side pane too: the same as the tree's, so it stands and is dragged as the tree is, never a modal drawer beside a standing tree. */
export const contextFixed = treeFixed;

/** A pane's width, dragged by its edge and kept in the browser between visits; a double click puts it back. */
class PaneWidth {
  current = $state(0);
  constructor(
    private readonly key: string,
    readonly initial: number,
    readonly min: number,
    readonly max: number,
  ) {
    const kept = Number(keptText(key));
    this.current = Number.isFinite(kept) && kept > 0 ? this.clamp(kept) : initial;
  }
  clamp = (px: number): number => Math.round(Math.min(this.max, Math.max(this.min, px)));
  set(px: number): void {
    this.current = this.clamp(px);
    keepText(this.key, String(this.current));
  }
  reset = (): void => this.set(this.initial);
}

/** The tree's width in px. */
export const treeWidth = new PaneWidth('tree-width', 288, 200, 560);

/** The context's width in px. */
export const contextWidth = new PaneWidth('context-width', 320, 240, 600);

export type { PaneWidth };
