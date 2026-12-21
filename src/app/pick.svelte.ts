// What the pick window finds here (decision 191): the app's things said as candidates, and what was picked into which
// kind of place, kept in this browser (as the open rows are, decision 190), so the window ranks it higher next time.
import {
  find,
  indexOf,
  sourceOfPage,
  usesOf,
  used,
  type Ask,
  type Candidate,
  type CandidateKind,
  type FindIndex,
  type FindResult,
  type LibraryPage,
  type Scope,
  type Use,
} from '../core';
import type { PickFacets, PickPlace, PickRow, PickScope } from '../ui/pick';
import { keepJson, keptJson } from './kept';
import type { AuditionTarget } from './targets.svelte';

const KEY = 'pick.uses';
let uses = $state.raw<readonly Use[]>(usesOf(keptJson(KEY)));

/** A pick remembered: its candidate's key, the slot it went to. */
export function picked(key: string, slot: string): void {
  uses = used(uses, key, slot, Date.now());
  keepJson(KEY, uses);
}

/** A voice the providers declare, as a candidate: a device's from a device, this browser's from this computer. */
export const voiceCandidate = (t: AuditionTarget, source: Candidate['source']): Candidate => ({
  id: t.id,
  kind: 'voice',
  title: t.label,
  group: t.group,
  ...(t.about ? { about: t.about } : {}),
  tags: t.tags ?? [],
  source,
  ...(t.role === 'passed' ? {} : { drums: t.role === 'drums' }),
});

/** The window's search over an index: the scope it shows is the core scope it was handed, its ✕ the scope's wider one. */
export const searchOf =
  (index: FindIndex) =>
  (text: string, facets: PickFacets, scope: PickScope): FindResult =>
    find(index, { text, facets } as Ask, scope as Scope, uses);

/** One choice of a list that changes (decision 191 step 4): what it is set to, and how it is shown and found. */
export interface ListChoice {
  readonly value: string;
  readonly title: string;
  readonly group?: string;
  readonly about?: string;
  readonly tags?: readonly string[];
  readonly kind?: CandidateKind;
  readonly source?: Candidate['source'];
}

/** A page as a choice: its name the value, its title, tags and source its own. */
export const pageChoice = (p: LibraryPage, kind: CandidateKind = 'page'): ListChoice => ({ value: p.name, title: p.title, tags: p.tags, kind, source: sourceOfPage(p) });

/** A list that changes, picked in the window instead of a select: one place, unsaid, taking every kind it lists. */
export interface ListPick {
  readonly scope: Scope;
  readonly search: (text: string, facets: PickFacets, scope: PickScope) => FindResult;
  /** A row's value, as the list said it. */
  readonly valueOf: (row: PickRow) => string;
  /** The title of a value, or `none` where it lists none. */
  readonly titleOf: (value: string | undefined, none: string) => string;
}

export function listPick(id: string, label: string, choices: readonly ListChoice[]): ListPick {
  const candidates = choices.map((c): Candidate => ({
    id: c.value,
    kind: c.kind ?? 'page',
    title: c.title,
    ...(c.group ? { group: c.group } : {}),
    ...(c.about ? { about: c.about } : {}),
    tags: c.tags ?? [],
    source: c.source ?? 'mine',
  }));
  const index = indexOf(candidates);
  const kinds = [...new Set(candidates.map((c) => c.kind))];
  const scope: Scope = { id, label, slots: [{ id, label: '', kinds }] };
  const titles = new Map(choices.map((c) => [c.value, c.title]));
  return {
    scope,
    search: searchOf(index),
    valueOf: (row) => row.key.slice(row.key.indexOf(':') + 1),
    titleOf: (value, none) => (value !== undefined && titles.get(value)) || none,
  };
}

/** What is open that Ctrl K may add to (decision 191 step 5): a stage's candidates, its scope, how a pick is put in and heard. */
export interface PickHere {
  readonly candidates: readonly Candidate[];
  readonly scope: Scope;
  readonly put: (row: PickRow, place: PickPlace) => void;
  readonly hear?: (row: PickRow | undefined, place?: PickPlace) => void;
  readonly hearing?: boolean;
}

let open = $state.raw<PickHere | undefined>();
/** The stage open now, the last one shown: Ctrl K adds to it. */
export const pickHere = {
  get current(): PickHere | undefined {
    return open;
  },
  /** A stage shown; its cleanup takes it off again where it is still the one. */
  set(h: PickHere): () => void {
    open = h;
    return () => {
      if (open === h) open = undefined;
    };
  },
};
