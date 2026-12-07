<script lang="ts">
  // A page in a line (a slot, a crate's member, what came in last): heard from its button, its kind and waveform, its
  // title as its link, a fact or two and its first tags; what the place adds goes in `lead` and `trail`. The same page as
  // a card is `ItemCard`, as a page's head `PageHead`: one set of facts (`facts.ts`), three sizes.
  import type { Snippet } from 'svelte';
  import type { LibraryPage } from '../../core';
  import KindTag from '../KindTag.svelte';
  import { pageHref } from '../route.svelte';
  import Waveicon from '../Waveicon.svelte';
  import { factsOf } from './facts';
  import PlayButton from './PlayButton.svelte';

  let {
    page,
    name,
    facts = 2,
    tags = 2,
    kind = true,
    lead,
    trail,
  }: {
    /** The page, or undefined when `name` names one that is gone. */
    page: LibraryPage | undefined;
    name?: string;
    facts?: number;
    tags?: number;
    /** Its kind's badge, where the list isn't all of one kind. */
    kind?: boolean;
    lead?: Snippet;
    trail?: Snippet;
  } = $props();
  const shown = $derived(page ? factsOf(page, facts) : []);
</script>

<span class="box">
  <span class="pill" class:gone={!page}>
    {@render lead?.()}
    {#if page}
      <PlayButton {page} />
      {#if kind}<KindTag {page} />{/if}
      <Waveicon {page} width={36} height={16} />
      <a class="t" href={pageHref(page)} title={page.title}>{page.title}</a>
      {#if shown.length}<span class="facts num">{shown.join(' · ')}</span>{/if}
      {#each page.tags.slice(0, tags) as t, i (i)}<span class="tag">{t}</span>{/each}
    {:else}
      <span class="t">{name ?? '?'} (gone)</span>
    {/if}
    {@render trail?.()}
  </span>
</span>

<style>
  /* the pill's width decides what it shows, wherever it is put */
  .box {
    display: block;
    flex: 1;
    min-width: 0;
    container-type: inline-size;
  }
  .pill {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-width: 0;
    flex: 1;
  }
  .t {
    flex: 1 1 6rem;
    min-width: 5rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--text);
    text-decoration: none;
    font-weight: 500;
  }
  a.t:hover {
    text-decoration: underline;
  }
  .gone .t {
    color: var(--faint);
    text-decoration: line-through;
  }
  .facts {
    flex: 0 3 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    font-size: 0.75rem;
    color: var(--soft);
    white-space: nowrap;
  }
  .tag {
    flex: none;
    font-size: 0.72rem;
    color: var(--soft);
    border: 1px solid var(--line);
    border-radius: 2px;
    padding: 0 0.35rem;
    white-space: nowrap;
  }
  /* narrow: the title before everything said beside it */
  @container (max-width: 30rem) {
    .tag {
      display: none;
    }
  }
  @container (max-width: 20rem) {
    .facts {
      display: none;
    }
  }
</style>
