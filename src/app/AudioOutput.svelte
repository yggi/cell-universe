<script lang="ts">
  // Where the app's sound goes (#46): the output chosen in this browser, for everything it plays and Record's monitor; a
  // section of the context (decision 034), given its subject, which it does not need.
  import { onMount } from 'svelte';
  import { output } from './output.svelte';
  import OutputRouting from './OutputRouting.svelte';
  import { routing } from './routing';
  let {}: { subject?: unknown } = $props();

  onMount(() => void output.list());
  // the chosen one stays listed while it is away, so the choice is seen and can be kept
  const choice = $derived(output.choosable && routing().by !== 'system');
  const away = $derived(!!output.label && !output.devices.some((d) => d.label === output.label));
</script>

{#if choice}
  <select value={output.label} onchange={(e) => void output.choose(e.currentTarget.value)} aria-label="Audio output">
    <option value="">The system's default</option>
    {#each output.devices as d (d.id)}<option value={d.label}>{d.label}</option>{/each}
    {#if away}<option value={output.label}>{output.label} (not connected)</option>{/if}
  </select>
  {#if output.problem}<p class="warn small">{output.problem}</p>{/if}
  {#if output.unnamed}<p class="soft small">The browser names its outputs once an input is allowed: open one in Record.</p>{/if}
  <p class="soft small">Everything the app plays, and Record's monitor, goes here; the choice is kept in this browser.</p>
{:else}
  <OutputRouting />
{/if}

<style>
  select {
    width: 100%;
    margin: 0 0 0.5rem;
  }
  p {
    margin: 0 0 0.5rem;
  }
  .small {
    font-size: 0.8rem;
  }
  .warn {
    color: var(--warn);
  }
</style>
