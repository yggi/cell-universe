// What pages dropped on a subject do (decision 038): a crate takes them as members, a bundle one may edit puts them in
// the slots that take them, a tag puts itself on them. The tree's rows and a view's head ask these as targets.
import { isSnapshot } from '../../core';
import { addToBundle, addToCrate, crateable } from '../organize.svelte';
import { tagAll } from '../pages.svelte';
import { take, type Provider } from './types';

const others = (s: { page: { name: string } }, pages: readonly { name: string }[]) => pages.some((p) => p.name !== s.page.name);

export const takes: Provider = {
  id: 'takes',
  takes: [
    take({
      id: 'crate',
      on: 'page',
      when: (s) => s.page.kind === 'crate',
      takes: (s, pages) => others(s, pages) && pages.every(crateable),
      label: (s) => `Put in ${s.page.title}`,
      run: (s, pages) =>
        s.page.kind === 'crate' &&
        addToCrate(
          s.page,
          pages.map((p) => p.name),
        ),
    }),
    take({
      id: 'bundle',
      on: 'page',
      when: (s) => s.page.kind === 'bundle' && !isSnapshot(s.page) && s.page.format !== 'circuit-tracks-ncs',
      takes: others,
      label: (s) => `Put in ${s.page.title}`,
      run: (s, pages) =>
        s.page.kind === 'bundle' &&
        addToBundle(
          s.page,
          pages.filter((p) => p.name !== s.page.name).map((p) => p.name),
        ),
    }),
    take({
      id: 'tag',
      on: 'tag',
      takes: (s, pages) => pages.some((p) => !p.tags.includes(s.tag)),
      label: (s) => `Tag #${s.tag}`,
      run: (s, pages) => tagAll(pages, s.tag, true),
    }),
  ],
};
