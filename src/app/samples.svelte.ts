// An instrument of cells rendered note by note into samples (decision 128): the spread asked for in a dialog, each key
// rendered by cells in its worker as a one-note piece with the knobs as turned on its page, kept as recording pages
// with their `note` under recordings/rendered/<instrument>/, and gathered in a crate named after it.
import {
  converterOf,
  noteName,
  PEAK_BLOCK,
  peaksOfWav,
  samplePages,
  samplePerformance,
  sampleSpread,
  sampleKeys,
  slug,
  newCrate,
  type ItemPage,
  type LibraryFile,
  type SampleSpread,
} from '../core';
import { instrumentOf } from '../core/cells/through';
import { panelOfPage, performOf, type Sounds } from '../web/cells/client';
import { sha256 } from '../web/codec';
import { keepPeaks } from '../web/peaks';
import { soundsFor } from './cells-sounds';
import { cells } from './cells.svelte';
import { keep } from './changes.svelte';
import { dialogs } from './dialogs.svelte';
import { instrument } from './instrument.svelte';
import { route } from './route.svelte';
import { now, session } from './session.svelte';

/** What the samples dialog is given: the instrument's own range, if it names one, and the spread it starts from. */
export interface SamplesOptions {
  readonly kind: 'samples';
  readonly title: string;
  readonly body: string;
  readonly spread: SampleSpread;
  readonly range: { readonly lo: number; readonly hi: number } | null;
}

/** The spread asked for, rendered key by key and kept; false where it was cancelled or failed. */
export async function renderSamples(page: ItemPage): Promise<boolean> {
  const text = await cells.textOf(page);
  const id = instrumentOf(text);
  if (!id)
    return session.task('Rendering samples…', async () => {
      throw new Error(`${page.title} names no instrument of cells.`);
    });
  const range = (await panelOfPage(page.name, text).catch(() => null))?.range ?? null;
  const turned = instrument.turned(page);
  const spread = await dialogs.custom<SampleSpread>({
    kind: 'samples',
    title: `Render samples of ${page.title}`,
    body: `Each note rendered by cells${turned ? ' with its knobs as turned here' : ''}, kept as a recording with its note, under recordings/rendered, and gathered in a crate.`,
    confirm: 'Render',
    spread: sampleSpread(range),
    range,
  } as SamplesOptions);
  if (!spread) return false;
  const knobs = $state.snapshot(instrument.knobs[page.name]);
  const keys = sampleKeys(spread);
  cells.busy = page.name;
  return session
    .task(`Rendering samples of ${page.title}…`, async (task) => {
      const { sounds, problems } = await soundsFor(text);
      const dir = `recordings/rendered/${slug(page.title, 'instrument')}`;
      const added = now();
      const files: LibraryFile[] = [];
      const members: string[] = [];
      const made = new Set<string>();
      const said = new Set(problems);
      for (const [i, key] of keys.entries()) {
        task.progress = `Rendering ${noteName(key)}, ${i + 1} of ${keys.length}…`;
        const title = `${page.title} ${noteName(key)}`;
        // (a rendition of another engine's patch made for this key, so what follows the keyboard is where it puts it, decision 226)
        const own = converterOf(page) ? await cells.textOf(page, { key }) : text;
        const r = await performOf(
          samplePerformance(key, spread, instrumentOf(own) ?? id, title, knobs),
          [{ name: page.name, text: own }],
          undefined,
          sounds as Sounds,
          spread.tail,
        );
        for (const d of r.diagnostics) said.add(d);
        const got = await samplePages(
          { name: `${title}.wav`, bytes: r.wav },
          {
            dir,
            sha256,
            added,
            tags: ['rendered', 'samples'],
            title,
            source: `[[${page.name}]]`,
            pitch: key,
            note: `Rendered by cells from [[${page.name}]] at ${noteName(key)} (${key}), velocity ${spread.velocity}: held ${spread.seconds} s, ${spread.tail} s of tail, peak ${r.peakDb.toFixed(1)} dBFS.`,
            taken: (n) => made.has(n) || session.taken(n),
          },
        );
        if ('problem' in got) throw new Error(got.problem);
        const name = got.files[1]!.path.replace(/\.md$/, '');
        made.add(name);
        members.push(name);
        files.push(...got.files);
        const peaks = peaksOfWav(r.wav);
        if (!('problem' in peaks) && peaks.block === PEAK_BLOCK) await keepPeaks(session.store!, got.hash, peaks);
      }
      const crate = newCrate(`${page.title} samples`, members, session.taken, added);
      task.progress = `Keeping ${keys.length} samples…`;
      const notes = [...said].slice(0, 5);
      await keep({ say: `${keys.length} samples of ${page.title} rendered.${notes.length ? ` cells said: ${notes.join('; ')}.` : ''}`, write: [...files, crate] });
      route.go('crates', crate.path.replace(/\.md$/, ''));
    })
    .finally(() => (cells.busy = null));
}
