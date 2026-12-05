/**
 * The library's format, version 1 (docs/format.md): what each page is, read from its frontmatter, and the library as a
 * whole, its links resolved and its duplicates found. Pure: texts and file names in, pages and problems out.
 */

import { readPage, type Frontmatter, type Problem } from './page';
import type { YamlValue } from './yaml';

/** The format this reader writes, as the library's page names it. */
export const FORMAT = 'cell-universe/2';
/** Every format this reader reads: version 1's kinds are read as version 2's (`V1_KINDS`). */
export const FORMATS = ['cell-universe/1', FORMAT] as const;

/** The library's own page. */
export const LIBRARY_PAGE = 'universe';

/**
 * What an item is, musically (decision 012): a **sound** plays on its own; a **score** is played through instruments; an
 * **instrument** fills a role in a score, events to audio; an **engine** makes instruments from parameters; a **module**
 * makes events from events and parameters; an **effect** is audio in, audio out; a **snippet** is a narrow piece of a
 * score (a motif, a bassline); **data** is an opaque file.
 */
export const ITEM_KINDS = ['sound', 'score', 'instrument', 'engine', 'module', 'effect', 'snippet', 'data'] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

/** The kinds a page's `kind` may name: the items', and the library's own structure (devices, snapshots, sets). */
export const KINDS = [...ITEM_KINDS, 'device', 'snapshot', 'set'] as const;
export type Kind = (typeof KINDS)[number];

/** Version 1's kinds, read as version 2's; the migration writes them so (`migrateLibrary`). */
export const V1_KINDS: { readonly [v1: string]: ItemKind } = { sample: 'sound', patch: 'instrument', project: 'sound', config: 'data' };

/** The keys every kind may have. */
interface Common {
  /** The page's name: its path from the library's root, without `.md`. */
  readonly name: string;
  readonly title: string;
  readonly tags: readonly string[];
  readonly created?: string;
  readonly source?: string;
  /** The whole frontmatter, every key kept as written. */
  readonly meta: Frontmatter;
  readonly body: string;
}

/** A sound's edits, applied when a rendition is made, never to its file. */
export interface Recipe {
  readonly start?: number;
  readonly end?: number;
  readonly gain?: number;
  readonly fadeIn?: number;
  readonly fadeOut?: number;
  readonly reverse?: boolean;
  readonly normalise?: boolean;
}

/** A cells text on a page: a fragment when its frontmatter has an `id`, else a piece (cells decisions 047, 082). */
export interface CellsText {
  readonly role: 'fragment' | 'piece';
  readonly id?: string;
}

/** An item: what it is, in what form, for which engine, its file or the cells text in its body. */
export interface ItemPage extends Common {
  readonly kind: ItemKind;
  /** The file's form, a word: `wav`, `syx`, `midi`, `circuit-tracks-ncs`, `cc-map`. */
  readonly format?: string;
  /** The engine an instrument, module or effect is for, a driver's word: `circuit`, `dx7`, `cells`. */
  readonly engine?: string;
  readonly attachment?: string;
  readonly hash?: string;
  /** A sound's audio format, as read when imported. */
  readonly rate?: number;
  readonly channels?: number;
  readonly bits?: number;
  readonly frames?: number;
  /** A sound's edits. */
  readonly recipe: Recipe;
  /** A cells text in the body, when there is one. */
  readonly cells?: CellsText;
}

export interface DevicePage extends Common {
  readonly kind: 'device';
  readonly driver: string;
  readonly port?: string;
}

/** A device's slot as read: its own address, what the library holds there (a hash or a page's name), what it's called. */
export interface Placement {
  readonly slot: string;
  readonly item?: string;
  readonly name?: string;
}

export interface SnapshotPage extends Common {
  readonly kind: 'snapshot';
  readonly device: string;
  readonly taken: string;
  readonly placements: readonly Placement[];
}

export interface SetPage extends Common {
  readonly kind: 'set';
  /** Every page the set holds, in its slots or not. */
  readonly members: readonly string[];
  /** A device's numbered slots, by what they hold (`samples`, `patches`, `projects`): a page's name per slot, `null` an empty one. */
  readonly slots: { readonly [what: string]: readonly (string | null)[] };
  readonly device?: string;
}

