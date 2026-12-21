<script lang="ts">
  // The stage's graph placed in its box (decision 189): as large as it fits, never past its own size nor below `least` of
  // it; where it is wider than the box at that, its start (the score) at the left, the rest a drag or a zoom away. Placed
  // again as the box or the graph changes size.
  import { useSvelteFlow } from '@xyflow/svelte';
  import { untrack } from 'svelte';

  let { box, width, pad, least }: { box: number; width: number; pad: number; least: number } = $props();
  const flow = useSvelteFlow();
  $effect(() => {
    if (!box) return;
    const zoom = Math.max(least, Math.min(1, (box - 2 * pad) / width));
    const x = Math.max(pad, (box - width * zoom) / 2);
    // (the viewport the flow keeps is read as it is set: not a cause to place it again)
    untrack(() => void flow.setViewport({ x, y: pad, zoom }));
  });
</script>
