// How the app names and marks the library's kinds (decision 012, decision 017): an icon coloured by the kind's group
// (static, transform, hold), its three-letter code its name to a reader (#229), and the order the browser lists them in.
import { isSnapshot, kindWord, type LibraryPage } from '../core';
import type { IconName } from './icons';
import type { View } from './route.svelte';

export type PageKind = LibraryPage['kind'];

/** How a kind is shown, in one place: its code, its group's colour, the view its pages open in and what it is. */
export interface KindShown {
  readonly code: string;
  /** Its icon, drawn in place of its code wherever a page's kind is shown (#229); the code is its name to a reader. */
  readonly icon: IconName;
  readonly group: 'static' | 'transform' | 'hold' | 'other';
  /** The view a page of it opens in. */
  readonly view: View;
  /** Whether that view is its table (a kind's view); devices and setups have views of their own. */
  readonly table: boolean;
  readonly about?: string;
}

/** Every kind, in the order the browser lists them. */
export const KIND: { readonly [K in PageKind]: KindShown } = {
  recording: {
    code: 'REC',
    icon: 'wave',
    group: 'static',
    view: 'recordings',
    table: true,
    about: 'Static audio: a sample, a song, a live set, a multitrack. Free to play: the channels’ levels.',
  },
  score: {
    code: 'SCO',
    icon: 'score',
    group: 'static',
    view: 'scores',
    table: true,
    about: 'Static events, played through instruments: MIDI, cells. Free to play: tempo and swing.',
  },
  instrument: {
    code: 'INS',
    icon: 'instrument',
    group: 'transform',
    view: 'instruments',
    table: true,
    about: 'Events in, audio out: a synth patch, a kit, a cells instrument, a DX7 voice; its engine reads it.',
  },
  processor: {
    code: 'PRC',
    icon: 'processor',
    group: 'transform',
    view: 'processors',
    table: true,
    about: 'Gives what it takes: audio to audio (a filter, a delay) or events to events (an arpeggiator, a sequencer).',
  },
  bundle: {
    code: 'BDL',
    icon: 'bundle',
    group: 'hold',
    view: 'bundles',
    table: true,
    about: 'Parts in slots, loaded or played as one: a pack, a project, a snapshot of a device.',
  },
  crate: { code: 'CRT', icon: 'crate', group: 'hold', view: 'crates', table: true, about: 'Pages by your choosing, in your order; a page may be in many crates.' },
  device: { code: 'DEV', icon: 'device', group: 'hold', view: 'devices', table: false },
  setup: {
    code: 'SET',
    icon: 'setup',
    group: 'hold',
    view: 'setups',
    table: false,
    about: 'What is plugged in and how it is wired: devices, the cables between them, each checked, absent or declared.',
  },
  repository: {
    code: 'REP',
    icon: 'repository',
    group: 'hold',
    view: 'repositories',
    table: true,
    about: 'Places outside the library that hold pages, added as a device is: a folder synced both ways, and later cells, SilverBullet, a shared library, the web.',
  },
  chain: {
    code: 'CHN',
    icon: 'processor',
    group: 'transform',
    view: 'processors',
    table: false,
    about: 'Events in, audio out, in three steps: event processors, an instrument or layers of chains, audio processors.',
  },
  play: {
    code: 'PLY',
    icon: 'play',
    group: 'transform',
    view: 'processors',
    table: false,
    about: 'What perform plays: parts, each filled by a chain, ending in the mix; a performance of a score is one.',
  },
  layer: {
    code: 'LAY',
    icon: 'layer',
    group: 'transform',
    view: 'processors',
    table: false,
    about: 'Values laid over other pages while it is on: a device preset sets its device’s.',
  },
  data: { code: 'DAT', icon: 'file', group: 'other', view: 'data', table: true, about: 'A file of unknown use, kept as it is.' },
  prose: { code: 'TXT', icon: 'note', group: 'other', view: 'data', table: true },
};

export const KIND_ORDER = Object.keys(KIND) as readonly PageKind[];

/** A kind's name for its pages, the word a query reads capitalised: `Recordings`, `Repositories`, `Notes`. */
export const pluralOf = (kind: PageKind): string => kindWord(kind).replace(/^./, (c) => c.toUpperCase());

/** The kinds a view is the table of; none for a view that is no kind's. */
export const kindsOf = (view: string): readonly PageKind[] => KIND_ORDER.filter((k) => KIND[k].table && KIND[k].view === view);

/** A page's code: a snapshot is a bundle, marked as one. */
export const codeOf = (page: LibraryPage): string => (isSnapshot(page) ? 'SNP' : KIND[page.kind].code);

/** A page's kind's icon: a snapshot's its own. */
export const iconOf = (page: LibraryPage): IconName => (isSnapshot(page) ? 'snapshot' : KIND[page.kind].icon);

/** A page's folder: its name without its last part. */
export const folderOf = (name: string): string => (name.includes('/') ? name.slice(0, name.lastIndexOf('/')) : '');

/** A length in seconds, as a readout. */
export const seconds = (s: number | undefined): string =>
  s === undefined || !Number.isFinite(s)
    ? ''
    : s < 1
      ? `${Math.round(s * 1000)} ms`
      : s < 60
        ? `${s.toFixed(2)} s`
        : `${Math.floor(s / 60)}:${(s % 60).toFixed(0).padStart(2, '0')}`;

/** A recording's or a score's length in seconds, when the page says. */
export function lengthOf(page: LibraryPage): number | undefined {
  if (page.kind === 'recording' && page.frames && page.rate) return page.frames / page.rate;
  if (page.kind === 'score' && page.midi) return page.midi.seconds;
  return undefined;
}

/**
 * A kind's view's default query (decisions 043 and 044): its pages that are listed, the person's and what a repository
 * lists, grouped by folder; its page in `views/` starts from it, and a saved view from what the view runs.
 */
export function kindQuery(kinds: readonly string[]): string {
  const source = kinds.length === 1 ? `${kindWord(kinds[0]!)} where listed` : `page where ${kinds.map((k) => `kind = ${k} and listed`).join(' or ')}`;
  return `${source} group by folder`;
}
