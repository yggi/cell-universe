<script lang="ts">
  // A ```face block (decision 221): what is set at a place of a device's inside, the one pressed on the graph beside it
  // (`of: chosen`) or one for good by its id, a feature, a row of it or a part at its instrument (`of: mixer`,
  // `of: mixer/synth1`, `of: synth1`).
  import { deviceGraph, driverFor, partOfRow, soundingParts } from '../../../core';
  import type { DeviceFenceProps } from '../../contrib/types';
  import DeviceStage from '../../device/DeviceStage.svelte';
  import { Place } from '../../device/place.svelte';

  let { page, says, place }: DeviceFenceProps = $props();
  const of = $derived(says.of ?? 'chosen');
  const driver = $derived(driverFor(page));
  const whole = $derived(driver && driver.graph !== 'setup' ? deviceGraph(driver) : undefined);
  const at = $derived.by(() => {
    if (of === 'chosen') return undefined;
    const [node, ...row] = of.split('/');
    const n = whole?.nodes.find((x) => x.id === node);
    if (!n && whole && !row.length)
      for (const x of whole.nodes) {
        const r = x.role === 'instrument' ? x.rows.find((y) => partOfRow(whole, y.id) === node) : undefined;
        if (r) return { node: x.id, row: r.id };
      }
    if (!n || (row.length && !n.rows.some((r) => r.id === row.join('/')))) return null;
    return { node: n.id, ...(row.length ? { row: row.join('/') } : {}) };
  });
  const own = $derived(at ? new Place(at) : place);
</script>

{#if at === null}
  <p class="soft">
    {page.title} has no {of} inside.{#if whole?.nodes.length}&nbsp;It has {[...whole.nodes.map((n) => n.id), ...soundingParts(whole)].join(', ')}.{/if}
  </p>
{:else if whole}{#key own}<DeviceStage {page} place={own} show="face" />{/key}{/if}

<style>
  p {
    margin: 0;
  }
</style>
