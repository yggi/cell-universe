/**
 * The cells repository's adapter (decision 040, cell-universe#37 rung 3): yggi/cells at a tag, remote and read-only,
 * its files mapped to the library's pages. Each example is a page, each seed fragment a page tagged with its folder's
 * facet, each folder a crate of its fragments, each document of fragments (a bank, cells' decision 082) a bundle of its
 * parts. The files are read by cells, never here (decision 003): this only names, files and links them. Pure.
 */
import { writePage } from '../format/page';
import { linkTo } from '../format/library';
import type { Adapter } from './repository';
import { freeName } from '../format/names';

/** cells at a tag: its seed and its examples, read where they are, never copied (decision 040). */
export const CELLS: Adapter = {
  id: 'cells',
  label: 'cells, at a tag',
  about: 'yggi/cells at a tag: its examples and its seed of fragments, read by cells where they are, never copied; a page you want to change is made yours, copied home.',
  modes: ['remote'],
  writes: false,
  // the seed is for reference: a fragment of cells' stands in the lists once the person makes it theirs or crates it
  lists: [],
};

/** The tag of cells whose files this app is built with: they are here with no network. */
export const CELLS_TAG = 'v0.35.2';

/**
 * What package.json installs: the tag, or a commit past it. Now yggi/cells#1129's merge, untagged yet: v0.35.2, a MIDI
 * voice's programs and controllers (#1106), the keys held as `&held` (#1107) and their level as `&heldLevel` (#1116),
 * keys pressed into an instrument on the live player (#1115), a take of tempo and swing (#1121), `loop=cycle(&bar)`
 * (#1125), instruments of several voices (#1127) and the engines and patches its pieces take (#1129); its examples gain
 * `midi-knobs`, `ensemble` and `42wales`, its fragments `held_arp` and the instruments.
 */
export const CELLS_PIN = 'f069c1fd25e10eaa589401fa9561a817fcba1d6d';

/** A cells repository's address, `github:yggi/cells#v0.35.2`, and back. */
export const cellsAddress = (tag: string): string => `github:yggi/cells#${tag}`;
export function tagOf(address: string | undefined): string | undefined {
  if (address === undefined) return CELLS_TAG;
  return /^github:yggi\/cells#([\w.-]+)$/.exec(address.trim())?.[1];
}

/** A file of cells, by its path in the repository: `fragments/bass/01-root-bass.md`, `examples/acid.md`. */
export interface CellsFile {
  readonly path: string;
  readonly text: string;
}

/** A part of a document of fragments, as cells' catalogue lists it: its id, its document's path (`examples/kinderlied`), its text. */
export interface BankPart {
  readonly id: string;
  readonly path: string;
  readonly text: string;
}

/** A page the adapter makes: its name, its text, the tags it adds, and the kind it is taken as where not a score. */
export interface RemotePageText {
  readonly name: string;
  readonly text: string;
  readonly tags?: readonly string[];
  readonly kind?: 'instrument' | 'processor';
  /** Whether it is a page of cells' own (a file), or one the adapter made (a crate, a bundle), which has nothing to write back to. */
  readonly made?: boolean;
}

/** The folders whose fragments a person may take as instruments and as processors (decision 003). */
const KIND_OF_FOLDER: { readonly [folder: string]: 'instrument' | 'processor' } = { instruments: 'instrument', modules: 'processor' };

/** The paths a repository's listing names that are cells' pages: its examples and its fragments, Markdown. */
export const isCellsPath = (path: string): boolean => /^(examples\/[^/]+|fragments\/[^/]+\/[^/]+)\.md$/.test(path);

/**
 * A cells repository's pages under its page's name (`repositories/cells`): each file a page by its path, less `.md`;
 * each fragment folder a crate, its facet a tag on its fragments; the examples a crate; each bank a bundle of its parts,
 * each part a page under its document. `facetOf` is cells' own table of folders (`bass` a bass line's).
 */
