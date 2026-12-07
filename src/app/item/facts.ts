// What a page is at a glance (pills, cards, a page's head): the values its kind's table shows, each in a word or two,
// read from the columns the providers declare (decision 035), so a fact is written once and every face of a page agrees.
import type { LibraryPage } from '../../core';
import { columnsFor, type Column } from '../contrib';

/** Columns a face shows elsewhere: its kind as its badge, its tags as chips, where it is kept by its link. */
const ELSEWHERE = new Set(['kind', 'tags', 'folder', 'added']);

const brief = (c: Column, p: LibraryPage): string | undefined => {
  if (c.brief) return c.brief(p);
  if (c.show) return c.show(p) || undefined;
  const v = c.value(p);
  return v === undefined || v === '' ? undefined : Array.isArray(v) ? v.join(', ') : String(v);
};

/** A page's facts, the most telling first: length, then what its kind's table shows; at most `max`. */
export function factsOf(page: LibraryPage, max = 6): string[] {
  const out: string[] = [];
  for (const c of columnsFor([page.kind])) {
    if (ELSEWHERE.has(c.id)) continue;
    const b = brief(c, page);
    if (b) out.push(b);
    if (out.length >= max) break;
  }
  return out;
}
