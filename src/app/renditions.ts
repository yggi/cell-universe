// A patch of another engine as cells plays it (decision 226): the page's file, or its editor's draft while there is one,
// written as an instrument of cells by its engine's converter, kept in memory by what it was made from, never as a page.
import { conversionKey, converterOf, type ConvertFor, type Converted, type ItemPage } from '../core';
import { sha256 } from '../web/codec';
import { fileOf } from './page-file';

/** A rendition: its page of cells as the worker reads one, and what became of the patch's parameters. */
export interface Rendition extends Converted {
  /** Its fragment's id, its own by what it was made from. */
  readonly id: string;
}

/** How many are kept: a play's parts and a spread of samples' keys. */
const KEPT = 64;

class Renditions {
  readonly #made = new Map<string, Rendition>();
  #draft: (page: ItemPage) => Uint8Array | undefined = () => undefined;

  /** Where a page's edits not kept yet come from, as its patch file would hold them: its editor's, set by its driver. */
  draftsFrom(f: (page: ItemPage) => Uint8Array | undefined): void {
    this.#draft = f;
  }

  /** A page's patch as cells plays it; thrown where its file isn't one its converter reads. */
  async of(page: ItemPage, at?: ConvertFor): Promise<Rendition> {
    const converter = converterOf(page);
    if (!converter) throw new Error(`${page.title} isn’t a patch this computer can play.`);
    const file = this.#draft(page) ?? (await fileOf(page));
    const key = conversionKey(converter, await sha256(file), at);
    const kept = this.#made.get(key);
    if (kept) return kept;
    const made = converter.convert(file, at);
    if ('problem' in made) throw new Error(`${page.title}: ${made.problem}`);
    const id = `${page.engine}_${(await sha256(new TextEncoder().encode(key))).slice(0, 12)}`;
    const r: Rendition = { ...made, id, text: `---\nid: ${id}\nsource: ${converter.id}\n---\n\n\`\`\`cells\n${made.text}\n\`\`\`\n` };
    if (this.#made.size >= KEPT) this.#made.delete(this.#made.keys().next().value!);
    this.#made.set(key, r);
    return r;
  }
}

export const renditions = new Renditions();
