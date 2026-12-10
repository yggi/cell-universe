<script lang="ts">
  // The wires check's extras (decisions 109 and 139): its wires counted by how they stand, where to see them drawn, and
  // the routes a probe found.
  import { stateOf, type CheckMode, type WireState } from '../../core';
  import type { CheckScope, CheckTarget } from '../contrib/types';
  import { devices } from '../devices.svelte';
  import { hrefOf } from '../route.svelte';
  import { setups } from '../setups.svelte';
  import FoundRoutes from './FoundRoutes.svelte';

  let { scope }: { scope: CheckScope; target: CheckTarget; mode: CheckMode } = $props();
  const counts = $derived.by(() => {
    void [devices.found, devices.audio, setups.checks];
    const plugged = setups.plugged();
    const c: Record<WireState, number> = { verified: 0, failed: 0, unverified: 0, absent: 0 };
    for (const w of setups.graph(scope.setup).wires) c[stateOf(w, plugged, setups.checks[w.key])]++;
    return c;
  });
</script>

<p class="small">
  <span class="num">{counts.verified}</span> checked · <span class="num">{counts.failed}</span> failed · <span class="num">{counts.unverified}</span> unverified ·
  <span class="num">{counts.absent}</span> absent
  {#if scope.page}· <a href={hrefOf('setups', scope.page.name)}>its graph</a>{/if}
</p>
<FoundRoutes {scope} />

<style>
  .small {
    font-size: 0.8rem;
  }
</style>