/** Any other page: kept, linked, shown, never an item. */
export interface ProsePage extends Common {
  readonly kind: 'prose';
}

export type LibraryPage = ItemPage | DevicePage | SnapshotPage | SetPage | ProsePage;

export const isItem = (page: LibraryPage | undefined): page is ItemPage => !!page && (ITEM_KINDS as readonly string[]).includes(page.kind);

/** Whether an item's file is audio a WAV reader takes. */
export const isWav = (page: ItemPage): boolean => page.format === 'wav' || (page.format === undefined && /\.wav$/i.test(page.attachment ?? ''));

const HASH = /^sha256:[0-9a-f]{64}$/;
const TIME = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/;
const CELLS_FENCE = /^```cells\s*$/m;
const RECIPE: { readonly [key: string]: 'frames' | 'number' | 'boolean' } = {
  start: 'frames',
  end: 'frames',
  gain: 'number',
  fadeIn: 'frames',
  fadeOut: 'frames',
  reverse: 'boolean',
  normalise: 'boolean',
};

/** Where a page's attachment is, from the library's root: beside the page. */
export const attachmentPath = (page: string, attachment: string): string => (page.includes('/') ? `${page.slice(0, page.lastIndexOf('/') + 1)}${attachment}` : attachment);

/** A page's name from its path: the path from the library's root without `.md`, or why it can't be one. */
export function pageName(path: string): string | { readonly problem: string } {
  const p = path.replace(/\\/g, '/').replace(/^\.\//, '');
  if (!p.endsWith('.md')) return { problem: `${path} is not a page: a page is a .md file` };
  if (p.startsWith('/') || p.split('/').some((s) => s === '..' || s === '.' || s === '')) return { problem: `${path} is not a path inside the library` };
  return p.slice(0, -3);
}

/** The library's own page read: its format and its name, or why the folder isn't a library this reader knows. */
export function readLibraryPage(markdown: string): { readonly format: (typeof FORMATS)[number]; readonly name?: string } | { readonly problems: readonly Problem[] } {
  const page = readPage(markdown);
  if ('problems' in page) return page;
  const format = page.frontmatter.format;
  if (format === undefined) return { problems: [{ line: 1, message: `the library's page names no format: \`format: ${FORMAT}\`` }] };
  if (!(FORMATS as readonly unknown[]).includes(format))
    return { problems: [{ line: page.lines.format ?? 1, message: `the library is in the format ${JSON.stringify(format)}; this reader knows ${FORMATS.join(' and ')}` }] };
  const name = page.frontmatter.name;
  return { format: format as (typeof FORMATS)[number], ...(typeof name === 'string' ? { name } : {}) };
}

