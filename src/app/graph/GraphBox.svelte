<script lang="ts">
  // The box a graph is drawn in, the setup's and the stage's (decision 189): its border, the flow's colours as the
  // app's tokens, its controls drawn as the app draws a button, its nodes bare (each draws its own card); its width read
  // for a graph that fits itself to it.
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';

  let {
    children,
    width = $bindable(0),
    label,
    class: cls = '',
    ...rest
  }: HTMLAttributes<HTMLDivElement> & { children: Snippet; width?: number; label: string; class?: string } = $props();
</script>

<div class="graph-box {cls}" bind:clientWidth={width} role="figure" aria-label={label} {...rest}>
  {@render children()}
</div>

<style>
  .graph-box {
    position: relative;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--bg);
    overflow: hidden;
    --xy-background-color: transparent;
    --xy-node-border-radius: 8px;
    --xy-attribution-background-color: transparent;
    --xy-handle-background-color: var(--line-strong);
    --xy-handle-border-color: var(--panel);
    --xy-connectionline-stroke: var(--accent);
    --xy-connectionline-stroke-width: 2;
    --xy-controls-button-background-color: var(--panel);
    --xy-controls-button-background-color-hover: var(--hover);
    --xy-controls-button-color: var(--text);
    --xy-controls-button-border-color: var(--line);
    --xy-controls-button-color-hover: var(--text);
    --xy-controls-box-shadow: none;
  }
  /* the app's buttons are unlayered and would win over the graph's own (its styles are in a layer) */
  .graph-box :global(.svelte-flow__controls-button) {
    min-height: 0;
    padding: 5px;
    border-radius: 0;
  }
  /* each node draws its own card */
  .graph-box :global(.svelte-flow__node) {
    padding: 0;
    border: none;
    background: none;
  }
</style>
