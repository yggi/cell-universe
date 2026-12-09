<script lang="ts">
  // A card (cell-universe decisions 130 and 135): its title, a word on where it comes from at its right (`noted` where
  // a person said it, not a fact), a line of what it is, and what it holds at its foot (rows of `Act`); `empty` said where
  // it holds nothing. A device's roles are cards of these, and the groups of what is done with it.
  import type { Snippet } from 'svelte';

  let {
    title,
    note,
    noted = false,
    noteTitle,
    says,
    empty,
    level = 2,
    children,
  }: {
    title: string;
    note?: string | undefined;
    /** The note stands out: a person's word, a guess. */
    noted?: boolean;
    noteTitle?: string | undefined;
    says?: string | undefined;
    /** Said where it holds nothing. */
    empty?: string | undefined;
    level?: 2 | 3 | 4;
    children?: Snippet | undefined;
  } = $props();
  const heading = $derived(`h${level}`);
</script>

<article class="cell-ui-card" aria-label={title}>
  <header>
    <svelte:element this={heading} class="title">{title}</svelte:element>
    {#if note}<span class="note" class:noted title={noteTitle ?? note}>{note}</span>{/if}
  </header>
  {#if says}<p class="says">{says}</p>{/if}
  <div class="foot">
    {#if children}{@render children()}{:else if empty}<p class="empty">{empty}</p>{/if}
  </div>
</article>

<style>
  .cell-ui-card {
    border: 1px solid var(--cell-ui-line);
    border-radius: 6px;
    padding: 0.7rem 0.8rem;
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    min-width: 0;
  }
  header {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
    min-width: 0;
  }
  .title {
    margin: 0;
    font-size: 0.95rem;
    color: var(--cell-ui-text);
  }
  .note {
    margin-left: auto;
    font: 0.68rem var(--cell-ui-mono);
    color: var(--cell-ui-faint);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .note.noted {
    color: var(--cell-ui-look);
  }
  p {
    margin: 0;
  }
  .says {
    font-size: 0.8rem;
    color: var(--cell-ui-soft);
  }
  .foot {
    display: grid;
    gap: 0.4rem;
    margin-top: auto;
  }
  .empty {
    font-size: 0.8rem;
    color: var(--cell-ui-soft);
  }
</style>
