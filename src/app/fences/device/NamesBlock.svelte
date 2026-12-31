<script lang="ts">
  // A ```names block (decision 221): what a device's page says of it by name, a table for each list `of` names (decision 213).
  import type { SaidKey } from '../../../core';
  import type { DeviceFenceProps } from '../../contrib/types';
  import Names from '../../describe/Names.svelte';

  const KEYS: readonly SaidKey[] = ['jacks', 'parts', 'programs', 'controls'];
  let { page, says }: DeviceFenceProps = $props();
  const asked = $derived((says.of ?? KEYS.join(' ')).split(/[\s,]+/).filter(Boolean));
  const keys = $derived(KEYS.filter((k) => asked.includes(k)).sort((a, b) => asked.indexOf(a) - asked.indexOf(b)));
</script>

{#if keys.length}<Names {page} {keys} />{:else}<p class="soft">Names are of {KEYS.join(', ')}, not of {says.of}.</p>{/if}

<style>
  p {
    margin: 0;
  }
</style>
