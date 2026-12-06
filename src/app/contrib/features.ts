// What a recording's measured features offer (decisions 033 and 034): its suggested tags in the context, and the batch
// pass over the ticked recordings, or all the filter shows, from the recordings' head.
import { session } from '../session.svelte';
import SuggestSection from '../SuggestSection.svelte';
import { measurable, suggester } from '../suggest.svelte';
import { action, section, type Provider } from './types';

export const features: Provider = {
  id: 'features',
  actions: [
    action({
      id: 'suggest',
      on: 'library',
      label: 'Suggest tags',
      icon: 'sparkle',
      hint: 'from what the recordings sound like',
      views: ['recordings'],
      idle: true,
      when: () => [...(session.library?.pages.values() ?? [])].some(measurable),
      run: () => (suggester.open = !suggester.open),
    }),
  ],
  sections: [section({ id: 'suggest', on: 'page', title: 'Suggested tags', order: 5, when: (s) => measurable(s.page), component: SuggestSection })],
};