export function cellsPages(root: string, files: readonly CellsFile[], parts: readonly BankPart[], facetOf: (folder: string) => string | undefined): RemotePageText[] {
  const out: RemotePageText[] = [];
  const crates = new Map<string, string[]>();
  const join = (crate: string, name: string) => crates.set(crate, [...(crates.get(crate) ?? []), name]);
  for (const f of [...files].filter((x) => isCellsPath(x.path)).sort((a, b) => a.path.localeCompare(b.path))) {
    const path = f.path.replace(/\.md$/, '');
    const name = `${root}/${path}`;
    const [top, folder] = path.split('/');
    if (top === 'fragments') {
      const facet = facetOf(folder!);
      const kind = KIND_OF_FOLDER[folder!];
      out.push({ name, text: f.text, ...(facet ? { tags: [facet] } : {}), ...(kind ? { kind } : {}) });
      join(`${root}/fragments/${folder}`, name);
    } else {
      out.push({ name, text: f.text });
      join(`${root}/examples`, name);
    }
  }
  const banks = new Map<string, BankPart[]>();
  for (const p of parts) banks.set(p.path, [...(banks.get(p.path) ?? []), p]);
  for (const [path, list] of [...banks].sort(([a], [b]) => a.localeCompare(b))) {
    const doc = `${root}/${path}`;
    const names = list.map((p) => `${doc}/${p.id.split('/').pop()}`);
    list.forEach((p, i) =>
      out.push({
        name: names[i]!,
        text: writePage({
          frontmatter: { id: p.id, title: p.id, source: linkTo(doc) },
          body: `\n\`\`\`cells\n${p.text.replace(/\s+$/, '')}\n\`\`\`\n\nA part of [[${doc}]], as cells' catalogue lists it.\n`,
        }),
        made: true,
      }),
    );
    out.push({
      name: `${root}/banks/${path.split('/').pop()}`,
      text: writePage({
        frontmatter: { kind: 'bundle', title: `${path.split('/').pop()}: its parts`, slots: { parts: names.map(linkTo) }, source: linkTo(doc) },
        body: `\nThe parts of [[${doc}]], a document of fragments (cells' decision 082).\n`,
      }),
      made: true,
    });
  }
  for (const [crate, members] of [...crates].sort(([a], [b]) => a.localeCompare(b))) {
    const folder = crate.split('/').pop()!;
    const facet = crate.includes('/fragments/') ? facetOf(folder) : undefined;
    out.push({
      name: crate,
      text: writePage({
        frontmatter: { kind: 'crate', title: crate.endsWith('/examples') ? 'Examples' : folder, members: members.map(linkTo) },
        body: crate.endsWith('/examples') ? `\ncells' examples, each a piece.\n` : `\ncells' fragments in \`fragments/${folder}/\`${facet ? `, each a ${facet}` : ''}.\n`,
      }),
      made: true,
    });
  }
  return out;
}

/** The pages of the repository named `root` among names: those under it. */
export const under = (root: string, name: string): boolean => name.startsWith(`${root}/`);

/** Where a cells page from a repository goes when it is made the person's: a fragment under its folder in `cells/`, a piece or a part in `cells/`. */
export function homeOf(root: string, name: string): string {
  const rest = name.slice(root.length + 1).split('/');
  if (rest[0] === 'fragments' && rest.length === 3) return `cells/${rest[1]}/${rest[2]}`;
  return `cells/${rest[rest.length - 1]}`;
}

/** A fresh id for a seed fragment made the person's: its id with `_mine`, then a number, none of those taken. */
export function freshId(id: string, taken: (id: string) => boolean): string {
  return freeName(`${id.replace(/[^A-Za-z0-9_]/g, '_')}_mine`, taken, '');
}

/** The repository's file listing from GitHub's git trees API (`?recursive=1`): the paths of its cells pages. */
export function treePaths(tree: unknown): string[] {
  const list = (tree as { tree?: readonly { path?: unknown; type?: unknown }[] } | null)?.tree;
  if (!Array.isArray(list)) return [];
  return list.filter((e) => e.type === 'blob' && typeof e.path === 'string' && isCellsPath(e.path)).map((e) => e.path as string);
}
