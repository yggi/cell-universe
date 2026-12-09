<script lang="ts">
  // The Circuit Tracks' patches (decision 130): every patch page in the library listed, each loaded into a synth in a tap
  // (its working memory only, what it played kept first, decision 045), the synths above saying what each plays now and
  // how to go back.
  import { categoryName, isCircuitPatch, isItem, readPatchSysex, type DevicePage, type ItemPage } from '../../../core';
  import Chip from '../../../ui/Chip.svelte';
  import Dot from '../../../ui/Dot.svelte';
  import Table from '../../../ui/Table.svelte';
  import { devices } from '../../devices.svelte';
  import { notify } from '../../notify.svelte';
  import { opened } from '../../opened.svelte';
  import { fileOf } from '../../page-file';
  import { hrefOf } from '../../route.svelte';
  import { session } from '../../session.svelte';
  import { memory, type Synth } from './memory.svelte';
  import WorkingMemory from './WorkingMemory.svelte';

  let { page }: { page: DevicePage } = $props();

  const online = $derived(!!devices.foundFor(page));
  const mem = $derived(memory.of(page));
  const patches = $derived(session.pages.filter((p): p is ItemPage => isItem(p) && isCircuitPatch(p)).sort((a, b) => a.title.localeCompare(b.title)));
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

<div class="patches">
  <WorkingMemory {page} />
  {#if patches.length}
    <Table columns={COLUMNS} rows={patches} key={(p) => p.name} label="Patches in the library">
      {#snippet cell(p, c)}
        {#if c.id === 'title'}
          {@const in_ = playing(p)}
          <span class="pt">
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
  .load .on {
    border-color: var(--accent);
  }
  .soft {
    color: var(--soft);
  }
</style>
