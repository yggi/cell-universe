// Auditions (decision 049): a sound heard over a bassline, chords, a melody, an arpeggio or a sequence, each a page of
// the library tagged `audition`: a score plays as it is; an event processor plays over the first audition score tagged
// `chords`. The seed brings five; a person's own page joins by its tag. The seed itself is added here too.
import {
  ARRANGE_FEATURE,
  arrangeNotes,
  CELLS_ENGINE,
  converterOf,
  engineCells,
  engineOf,
  engineOfFeature,
  eventEngineOf,
  isSoundEngine,
  groupOf,
  groupOfPage,
  groupValues,
  hostWords,
  isItem,
  keepsDrums,
  mergeNotes,
  mergeRulesOf,
  overNotes,
  parametersOf,
  readMidi,
  seedToAdd,
  TRANSPOSE_FEATURE,
  writeMidi,
  type ItemPage,
  type MidiFile,
  type FeatureValues,
} from '../core';
import { withFeatureValues } from '../core/cells/events';
import { patternOf, sequencedScore } from '../core/cells/sequencer';
import { instrumentText } from '../core/cells/through';
import { eventsOf } from '../web/cells/client';
import { sha256 } from '../web/codec';
import { cells } from './cells.svelte';
import type { AuditionTarget } from './targets.svelte';
import { everyPage, pageNamed } from './remotes.svelte';
import { session } from './session.svelte';
import { change } from './changes.svelte';
import { notify } from './notify.svelte';
import { fileOf } from './page-file';
import { isPiece, pieceOf } from './pieces.svelte';
import { route } from './route.svelte';

export type { AuditionTarget } from './targets.svelte';

/** An instrument or a kit cells plays here: written in cells (decision 149), or a patch of another engine written so (decision 226). */
const isHeardInCells = (p: { kind: string }): p is ItemPage =>
  isItem(p as ItemPage) && p.kind === 'instrument' && (!!CELLS_ENGINE.voice?.(p as ItemPage) || !!converterOf(p as ItemPage));

/** Every instrument of cells in the library as where an audition plays (decision 052): always offered, rendered here. */
export function cellsTargets(): AuditionTarget[] {
  return (
    everyPage()
      .filter(isHeardInCells)
      // (those offered for auditions first, the seed's own, so a part's first voice is one of them; patches of other engines last; then by title)
      .sort(
        (a, b) =>
          Number(!!converterOf(a)) - Number(!!converterOf(b)) || Number(b.tags.includes('audition')) - Number(a.tags.includes('audition')) || a.title.localeCompare(b.title),
      )
      .map(cellsTarget)
  );
}

/** An instrument of cells' page as where notes play: rendered by cells, a kit's drums on their keys. */
export function cellsTarget(p: ItemPage): AuditionTarget {
  const engine = converterOf(p) ? engineOf(p.engine) : undefined;
  return {
    id: p.name,
    label: p.title,
    group: engine ? `${engine.label} patches, ${hostWords().toLowerCase()}` : hostWords(),
    engine: engine?.id ?? CELLS_ENGINE.id,
    kind: 'cells' as const,
    role: CELLS_ENGINE.voice?.(p) === 'drums' ? ('drums' as const) : ('pitched' as const),
    about: engine
      ? `A ${engine.label} patch written as an instrument of cells’, rendered in its worker: an approximation.`
      : p.tags.includes('drums')
        ? 'A kit of cells’, rendered in its worker; drum scores are heard on it.'
        : 'An instrument of cells’, rendered in its worker.',
    page: p.name,
    tags: p.tags.filter((t) => t !== 'audition' && t !== 'cells'),
    cells: () => cells.textOf(p),
  };
}

/** Whether a page is an event processor this app runs. */
export const isEventProcessor = (p: { kind: string }): p is ItemPage =>
  isItem(p as ItemPage) && p.kind === 'processor' && (p as ItemPage).stream === 'events' && (isCellsProcessor(p as ItemPage) || !!eventEngineOf((p as ItemPage).engine));
/** A processor of audio written in cells (decision 180): `stream: audio`, `engine: cells`, its piece over the live input `&in`. */
export const isAudioCellsProcessor = (p: { kind: string }): p is ItemPage =>
  isItem(p as ItemPage) && p.kind === 'processor' && (p as ItemPage).stream === 'audio' && (p as ItemPage).engine === CELLS_ENGINE.id && !!(p as ItemPage).cells;
/** A group of sound on a page of its own (decision 193): a Crossover or a Mixer, its parts beside it. */
export const isSoundGroupPage = (p: { kind: string }): p is ItemPage =>
  isItem(p as ItemPage) && p.kind === 'processor' && (p as ItemPage).stream === 'audio' && isSoundEngine((p as ItemPage).engine);
