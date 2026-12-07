<script lang="ts">
  // A page as a tile (a pack's slot, a crate's member in tiles): its kind, its waveform wide, its title as its link, heard
  // from its button, its facts and tags below; `lead` (a slot's number) and `trail` (take it out) are the place's. The
  // same page in a line is `ItemPill`; the facts are `facts.ts`'s.
  import type { Snippet } from 'svelte';
  import type { LibraryPage } from '../../core';
  import KindTag from '../KindTag.svelte';
  import { pageHref } from '../route.svelte';
  import Waveicon from '../Waveicon.svelte';
  import { hasWave } from '../waveicons.svelte';
  import { factsOf } from './facts';
  import PlayButton from './PlayButton.svelte';

  let { page, name, lead, trail }: { page: LibraryPage | undefined; name?: string; lead?: Snippet; trail?: Snippet } = $props();
  const facts = $derived(page ? factsOf(page, 4) : []);
</script>

<div class="card" class:gone={!page}>
  <div class="top">
    {@render lead?.()}
    {#if page}<KindTag {page} />{/if}
    <span class="spacer"></span>
    {@render trail?.()}
  </div>
  {#if page}
    <div class="mid">
      <PlayButton {page} size="big" />
      {#if hasWave(page)}<span class="wave"><Waveicon {page} width={160} height={36} /></span>{/if}
    </div>
    <a class="t" href={pageHref(page)} title={page.title}>{page.title}</a>
    {#if facts.length}<span class="facts num">{facts.join(' · ')}</span>{/if}
    {#if page.tags.length}<span class="tags">
        {#each page.tags.slice(0, 3) as t, i (i)}<span class="tag">{t}</span>{/each}
      </span>{/if}
  {:else}
    <span class="t">{name ?? '?'} (gone)</span>
  {/if}
</div>

<style>
  .card {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    min-width: 0;
    height: 100%;
  }
  .top,
  .mid {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-width: 0;
  }
  .mid {
    min-height: 40px;
  }
  .spacer {
    flex: 1;
  }
  .wave {
    flex: 1;
    min-width: 0;
    display: flex;
  }
  .wave :global(svg) {
    width: 100%;
    height: 36px;
  }
  .t {
    font-weight: 600;
    color: var(--text);
    text-decoration: none;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  a.t:hover {
    text-decoration: underline;
  }
  .gone .t {
    color: var(--faint);
    text-decoration: line-through;
  }
  .facts {
    font-size: 0.75rem;
    color: var(--soft);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .tags {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
  }
  .tag {
    font-size: 0.72rem;
    color: var(--soft);
    border: 1px solid var(--line);
    border-radius: 2px;
    padding: 0 0.35rem;
  }
</style>
