// How the app lays itself out (decision 017, after 016): three panes, the library's tree, the open view and its context.
// A pane the screen has no room for slides in over the view as a drawer: the context below 1360 px (a 10-inch tablet
// in landscape keeps the tree beside the view), the tree too below 900 px (the tablet in portrait, a phone).
import { MediaQuery } from 'svelte/reactivity';

/** Room for the tree beside the view. */
export const treeFixed = new MediaQuery('(min-width: 900px)');

/** Room for the context too. */
export const contextFixed = new MediaQuery('(min-width: 1360px)');

/** A pane's width, dragged by its edge and kept in the browser between visits; a double click puts it back. */
class PaneWidth {
  current = $state(0);
  constructor(
    private readonly key: string,
    readonly initial: number,
    readonly min: number,
    readonly max: number,
  ) {
    let kept = NaN;
    try {
      kept = Number(globalThis.localStorage?.getItem(key));
    } catch {
      // storage refused: the width is only this visit's
    }
    this.current = Number.isFinite(kept) && kept > 0 ? this.clamp(kept) : initial;
  }
  clamp = (px: number): number => Math.round(Math.min(this.max, Math.max(this.min, px)));
  set(px: number): void {
    this.current = this.clamp(px);
    try {
      globalThis.localStorage?.setItem(this.key, String(this.current));
    } catch {
      // as above
    }
  }
  reset = (): void => this.set(this.initial);
}

/** The tree's width in px. */
export const treeWidth = new PaneWidth('cell-universe.tree-width', 288, 200, 560);

/** The context's width in px. */
export const contextWidth = new PaneWidth('cell-universe.context-width', 320, 240, 600);

export type { PaneWidth };
