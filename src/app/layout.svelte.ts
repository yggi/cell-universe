// How the app lays itself out (decision 017, after 016): three panes, the library's tree, the open view and its context.
// A pane the screen has no room for slides in over the view as a drawer: the context below 1360 px (a 10-inch tablet
// in landscape keeps the tree beside the view), the tree too below 900 px (the tablet in portrait, a phone).
import { MediaQuery } from 'svelte/reactivity';

/** Room for the tree beside the view. */
export const treeFixed = new MediaQuery('(min-width: 900px)');

/** Room for the context too. */
export const contextFixed = new MediaQuery('(min-width: 1360px)');
