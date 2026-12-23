<script lang="ts">
  // What an effect of a MultiStomp's patch holds, under its node in Flow (cell-universe#442): its values as the pedal
  // shows them, to read; why there are none, where its patch couldn't be read.
  import { msValues, type DevicePage, type GraphNode } from '../../../core';
  import { msPatches } from './patch.svelte';

  let { page, node }: { page: DevicePage; node: GraphNode } = $props();
  const patch = $derived(msPatches.of(page));
  const slot = $derived(node.kind === 'main' ? msPatches.slot(page, node.page) : undefined);
  const values = $derived(slot ? msValues(slot) : []);
</script>

{#if node.kind === 'main'}
  {#if patch && 'problem' in patch}<p class="soft small">Its patch wasn’t read: {patch.problem}.</p>
  {:else if values.length}
    <dl aria-label="{node.title}’s values">
      {#each values as v (v.label)}<div>
          <dt>{v.label}</dt>
          <dd>{v.value}</dd>
        </div>{/each}
    </dl>
  {/if}
{/if}

<style>
  dl {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem 1.5rem;
    margin: 0;
  }
  dt {
    font-size: 0.8rem;
    color: var(--soft);
  }
  dd {
    margin: 0;
    font-variant-numeric: tabular-nums;
  }
</style>
