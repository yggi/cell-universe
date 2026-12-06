/**
 * A page of the library (docs/format.md): an optional frontmatter between two lines `---`, in cells' YAML subset, then
 * prose. Read keeping every key in its order, and written back the same when it was written in the subset's one form.
 */

import { readYaml, writeYaml, yamlValue, type YamlValue } from './yaml';

/** A frontmatter: the keys in the order they were written. */
export type Frontmatter = { readonly [key: string]: YamlValue };

/** What is wrong, on which line of the file. */
export interface Problem {
  readonly line: number;
  readonly message: string;
}

/** A page read: its frontmatter (empty when it has none), whether it had one, its prose and the line the prose starts on. */
export interface Page {
  readonly frontmatter: Frontmatter;
  readonly fenced: boolean;
  readonly body: string;
  readonly bodyLine: number;
  /** The line each top-level key starts on, to name it in a problem. */
  readonly lines: { readonly [key: string]: number };
}

/**
 * A page's text as lines, for an edit that rewrites a few of them: the line ending it was written with (`\r\n` from a
 * Windows folder, else `\n`), and the index of the line closing its frontmatter, -1 when it has none. `join` writes the
 * lines back with the page's own ending.
 */
export function pageLines(text: string): { readonly lines: string[]; readonly close: number; readonly join: (lines: readonly string[]) => string } {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  return { lines, close: lines[0] === '---' ? lines.indexOf('---', 1) : -1, join: (l) => l.join(eol) };
}

/** A page's text read into its frontmatter and prose, or what is wrong with its frontmatter. */
export function readPage(markdown: string): Page | { readonly problems: readonly Problem[] } {
  const lines = markdown.split(/\r?\n/);
  if (lines[0] !== '---') return { frontmatter: {}, fenced: false, body: markdown, bodyLine: 1, lines: {} };
  const close = lines.indexOf('---', 1);
  if (close < 0) return { problems: [{ line: 1, message: 'the frontmatter is never closed: no second line `---`' }] };
  const yaml = readYaml(lines.slice(1, close).join('\n'), 2);
  if ('problems' in yaml) return { problems: yaml.problems };
  const root = yaml.node;
  if (root.kind !== 'map') return { problems: [{ line: root.line, message: 'the frontmatter is a map of keys (`kind: sample`), not a list or a value' }] };
  const keyLines: { [key: string]: number } = {};
  for (const e of root.entries) keyLines[e.key] = e.line;
  return {
    frontmatter: yamlValue(root) as Frontmatter,
    fenced: true,
    body: lines.slice(close + 1).join('\n'),
    bodyLine: close + 2,
    lines: keyLines,
  };
}

/** A page's text: its frontmatter between two lines `---` (left out when it had none and has no keys), then its prose. */
export function writePage(page: Pick<Page, 'frontmatter' | 'body'> & { readonly fenced?: boolean }): string {
  const keys = Object.keys(page.frontmatter).length > 0;
  if (!keys && !page.fenced) return page.body;
  return `---\n${writeYaml(page.frontmatter)}---\n${page.body}`;
}
