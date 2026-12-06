// A page's file, wherever it is kept: the library's from its home, a remote repository's fetched from its space on demand
// and kept (decision 058, ./remotes.svelte.ts); every block that hears, draws or reads a page's file asks here.
import { attachmentPath } from '../core';
import { readBytes } from '../web/store';
import { remotes } from './remotes.svelte';
import { session } from './session.svelte';

/** A page's attachment, as bytes. */
export function fileOf(page: { readonly name: string; readonly title: string; readonly attachment?: string }): Promise<Uint8Array> {
  if (!page.attachment) return Promise.reject(new Error(`${page.title} has no file`));
  if (remotes.has(page.name)) return remotes.file(page.name, page.attachment);
  if (!session.store) return Promise.reject(new Error('The library isn’t open'));
  return readBytes(session.store, attachmentPath(page.name, page.attachment));
}
