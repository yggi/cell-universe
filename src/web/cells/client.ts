// The page's way to the cells worker (decision 039): one worker, made when first asked, each request answered by id.
import type { MixedVoice } from '../../core/cells/hands';
import type { CellsDiagnostic, EntryView, FromCells, RemotePage, ToCells } from './messages';
import { workerRpc } from '../rpc';
import type { CellsPerformance, Knob } from '../../core/cells/perform';
import type { Take } from '../../core/cells/take';

type Ask = ToCells extends infer T ? (T extends { id: number } ? Omit<T, 'id'> : never) : never;
const rpc = workerRpc<ToCells, FromCells>(() => new Worker(new URL('./cells.worker.ts', import.meta.url), { type: 'module' }), 'The cells worker');
const ask = (m: Ask): Promise<FromCells> => rpc(m as Omit<ToCells, 'id'>);
const fail = (m: FromCells): never => {
  throw new Error(m.type === 'problem' ? m.problem : `cells answered ${m.type}`);
};

/** The person's cells pages filed as cells' layer, and the catalogue it makes with the seed. */
export async function fileLayer(
  pages: readonly { readonly name: string; readonly text: string }[],
): Promise<{ entries: readonly EntryView[]; left: readonly string[]; folders: readonly (readonly [string, string])[] }> {
  const m = await ask({ type: 'layer', pages });
  return m.type === 'layer' ? { entries: m.entries, left: m.left, folders: m.folders } : fail(m);
}

/** A file brought in as a cells page, as cells reads it, or why it isn't one (thrown). */
export async function cellsFile(name: string, text: string) {
  const m = await ask({ type: 'file', name, text });
  return m.type === 'file' ? { text: m.text, role: m.role } : fail(m);
}

/** A fragment's nearest, by cells' repository. */
export async function nearOf(entry: string, k = 8) {
  const m = await ask({ type: 'near', entry, k });
  return m.type === 'near' ? m.near : fail(m);
}

/** The library's recordings a text's voices name, WAV files by what is inside `sound(…)` (decision 071). */
export type Sounds = Readonly<Record<string, Uint8Array>>;

/** A fragment heard alone, or a piece, rendered by cells to a 32-bit float WAV, its `sound(…)` voices playing `sounds`. */
export async function renderOf(role: 'fragment' | 'piece', text: string, seconds?: number, sounds?: Sounds) {
  const m = await ask({ type: 'render', role, text, ...(seconds ? { seconds } : {}), ...(sounds && Object.keys(sounds).length ? { sounds } : {}) });
  return m.type === 'render' ? m : fail(m);
}

/** A recording through an effect written in cells (decision 075): the piece rendered at the recording's rate, a tail after it. */
export async function effectOf(text: string, sounds: Sounds, rate: number, seconds: number, tail: number) {
  const m = await ask({ type: 'render', role: 'piece', text, sounds, rate, seconds, tail });
  return m.type === 'render' ? m : fail(m);
}

/** A MIDI file heard through the instrument a cells page takes (`&bassV from bass`), rendered by cells to a WAV (decision 052). */
export async function throughOf(midi: Uint8Array, page: string, seconds?: number, sounds?: Sounds) {
  const m = await ask({ type: 'through', midi, page, ...(seconds ? { seconds } : {}), ...(sounds && Object.keys(sounds).length ? { sounds } : {}) });
  return m.type === 'render' ? m : fail(m);
}

/** A performance's voices on instruments of cells rendered as one cells piece (decision 105), the instruments' pages filed for it. */
export async function performOf(
  performance: CellsPerformance,
  pages: readonly { readonly name: string; readonly text: string }[],
  seconds?: number,
  sounds?: Sounds,
  tail?: number,
) {
  const m = await ask({
    type: 'perform',
    performance,
    pages,
    ...(seconds ? { seconds } : {}),
    ...(sounds && Object.keys(sounds).length ? { sounds } : {}),
    ...(tail !== undefined ? { tail } : {}),
  });
  return m.type === 'render' ? m : fail(m);
}

/** A take played live rendered again headless, its moves where they were made (decision 116). */
export async function replayOf(take: Take, frames: number, pages: readonly { readonly name: string; readonly text: string }[], sounds?: Sounds) {
  const m = await ask({ type: 'replay', take, frames, pages, ...(sounds && Object.keys(sounds).length ? { sounds } : {}) });
  return m.type === 'render' ? m : fail(m);
}

/** An instrument page's knobs, a kit's members (decision 105), and its heads. */
export async function panelOfPage(
  name: string,
  page: string,
): Promise<{
  readonly knobs: readonly Knob[];
  readonly members: readonly string[] | null;
  readonly heads: readonly string[];
  readonly range: { readonly lo: number; readonly hi: number } | null;
  readonly voices: readonly MixedVoice[];
}> {
  const m = await ask({ type: 'panel', name, page });
  return m.type === 'panel' ? { knobs: m.knobs, members: m.members, heads: m.heads, range: m.range, voices: m.voices } : fail(m);
}

/** An instrument's page as a device takes it (decision 192): its bytecode and what a reader of it needs, its knobs resting at `knobs`, or why not (thrown). */
export async function encodeOf(name: string, page: string, title: string, knobs?: Readonly<Record<string, number>>) {
  const m = await ask({ type: 'encode', name, page, title, ...(knobs ? { knobs } : {}) });
  return m.type === 'encode' ? m.piece : fail(m);
}

/** A score's sections, by its text of cells: when each begins, in seconds, and what it is called; none where nothing in it arranges any. */
export async function sectionsOf(text: string) {
  const m = await ask({ type: 'sections', text });
  return m.type === 'sections' ? m.sections : fail(m);
}

/** A score's first seconds as a MIDI file, by its text of cells, a track a voice; or why not (thrown). */
export async function midiOfText(text: string, title: string, seconds: number) {
  const m = await ask({ type: 'midi', text, title, seconds });
  return m.type === 'midi' ? m.bytes : fail(m);
}

/** As much of a piece as cells' MIDI out takes, by its text and the person's fragments it takes, a track a voice; or why not (thrown). */
export async function midiOfPiece(text: string, title: string, pages: readonly { readonly name: string; readonly text: string }[]) {
  const m = await ask({ type: 'midi', text, title, pages });
  return m.type === 'midi' ? m.bytes : fail(m);
}

/** A score's MIDI file run through a processor page's cells block (decision 059), in the worker: the notes it plays. */
export async function eventsOf(midi: Uint8Array, page: string, title: string) {
  const m = await ask({ type: 'events', midi, page, title });
  return m.type === 'events' ? m.file : fail(m);
}

/** A cells repository's pages under `root`, read in the worker: the pinned tag's, or the files of another handed in. */
export async function remotePages(root: string, files?: readonly { readonly path: string; readonly text: string }[]) {
  const m = await ask({ type: 'remote', root, ...(files ? { files } : {}) });
  return m.type === 'remote' ? { pages: m.pages, problems: m.problems } : fail(m);
}

/** What cells says of a page's text, with the person's fragments resolved: its diagnostics, placed on the page's lines. */
export async function checkOf(text: string): Promise<readonly CellsDiagnostic[]> {
  const m = await ask({ type: 'check', text });
  return m.type === 'check' ? m.diagnostics : fail(m);
}

export type { CellsDiagnostic, EntryView, RemotePage };
