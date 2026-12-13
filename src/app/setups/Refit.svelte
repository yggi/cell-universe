<script lang="ts">
  // Fits the graph to its nodes again when one is added or taken away (decision 053), or the places they are laid out at
  // change (a route added moves a device a column, cell-universe#282), once they are drawn.
  import { useSvelteFlow } from '@xyflow/svelte';

  let { count, laid = '' }: { count: number; laid?: string } = $props();
  const flow = useSvelteFlow();
  let first = true;
  $effect(() => {
    void [count, laid];
    if (first) return void (first = false);
    // (padding in pixels: a number is pixels to Svelte Flow, wide enough for a wire going round the first column)
    // after the nodes have been drawn and measured where they now stand
    const t = setTimeout(() => requestAnimationFrame(() => void flow.fitView({ padding: 56, maxZoom: 1.1, duration: 200 })), 60);
    return () => clearTimeout(t);
  });
</script>
