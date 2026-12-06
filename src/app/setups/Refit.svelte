<script lang="ts">
  // Fits the graph to its nodes again when one is added or taken away (decision 053), once they are drawn.
  import { useSvelteFlow } from '@xyflow/svelte';

  let { count }: { count: number } = $props();
  const flow = useSvelteFlow();
  let first = true;
  $effect(() => {
    void count;
    if (first) return void (first = false);
    requestAnimationFrame(() => void flow.fitView({ padding: 0.15, maxZoom: 1.1, duration: 200 }));
  });
</script>
