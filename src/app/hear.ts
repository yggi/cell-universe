// A recording heard as a device would play it (decision 010): its rendition for the target, made if it is not kept, and
// what was made said as a notice. Offered by each driver whose device has a target.
import { isItem, type LibraryPage, type Target } from '../core';
import { renditionOf } from '../web/renditions';
import { play } from './audio';
import { notify } from './notify.svelte';
import { session } from './session.svelte';

export async function hearAs(page: LibraryPage, target: Target): Promise<void> {
  if (!isItem(page) || !session.store) return;
  const r = await renditionOf(session.store, page, target);
  if ('problem' in r) return void notify(r.problem, 'warn');
  notify(r.made ? `A rendition at ${target.rate} Hz${r.clipped ? `, ${r.clipped} samples clipped` : ''}.` : `Its own file already fits ${target.rate} Hz mono 16-bit.`);
  await play(r.wav, 0, { key: `${page.name}@${target.rate}`, title: page.title, page: page.name, through: `as ${target.rate} Hz mono`, kind: 'render' });
}