/** Whether a page is a processor of audio this app plays. */
export const isAudioProcessor = (p: { kind: string }): p is ItemPage => isAudioCellsProcessor(p) || isSoundGroupPage(p);
/** An event processor written in cells (decision 059): `engine: cells`, its ```cells piece run over a score in cells' worker. */
export const isCellsProcessor = (p: ItemPage): boolean => p.engine === CELLS_ENGINE.id && !!p.cells && p.stream !== 'audio';
export const isMidiScore = (p: { kind: string }): p is ItemPage => isItem(p as ItemPage) && p.kind === 'score' && (p as ItemPage).format === 'midi' && !!(p as ItemPage).attachment;

/** A score to perform (#520): one kept as MIDI, or a piece of cells with no MIDI beside it, its notes cells' own. */
export const isPerformable = (p: { kind: string }): p is ItemPage => isMidiScore(p) || isPiece(p);

/** The order auditions are offered in, by a tag each may have; the rest after, by title. */
const ORDER = ['bassline', 'chords', 'melody', 'arpeggiator', 'step-sequencer'];
const rank = (p: ItemPage) => {
  const i = ORDER.findIndex((t) => p.tags.includes(t));
  return i < 0 ? ORDER.length : i;
};

/** The pages offered as auditions: scores and event processors tagged `audition`. */
export function auditions(): ItemPage[] {
  return everyPage()
    .filter((p): p is ItemPage => p.tags.includes('audition') && (isMidiScore(p) || isEventProcessor(p)))
    .sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title));
}

/** The drum scores a kit is auditioned with: every MIDI score tagged `drums`, by title (decision 052). */
export function drumAuditions(): ItemPage[] {
  return everyPage()
    .filter((p): p is ItemPage => isMidiScore(p) && p.tags.includes('drums'))
    .sort((a, b) => a.title.localeCompare(b.title));
}

/** Scores a processor may run over: every MIDI score, the auditions' first. */
export function scores(): ItemPage[] {
  return everyPage()
    .filter(isMidiScore)
    .sort((a, b) => Number(b.tags.includes('audition')) - Number(a.tags.includes('audition')) || a.title.localeCompare(b.title));
}

/** What a processor plays over when nothing is chosen: the first audition score tagged `chords`, else any score tagged so. */
export function defaultInput(): ItemPage | undefined {
  const all = scores();
  return all.find((p) => p.tags.includes('chords') && p.tags.includes('audition')) ?? all.find((p) => p.tags.includes('chords')) ?? all[0];
}

/** A score's MIDI: its page's file, or a piece's as cells writes it, made as it is asked for and not kept. */
export const scoreBytes = async (page: ItemPage): Promise<Uint8Array> => (isPiece(page) ? (await pieceOf(page)).bytes : fileOf(page));

/** A score page's MIDI, read. */
export async function midiOf(page: ItemPage): Promise<MidiFile> {
  const read = readMidi(await scoreBytes(page));
  if ('problem' in read) throw new Error(`${page.title}: ${read.problem}`);
  return read;
}

/** The cells piece an event processor page plays: its own block, or its engine's written from its parameters (decision 066). */
export async function processorText(processor: ItemPage, here?: FeatureValues): Promise<string> {
  if (isCellsProcessor(processor)) {
    // (its values where it is used written into its free()s, decision 188)
    const md = await cells.textOf(processor);
    const text = here ? instrumentText(md) : undefined;
    return text ? '```cells\n' + withFeatureValues(text, here) + '\n```\n' : md;
  }
  const engine = eventEngineOf(processor.engine);
  const piece = engine && engineCells(engine, processor.meta, here);
  if (piece === undefined) throw new Error(`no cells piece for event engine ${processor.engine ?? ''}`);
  // (as a page holds it: the worker reads a page's ```cells block)
  return '```cells\n' + piece + '\n```\n';
}

/**
 * A score run through an event processor page, in cells' worker: its cells block, or its engine's piece (decision 066);
 * `here` its values where it is used, over its page's (decision 186).
 */
export async function processed(processor: ItemPage, input: MidiFile, here?: FeatureValues): Promise<MidiFile> {
  // one that runs here, note for note (decision 183): the score's notes played through it as keys would be
  const engine = isCellsProcessor(processor) ? undefined : eventEngineOf(processor.engine);
  // (a group on a page of its own, decision 193: its parts through their processors, made one)
  if (engine?.id === 'arrange') return throughFeatures(input, [ARRANGE_FEATURE], [groupValues(groupOfPage(processor.meta))], false);
  if (engine?.id === 'merge') return { ...input, notes: mergeNotes([input.notes], mergeRulesOf(parametersOf(engine, processor.meta, here))) };
  const live = engine?.live;
  if (live && !engine.piece) return { ...input, notes: overNotes(() => live(parametersOf(engine, processor.meta, here)), input.notes) };
  // (a sequencer: the score's notes the keys it is played by, its switches among its values, decision 203)
  if (isCellsProcessor(processor)) {
    const pattern = patternOf(await processorText(processor, here));
    if (pattern) return sequencedScore(pattern, input, here);
  }
  const bytes = writeMidi({ ppq: input.ppq, name: processor.title, micros: input.tempos[0]?.micros, meter: input.meters[0], notes: input.notes, end: input.end });
  return eventsOf(bytes, await processorText(processor, here), processor.title);
}

