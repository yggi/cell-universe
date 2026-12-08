<script lang="ts">
  // A section (decision 107): its title in small capitals, a count or a word on how it stands beside it, what it can
  // do at the head's right, and what it shows. The heading's level is the page's to say.
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import Count from './Count.svelte';

  let {
    title,
    level = 2,
    count,
    status,
    actions,
    children,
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
    class?: string;
  } & HTMLAttributes<HTMLElement> = $props();
  const heading = $derived(`h${level}`);
</script>

<section class="cell-ui-section {cls}" aria-label={title} {...rest}>
  <div class="head">
    <svelte:element this={heading} class="cell-ui-caps title">{title}</svelte:element>
    {#if count !== undefined}<Count n={count} />{/if}
    {#if status}{@render status()}{/if}
    {#if actions}<div class="actions">{@render actions()}</div>{/if}
  </div>
  {@render children?.()}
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
