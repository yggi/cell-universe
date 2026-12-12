<script lang="ts">
  // A device's knobs kept as a preset (decision 145): what its state knows of its driver's parameters, heard, sent, read
  // or said, of the parts chosen, kept as a page under `processors/presets/`, a title no page there has; a setup loads
  // it after the program its slot recalls (decision 074). The program each part was on is said in the page's prose.
  import { midiPartsOf, presetOfState, driverOf, type DevicePage } from '../../core';
  import { states, parametersOf } from '../states.svelte';
  import { route } from '../route.svelte';
  import { keepPreset } from './presets';
  import Popover from '../../ui/Popover.svelte';

  let { page }: { page: DevicePage } = $props();
  const parameters = $derived(parametersOf(page));
  const known = $derived(states.of(page));
  // the parts its driver's parameters are on, each with how many of its values are known
  const parts = $derived(
    (() => {
      const d = driverOf(page.driver);
      const all = d ? midiPartsOf(d) : [];
      return all
        .map((p) => ({ id: p.id, label: p.label, known: Object.keys(presetOfState(known, parameters, [p.id])).length }))
        .filter((p) => parameters.some((x) => x.address.kind !== 'menu' && x.address.part === p.id));
    })(),
  );
  let chosen = $state<string[] | undefined>(undefined);
  const picked = $derived(chosen ?? parts.filter((p) => p.known).map((p) => p.id));
  let title = $state('');
  const values = $derived(presetOfState(known, parameters, picked));
  const count = $derived(Object.keys(values).length);

  function save(): void {
    void keepPreset(page, picked, title).then((at) => {
      if (!at) return;
      title = '';
      route.go('processors', at);
    });
  }
</script>

{#if parts.length}
  <Popover label="Keep as preset" width="20rem" title="What its controls are known to be set to, kept as a preset a setup loads">
    {#snippet button()}Keep as preset{/snippet}
    <form class="keep" onsubmit={(e) => (e.preventDefault(), save())}>
      <p class="soft small">Its controls as heard, sent or read this visit; one never touched isn’t known, and isn’t kept.</p>
      {#each parts as p (p.id)}
        <label class="small">
          <input
            type="checkbox"
            checked={picked.includes(p.id)}
            disabled={!p.known}
            onchange={(e) => (chosen = e.currentTarget.checked ? [...picked, p.id] : picked.filter((x: string) => x !== p.id))}
          />
          {p.label} <span class="soft">({p.known} known)</span>
        </label>
      {/each}
      <input bind:value={title} placeholder="{page.title} preset" aria-label="The preset's name" />
      <button class="primary" disabled={!count}>Keep {count} control{count === 1 ? '' : 's'}</button>
    </form>
  </Popover>
{/if}

<style>
  .keep {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }
  .keep p {
    margin: 0;
  }
  .small {
    font-size: 0.85rem;
  }
  label {
    display: flex;
    gap: 0.4rem;
    align-items: center;
  }
</style>
