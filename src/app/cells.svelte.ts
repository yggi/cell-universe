// The library's cells, as the Cells view and a cells page see them (decisions 003, 008, 039): the person's cells pages
// read by cells in its worker, filed as its layer and listed with its seed; a fragment's neighbours; a fragment heard
// alone or a piece heard, and rendered into a recording page beside the others. cells computes; the library keeps.
import { soundsFor } from './cells-sounds';
import { converterOf, isItem, type ConvertFor, PEAK_BLOCK, peaksOfWav, samplePages, type ItemPage } from '../core';
import { fileLayer, nearOf, renderOf, type EntryView } from '../web/cells/client';
import { sha256 } from '../web/codec';
import { keepPeaks } from '../web/peaks';
import { readBytes } from '../web/store';
import { play } from './audio';
import { playback } from './playback.svelte';
import { change, keep } from './changes.svelte';
import { route } from './route.svelte';
import { move } from './organize.svelte';
import { renditions } from './renditions';
import { pageNamed, remotes } from './remotes.svelte';
import { now, session } from './session.svelte';

/** Seconds a fragment or a piece is heard for here; a render to a recording takes up to cells' 30. */
export const HEAR_SECONDS = 8;

class Cells {
  entries = $state.raw<readonly EntryView[]>([]);
  /** The person's pages cells left out of its layer, and why. */
  left = $state.raw<readonly string[]>([]);
  /** cells' fragment folders and the facet each gives, by folder: where a page of the person's is filed under a facet. */
  folders = $state.raw<readonly (readonly [string, string])[]>([]);
  loading = $state(false);
  error = $state('');
  /** What is being heard or rendered, by its id or page. */
  busy = $state<string | null>(null);
  /** What is heard now, by its key: the app's one playback's (decision 067), while what plays is one of cells'. */
  get heard(): string | null {
    const k = playback.now?.key;
    return k?.startsWith('cells:') ? k.slice(6) : null;
  }
  /** The fragment the Cells view opens on, set by a page that sends the person there. */
  focus = $state<string | null>(null);
  private key = '';

  /** The library's cells pages: fragments and pieces as cells writes them. */
  get pages(): ItemPage[] {
    return session.pages.filter((p): p is ItemPage => isItem(p) && !!p.cells);
  }

  /** Read again when the library's cells pages change (or when asked). */
  async refresh(force = false): Promise<void> {
    const pages = this.pages;
    const key = pages.map((p) => `${p.name}:${p.title}:${p.tags.join(',')}`).join('|');
    if (!session.store || (!force && key === this.key && this.entries.length)) return;
    this.key = key;
    this.loading = true;
    this.error = '';
    try {
      const store = session.store;
      const texts = await Promise.all(pages.map(async (p) => ({ name: p.name, text: new TextDecoder().decode(await readBytes(store, `${p.name}.md`)) })));
      const got = await fileLayer(texts);
      this.entries = got.entries;
      this.left = got.left;
      this.folders = got.folders;
    } catch (e) {
      this.error = e instanceof Error ? e.message : String(e);
    } finally {
      this.loading = false;
    }
  }

  /** A page of the person's moved under a facet's folder, `cells/<folder>/`, so cells reads it as that facet's. */
  fileUnder(pageName: string, folder: string): Promise<boolean> {
    const p = this.pages.find((x) => x.name === pageName);
    if (!p) return Promise.resolve(false);
    return move(p, `cells/${folder}/${pageName.split('/').pop()}`);
  }

  near(id: string, k = 8) {
    return nearOf(id, k);
  }

  /** A page's cells text as cells reads it: its whole file, for the worker to read; a remote repository's as it holds it; `at` the key it is for, where it is a rendition made for one. */
  async textOf(page: ItemPage, at?: ConvertFor): Promise<string> {
    // (another engine's patch: as its converter writes it, decision 226)
    if (converterOf(page)) return (await renditions.of(page, at)).text;
    const remote = remotes.text(page.name);
    if (remote !== undefined) return remote;
    return await session.textOf(page.name);
  }

  /** A page of the person's written with its text edited (decision 041), as a change with an Undo. */
  save(page: ItemPage, after: string): Promise<boolean> {
    return change(`Saving ${page.title}…`, () => ({ say: `${page.title} saved.`, write: [{ path: `${page.name}.md`, data: after }] }));
  }

  /** Heard for a few seconds: a fragment alone in cells' host, a piece from its start. */
  async hear(key: string, role: 'fragment' | 'piece', text: string): Promise<void> {
    if (this.heard === key) return this.quiet();
    this.busy = key;
    this.error = '';
    try {
      const { sounds, problems } = await soundsFor(text);
      const r = await renderOf(role, text, HEAR_SECONDS, sounds);
      // (a recording it names that isn't here: heard silent, and said)
      if (problems.length) this.error = `Heard without ${problems.join('; ')}.`;
      const page = key.replace(/#draft$/, '');
      await play(r.wav, 0, { key: `cells:${key}`, title: pageNamed(page)?.title ?? 'A cells item', through: 'cells', kind: 'render', ...(pageNamed(page) ? { page } : {}) });
    } catch (e) {
      this.error = e instanceof Error ? e.message : String(e);
    } finally {
      this.busy = null;
    }
  }

  /** A cells page heard, or quietened when it is the one heard (decision 042: its page's action). */
  async hearPage(page: ItemPage): Promise<void> {
    if (page.cells) await this.hear(page.name, page.cells.role, await this.textOf(page));
  }

  /** A cells page rendered into a recording beside it. */
  async renderPage(page: ItemPage): Promise<boolean> {
    return !!page.cells && this.render(page.name, page.cells.role, await this.textOf(page), page.title, `[[${page.name}]]`);
  }

  quiet(): void {
    if (this.heard !== null) playback.stop();
  }

  /** Rendered by cells into a recording page under recordings/rendered, its source the fragment or the piece. */
  render(key: string, role: 'fragment' | 'piece', text: string, title: string, source: string): Promise<boolean> {
    this.busy = key;
    return session
      .task(`Rendering ${title}…`, async () => {
        const { sounds, problems } = await soundsFor(text);
        const r = await renderOf(role, text, undefined, sounds);
        const said = [...problems, ...r.diagnostics];
        const got = await samplePages(
          { name: `${title}.wav`, bytes: r.wav },
          {
            dir: 'recordings/rendered',
            sha256,
            added: now(),
            tags: ['rendered', 'cells'],
            title,
            source,
            note: `Rendered by cells from ${source}: ${r.seconds.toFixed(2)} s, peak ${r.peakDb.toFixed(1)} dBFS.${said.length ? ` cells said: ${said.slice(0, 5).join('; ')}.` : ''}`,
            taken: session.taken,
          },
        );
        if ('problem' in got) throw new Error(got.problem);
        const peaks = peaksOfWav(r.wav);
        if (!('problem' in peaks) && peaks.block === PEAK_BLOCK) await keepPeaks(session.store!, got.hash, peaks);
        await keep({ say: `${title} rendered: ${r.seconds.toFixed(2)} s.`, write: got.files });
        route.go('recordings', got.files[1]!.path.replace(/\.md$/, ''));
      })
      .finally(() => (this.busy = null));
  }
}

export const cells = new Cells();
export type { EntryView };
