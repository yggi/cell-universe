<script lang="ts">
  // A recording's waveform as a small icon (decision 023): its outline mirrored about the middle, read only once it is on
  // screen. Anything else without a waveform draws nothing.
  import type { LibraryPage } from '../core';
  import { COLUMNS, hasWave, outlineOf } from './waveicons.svelte';

  let { page, width = 28, height = 14 }: { page: LibraryPage; width?: number; height?: number } = $props();

  let seen = $state(false);
  let el = $state<SVGSVGElement>();
  $effect(() => {
    if (!el || seen) return;
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && ((seen = true), io.disconnect()), { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  });
  const o = $derived(seen ? outlineOf(page) : undefined);
  const path = $derived.by(() => {
    if (!o) return '';
    const w = width / COLUMNS;
    const mid = height / 2;
    return [...o]
      .map((v, i) => `M${(i * w + w / 2).toFixed(2)} ${(mid - Math.max(0.5, (v / 255) * mid)).toFixed(2)}V${(mid + Math.max(0.5, (v / 255) * mid)).toFixed(2)}`)
      .join('');
  });
</script>

{#if hasWave(page)}
  <svg class="wave" class:pending={!o} bind:this={el} {width} {height} viewBox="0 0 {width} {height}" aria-hidden="true">
    {#if o}<path d={path} />{:else}<line x1="0" x2={width} y1={height / 2} y2={height / 2} />{/if}
  </svg>
{/if}

<style>
  .wave {
    flex: none;
    stroke: currentColor;
    stroke-width: 1.4;
    stroke-linecap: round;
    color: var(--k-static);
    opacity: 0.85;
  }
  .pending {
    opacity: 0.35;
  }
</style>
