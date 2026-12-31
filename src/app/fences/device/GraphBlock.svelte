<script lang="ts">
  // A ```graph block (decision 221): a device drawn from its `of`, its inside (its features and what goes between them,
  // decision 214; this computer's what the setup it runs on plays through it, decision 184) or its outside (its jacks and
  // what each is joined to). `as` says how its inside is drawn first: a net, a grid or a rack. The face of what is pressed
  // stands under it, but where the page has a block of it. Large on its corner's badge, its face with it.
  import { Expand } from '@yggi/cell-ui/ui';
  import { driverFor } from '../../../core';
  import { playableOf } from '../../contrib/index';
  import type { DeviceFenceProps } from '../../contrib/types';
  import DeviceStage from '../../device/DeviceStage.svelte';
  import Outside from '../../device/Outside.svelte';
  import { route } from '../../route.svelte';
  import ComputerStage from '../../setups/ComputerStage.svelte';

  let { page, says, place, beside }: DeviceFenceProps = $props();
  const of = $derived(says.of ?? 'inside');
  const as = $derived((['net', 'grid', 'rack'] as const).find((x) => x === says.as));
  const graph = $derived(driverFor(page)?.graph);
  const parts = $derived(graph && graph !== 'setup' ? playableOf(page)?.parts : undefined);
  // a place of its inside has an address (`control/play/<node>`, decision 215): what its page's table opens
  const asked = $derived(route.page === page.name && route.tier?.startsWith('control/play/') ? route.tier.split('/')[2] : undefined);
  $effect.pre(() => {
    if (asked) place.at = { node: asked };
  });
  let large = $state(false);
</script>

{#snippet inside(show: 'both' | 'graph')}
  {#if graph === 'setup'}<ComputerStage />
  {:else}<DeviceStage {page} {place} {show} {as} keep={asked !== undefined} part={parts?.now} onpart={(p) => parts?.choose(p)} />{/if}
{/snippet}
{#snippet peek()}{@render inside(beside.has('face:chosen') ? 'graph' : 'both')}{/snippet}
{#snippet whole()}{@render inside('both')}{/snippet}

{#if of === 'outside'}
  <section class="graph" aria-label="Its outside"><Outside {page} /></section>
{:else if of !== 'inside'}
  <p class="soft">A graph is of a device’s <code>inside</code> or its <code>outside</code>, not of {of}.</p>
{:else if graph}
  <section class="graph" aria-label="Its inside">
    <Expand bind:open={large} label="Inside {page.title}" live {peek} large={whole} />
  </section>
{:else}
  <p class="soft">No driver tells what is inside {page.title}.</p>
{/if}

<style>
  .graph {
    min-width: 0;
  }
  p {
    margin: 0;
  }
</style>
