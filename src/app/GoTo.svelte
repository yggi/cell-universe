<script lang="ts">
  // Ctrl or ⌘ K (decision 023) on the pick window (decision 191 step 5): going to a page, a view or a tag and doing an
  // action, found as every add is, and adding to the play open where a stage is shown; going to it is every row's first
  // place, Tab moves to where it would go in the play. It replaces the palette, its words the same.
  import type { PaletteCommand as Command } from '@yggi/cell-ui/ui';
  import { candidateKey, EVERYWHERE, indexOf, pageCandidate, tagCounts, type Candidate, type CandidateKind, type LibraryPage, type Scope } from '../core';
  import { Pick, type PickPlace, type PickRow } from '../ui/pick';
  import { codeOf } from './kinds';
  import { picked, pickHere, searchOf } from './pick.svelte';
  import { route, VIEWS, viewOf } from './route.svelte';
  import { session } from './session.svelte';

  let { actions, open = $bindable(false) }: { actions: readonly Command[]; open?: boolean } = $props();

  const kindOfPage = (p: LibraryPage): CandidateKind => (p.kind === 'score' ? 'score' : p.kind === 'recording' ? 'recording' : 'page');
  const here = $derived(pickHere.current);
  const candidates = $derived.by((): Candidate[] => {
    if (!open) return [];
    const adds = here?.candidates ?? [];
    const added = new Set(adds.filter((c) => c.page).map((c) => c.id));
    const pages = session.pages.filter((p) => !added.has(p.name)).map((p) => pageCandidate(p, kindOfPage(p), { about: `${codeOf(p)} · ${p.name}` }));
    const doing = actions.map((a): Candidate => ({
      id: a.id,
      kind: 'action',
      title: a.label,
      ...(a.group ? { group: a.group } : {}),
      ...(a.hint ? { about: a.hint } : {}),
      tags: [],
      source: 'computer',
    }));
    const views = VIEWS.map((v): Candidate => ({ id: v.id, kind: 'view', title: v.label, about: v.group, tags: [], source: 'computer' }));
    const tags = tagCounts(session.pages).map(([t, n]): Candidate => ({ id: t, kind: 'tag', title: `#${t}`, about: `${n} page${n === 1 ? '' : 's'}`, tags: [t], source: 'mine' }));
    return [...doing, ...adds, ...pages, ...views, ...tags];
  });
  const index = $derived(indexOf(candidates));
  const search = $derived(searchOf(index));
  /** Going to it first, then the play's places where a stage is open; what is no page goes nowhere but the play. */
  const scope = $derived.by((): Scope => {
    const nowhere = (here?.candidates ?? []).filter((c) => !c.page).map((c) => c.id);
    const go = { ...EVERYWHERE.slots[0]!, has: nowhere };
    return here ? { id: 'everywhere', label: 'Everywhere', slots: [go, ...here.scope.slots] } : { ...EVERYWHERE, slots: [go] };
  });
  const runs = $derived(new Map(actions.map((a) => [candidateKey({ kind: 'action', id: a.id }), a.run])));

  function onpick(row: PickRow, place: PickPlace): void {
    open = false;
    if (place.id !== 'go') return here?.put(row, place);
    picked(row.key, 'go');
    const id = row.key.slice(row.key.indexOf(':') + 1);
    const kind = row.key.slice(0, row.key.indexOf(':'));
    if (kind === 'action') return void runs.get(row.key)?.();
    if (kind === 'view') return route.go(id as Parameters<typeof route.go>[0]);
    if (kind === 'tag') return route.go('tags', id);
    const p = session.library?.pages.get(id);
    if (p) route.go(viewOf(p.kind), p.name);
  }
</script>

{#if open}
  <Pick
    bind:open
    {scope}
    {search}
    {onpick}
    onhear={here?.hear}
    hearing={here?.hearing}
    label={here ? 'Go to, or add to the play' : 'Go to'}
    placeholder="Go to a page, a view, a tag, or do…"
  />
{/if}
