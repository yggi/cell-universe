// What can be done to ticked pages (decision 036), wherever they were ticked: a kind's table, a tag's, a crate's members.
import { normalTag } from '../../core';
import { dialogs } from '../dialogs.svelte';
import { askBundle, askCrate, setMembers } from '../organize.svelte';
import { removeAll, tagAll } from '../pages.svelte';
import { selection } from '../selection.svelte';
import { measurable, suggester } from '../suggest.svelte';
import { action, type Provider } from './types';

const names = (s: { pages: readonly { name: string }[] }) => s.pages.map((p) => p.name);
const many = (n: number) => `${n} page${n === 1 ? '' : 's'}`;

export const ticked: Provider = {
  id: 'ticked',
  actions: [
    action({
      id: 'take-out',
      on: 'pages',
      label: 'Take out',
      hint: 'of this crate',
      rank: 'primary',
      when: (s) => s.in?.kind === 'crate',
      run: async (s) => {
        if (s.in?.kind !== 'crate') return;
        const out = names(s);
        await setMembers(
          s.in,
          s.in.members.filter((m) => !out.includes(m)),
          `${out.length === 1 ? s.pages[0]!.title : many(out.length)} taken out of ${s.in.title}.`,
        );
        selection.drop(out);
      },
    }),
    action({ id: 'crate', on: 'pages', label: 'Put in a crate…', run: (s) => askCrate(names(s)) }),
    action({ id: 'bundle', on: 'pages', label: 'Put in a bundle…', run: (s) => askBundle(names(s)) }),
    action({
      id: 'tag',
      on: 'pages',
      label: 'Tag…',
      run: async (s) => {
        const t = await dialogs.text({
          title: `Tag ${many(s.pages.length)}`,
          label: 'Tag',
          check: (x) => (normalTag(x) ? null : 'A tag needs a letter or a digit.'),
          shows: normalTag,
          confirm: 'Tag',
        });
        if (t) await tagAll(s.pages, normalTag(t), true);
      },
    }),
    action({
      id: 'suggest',
      on: 'pages',
      label: 'Suggest tags',
      icon: 'sparkle',
      hint: 'for the ticked recordings',
      views: ['recordings'],
      idle: true,
      when: (s) => s.pages.some(measurable),
      run: () => (suggester.open = true),
    }),
    action({
      id: 'delete',
      on: 'pages',
      label: 'Delete…',
      danger: true,
      rank: 'more',
      run: async (s) => {
        if (await removeAll(s.pages)) selection.clear();
      },
    }),
  ],
};
