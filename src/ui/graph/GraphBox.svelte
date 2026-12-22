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

  // Its width, read at once and then a frame after it changes: a graph sets the box's height from it, and a box resized
  // while its own size is being told is an error the browser raises (one opened in a sheet, wide only once it shows).
  let el = $state<HTMLDivElement>();
  $effect(() => {
    if (!el) return;
    const node = el;
    let frame = 0;
    const read = () => {
      width = node.clientWidth;
    };
    read();
    const watch = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(read);
    });
    watch.observe(node);
    return () => {
      watch.disconnect();
      cancelAnimationFrame(frame);
    };
  });
</script>

<div class="graph-box {cls}" bind:this={el} role="figure" aria-label={label} {...rest}>
  {@render children()}
</div>

<style>
  .graph-box {
    position: relative;
    border: 1px solid var(--cell-ui-line);
    border-radius: 8px;
    background: var(--cell-ui-field);
    overflow: hidden;
    --xy-background-color: transparent;
    --xy-node-border-radius: 8px;
    --xy-attribution-background-color: transparent;
    --xy-handle-background-color: var(--cell-ui-line-strong);
    --xy-handle-border-color: var(--cell-ui-panel);
    --xy-connectionline-stroke: var(--cell-ui-accent);
    --xy-connectionline-stroke-width: 2;
    --xy-controls-button-background-color: var(--cell-ui-panel);
    --xy-controls-button-background-color-hover: var(--cell-ui-hover);
    --xy-controls-button-color: var(--cell-ui-text);
    --xy-controls-button-border-color: var(--cell-ui-line);
    --xy-controls-button-color-hover: var(--cell-ui-text);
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
