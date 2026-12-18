<script lang="ts">
  // A recording's waveform as a small icon (decision 023): the ui layer's drawing, its outline read once it is on screen
  // (`waveicons.svelte.ts`), in the static kinds' colour. Anything else without a waveform draws nothing.
  import { Waveicon as Drawing } from '@yggi/cell-ui/ui';
  import type { LibraryPage } from '../core';
  import { hasWave, outlineOf } from './waveicons.svelte';

  let { page, width = 28, height = 14 }: { page: LibraryPage; width?: number; height?: number } = $props();
  let seen = $state(false);
  const outline = $derived(seen ? (outlineOf(page) ?? undefined) : undefined);
</script>

{#if hasWave(page)}
  <span class="wave"><Drawing {outline} onseen={() => (seen = true)} {width} {height} /></span>
{/if}

<style>
  .wave {
    display: contents;
    color: var(--k-static);
  }
</style>
