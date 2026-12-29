<script lang="ts">
  // What an effect of a MultiStomp's patch holds, under its node on its Stage (cell-universe#442): its values as the pedal
  // shows them, to read; why there are none, where its patch couldn't be read.
  import { msEffectName, msValues, type DevicePage, type NodeAt } from '../../../core';
  import { msPatches } from './patch.svelte';

  let { page, at }: { page: DevicePage; at: NodeAt } = $props();
  const patch = $derived(msPatches.of(page));
  const slot = $derived(msPatches.slot(page, at.node));
  const values = $derived(slot ? msValues(slot) : []);
</script>

{#if patch && 'problem' in patch}<p class="soft small">Its patch wasn’t read: {patch.problem}.</p>
{:else if values.length}
  <dl aria-label="{slot ? msEffectName(slot) : 'Its'}’s values">
    {#each values as v (v.label)}<div>
        <dt>{v.label}</dt>
        <dd>{v.value}</dd>
      </div>{/each}
  </dl>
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
