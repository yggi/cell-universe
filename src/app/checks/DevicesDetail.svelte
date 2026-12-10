<script lang="ts">
  // The devices check's extras (decisions 109 and 139): the title what is plugged in is saved under, as a setup.
  import type { CheckMode } from '../../core';
  import { checks } from '../checks.svelte';
  import type { CheckScope, CheckTarget } from '../contrib/types';

  let { scope }: { scope: CheckScope; target: CheckTarget; mode: CheckMode } = $props();
</script>

{#if !scope.page}
  <label class="title">Saved as <input bind:value={checks.title} placeholder="Probed" aria-label="The setup's title" /></label>
{/if}

<style>
  .title {
    display: flex;
    gap: var(--cell-ui-space-3);
    align-items: center;
  }
</style>