/** One page read into what it is, or what is wrong with it, each problem naming its line. */
export function readEntry(name: string, markdown: string): { readonly page: LibraryPage } | { readonly problems: readonly Problem[] } {
  const page = readPage(markdown);
  if ('problems' in page) return page;
  const fm = page.frontmatter;
  const problems: Problem[] = [];
  const lineOf = (key: string) => page.lines[key] ?? 1;
  const bad = (key: string, message: string) => problems.push({ line: lineOf(key), message });

  const text = (key: string, required = false): string | undefined => {
    const v = fm[key];
    if (v === undefined || v === null) {
      if (required) bad(key, `a ${String(fm.kind)} page needs \`${key}:\``);
      return undefined;
    }
    if (typeof v !== 'string') {
      bad(key, `\`${key}\` is ${JSON.stringify(v)}, not text`);
      return undefined;
    }
    return v;
  };
  const time = (key: string, required = false) => {
    const v = text(key, required);
    if (v !== undefined && !TIME.test(v)) bad(key, `\`${key}\` is ${JSON.stringify(v)}, not an ISO 8601 time (2026-12-05T14:30:00Z), quoted`);
    return v;
  };
  const whole = (key: string) => {
    const v = fm[key];
    if (v === undefined) return undefined;
    if (typeof v !== 'number' || !Number.isInteger(v) || v <= 0) {
      bad(key, `\`${key}\` is ${JSON.stringify(v)}, not a whole number above 0`);
      return undefined;
    }
    return v;
  };
  const words = (key: string, required = false): readonly string[] => {
    const v = fm[key];
    if (v === undefined) {
      if (required) bad(key, `a ${String(fm.kind)} page needs \`${key}:\`, a list`);
      return [];
    }
    if (!Array.isArray(v) || !v.every((w) => typeof w === 'string')) {
      bad(key, `\`${key}\` is ${JSON.stringify(v)}, not a list of words`);
      return [];
    }
    return v as readonly string[];
  };

  const common = (): Common => {
    const created = time('created');
    const source = text('source');
    return {
      name,
      title: text('title') ?? name.split('/').pop()!,
      tags: words('tags'),
      ...(created !== undefined ? { created } : {}),
      ...(source !== undefined ? { source } : {}),
      meta: fm,
      body: page.body,
    };
  };

  const hasCells = CELLS_FENCE.test(page.body);
  const cells: CellsText | undefined = hasCells ? (typeof fm.id === 'string' ? { role: 'fragment', id: fm.id } : { role: 'piece' }) : undefined;
  let kind = fm.kind;
  if (typeof kind === 'string' && V1_KINDS[kind]) kind = V1_KINDS[kind];
  // A cells page as cells writes it has no kind: a fragment is a snippet, a piece a score, until a person says otherwise.
  if ((kind === undefined || kind === null) && cells) kind = cells.role === 'fragment' ? 'snippet' : 'score';

  let result: LibraryPage;
  if (kind === undefined || kind === null) result = { ...common(), kind: 'prose' };
  else if (typeof kind !== 'string' || !(KINDS as readonly string[]).includes(kind)) {
    return { problems: [{ line: lineOf('kind'), message: `the kind ${JSON.stringify(fm.kind)} is none of ${KINDS.join(', ')}` }] };
  } else if (kind === 'device') {
    result = { ...common(), kind, driver: text('driver', true) ?? '', ...defined({ port: text('port') }) };
  } else if (kind === 'snapshot') {
    result = { ...common(), kind, device: text('device', true) ?? '', taken: time('taken', true) ?? '', placements: placements(fm.placements, lineOf('placements'), problems) };
  } else if (kind === 'set') {
    const slotted = slots(fm.slots, lineOf('slots'), problems);
    const members =
      fm.members === undefined && fm.slots !== undefined ? [...new Set(Object.values(slotted).flatMap((l) => l.filter((n): n is string => n !== null)))] : words('members', true);
    result = { ...common(), kind: 'set', members, slots: slotted, ...defined({ device: text('device') }) };
  } else {
    const a = text('attachment');
    if (a !== undefined && (a.includes('/') || a.includes('\\') || a === '' || a.startsWith('.')))
      bad('attachment', `the attachment ${JSON.stringify(a)} is not a file's name beside the page`);
    const h = text('hash', a !== undefined);
    if (h !== undefined && !HASH.test(h)) bad('hash', `the hash ${JSON.stringify(h)} is not \`sha256:\` and 64 lower-case hex digits`);
    if (h !== undefined && a === undefined) bad('hash', 'a hash with no attachment: the hash is of the attachment');
    // version 1's config named its form `scheme`
    const format = text('format') ?? (fm.kind === 'config' ? text('scheme') : undefined);
    result = {
      ...common(),
      kind: kind as ItemKind,
      ...defined({
        format,
        engine: text('engine'),
        attachment: a,
        hash: h,
        rate: whole('rate'),
        channels: whole('channels'),
        bits: whole('bits'),
        frames: whole('frames'),
        cells,
      }),
      recipe: recipe(fm.recipe, lineOf('recipe'), problems),
    };
  }
  return problems.length ? { problems: problems.sort((a, b) => a.line - b.line) } : { page: result };
}

function defined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

function recipe(v: YamlValue | undefined, line: number, problems: Problem[]): Recipe {
  if (v === undefined || v === null) return {};
  if (typeof v !== 'object' || Array.isArray(v)) {
    problems.push({ line, message: '`recipe` is a map of edits (`start: 1200`, `gain: -3`)' });
    return {};
  }
  const out: { [key: string]: number | boolean } = {};
  for (const [key, value] of Object.entries(v as { readonly [key: string]: YamlValue })) {
    const want = RECIPE[key];
    if (!want) problems.push({ line, message: `the recipe's \`${key}\` is no edit: ${Object.keys(RECIPE).join(', ')}` });
    else if (want === 'boolean' ? typeof value !== 'boolean' : typeof value !== 'number' || (want === 'frames' && (!Number.isInteger(value) || value < 0)))
      problems.push({ line, message: `the recipe's \`${key}\` is ${JSON.stringify(value)}, not ${want === 'frames' ? 'a whole number of frames' : `a ${want}`}` });
    else out[key] = value as number | boolean;
  }
  if (typeof out.start === 'number' && typeof out.end === 'number' && out.end <= out.start)
    problems.push({ line, message: `the recipe ends at frame ${out.end}, not after its start, ${out.start}` });
  return out;
}

