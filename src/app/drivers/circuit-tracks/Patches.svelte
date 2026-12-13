<script lang="ts">
  // The Circuit Tracks' patches (decision 130): every patch page in the library listed, each loaded into a synth in a tap
  // (its working memory only, what it played kept first, decision 045), the synths above saying what each plays now and
  // how to go back. Found by a search and by facets, category, genre and tag (decision 165), kept per device in this
  // browser; with none, grouped by category, each group a line that folds.
  import { categoryName, isCircuitPatch, isItem, readPatchSysex, type DevicePage, type ItemPage } from '../../../core';
  import Chip from '../../../ui/Chip.svelte';
  import Dot from '../../../ui/Dot.svelte';
  import Facets from '../../../ui/Facets.svelte';
  import { filtered, filtering, shown, type Facet, type Picked } from '../../../ui/facets';
  import Fold from '../../../ui/Fold.svelte';
  import PatchIcon from '../../../ui/PatchIcon.svelte';
  import Table from '../../../ui/Table.svelte';
  import { devices } from '../../devices.svelte';
  import { notify } from '../../notify.svelte';
  import { opened } from '../../opened.svelte';
  import { fileOf } from '../../page-file';
  import { keepJson, keptJson } from '../../kept';
  import { hrefOf } from '../../route.svelte';
  import { session } from '../../session.svelte';
  import { memory, type Synth } from './memory.svelte';
  import { categoryHue, sketches, sketchWords } from './sketches.svelte';
  import WorkingMemory from './WorkingMemory.svelte';

  let { page }: { page: DevicePage } = $props();

  const online = $derived(!!devices.foundFor(page));
  const mem = $derived(memory.of(page));
  const patches = $derived(session.pages.filter((p): p is ItemPage => isItem(p) && isCircuitPatch(p)).sort((a, b) => a.title.localeCompare(b.title)));
  const categoryOf = (p: ItemPage): string => (typeof p.meta.category === 'number' ? (categoryName(p.meta.category) ?? String(p.meta.category)) : 'None');
  const genreOf = (p: ItemPage): string => (typeof p.meta.genre === 'number' && p.meta.genre > 0 ? String(p.meta.genre) : 'None');
  const FACETS: Facet<ItemPage>[] = [
    { id: 'category', label: 'Category', of: (p) => [categoryOf(p)] },
    { id: 'genre', label: 'Genre', of: (p) => [genreOf(p)] },
    { id: 'tag', label: 'Tag', of: (p) => p.tags },
  ];
  const text = (p: ItemPage): string => `${p.title} ${p.name} ${p.tags.join(' ')}`;

  // what is picked and searched, kept per device in this browser
  const KEY = $derived(`ct-patches.${page.name}`);
  interface Kept {
    picked?: Picked;
    query?: string;
  }
  let picked = $state<Picked>({});
  let query = $state('');
  let loaded = $state('');
  $effect.pre(() => {
    if (loaded === KEY) return;
    const k = (keptJson(KEY) ?? {}) as Kept;
    picked = k.picked && typeof k.picked === 'object' ? k.picked : {};
    query = typeof k.query === 'string' ? k.query : '';
    loaded = KEY;
  });
  $effect(() => {
    if (loaded !== KEY) return;
    const any = filtering(picked, query);
    keepJson(KEY, any ? { picked, query } : undefined);
  });

  const facets = $derived(shown(patches, FACETS, picked, query, text));
  const found = $derived(filtered(patches, FACETS, picked, query, text));
  const narrowed = $derived(filtering(picked, query));
  const groups = $derived.by(() => {
    const by = new Map<string, ItemPage[]>();
    for (const p of found) by.set(categoryOf(p), [...(by.get(categoryOf(p)) ?? []), p]);
    return [...by].sort(([a], [b]) => (a === 'None' ? 1 : b === 'None' ? -1 : a.localeCompare(b)));
  });
  const firstFew = (ps: readonly ItemPage[]): string =>
    ps
      .slice(0, 4)
      .map((p) => p.title)
      .join(', ') + (ps.length > 4 ? '…' : '');

  const COLUMNS = [
    { id: 'title', label: 'Patch' },
    { id: 'category', label: 'Category', width: '7rem' },
    { id: 'genre', label: 'Genre', align: 'end' as const, width: '4rem' },
    { id: 'tags', label: 'Tags', width: '10rem' },
    { id: 'load', label: 'Load into', align: 'end' as const, width: '12rem' },
  ];

  /** The synths that play a patch page, by number from 1. */
  const playing = (p: ItemPage) => ([0, 1] as const).filter((n) => mem.synths[n].item === p.name).map((n) => n + 1);

  async function load(p: ItemPage, synth: Synth): Promise<void> {
    const bytes = opened.page === p && opened.file ? opened.file : await fileOf(p);
    const patch = readPatchSysex(bytes);
    if ('problem' in patch) return void notify(`${p.title} isn’t a patch: ${patch.problem}`, 'warn');
    await memory.load(page, synth, patch.body, p);
  }
