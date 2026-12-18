<script lang="ts">
  // A section (decision 107): its title in small capitals, a count or a word on how it stands beside it, what it can
  // do at the head's right, and what it shows. The heading's level is the page's to say. A section that folds
  // (cell-universe decision 174) is its head alone while closed, its summary said there in a line: its title the button.
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import Count from './Count.svelte';
  import Glyph from './Glyph.svelte';

  let {
    title,
    level = 2,
    count,
    status,
    actions,
    children,
    folds = false,
    open = $bindable(true),
    summary,
    class: cls = '',
    ...rest
  }: {
    title: string;
    level?: 2 | 3 | 4;
    count?: number | undefined;
    /** A word on how it stands, beside the title (a Pill, a verdict). */
    status?: Snippet;
    /** What it can do, at the head's right. */
    actions?: Snippet;
    children?: Snippet;
    /** Whether it folds to its head, its title the button. */
    folds?: boolean;
    open?: boolean;
    /** What it holds in a line, said in its head while it is folded. */
    summary?: string | undefined;
    class?: string;
  } & HTMLAttributes<HTMLElement> = $props();
  const heading = $derived(`h${level}`);
  const shut = $derived(folds && !open);
</script>

<section class="cell-ui-section {cls}" class:shut aria-label={title} {...rest}>
  <div class="head">
    <svelte:element this={heading} class="cell-ui-caps title">
      {#if folds}
        <button type="button" class="fold" aria-expanded={open} onclick={() => (open = !open)}>
          <span class="chev" class:down={open}><Glyph shape="chevron" size="0.9em" /></span>{title}
        </button>
      {:else}{title}{/if}
    </svelte:element>
    {#if count !== undefined}<Count n={count} />{/if}
    {#if status}{@render status()}{/if}
    {#if shut && summary}<span class="summary">{summary}</span>{/if}
    {#if actions && !shut}<div class="actions">{@render actions()}</div>{/if}
  </div>
  {#if !shut}{@render children?.()}{/if}
</section>

<style>
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--cell-ui-space-3);
    min-height: 1.6rem;
    margin: 0 0 var(--cell-ui-space-4);
  }
  .title {
    margin: 0;
  }
  .shut .head {
    margin-bottom: 0;
  }
  .fold {
    display: inline-flex;
    align-items: center;
    gap: var(--cell-ui-space-2);
    min-height: 1.6rem;
    margin: 0 0 0 -0.2rem;
    padding: 0 0.2rem;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    letter-spacing: inherit;
    text-transform: inherit;
    cursor: pointer;
  }
  .chev {
    display: inline-flex;
    transition: transform 0.12s;
  }
  .chev.down {
    transform: rotate(90deg);
  }
  .summary {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    color: var(--cell-ui-soft);
    font-size: 0.78rem;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--cell-ui-space-2);
    margin-left: auto;
  }
  .actions :global(button) {
    min-height: 1.6rem;
    padding: 0 0.5rem;
    font-size: 0.78rem;
  }
</style>
