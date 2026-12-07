<script lang="ts">
  // The keys a surface answers to, listed (cell-universe decision 091, staged for cell-ui's ui layer, decision 061): each
  // its keys as a key cap and what it does; a note under them for what a pointer does.
  import type { Snippet } from 'svelte';

  let { keys, children }: { keys: readonly { readonly keys: string; readonly label: string }[]; children?: Snippet } = $props();
</script>

<dl>
  {#each keys as k (k.keys + k.label)}
    <dt>
      {#each k.keys.split(' / ') as cap, i (i)}{#if i}{' '}{/if}<kbd>{cap}</kbd>{/each}
    </dt>
    <dd>{k.label}</dd>
  {/each}
</dl>
{#if children}<p class="note">{@render children()}</p>{/if}

<style>
  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 0.3rem 0.8rem;
    margin: 0;
    font-size: 0.8rem;
  }
  dt {
    text-align: right;
  }
  dd {
    margin: 0;
    color: var(--cell-ui-soft);
  }
  kbd {
    font: 600 0.72rem var(--cell-ui-mono);
    padding: 0.1rem 0.35rem;
    border: 1px solid var(--cell-ui-line-strong);
    border-bottom-width: 2px;
    border-radius: 3px;
    background: var(--cell-ui-raise);
    white-space: nowrap;
  }
  .note {
    margin: 0;
    font-size: 0.78rem;
    color: var(--cell-ui-soft);
  }
</style>
