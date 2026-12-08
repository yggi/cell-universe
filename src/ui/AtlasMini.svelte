<script lang="ts">
  // An atlas in miniature (cell-universe decision 101, staged for cell-ui's ui layer): the same places at an icon's size,
  // each a dot of its colour, a piece a short pill from 48 px up, a faint cross to read where they fall by; the whole
  // atlas's extent kept, so where a crate's sounds stand is what its icon says.
  import type { AtlasPoint } from './atlas';

  let { points, size = 18, height = size }: { points: readonly AtlasPoint[]; size?: number; height?: number } = $props();
  const m = $derived(Math.max(1.5, size * 0.07));
  const r = $derived(size < 48 ? Math.max(1.1, size / 14) : size / 34);
</script>

<svg class="mini" width={size} {height} viewBox="0 0 {size} {height}" aria-hidden="true">
  <path class="cross" d="M{size / 2} 1V{height - 1}M1 {height / 2}H{size - 1}" />
  {#each points as p (p.key)}
    {@const x = m + p.u * (size - 2 * m)}
    {@const y = m + p.v * (height - 2 * m)}
    {#if size >= 48 && p.seconds >= 4}
      {@const w = r * 2 + Math.min(r * 6, r * 1.6 * Math.log2(p.seconds / 2))}
      <rect x={x - w / 2} y={y - r} width={w} height={r * 2} rx={r} fill={p.colour} />
    {:else}
      <circle cx={x} cy={y} {r} fill={p.colour} />
    {/if}
  {/each}
</svg>

<style>
  .mini {
    flex: none;
    display: block;
    background: var(--cell-ui-field);
    border: 1px solid var(--cell-ui-line);
    border-radius: 3px;
  }
  .cross {
    stroke: var(--cell-ui-line);
    stroke-width: 0.6;
  }
</style>
