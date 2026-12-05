/**
 * A crate edited: a page added, removed or moved among its members, or a new crate made (decision 012: a crate is pages
 * by the owner's choosing, in the owner's order). Each gives the crate page's new text; every other key and the prose are
 * kept as they were.
 */

import { readPage, writePage } from '../format/page';
import type { YamlValue } from '../format/yaml';
import { linkTo, linkedPage } from '../format/library';
import { slug, type LibraryFile } from '../circuit/pack';

/** A crate page's text with its members replaced, in this order. */
export function withMembers(text: string, members: readonly string[]): { readonly text: string } | { readonly problem: string } {
  const page = readPage(text);
  if ('problems' in page) return { problem: `the crate's frontmatter does not read: ${page.problems[0]?.message ?? ''}` };
  const frontmatter: { [key: string]: YamlValue } = { ...page.frontmatter, members: members.map(linkTo) };
  return { text: writePage({ frontmatter, body: page.body, fenced: true }) };
}

/** A crate's members as its page writes them, each a page's name. */
export function membersOf(text: string): readonly string[] {
  const page = readPage(text);
  if ('problems' in page || !Array.isArray(page.frontmatter.members)) return [];
  return page.frontmatter.members.flatMap((m) => (typeof m === 'string' ? [linkedPage(m) ?? m] : []));
}

/** The members with a page added at the end, once. */
export const adding = (members: readonly string[], page: string): readonly string[] => (members.includes(page) ? members : [...members, page]);

/** The members without a page. */
export const removing = (members: readonly string[], page: string): readonly string[] => members.filter((m) => m !== page);

/** The members with the one at `from` moved by `by` places, kept within the list. */
export function moving(members: readonly string[], from: number, by: number): readonly string[] {
  const to = Math.max(0, Math.min(members.length - 1, from + by));
  if (from < 0 || from >= members.length || to === from) return members;
  const out = [...members];
  const [m] = out.splice(from, 1);
  out.splice(to, 0, m!);
  return out;
}

/** A new crate under `crates/`, named after its title, a name the library does not hold yet. */
export function newCrate(title: string, members: readonly string[], taken: (name: string) => boolean, added?: string): LibraryFile {
  const base = `crates/${slug(title, 'crate')}`;
  let name = base;
  for (let i = 2; taken(name); i++) name = `${base}-${i}`;
  const frontmatter: { [key: string]: YamlValue } = { kind: 'crate', title, tags: [], ...(added ? { added } : {}), members: members.map(linkTo) };
  return { path: `${name}.md`, data: writePage({ frontmatter, body: '' }) };
}
