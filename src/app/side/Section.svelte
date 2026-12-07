<script lang="ts">
  // A section of a side pane's tab (decision 076): a head, what it can do beside it, and what it shows.
  import type { Snippet } from 'svelte';

  let { title, actions, children }: { title: string; actions?: Snippet; children: Snippet } = $props();
</script>

<section aria-label={title}>
  <div class="head">
    <h2 class="label">{title}</h2>
    {#if actions}<div class="actions">{@render actions()}</div>{/if}
  </div>
  {@render children()}
</section>

<style>
  section {
    padding: 0.8rem 1rem 0.9rem;
    border-bottom: 1px solid var(--line);
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    margin: 0 0 0.6rem;
    min-height: 1.6rem;
  }
  h2 {
    margin: 0;
  }
  .actions {
    display: flex;
    gap: 0.3rem;
  }
  .actions :global(button) {
    min-height: 1.6rem;
    padding: 0 0.5rem;
    font-size: 0.78rem;
  }
  section :global(p) {
    margin: 0 0 0.4rem;
  }
  section :global(.small) {
    font-size: 0.8rem;
  }
  section :global(.soft) {
    color: var(--soft);
  }
  section :global(.warn) {
    color: var(--warn);
  }
  section :global(ul.rows) {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  section :global(ul.rows > li) {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.35rem 0;
    border-top: 1px solid var(--line);
    font-size: 0.84rem;
    min-width: 0;
  }
  section :global(ul.rows > li:first-child) {
    border-top: 0;
  }
  section :global(.grow) {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  section :global(.dot) {
    flex: none;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--faint);
  }
  section :global(.dot.on) {
    background: var(--ok);
    box-shadow: 0 0 5px var(--ok);
  }
  section :global(.dot.warn) {
    background: var(--warn);
    box-shadow: 0 0 5px var(--warn);
  }
  section :global(.tagline) {
    font: 0.7rem var(--mono);
    color: var(--faint);
    flex: none;
  }
</style>
