<script lang="ts">
  // The stage's graph placed in its box (decision 189): as large as it fits, never past its own size nor below `least` of
  // it; where it is wider than the box at that, its start (the score) at the left, the rest a drag or a zoom away. Placed
  // again as the box or the graph changes size.
  import { useSvelteFlow } from '@xyflow/svelte';
  import { untrack } from 'svelte';

  let {
    box,
    width,
    pad,
    least,
    most = 1,
    from = { x: 0, y: 0 },
  }: {
    box: number;
    width: number;
    pad: number;
    least: number;
    /** Its size at most: smaller where it is to be seen whole in its height too. */ most?: number;
    /** How far left of and over the graph's start something is drawn. */ from?: { readonly x: number; readonly y: number };
  } = $props();
  const flow = useSvelteFlow();
  $effect(() => {
    if (!box) return;
    const zoom = Math.max(least, Math.min(most, (box - 2 * pad) / width));
    const x = Math.max(pad, (box - width * zoom) / 2);
    // (the viewport the flow keeps is read as it is set: not a cause to place it again)
    untrack(() => void flow.setViewport({ x: x + from.x * zoom, y: pad + from.y * zoom, zoom }));
  });
</script>
