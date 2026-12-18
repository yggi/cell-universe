// The context's blocks that are the library's own (decision 034): a page's identity, where it is put, its properties;
// where the library lives; and the few lines a tool's view needs beside it.
import { isSnapshot, storyOf } from '../../core';
import { isKept } from '../host-page';
import { KIND, kindsOf } from '../kinds';
import ItemSection from '../ItemSection.svelte';
import MembershipSection from '../MembershipSection.svelte';
import PropertiesSection from '../PropertiesSection.svelte';
import Storage from '../Storage.svelte';
import HistorySection from '../journal/HistorySection.svelte';
import { journalRows, journalSummary } from '../journal/journal.svelte';
import { session } from '../session.svelte';
import { section, type Provider } from './types';

export const sections: Provider = {
  id: 'sections',
  sections: [
    section({ id: 'item', on: 'page', title: 'Item', order: 0, component: ItemSection }),
    section({ id: 'put', on: 'page', title: 'Put in', order: 10, when: (s) => isKept(s.page) && s.page.kind !== 'device' && !isSnapshot(s.page), component: MembershipSection }),
    section({ id: 'properties', on: 'page', title: 'Properties', order: 90, when: (s) => isKept(s.page), component: PropertiesSection }),
    // what a kind's view is and how it is used, here rather than over its list (#229)
    section({
      id: 'about-kind',
      on: 'view',
      title: 'About',
      order: 0,
      when: (s) => kindsOf(s.view).length > 0,
      text: (s) => [
        ...kindsOf(s.view).flatMap((k) => (KIND[k].about ? [KIND[k].about] : [])),
        'The list is the query over it, kept on this view’s page in `views/`: tap it to change what is shown.',
      ],
    }),
    // the journal as the context's history (decision 174): the library's on the home, a page's or a folder's own
    section({ id: 'history', on: 'view', title: 'History', views: ['overview'], order: 10, component: HistorySection, summary: () => journalSummary(journalRows()) }),
    section({
      id: 'history',
      on: 'page',
      title: 'History',
      order: 95,
      component: HistorySection,
      folded: true,
      // its story's first line, where its facts tell one (decision 175), else the journal's count
      summary: (s) => storyOf(s.page, session.pages)[0]?.says ?? journalSummary(journalRows(s.page.name)),
    }),
    section({
      id: 'history',
      on: 'folder',
      title: 'History',
      order: 95,
      when: (s) => !!s.folder.path,
      component: HistorySection,
      folded: true,
      summary: (s) => journalSummary(journalRows(s.folder.path)),
    }),
    section({
      id: 'storage',
      on: 'view',
      title: 'Where it lives',
      views: ['overview'],
      order: 20,
      component: Storage,
      summary: () =>
        [
          session.backend ? `SilverBullet ${session.backend.space}` : 'this browser',
          session.mirror ? `mirrored to ${session.mirror.folder.name}` : '',
          session.storage?.persisted === false ? 'may be cleared' : '',
        ]
          .filter(Boolean)
          .join(' · '),
    }),
    section({
      id: 'controls',
      on: 'view',
      title: 'Named controls',
      views: ['midi'],
      text: [
        'A message’s channel and number, known by a name: a driver names what its vendor documents; the rest you learn, and the name is kept on the device’s page (`controls:`).',
        'A learned name is drawn bright and wins over a driver’s.',
      ],
    }),
    section({
      id: 'traces',
      on: 'view',
      title: 'Traces',
      views: ['midi'],
      text: ['A recording of the wire, both ways, kept as a `.midi-trace.json` under `traces/`: what a fact about a device can name as its source.'],
    }),
    section({
      id: 'record',
      on: 'view',
      title: 'Record',
      views: ['record'],
      text: [
        'Open an input, set the gain and the trigger on the meter, and watch a take start and end in preview; arm it, and each take is kept.',
        'A take is kept raw, as the input gave it; its gain goes in the page’s recipe.',
      ],
    }),
    section({
      id: 'compose',
      on: 'view',
      title: 'Compose',
      views: ['compose'],
      text: ['Drag pages from the tree or the list into the slots; a pack is saved as a bundle, then built as a file.'],
    }),
  ],
};