</script>

{#snippet list(rows: readonly ItemPage[], name: string)}
  <Table columns={narrowed ? COLUMNS : COLUMNS.filter((c) => c.id !== 'category')} {rows} key={(p) => p.name} label={name}>
    {#snippet cell(p, c)}
      {#if c.id === 'title'}
        {@const in_ = playing(p)}
        {@const sk = sketches.of(p)}
        <span class="pt">
          {#if sk}<PatchIcon sketch={sk} hue={categoryHue(sk.category)} title={sketchWords(sk)} />{:else}<span class="noicon"></span>{/if}
          {#if in_.length}<Dot tone="live" title="Synth {in_.join(' and ')} plays it" />{/if}<a href={hrefOf('instruments', p.name)}>{p.title}</a>
        </span>
      {:else if c.id === 'category'}
        <span class="soft">{typeof p.meta.category === 'number' ? (categoryName(p.meta.category) ?? p.meta.category) : ''}</span>
      {:else if c.id === 'genre'}
        <span class="soft num">{typeof p.meta.genre === 'number' ? p.meta.genre : ''}</span>
      {:else if c.id === 'tags'}
        <span class="tags">
          {#each p.tags as t (t)}<Chip>{t}</Chip>{/each}
        </span>
      {:else}
        {@const in_ = playing(p)}
        <span class="load">
          {#each [0, 1] as const as n (n)}
            <button
              type="button"
              class="small"
              class:on={in_.includes(n + 1)}
              disabled={!online || !!mem.busy || session.busy}
              title={online ? `Load ${p.title} into Synth ${n + 1}` : `${page.title} isn’t plugged in`}
              onclick={() => load(p, n)}
            >
              Synth {n + 1}
            </button>
          {/each}
        </span>
      {/if}
    {/snippet}
  </Table>
{/snippet}

<div class="patches">
  <WorkingMemory {page} />
  {#if patches.length}
    <Facets
      {facets}
      bind:picked
      bind:query
      shown={found.length}
      total={patches.length}
      label="Find a patch"
      noun="patches"
      name={(f, v) => (f === 'genre' && v !== 'None' ? `Genre ${v}` : v)}
    />
    {#if !found.length}
      <p class="soft">No patch fits: let go of a chip or the search.</p>
    {:else if narrowed}
      {@render list(found, 'Patches in the library')}
    {:else}
      {#each groups as [cat, ps] (cat)}
        <Fold title={cat} sub="{ps.length} {ps.length === 1 ? 'patch' : 'patches'}" open label="{cat} patches">
          {#snippet facts()}{firstFew(ps)}{/snippet}
          {@render list(ps, `Patches in the library: ${cat}`)}
        </Fold>
      {/each}
    {/if}
  {:else}
    <p class="soft">No Circuit Tracks patch in the library yet: keep what a synth plays, make a new patch, or import a pack.</p>
  {/if}
</div>

<style>
  .patches {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }
  .pt,
  .load,
  .tags {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
  }
  .noicon {
    width: 40px;
    height: 24px;
    flex: none;
  }
  .load .on {
    border-color: var(--accent);
  }
  .soft {
    color: var(--soft);
  }
</style>