/**
 * A score run through a feature named by an engine of this computer's (decision 186): as a page of that engine with no
 * parameters of its own would run it, its values those it is set to where it is used.
 */
export async function processedBy(engineId: string, input: MidiFile, here?: FeatureValues): Promise<MidiFile> {
  const engine = eventEngineOf(engineId);
  if (!engine) throw new Error(`No engine ${engineId} here.`);
  const values = parametersOf(engine, {}, here);
  if (engine.id === 'merge') return { ...input, notes: mergeNotes([input.notes], mergeRulesOf(values)) };
  const live = engine.live;
  if (live && !engine.piece) return { ...input, notes: overNotes(() => live(values), input.notes) };
  const piece = engine.piece?.(values);
  if (piece === undefined) throw new Error(`no cells piece for event engine ${engineId}`);
  const bytes = writeMidi({ ppq: input.ppq, name: engine.label, micros: input.tempos[0]?.micros, meter: input.meters[0], notes: input.notes, end: input.end });
  return eventsOf(bytes, '```cells\n' + piece + '\n```\n', engine.label);
}

/** Notes moved by semitones, those on the drums' channel kept on their keys. */
export const movedBy = (f: MidiFile, by: number): MidiFile =>
  by ? { ...f, notes: f.notes.map((n) => (n.channel === 9 ? n : { ...n, key: Math.max(0, Math.min(127, n.key + by)) })) } : f;

/**
 * A part's notes through a chain's features in turn (decision 185), each with its values where it is used, over what the one
 * before gave. A group (decision 193) splits them, runs each of its parts through its own features alike, and makes them one.
 * `drums`: the notes are a part's of drums, which a feature that keeps drums on their keys passes by (decision 186).
 */
export async function throughFeatures(input: MidiFile, features: readonly string[], values: readonly (FeatureValues | undefined)[], drums: boolean): Promise<MidiFile> {
  let own = input;
  for (const [n, e] of features.entries()) {
    // (nothing left to run: a part of a group no note landed in)
    if (!own.notes.length) return own;
    const here = values[n];
    if (e === ARRANGE_FEATURE) {
      const g = groupOf(here);
      const parts = await Promise.all(arrangeNotes(g, own.notes).map((notes, i) => throughFeatures({ ...own, notes }, g.parts[i]!.features, g.parts[i]!.values ?? [], drums)));
      own = {
        ...own,
        notes: mergeNotes(
          parts.map((p) => p.notes),
          g.join,
        ),
      };
      continue;
    }
    const engineId = engineOfFeature(e);
    const engine = engineId !== undefined ? eventEngineOf(engineId) : undefined;
    if (drums && engine && keepsDrums(engine, parametersOf(engine, {}, here))) continue;
    // (cells' Transpose played here, as a plain one is: its shift each note's, a part of drums kept on its keys unless it
    // moves them, decision 188)
    if (e === TRANSPOSE_FEATURE) {
      if (!drums || here?.drums === 'move') own = movedBy(own, typeof here?.shift === 'number' ? Math.round(here.shift) : 0);
      continue;
    }
    own = engineId !== undefined ? await processedBy(engineId, own, here) : await processed(pageNamed(e) as ItemPage, own, here);
  }
  return own;
}

/** What an audition plays: a score's notes, or a processor's over its input (the default's when none is named). */
export async function auditionFile(page: ItemPage, input?: string): Promise<MidiFile> {
  if (isMidiScore(page)) return midiOf(page);
  const from = (input ? pageNamed(input) : undefined) ?? defaultInput();
  if (!from || !isMidiScore(from)) throw new Error('no score tagged chords to play it over: add the seed, or tag one `chords` and `audition`');
  return processed(page, await midiOf(from));
}

/** The seed's files the library lacks, written: nothing of the person's is overwritten, a page kept is kept with its file. */
export function addSeed(): Promise<boolean> {
  let none = false;
  return change(
    'Adding the seed…',
    async () => {
      const pages = session.library?.pages;
      const has = (path: string) => !!pages?.has(path.replace(/\.[^./]+$/, ''));
      const files = await seedToAdd(sha256, has);
      none = !files.length;
      return files.length ? { say: `Added the seed: ${files.filter((f) => f.path.endsWith('.md')).length} pages.`, write: files } : null;
    },
    { made: () => route.go('devices', 'computer', 'manage/engines') },
  ).then((ok) => (none && notify('The library has the seed already.', 'info'), ok));
}
