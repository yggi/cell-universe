<script lang="ts">
  // A section of a side pane's tab (decision 076): the ui layer's Section (decision 107), padded and ruled as the side
  // pane's, its rows and dots drawn the pane's way.
  import type { Snippet } from 'svelte';
  import Section from '../../ui/Section.svelte';

  let { title, actions, children }: { title: string; actions?: Snippet; children: Snippet } = $props();
</script>

<div class="side">
  <Section {title} {actions} {children} />
</div>

<style>
  .side > :global(section) {
    padding: 0.8rem 1rem 0.9rem;
    border-bottom: 1px solid var(--line);
  }
  .side :global(p) {
    margin: 0 0 0.4rem;
  }
  .side :global(.small) {
    font-size: 0.8rem;
  }
  .side :global(.soft) {
    color: var(--soft);
  }
  .side :global(.warn) {
    color: var(--warn);
  }
  .side :global(ul.rows) {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .side :global(ul.rows > li) {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.35rem 0;
    border-top: 1px solid var(--line);
    font-size: 0.84rem;
    min-width: 0;
  }
  .side :global(ul.rows > li:first-child) {
    border-top: 0;
  }
  .side :global(.grow) {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .side :global(.dot) {
    flex: none;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--faint);
  }
  .side :global(.dot.on) {
    background: var(--text);
  }
  .side :global(.dot.warn) {
    background: var(--warn);
  }
  .side :global(.dot.look) {
    background: var(--look);
  }
  .side :global(.tagline) {
    font: 0.7rem var(--mono);
    color: var(--faint);
    flex: none;
  }
</style>
