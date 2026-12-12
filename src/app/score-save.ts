// A score's MIDI file saved as edited on its page (decision 118's steps, #235's notes on the roll): written in place where
// the page is the person's, its `hash` and facts as the new file reads, an Undo away; a seed's, or one with no attachment
// of its own, saved as a score of the person's under `dir`, its `source` the page it came from, then opened.
import { isSeed, madeScorePages, rewrittenScore, type ItemPage } from '../core';
import { sha256 } from '../web/codec';
import { change } from './changes.svelte';
import { route } from './route.svelte';
import { now, session } from './session.svelte';

/** Whether a score's file is saved in place: the person's own page, with its own attachment. */
export const savedInPlace = (page: ItemPage | undefined): boolean => !!page && !isSeed(page) && !!page.attachment;

export function saveScore(o: {
  readonly page: ItemPage;
  readonly bytes: Uint8Array;
  /** What is saved, said as it is: "its steps", "its notes". */
  readonly what: string;
  /** A copy's folder, title, prose and tags. */
  readonly copy: { readonly dir: string; readonly title: string; readonly about: string; readonly tags: readonly string[] };
  /** Once it is written: its edits are left behind. */
  readonly done: () => void;
}): void {
  const p = o.page;
  const mine = savedInPlace(p);
  let made = '';
  void change(
    mine ? `Saving ${p.title}’s ${o.what.replace(/^its /, '')}…` : 'Saving a score of your own…',
    async () => {
      if (mine) {
        const write = await rewrittenScore({ name: p.name, attachment: p.attachment! }, await session.textOf(p.name), o.bytes, sha256);
        if ('problem' in write) throw new Error(write.problem);
        return { say: `${p.title}: ${o.what} saved.`, write };
      }
      const pages = await madeScorePages({
        dir: o.copy.dir,
        title: o.copy.title,
        bytes: o.bytes,
        sha256,
        source: `[[${p.name}]]`,
        about: o.copy.about,
        taken: session.taken,
        added: now(),
        tags: o.copy.tags,
      });
      if ('problem' in pages) throw new Error(pages.problem);
      made = pages.name;
      return { say: `Saved ${pages.name}.`, write: pages.files };
    },
    {
      made: () => {
        o.done();
        if (made) setTimeout(() => route.go('scores', made));
      },
    },
  );
}