function slots(v: YamlValue | undefined, line: number, problems: Problem[]): { readonly [what: string]: readonly (string | null)[] } {
  if (v === undefined || v === null) return {};
  if (typeof v !== 'object' || Array.isArray(v)) {
    problems.push({ line, message: '`slots` is a map of lists (`samples: [samples/pack/00-kick, null]`), a page per slot, `null` an empty one' });
    return {};
  }
  const out: { [what: string]: (string | null)[] } = {};
  for (const [what, list] of Object.entries(v as { readonly [key: string]: YamlValue })) {
    if (!Array.isArray(list) || !list.every((n) => n === null || typeof n === 'string'))
      problems.push({ line, message: `the slots of \`${what}\` are not a list of pages' names and \`null\`` });
    else out[what] = [...(list as readonly (string | null)[])];
  }
  return out;
}

function placements(v: YamlValue | undefined, line: number, problems: Problem[]): readonly Placement[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) {
    problems.push({ line, message: '`placements` is a list, each a map with a `slot`' });
    return [];
  }
  const out: Placement[] = [];
  (v as readonly YamlValue[]).forEach((p, i) => {
    const m = typeof p === 'object' && p !== null && !Array.isArray(p) ? (p as { readonly [key: string]: YamlValue }) : undefined;
    const slot = m?.slot;
    if (!m || (typeof slot !== 'string' && typeof slot !== 'number')) {
      problems.push({ line, message: `placement ${i + 1} has no \`slot\`: each is a map with the device's address, \`slot: "017"\`` });
      return;
    }
    const item = m.item,
      name = m.name;
    out.push({ slot: String(slot), ...(typeof item === 'string' ? { item } : {}), ...(typeof name === 'string' ? { name } : {}) });
  });
  return out;
}

/** A problem in a library, naming its page and line. */
export interface LibraryProblem extends Problem {
  readonly page: string;
}

/** A library read: its name, every page by name, the items kept more than once, and every problem. */
export interface Library {
  readonly name?: string;
  /** The format its page names: version 1 is read, and `migrateLibrary` writes it as version 2. */
  readonly format?: (typeof FORMATS)[number];
  readonly pages: ReadonlyMap<string, LibraryPage>;
  /** Hashes kept on more than one page, with those pages' names: one item, kept twice. */
  readonly duplicates: ReadonlyMap<string, readonly string[]>;
  readonly problems: readonly LibraryProblem[];
}

/**
 * A library read from its pages' texts by path, and the paths of its other files (the attachments). Every page is read;
 * a page with problems is left out of `pages` and its problems listed. Links (a snapshot's or a set's device, a set's
 * members) must name a page, and an attachment must be a file beside its page.
 */
