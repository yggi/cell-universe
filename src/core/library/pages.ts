/**
 * A page of the library changed as a whole (decision 023): its title and its tags set, a page made, a page copied, and what
 * a delete takes and leaves behind. Every change rewrites only the lines of the key it sets, so the rest of the page reads
 * back as it was written (decision 005).
 */
import { slug, type LibraryFile, freeName } from '../format/names';
import { auditionPageOf } from '../format/audition';
import { attachmentPath, linksOf, type Library, type LibraryPage } from '../format/library';
import { pageLines, readPage, writePage } from '../format/page';
import { writeYaml, type YamlValue } from '../format/yaml';

/**
 * A page's text with one frontmatter key set to a value (its lines replaced, wherever it stands), added before the
 * closing `---` when the page lacks it, or taken out when the value is undefined; a page with no frontmatter gets one.
 */
export function withKey(text: string, key: string, value: YamlValue | undefined): { readonly text: string } | { readonly problem: string } {
  const page = readPage(text);
  if ('problems' in page) return { problem: `its frontmatter can't be read: ${page.problems[0]!.message}` };
  const written =
    value === undefined
      ? []
      : writeYaml({ [key]: value })
          .replace(/\n$/, '')
          .split('\n');
  if (!page.fenced) return value === undefined ? { text } : { text: `---\n${written.join('\n')}\n---\n${text}` };
  const { lines, close, join } = pageLines(text);
  const at = page.lines[key];
  if (at === undefined) {
    if (value === undefined) return { text };
    lines.splice(close, 0, ...written);
    return { text: join(lines) };
  }
  // the key's block: its line, then every line indented under it, up to the next key or the closing line
  let end = at;
  while (end < close && end < lines.length && (lines[end]!.startsWith(' ') || lines[end]!.startsWith('-') || lines[end] === '')) end++;
  lines.splice(at - 1, end - at + 1, ...written);
  return { text: join(lines) };
}

/** A tag as the library keeps it: lower case, its words joined by `-`, nothing but letters, digits, `-`, `_` and `/`. */
export function normalTag(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[\s.]+/g, '-')
    .replace(/[^\p{L}\p{N}\-_/]/gu, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

/** The tags, each normal, in their order, each once; empty ones left out. */
export const normalTags = (tags: readonly string[]): string[] => [...new Set(tags.map(normalTag).filter(Boolean))];

export const withTitle = (text: string, title: string) => withKey(text, 'title', title.trim());
export const withTags = (text: string, tags: readonly string[]) => withKey(text, 'tags', normalTags(tags));

/** Whether a page answers words typed to find it: each word somewhere in its title, its name or its tags, any case. */
export function matchesText(page: LibraryPage, query: string): boolean {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = `${page.title} ${page.name} ${page.tags.join(' ')}`.toLowerCase();
  return words.every((w) => hay.includes(w));
}

/** Every tag of the library, with how many pages carry it, the most used first. */
export function tagCounts(pages: Iterable<LibraryPage>): [string, number][] {
  const count = new Map<string, number>();
  for (const p of pages) for (const t of p.tags) count.set(t, (count.get(t) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/** A new note (a page of prose, decision 012) under `notes/`, named after its title, with a body when given. */
export function newNote(title: string, taken: (name: string) => boolean, added?: string, body = ''): LibraryFile {
  const name = freeName(`notes/${slug(title, 'note')}`, taken);
  const frontmatter: { [key: string]: YamlValue } = { title: title.trim(), tags: [], ...(added ? { added } : {}) };
  return { path: `${name}.md`, data: writePage({ frontmatter, body: `\n${body}` }) };
}

/** The files a page is kept in: its markdown, and its attachment beside it when it has one. */
export function filesOf(page: LibraryPage): string[] {
  const attachment = 'attachment' in page && page.attachment ? attachmentPath(page.name, page.attachment) : undefined;
  return [`${page.name}.md`, ...(attachment ? [attachment] : [])];
}

/**
 * A page copied beside itself: its text with a new title, under a free name in its folder. Its attachment is shared, not
 * copied: the copy's page names the same file, which stays beside the original, so a copy of a page with a file is refused.
 */
export function copyOf(page: LibraryPage, text: string, taken: (name: string) => boolean, added?: string): LibraryFile | { readonly problem: string } {
  if ('attachment' in page && page.attachment) return { problem: `${page.title} has a file of its own: copy the file by importing it again` };
  const name = freeName(`${page.name}-copy`, taken);
  let t = withTitle(text, `${page.title} (copy)`);
  if ('problem' in t) return t;
  if (added) t = withKey(t.text, 'added', added);
  return 'problem' in t ? t : { path: `${name}.md`, data: t.text };
}

/**
 * What links to a page, so a delete can say what it leaves pointing at nothing: each page and the key it links from
 * (a crate's members, a bundle's slots or device, an item's source).
 */
export function referencesTo(library: Library, name: string): { readonly from: LibraryPage; readonly key: string }[] {
  const out: { from: LibraryPage; key: string }[] = [];
  for (const p of library.pages.values()) for (const l of linksOf(p)) if (l.page === name && p.name !== name) out.push({ from: p, key: l.key });
  return out;
}

/** Pages and the auditions kept below them (decision 210), which go where their pages go. */
export function withAuditions(library: Library | null | undefined, pages: readonly LibraryPage[]): LibraryPage[] {
  return [...new Set(pages.flatMap((p) => [p, ...[auditionPageOf(p.name, (n) => library?.pages.get(n))].filter((x) => x !== undefined)]))];
}

/**
 * What deleting pages takes and leaves (the nag list, #229): the files that go, the pages they hold or name that stay
 * (a crate's members, a bundle's slots, a setup's devices, a copy's source), and the links from other pages left
 * pointing at nothing.
 */
export interface Deletion {
  readonly files: readonly string[];
  readonly stays: readonly { readonly page: LibraryPage; readonly key: string }[];
  readonly dangling: readonly { readonly from: LibraryPage; readonly key: string }[];
}

export function deletionOf(library: Library, chosen: readonly LibraryPage[]): Deletion {
  const pages = withAuditions(library, chosen);
  const names = new Set(pages.map((p) => p.name));
  const stays: { page: LibraryPage; key: string }[] = [];
  const seen = new Set<string>();
  for (const p of pages)
    for (const l of linksOf(p)) {
      const to = library.pages.get(l.page);
      if (to && !names.has(to.name) && !seen.has(to.name)) {
        seen.add(to.name);
        stays.push({ page: to, key: l.key });
      }
    }
  const dangling = pages.flatMap((p) => referencesTo(library, p.name)).filter((r) => !names.has(r.from.name));
  return { files: pages.flatMap(filesOf), stays, dangling };
}

/**
 * A recording's outline for a small icon: `n` columns, each the loudest sample there, 0–255 on a square-root scale so a
 * quiet tail still shows; a stereo file's channels taken together.
 */
export function outline(channels: readonly Float32Array[], n: number): Uint8Array {
  const out = new Uint8Array(n);
  const length = channels[0]?.length ?? 0;
  if (!length) return out;
  for (let c = 0; c < n; c++) {
    const a = Math.floor((c * length) / n);
    const b = Math.max(a + 1, Math.floor(((c + 1) * length) / n));
    let peak = 0;
    for (const ch of channels) for (let i = a; i < b && i < length; i++) peak = Math.max(peak, Math.abs(ch[i]!));
    out[c] = Math.round(Math.sqrt(Math.min(1, peak)) * 255);
  }
  return out;
}
