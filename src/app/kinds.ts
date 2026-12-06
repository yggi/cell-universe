// How the app names and marks the library's kinds (decision 012, decision 017): a three-letter code, read at a glance as
// on a panel, coloured by the kind's group (static, transform, hold), and the order the browser lists them in.
import { isSnapshot, type LibraryPage } from '../core';

export type PageKind = LibraryPage['kind'];

export const KIND_ORDER: readonly PageKind[] = ['recording', 'score', 'instrument', 'processor', 'bundle', 'crate', 'device', 'repository', 'data', 'prose'];

export const KIND_CODE: { readonly [K in PageKind]: string } = {
  recording: 'REC',
  score: 'SCO',
  instrument: 'INS',
  processor: 'PRC',
  bundle: 'BDL',
  crate: 'CRT',
  device: 'DEV',
  repository: 'REP',
  data: 'DAT',
  prose: 'TXT',
};

export const KIND_PLURAL: { readonly [K in PageKind]: string } = {
  recording: 'Recordings',
  score: 'Scores',
  instrument: 'Instruments',
  processor: 'Processors',
  bundle: 'Bundles',
  crate: 'Crates',
  device: 'Devices',
  repository: 'Repositories',
  data: 'Data',
  prose: 'Notes',
};

export const KIND_GROUP: { readonly [K in PageKind]: 'static' | 'transform' | 'hold' | 'other' } = {
  recording: 'static',
  score: 'static',
  instrument: 'transform',
  processor: 'transform',
  bundle: 'hold',
  crate: 'hold',
  device: 'hold',
  repository: 'hold',
  data: 'other',
  prose: 'other',
};

/** A page's code: a snapshot is a bundle, marked as one. */
export const codeOf = (page: LibraryPage): string => (isSnapshot(page) ? 'SNP' : KIND_CODE[page.kind]);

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
  if (typeof page.meta.seconds === 'number') return page.meta.seconds;
  return undefined;
}

/**
 * A kind's view as the query it runs (decision 043): its pages that are listed, the person's and what a repository
 * lists, grouped by folder; or with `every`, its pages for reference too. A saved view starts from the same text.
 */
export function kindQuery(kinds: readonly string[], every = false): string {
  const listed = every ? '' : ' and listed';
  const source =
    kinds.length === 1
      ? `${kinds[0] === 'repository' ? 'repositories' : `${kinds[0]}s`}${every ? '' : ' where listed'}`
      : `page where ${kinds.map((k) => `kind = ${k}${listed}`).join(' or ')}`;
  return `${source} group by folder`;
}
