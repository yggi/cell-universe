<script lang="ts">
  // A device's programs (decision 153), under the face that sets them on its Play page, or a page of their own where its
  // graph doesn't show them all (decision 214): every program its driver says (MIDI 1.0's on its channel where it says
  // none of its own), each its part, its channel, the one known to be loaded and how, and another loaded in a tap; what
  // loading one loses, with its warning turned off or on again here, and its source.
  import { knownWords, programWords, type DevicePage } from '../../core';
  import { devices } from '../devices.svelte';
  import { programs } from '../programs.svelte';
  import { states } from '../states.svelte';
  import { Dot } from '@yggi/cell-ui/ui';

  /** `only`: those of these ids alone, under the face that sets them (decision 214). */
  let { page, only }: { page: DevicePage; only?: readonly string[] } = $props();
  const selects = $derived(programs.of(page).filter((s) => !only || only.includes(s.id)));
  const known = $derived(states.of(page));
  const online = $derived(devices.takes(page));
  let picked = $state<Record<string, number>>({});
</script>

<section class="programs" aria-label="Programs">
  {#if !online}<p class="soft">What is known stays, nothing loads: {devices.whyNot(page)}.</p>{/if}
  {#each selects as s (s.id)}
    {@const now = known.values[s.id]}
    {@const value = picked[s.id] ?? now?.value ?? s.values[0]!.value}
    <div class="program">
      <div class="head">
        <strong>{s.label}</strong>
        <span class="soft">channel {s.channel}</span>
        <span class="grow"></span>
        <Dot tone={now ? 'ok' : 'off'} />
        <span class="small">{now ? `${programWords(s, now.value)}, ${knownWords(now)}` : 'not known'}</span>
      </div>
      <div class="row">
        <select aria-label="{s.label} to load" {value} onchange={(e) => (picked = { ...picked, [s.id]: Number(e.currentTarget.value) })}>
          {#each s.values as v (v.value)}<option value={v.value}>{v.label}</option>{/each}
        </select>
        <button type="button" class:danger={s.impact !== 'parameter'} disabled={!online} onclick={() => void programs.load(page, s, value)}>Load</button>
        <label class="small">
          <input type="checkbox" checked={programs.warns(page, s)} onchange={(e) => programs.setWarns(page, s, e.currentTarget.checked)} />
          Warn first
        </label>
      </div>
      <p class="soft small">{s.says} <span class="seen">{s.seen}</span></p>
    </div>
  {:else}
    <p class="soft">Its driver says no program change.</p>
  {/each}
</section>

<style>
  .programs {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
  }
  .program {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }
  .head,
  .row {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    flex-wrap: wrap;
  }
  .grow {
    flex: 1;
  }
  .small {
    font-size: 0.85rem;
  }
  .seen {
    font-style: italic;
  }
  p {
    margin: 0;
  }
  label {
    display: flex;
    gap: 0.3rem;
    align-items: center;
  }
</style>
