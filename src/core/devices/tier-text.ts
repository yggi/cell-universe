// A page of a device as text (decision 221): a note's prose, its blocks fenced, what a block draws said in its lines
// (`of: inside`) and where it stands after its name (`area=wide`, decision 089). What the app draws first is made from
// what the device is; the person's own is a note below the device's page, `devices/attic/play`, no kind of its own, so
// a reader that doesn't know it reads a note. Pure.
import type { LibraryFile } from '../format/names';
import type { Library, LibraryPage } from '../format/library';
import { readPage, writePage } from '../format/page';

/** What a page of a device is as text: its blocks, and the layout they are placed in. */
export interface TierText {
  readonly layout?: string;
  readonly body: string;
}

/** A block to write: its fence's name, its lines, the area it stands in. */
export interface TierBlock {
  readonly fence: string;
  readonly says?: Readonly<Record<string, string | undefined>>;
  readonly area?: string;
}

/** The tiers, by the word a page's name has for each: the address of Play is `control` (decision 214). */
const WORDS: Readonly<Record<string, string>> = { control: 'play', edit: 'edit', manage: 'manage' };

/** The name of a device's page kept as text, by its address: `edit/voices` below the device's own page. */
export function tierPageName(device: string, at: string): string {
  const [top, ...rest] = at.split('/');
  return [device, WORDS[top!] ?? top, ...rest].join('/');
}

/** Whether a page is a device's page kept as text, of which device and at which address: a note that stands below it. */
export function tierPageOf(page: LibraryPage, pageOf: (name: string) => LibraryPage | undefined): { readonly device: string; readonly at: string } | undefined {
  if (page.kind !== 'prose') return undefined;
  const parts = page.name.split('/');
  for (let i = parts.length - 1; i > 0; i--) {
    const tier = Object.keys(WORDS).find((t) => WORDS[t] === parts[i]);
    const device = parts.slice(0, i).join('/');
    if (tier && pageOf(device)?.kind === 'device') return { device, at: [tier, ...parts.slice(i + 1)].join('/') };
  }
  return undefined;
}

/** Every page of a device kept as text. */
export const tierPagesOf = (library: Library | null | undefined, device: string): LibraryPage[] => {
  if (library?.pages.get(device)?.kind !== 'device') return [];
  return [...library.pages.values()].filter((p) => p.name.startsWith(`${device}/`) && tierPageOf(p, (n) => library.pages.get(n))?.device === device);
};

/** Blocks as a page's text. */
export const blocksText = (blocks: readonly TierBlock[]): string =>
  blocks
    .map((b) => {
      const lines = Object.entries(b.says ?? {}).flatMap(([k, v]) => (v === undefined ? [] : [`${k}: ${v}`]));
      return ['```' + b.fence + (b.area ? ` area=${b.area}` : ''), ...lines, '```'].join('\n');
    })
    .join('\n\n') + '\n';

/** What a block's lines say, each `key: value`; a line that is none is left. */
export function blockSays(text: string): Readonly<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const line of text.split('\n')) {
    const m = /^\s*([\w-]+)\s*:\s*(.*?)\s*$/.exec(line);
    if (m) out[m[1]!] = m[2]!;
  }
  return out;
}

/** A device's page kept as the person has it: a note below the device's, its layout named, what else that note says (`was`) as it was. */
export function tierPageFile(device: { readonly name: string; readonly title: string }, at: string, label: string, text: TierText, was?: string): LibraryFile {
  const read = was === undefined ? undefined : readPage(was);
  const { layout: _, ...rest } = read && !('problems' in read) ? read.frontmatter : { title: `${label} of ${device.title}`, tags: [] };
  return {
    path: `${tierPageName(device.name, at)}.md`,
    data: writePage({ frontmatter: { ...rest, ...(text.layout ? { layout: text.layout } : {}) }, body: `\n${text.body.trim()}\n` }),
  };
}
