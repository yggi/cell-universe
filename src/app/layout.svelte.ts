// How the app lays itself out (decision 002's surfaces, decision 016): the sidebar on a wide screen, a drawer on a
// narrow one; a page opened beside its list on the desktop, sliding over it on a tablet or a phone. A touch screen up to
// 1400 px wide (a 10-inch tablet in landscape) slides too, a mouse at the same width keeps three columns.
import { MediaQuery } from 'svelte/reactivity';

/** Wide enough for the sidebar. */
export const sidebar = new MediaQuery('(min-width: 1101px)');

/** The open page slides over its list, as a sheet. */
export const sheet = new MediaQuery('(max-width: 1100px), (pointer: coarse) and (max-width: 1400px)');
