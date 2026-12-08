<script lang="ts">
  // A chip (decision 107): a tag, a filter pressed or not, or a guess (dashed) to take or leave; a button where it does
  // something, a link where it leads, a word otherwise. A count after its word where it has one.
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';

  let {
    pressed,
    guess = false,
    count,
    href,
    onclick,
    title,
    children,
    ...rest
  }: {
    /** A filter's state: pressed or not; leave it out for a chip that is not a toggle. */
    pressed?: boolean | undefined;
    guess?: boolean;
    count?: number | undefined;
    href?: string | undefined;
    onclick?: ((e: MouseEvent) => void) | undefined;
    title?: string | undefined;
    children: Snippet;
  } & Omit<HTMLButtonAttributes, 'onclick' | 'title' | 'children'> = $props();
</script>

{#snippet face()}{@render children()}{#if count !== undefined}{' '}<span class="n">{count}</span>{/if}{/snippet}

{#if href}
  <a class="cell-ui-chip" class:guess {href} {title}>{@render face()}</a>
{:else if onclick || pressed !== undefined}
  <button type="button" class="cell-ui-chip" class:guess aria-pressed={pressed} {title} {onclick} {...rest}>{@render face()}</button>
{:else}
  <span class="cell-ui-chip" class:guess {title}>{@render face()}</span>
{/if}

<style>
  a {
    text-decoration: none;
  }
  a:hover {
    color: var(--cell-ui-text);
    border-color: var(--cell-ui-soft);
  }
  .n {
    color: var(--cell-ui-faint);
    font: 0.68rem var(--cell-ui-mono);
    font-variant-numeric: tabular-nums;
  }
</style>
