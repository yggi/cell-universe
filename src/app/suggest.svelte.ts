// A recording's features and the tags they suggest (decision 033), measured in a worker when first asked and kept for
// the session by the file's hash, so a page opened again, or the batch pass after it, measures nothing twice.
import { isItem, isWav, suggestTags, type Features, type ItemPage, type LibraryPage, type Suggestion } from '../core';
import { measure } from '../web/features';
import { fileOf } from './page-file';
import { keepFeatures, keptFeatures } from './features-kept.svelte';

const kept = new Map<string, Promise<Features | undefined>>();

/** Whether a page is a recording whose file can be measured. */
export const measurable = (p: LibraryPage | undefined): p is ItemPage => !!p && isItem(p) && p.kind === 'recording' && !!p.attachment && isWav(p);

/** A recording's features, or undefined when its file can't be read or measured. */
export function featuresFor(page: ItemPage): Promise<Features | undefined> {
  const key = page.hash ?? page.name;
  let got = kept.get(key);
  if (!got) {
    const was = keptFeatures(page);
    got = was
      ? Promise.resolve(was)
      : (async () => {
          if (!page.attachment) return undefined;
          const r = await measure(await fileOf(page));
          if ('problem' in r) return (keepFeatures(page, undefined), undefined);
          keepFeatures(page, r.features, r.shade);
          return r.features;
        })().catch(() => {
          // a read or the worker failed, not the file: asked again next time
          kept.delete(key);
          return undefined;
        });
    kept.set(key, got);
  }
  return got;
}

/** The suggestions a page doesn't already carry. */
export const freshOf = (page: LibraryPage, s: readonly Suggestion[]) => s.filter((x) => !page.tags.includes(x.tag));

/** A guess at what a sound is, rather than a measure of it: left unticked in the batch pass. */
export const isGuess = (s: Suggestion) => s.why.startsWith('a guess');

export { suggestTags };

/** The batch pass over the recordings view, open or not. */
export const suggester = $state({ open: false });
