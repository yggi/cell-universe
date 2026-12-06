// What a tag offers (decision 033): a new name on every page, or taken off them all.
import { normalTag } from '../../core';
import { dialogs } from '../dialogs.svelte';
import { renameTag, tagAll } from '../pages.svelte';
import { route } from '../route.svelte';
import { session } from '../session.svelte';
import { action, section, type Provider } from './types';

const tagged = (t: string) => [...(session.library?.pages.values() ?? [])].filter((p) => p.tags.includes(t));

export const tags: Provider = {
  id: 'tags',
  actions: [
    action({
      id: 'rename',
      on: 'tag',
      label: 'Rename…',
      when: (s) => tagged(s.tag).length > 0,
      run: async ({ tag: from }) => {
        const typed = await dialogs.text({
          title: `Rename ${from}`,
          body: 'On every page that carries it; a page that has both keeps one.',
          label: 'Tag',
          value: from,
          check: (t) => (normalTag(t) ? null : 'A tag needs a letter or a digit.'),
          shows: (t) => normalTag(t),
          confirm: 'Rename',
        });
        const to = normalTag(typed ?? '');
        if (to && to !== from && (await renameTag(from, to))) route.go('tags', to);
      },
    }),
    action({
      id: 'strip',
      on: 'tag',
      label: 'Take off all…',
      rank: 'more',
      danger: true,
      when: (s) => tagged(s.tag).length > 0,
      run: async ({ tag: t }) => {
        const pages = tagged(t);
        const yes = await dialogs.ask({
          title: `Take ${t} off ${pages.length} page${pages.length === 1 ? '' : 's'}?`,
          body: 'The pages stay; only the tag goes.',
          list: pages.map((p) => p.title),
          confirm: 'Take off',
          danger: true,
        });
        if (yes && (await tagAll(pages, t, false))) route.go('tags');
      },
    }),
  ],
  sections: [
    section({
      id: 'about',
      on: 'view',
      title: 'Tags',
      views: ['tags'],
      text: [
        'A tag is a word in a page’s frontmatter (`tags: [a, b]`), kept lower case, its words joined by `-`.',
        'Add one in a page’s context; rename one or take it off every page from its own view.',
      ],
    }),
  ],
};
