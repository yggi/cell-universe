// The pages the person has ticked, in the order ticked (decision 036): one selection for the app, cleared as the view
// changes, a subject of its own that providers offer actions for, wherever the ticks were made.
import type { LibraryPage } from '../core';
import { session } from './session.svelte';

class Selection {
  names = $state<string[]>([]);
  /** The ticked pages the library still has. */
  readonly pages = $derived(this.names.map((n) => session.library?.pages.get(n)).filter((p): p is LibraryPage => !!p));
  has = (name: string) => this.names.includes(name);
  set = (names: readonly string[]) => (this.names = [...new Set(names)]);
  add = (names: readonly string[]) => this.set([...this.names, ...names]);
  drop = (names: readonly string[]) => (this.names = this.names.filter((n) => !names.includes(n)));
  toggle = (name: string) => (this.has(name) ? this.drop([name]) : this.add([name]));
  clear = () => (this.names = []);
}
export const selection = new Selection();
