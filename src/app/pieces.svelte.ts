// A piece of cells performed as a score (#520, decision 154): a page whose text is all it has, no MIDI beside it. Its
// notes are cells' own MIDI out (`pieceMidi`), made in the worker as they are asked for and held here, never kept as a
// page; the instruments its text takes name the voices its parts start on; and what its text takes of the person's, their
// fragments and recordings, goes to cells with it, as their pages stand now.
import { SvelteMap } from 'svelte/reactivity';
import { references } from '@yggi/cells';
import { DEFAULT_FOR, isItem, partVoice, type ItemPage, type ScorePart } from '../core';
import { cellsBlockOf } from '../core/cells/block';
import { takenIn } from '../core/cells/score-text';
import { instrumentText } from '../core/cells/through';
import { midiOfPiece, type Sounds } from '../web/cells/client';
import { cells } from './cells.svelte';
import { soundsFor } from './cells-sounds';
import { pageNamed } from './remotes.svelte';
import type { AuditionTarget } from './targets.svelte';

/** Whether a page is a piece of cells with no file beside it: its text its score. */
export const isPiece = (p: { kind: string }): p is ItemPage =>
  isItem(p as ItemPage) && p.kind === 'score' && (p as ItemPage).cells?.role === 'piece' && !(p as ItemPage).attachment;

/** A score page's text of cells, every block of it joined as cells joins them; none where it has none. */
export async function scoreTextOf(page: ItemPage): Promise<string | undefined> {
  const md = await cells.textOf(page);
  return instrumentText(md) ?? cellsBlockOf(md)?.text;
}

interface Page {
  readonly name: string;
  readonly text: string;
}

/** The person's fragments a text takes, and those they take in turn, each page's text as it is now. */
async function fragmentsFor(text: string): Promise<readonly Page[]> {
  const mine = new Map(cells.pages.flatMap((p) => (p.cells?.role === 'fragment' && p.cells.id ? [[p.cells.id, p] as const] : [])));
  const out = new Map<string, Page>();
  const todo = [text];
  for (let t = todo.pop(); t !== undefined; t = todo.pop())
    for (const { id } of references(t)) {
      const page = mine.get(id);
      if (!page || out.has(id)) continue;
      const md = await cells.textOf(page);
      out.set(id, { name: page.name, text: md });
      todo.push(instrumentText(md) ?? '');
    }
  return [...out.values()];
}

/** What a score's text takes beside its parts' instruments: the person's fragments, and the recordings it and they name. */
export async function besideText(text: string): Promise<{ readonly pages: readonly Page[]; readonly sounds: Sounds; readonly problems: readonly string[] }> {
  const pages = await fragmentsFor(text);
  return { pages, ...(await soundsFor([text, ...pages.map((p) => p.text)].join('\n'))) };
}

interface Piece {
  /** Its MIDI as cells writes it: the same bytes while what it is made of is the same. */
  readonly bytes: Uint8Array;
  /** What each of its voices is taken from, by the voice's name. */
  readonly taken: ReadonlyMap<string, string>;
  readonly of: string;
}
const read = new SvelteMap<string, Piece>();

/** A piece's page read, its notes written by cells; or why not (thrown), as cells says it. */
export async function pieceOf(page: ItemPage): Promise<Piece> {
  const text = await scoreTextOf(page);
  if (text === undefined) throw new Error(`${page.title} has no text of cells`);
  const pages = await fragmentsFor(text);
  const of = JSON.stringify([page.title, text, pages]);
  const held = read.get(page.name);
  if (held?.of === of) return held;
  const made: Piece = { bytes: await midiOfPiece(text, page.title, pages), taken: takenIn(text), of };
  read.set(page.name, made);
  return made;
}

/** The voice a piece's part starts on: the instrument its text takes for it where that is here, else the seed's for it (#272); none where its text writes the voice itself. */
export function takenOn(page: string, part: ScorePart, list: readonly AuditionTarget[]): AuditionTarget | undefined {
  const voice = partVoice(part);
  const id = voice === undefined ? undefined : read.get(page)?.taken.get(voice);
  if (id === undefined) return undefined;
  const idOf = (t: AuditionTarget) => {
    const p = t.kind === 'cells' && t.page ? pageNamed(t.page) : undefined;
    return p && isItem(p) ? p.cells?.id : undefined;
  };
  return list.find((t) => idOf(t) === id) ?? (DEFAULT_FOR[id] ? list.find((t) => t.id === `instruments/seed/${DEFAULT_FOR[id]}`) : undefined);
}
