// A page's file, wherever it is kept: the library's from its home, a remote repository's fetched from its space on demand
// and kept (decision 058, ./remotes.svelte.ts), an attachment the library's backend left in its space likewise (decision
// 060, the store's fallback); every block that hears, draws or reads a page's file asks here.
import { attachmentPath } from '../core';
import { readBytes } from '../web/store';
import { remotes } from './remotes.svelte';
import { session } from './session.svelte';

/**
 * A page's attachment, as bytes. With `fetch` false only what is at hand is read: a list's small pictures wait for a
 * file someone wanted, and never fetch a whole library's recordings to draw them.
 */
export function fileOf(page: { readonly name: string; readonly title: string; readonly attachment?: string }, fetch = true): Promise<Uint8Array> {
  if (!page.attachment) return Promise.reject(new Error(`${page.title} has no file`));
  if (remotes.has(page.name)) return fetch ? remotes.file(page.name, page.attachment) : Promise.reject(new Error(`${page.title}'s file is in its space`));
  const store = session.store;
  if (!store) return Promise.reject(new Error('The library isn’t open'));
  return readBytes(fetch ? store : { label: store.label, root: store.root }, attachmentPath(page.name, page.attachment));
}
