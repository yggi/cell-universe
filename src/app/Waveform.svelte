<script lang="ts">
  // A sample's outline, drawn from its decoded samples (the first channel's, or their mean), its recipe's trim shaded.
  import { decodeWav, peaks, type Recipe } from '../core';

  let { wav, recipe = {} }: { wav: Uint8Array; recipe?: Recipe } = $props();
  const W = 600;
  const H = 80;
  const drawn = $derived.by(() => {
    const d = decodeWav(wav);
    if ('problem' in d || !d.channels.length) return null;
    const n = d.channels[0]!.length;
    const mono = new Float32Array(n);
    for (const c of d.channels) for (let i = 0; i < n; i++) mono[i]! += c[i]! / d.channels.length;
    const p = peaks(mono, W);
    let path = '';
    for (let x = 0; x < W; x++) path += `M${x + 0.5} ${(H / 2) * (1 - p.max[x]!)}V${(H / 2) * (1 - p.min[x]!) + 0.5}`;
    const at = (frame: number) => (frame / Math.max(1, n)) * W;
    return { path, start: at(recipe.start ?? 0), end: at(Math.min(recipe.end ?? n, n)) };
  });
</script>

{#if drawn}
  <svg viewBox="0 0 {W} {H}" preserveAspectRatio="none" role="img" aria-label="Waveform">
    <rect x="0" y="0" width={drawn.start} height={H} class="cut" />
    <rect x={drawn.end} y="0" width={W - drawn.end} height={H} class="cut" />
    <line x1="0" x2={W} y1={H / 2} y2={H / 2} class="axis" />
    <path d={drawn.path} />
  </svg>
{/if}

<style>
  svg {
    width: 100%;
    height: 80px;
    display: block;
    border: 1px solid var(--line);
    border-radius: 6px;
  }
  path {
    stroke: var(--accent);
    stroke-width: 1;
    vector-effect: non-scaling-stroke;
  }
  .axis {
    stroke: var(--line);
    vector-effect: non-scaling-stroke;
  }
  .cut {
    fill: color-mix(in srgb, var(--text) 10%, transparent);
  }
</style>
