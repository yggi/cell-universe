<script lang="ts">
  // The output what the app renders or synthesises is heard on (decision 046), chosen where notes are sent to be heard:
  // the same choice as Settings' and a device's "Play through it", shown beside a target that is heard through it; not
  // shown where the system chooses.
  import { onMount } from 'svelte';
  import { output } from './output.svelte';
  import { routing } from './routing';

  const away = $derived(!!output.label && !output.devices.some((d) => d.label === output.label));
  onMount(() => void (output.choosable && output.list()));
  // where the system chooses, a list of its default alone is no choice (Chrome for Android)
  const choice = $derived(output.choosable && routing().by !== 'system');
</script>

{#if choice}
  <label>
    <span class="label">heard on</span>
    <select value={output.label} onchange={(e) => void output.choose(e.currentTarget.value)} aria-label="Audio output">
      <option value="">The system's default</option>
      {#each output.devices as d (d.id)}<option value={d.label}>{d.label}</option>{/each}
      {#if away}<option value={output.label}>{output.label} (not connected)</option>{/if}
    </select>
  </label>
{/if}

<style>
  label {
    display: inline-flex;
    gap: 0.35rem;
    align-items: center;
  }
</style>