export function readLibrary(texts: Readonly<Record<string, string>>, files: readonly string[] = []): Library {
  const problems: LibraryProblem[] = [];
  const pages = new Map<string, LibraryPage>();
  let libraryName: string | undefined;
  let libraryFormat: (typeof FORMATS)[number] | undefined;
  const root = texts[`${LIBRARY_PAGE}.md`];
  if (root === undefined) problems.push({ page: LIBRARY_PAGE, line: 1, message: `no ${LIBRARY_PAGE}.md: a library's root holds its page, \`format: ${FORMAT}\`` });
  else {
    const read = readLibraryPage(root);
    if ('problems' in read) {
      for (const p of read.problems) problems.push({ page: LIBRARY_PAGE, ...p });
      return { pages, duplicates: new Map(), problems };
    }
    libraryName = read.name;
    libraryFormat = read.format;
  }

  for (const [path, text] of Object.entries(texts)) {
    const name = pageName(path);
    if (typeof name !== 'string') {
      problems.push({ page: path, line: 1, message: name.problem });
      continue;
    }
    if (name === LIBRARY_PAGE) continue;
    const read = readEntry(name, text);
    if ('problems' in read) for (const p of read.problems) problems.push({ page: name, ...p });
    else pages.set(name, read.page);
  }

  const fileSet = new Set(files.map((f) => f.replace(/\\/g, '/')));
  const dir = (name: string) => (name.includes('/') ? name.slice(0, name.lastIndexOf('/') + 1) : '');
  const byHash = new Map<string, string[]>();
  const link = (from: string, key: string, to: string) => {
    if (!pages.has(to) && !texts[`${to}.md`]) problems.push({ page: from, line: lineOfKey(texts, from, key), message: `\`${key}\` names ${to}, which is no page of the library` });
  };
  for (const page of pages.values()) {
    if (isItem(page) && page.attachment) {
      if (!fileSet.has(dir(page.name) + page.attachment))
        problems.push({ page: page.name, line: lineOfKey(texts, page.name, 'attachment'), message: `the attachment ${page.attachment} is not beside the page` });
      if (page.hash) byHash.set(page.hash, [...(byHash.get(page.hash) ?? []), page.name]);
    }
    if ((page.kind === 'snapshot' || page.kind === 'set') && page.device) link(page.name, 'device', page.device);
    if (page.kind === 'set') {
      const listed = page.meta.members !== undefined ? page.members : [];
      for (const m of listed) link(page.name, 'members', m);
      for (const list of Object.values(page.slots)) for (const m of list) if (m !== null && !listed.includes(m)) link(page.name, 'slots', m);
    }
  }
  const duplicates = new Map([...byHash].filter(([, names]) => names.length > 1));
  return { ...(libraryName !== undefined ? { name: libraryName } : {}), ...(libraryFormat ? { format: libraryFormat } : {}), pages, duplicates, problems };
}

function lineOfKey(texts: Readonly<Record<string, string>>, name: string, key: string): number {
  const text = texts[`${name}.md`];
  if (text === undefined) return 1;
  const page = readPage(text);
  return 'problems' in page ? 1 : (page.lines[key] ?? 1);
}

/**
 * A page's text with one frontmatter key's line rewritten (`value` gives the new value from the old, or undefined to
 * leave it), every other line as it was; or with the key added before the closing `---` when the page lacks it and
 * `add` is given. Undefined when nothing changes.
 */
export function rewrite(text: string, key: string, value: (old: string) => string | undefined, to = key, add?: string): string | undefined {
  const page = readPage(text);
  if ('problems' in page) return undefined;
  const line = page.lines[key];
  const old = page.frontmatter[key];
  const lines = text.split('\n');
  if (line === undefined && add !== undefined && lines[0] === '---') {
    const close = lines.indexOf('---', 1);
    if (close < 0) return undefined;
    lines.splice(close, 0, `${to}: ${add}`);
    return lines.join('\n');
  }
  if (line === undefined || typeof old !== 'string') return undefined;
  const next = value(old);
  if (next === undefined) return undefined;
  lines[line - 1] = `${to}: ${next}`;
  return lines.join('\n');
}

/**
 * A library of version 1 written as version 2: its page's format, and each page whose `kind` is a word of version 1's
 * (`sample`, `patch`, `project`, `config`) with that line rewritten (and a config's `scheme` named `format`), nothing
 * else touched. The files to write.
 */
export function migrateLibrary(texts: Readonly<Record<string, string>>): { path: string; data: string }[] {
  const out: { path: string; data: string }[] = [];
  for (const [path, text] of Object.entries(texts)) {
    let data: string | undefined;
    if (path === `${LIBRARY_PAGE}.md`) data = rewrite(text, 'format', (f) => (f === FORMATS[0] ? FORMAT : undefined));
    else {
      data = rewrite(text, 'kind', (k) => V1_KINDS[k]);
      // version 1's config named its form `scheme`; version 2's every item names it `format`
      const page = readPage(text);
      if (data !== undefined && !('problems' in page) && page.frontmatter.kind === 'config' && page.frontmatter.format === undefined)
        data = rewrite(data, 'scheme', (v) => v, 'format') ?? data;
    }
    if (data !== undefined && data !== text) out.push({ path, data });
  }
  return out;
}
