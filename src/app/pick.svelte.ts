// What the pick window finds here (decision 191): the app's things said as candidates, and what was picked into which
// kind of place, kept in this browser (as the open rows are, decision 190), so the window ranks it higher next time.
import { find, usesOf, used, type Ask, type Candidate, type FindIndex, type FindResult, type Scope, type Use } from '../core';
import type { PickFacets, PickScope } from '../ui/pick';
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
