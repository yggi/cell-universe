// A page heard from wherever it is shown (a pill, a card, a page's head, the tree): a recording's file, a score as saved
// (decision 201: its kept play on its own voices, its text of cells where it has one, whatever is open on its page), as
// the app's one playback (decisions 067 and 072): one at a time, the transport saying it, the same button stopping it,
// heard through the output the person chose.
import { isItem, scorePartsOf, type ItemPage, type LibraryPage, type MidiFile, type Performance, type SetupChange } from '../../core';
import type { ScoreText } from '../perform.svelte';
import { overlaid } from '../../core/changes';
import { cellsBlockOf } from '../../core/cells/block';
import { cellsPlayerOf } from '../../core/cells/player';
import { play as playWav } from '../audio';
import { isMidiScore, midiOf } from '../auditions.svelte';
import { notify } from '../notify.svelte';
import { fileOf } from '../page-file';
import { playback } from '../playback.svelte';
import { play as playNotes, timed } from '../player';
import { savedStageOf } from '../stage/saved-stage';

/** Whether a page can be heard as it is: a WAV recording, or a score kept as MIDI. */
export const audible = (p: LibraryPage | undefined): p is LibraryPage =>
  !!p && isItem(p) && !!p.attachment && ((p.kind === 'recording' && (p.format ?? 'wav') === 'wav') || isMidiScore(p));

export const hearing = {
  /** Whether this page is what plays now, as saved or on its stage. */
  playing: (page: LibraryPage): boolean => playback.playing(page.name) || playback.playing(savedKeyOf(page)),

  /** Hear a page, or stop it when it is what plays. */
  async toggle(page: LibraryPage): Promise<void> {
    if (hearing.playing(page)) return playback.stop();
    if (!audible(page)) return;
    const said = { key: page.name, title: page.title, page: page.name };
    try {
      if (page.kind === 'recording') await playWav(await fileOf(page), 0, said);
      else if (page.kind === 'score') await playAsSaved({ page: page as ItemPage, key: savedKeyOf(page), title: `${page.title}, as saved` });
      else playNotes(timed(await midiOf(page as Parameters<typeof midiOf>[0]), 1, 0.5), undefined, said);
    } catch (e) {
      notify(`${page.title} can't be heard: ${e instanceof Error ? e.message : String(e)}`, 'warn');
    }
  },
};

/** What a page plays as saved under: its stage's Play as saved plays there too. */
export const savedKeyOf = (page: LibraryPage): string => `${page.name}#saved`;

/** What a page plays as under a layer (decision 201): `${page}#layer`. */
export const layerKeyOf = (name: string): string => `${name}#layer`;

/** A score under a layer's changes, or stopped when that is what plays: its saved play with the layer's values over it. */
export async function toggleLayered(page: ItemPage, changes: readonly SetupChange[], layer: string): Promise<void> {
  if (playback.playing(layerKeyOf(page.name))) return playback.stop();
  try {
    await playAsSaved({ page, over: (p) => overlaid(p, changes, page.name, 'its stage'), key: layerKeyOf(page.name), title: `${page.title}, under ${layer}` });
  } catch (e) {
    notify(`${page.title} can't be heard: ${e instanceof Error ? e.message : String(e)}`, 'warn');
  }
}

/**
 * A score as saved (decisions 187, 201): its play kept, on its own voices, its text of cells or its MIDI's cells player;
 * the one way the tree's ▶, a stage's Play as saved and a layer's Play play it. Whatever is given (the stage's file, text
 * and what it starts as) is taken, the rest read from the page.
 */
export async function playAsSaved(what: {
  readonly page?: ItemPage;
  readonly key: string;
  readonly title: string;
  readonly file?: MidiFile;
  readonly text?: ScoreText;
  readonly performance?: Performance;
  readonly over?: (p: Performance) => Performance;
  readonly from?: number;
}): Promise<void> {
  // (read as it plays: the performer's module loads after the app's state, as a page's stage does)
  const { perform, pageDefault } = await import('../perform.svelte');
  const { cells } = await import('../cells.svelte');
  const page = what.page;
  if (!what.file && !page) throw new Error('nothing to play');
  const file = what.file ?? (await midiOf(page!));
  let text = what.text;
  if (text === undefined && page?.cells) text = cellsBlockOf(await cells.textOf(page))?.text;
  const player = text === undefined && page && !page.cells ? cellsPlayerOf(file, page.title) : undefined;
  const parts = scorePartsOf(file);
  const base = what.performance ?? pageDefault(page?.name ?? what.key, parts);
  const played = (what.over ?? ((p) => p))(base);
  const said = { key: what.key, title: what.title, ...(page ? { page: page.name } : {}), ...(what.from !== undefined ? { from: what.from } : {}) };
  // (its tree said on the setup's stage while it plays, though no stage of it is open: decision 201)
  const { setups } = await import('../setups.svelte');
  const { targets } = await import('../targets.svelte');
  const { stagesNow } = await import('../stage-now.svelte');
  const reading = { targets: targets(), knows: setups.knows(), routes: setups.loadedPage()?.routes ?? [] };
  stagesNow.say({ ...said, input: savedStageOf({ title: page?.title ?? what.title, ...(page ? { page: page.name } : {}) }, parts, played, reading) });
  await perform(file, played, said, false, text ?? (player && !('why' in player) ? player : undefined));
}
