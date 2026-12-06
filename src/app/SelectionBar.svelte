<script lang="ts">
  // The ticked pages and what can be done to them (decision 036): their count, the actions providers offer for them,
  // and a way to untick them all. Shown wherever pages are ticked.
  import ActionBar from './ActionBar.svelte';
  import { here } from './here.svelte';
  import { selection } from './selection.svelte';
</script>

{#if here.selected}
  <div class="ticked" role="region" aria-label="Ticked">
    <span><span class="num">{selection.pages.length}</span> ticked</span>
    <ActionBar subject={here.selected} />
    <button class="ghost" onclick={selection.clear}>Clear</button>
  </div>
{/if}

<style>
  .ticked {
    display: flex;
    gap: 0.6rem;
    align-items: center;
    flex-wrap: wrap;
    padding: 0.35rem 0.5rem 0.35rem 0.75rem;
    margin: 0 0 0.6rem;
    background: var(--accent-soft);
    border: 1px solid var(--accent);
    font-size: 0.85rem;
  }
  .ticked > span {
    margin-right: auto;
  }
</style>
