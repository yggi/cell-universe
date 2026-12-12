<script lang="ts">
  // A value the person says a device's setting is (decision 153): what a menu sets, which nothing here hears, chosen from
  // its values and kept in the device's state as said, with when; nothing is sent. Its history keeps it with the rest.
  import { valueWords, type DevicePage, type DeviceParameter } from '../../core';
  import { states } from '../states.svelte';

  let { page, parameter, label }: { page: DevicePage; parameter: DeviceParameter; label?: string } = $props();
  const known = $derived(states.of(page).values[parameter.id]);
  const values = $derived.by((): { value: number; label: string }[] => {
    const d = parameter.domain;
    if (d.kind === 'choice') return d.choices.map((c) => ({ value: c.from, label: c.label }));
    if (d.kind === 'switch')
      return [
        { value: 0, label: 'off' },
        { value: 127, label: 'on' },
      ];
    return d.hi - d.lo <= 32 ? Array.from({ length: d.hi - d.lo + 1 }, (_, i) => ({ value: d.lo + i, label: valueWords(parameter, d.lo + i) })) : [];
  });
  const say = (v: number) => states.know(page, { [parameter.id]: v }, 'said');
</script>

{#if values.length}
  <select
    aria-label={label ?? `What ${parameter.name} is set to on ${page.title}`}
    value={known ? String(known.value) : ''}
    onchange={(e) => e.currentTarget.value !== '' && say(Number(e.currentTarget.value))}
  >
    <option value="" disabled>Say…</option>
    {#each values as v (v.value)}<option value={String(v.value)}>{v.label}</option>{/each}
  </select>
{:else if parameter.domain.kind === 'range'}
  <input
    type="number"
    class="num"
    min={parameter.domain.lo}
    max={parameter.domain.hi}
    aria-label={label ?? `What ${parameter.name} is set to on ${page.title}`}
    value={known?.value ?? ''}
    onchange={(e) => e.currentTarget.value !== '' && say(Number(e.currentTarget.value))}
  />
{/if}

<style>
  input {
    width: 5rem;
  }
</style>
