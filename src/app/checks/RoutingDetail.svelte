<script lang="ts">
  // The routing probe's options and what it found (decisions 099 and 109): the mixer it sets where a driver declares
  // one and the scene it leaves, whether the routes it finds are added as it ends, and those found and not yet added.
  import type { CheckMode } from '../../core';
  import { checks } from '../checks.svelte';
  import type { CheckScope, CheckTarget } from '../contrib/types';
  import { devices } from '../devices.svelte';
  import { probe } from '../probe.svelte';
  import { session } from '../session.svelte';
  import FoundRoutes from './FoundRoutes.svelte';

  let { scope }: { scope: CheckScope; target: CheckTarget; mode: CheckMode } = $props();
  const mixer = $derived.by(() => {
    void [devices.found, session.library];
    return probe.mixer();
  });
  const sources = $derived.by(() => {
    void [devices.found, session.library];
    return probe.sources();
  });
  const inputs = $derived.by(() => {
    void [devices.audio, session.library];
    return probe.inputs();
  });
</script>

<p class="small">
  Plays {sources.length ? sources.map((s) => s.label).join(', ') : 'nothing: no device with voices is plugged in on MIDI'}; listens on {inputs.length
    ? inputs.map((p) => p.title).join(', ')
    : 'nothing: no input is plugged in or allowed (allow one in Record)'}.
</p>
<div class="opts">
  {#if mixer}
    <label><input type="checkbox" bind:checked={checks.useMixer} disabled={probe.running} /> Set {mixer.page.title}'s levels and sends</label>
    {#if checks.useMixer && mixer.spec.scenes?.length}
      <label>
        After
        <select bind:value={checks.scene} disabled={probe.running}>
          <option value="">every level and send off</option>
          {#each mixer.spec.scenes as s, i (s)}<option value={String(i)}>scene {s} recalled</option>{/each}
        </select>
      </label>
    {/if}
  {:else}
    <span class="soft small">No mixer whose controls a driver declares is plugged in: the probe plays and listens only.</span>
  {/if}
  {#if scope.page}
    <label title="Each route the probe finds is written to the setup's page as it ends, one change with an Undo">
      <input type="checkbox" checked={checks.addFound} onchange={(e) => checks.setAddFound(e.currentTarget.checked)} /> Add the routes it finds to {scope.page.title}
    </label>
  {:else}
    <label>Saved as <input bind:value={checks.title} placeholder="Probed" aria-label="The setup's title" /></label>
  {/if}
</div>
<FoundRoutes {scope} />

<style>
  .opts {
    display: grid;
    gap: var(--cell-ui-space-3);
    margin: var(--cell-ui-space-3) 0;
  }
  .opts label {
    display: flex;
    flex-wrap: wrap;
    gap: var(--cell-ui-space-3);
    align-items: center;
  }
  .small {
    font-size: 0.8rem;
  }
</style>
