<script lang="ts">
  // A device profile's extras (decisions 109 and 139): what it was probed as and how a verify plays it, its probe a link
  // away for the whole plan and each part alone.
  import type { CheckMode } from '../../core';
  import type { CheckScope, CheckTarget } from '../contrib/types';
  import { deviceProbe } from '../device-probe.svelte';
  import { devices } from '../devices.svelte';
  import { hrefOf } from '../route.svelte';

  let { target }: { scope: CheckScope; target: CheckTarget; mode: CheckMode } = $props();
  const page = $derived(devices.pages().find((p) => p.name === target.key));
  const kept = $derived(page ? deviceProbe.kept(page) : undefined);
  const through = $derived(kept?.profile.as === 'effect' || kept?.profile.as === 'mixer');
  const exciter = $derived(page && through ? deviceProbe.exciters(page)[0]?.label : undefined);
</script>

{#if kept}
  <p class="small">
    Probed as {kept.profile.as}; a verify runs this tier's parts alone, playing {through ? `through it: ${exciter?.toLowerCase() ?? 'a tone'}` : 'its own notes'} on its channel, three
    programs and three CCs it found.
  </p>
{/if}
<p class="small"><a href={hrefOf('probe', target.key)}>Its probe</a>: the whole plan, each part alone, its roles, and how it is played.</p>

<style>
  .small {
    font-size: 0.8rem;
  }
</style>
