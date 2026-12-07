<script lang="ts">
  // A recording's markers over its picture (decision 084): its peak a flag at the top, clipping a red band, silence a
  // grey one, each start of a sound a tick at the foot, an offset from zero said along the top. Each tapped: a span is
  // zoomed to, a moment chosen (`onpick`), so the editor can zoom there or cut there.
  import type { Geometry } from '@yggi/cell-ui/web';
  import { pixelOf } from '@yggi/cell-ui/dsp';
  import type { Marker } from '../../core';

  let { g, marks, rate, onpick }: { g: Geometry; marks: readonly Marker[]; rate: number; onpick: (m: Marker) => void } = $props();
  const x = (f: number) => g.box.x + pixelOf(g.x, f / rate, g.box.w);
  const shown = $derived(
    marks.map((m) => ({ m, a: x(m.at), b: m.to !== undefined ? x(m.to) : undefined })).filter(({ a, b }) => (b ?? a) >= g.box.x - 8 && a <= g.box.x + g.box.w + 8),
  );
</script>

<div class="marks">
  {#each shown as { m, a, b }, i (i)}
    {#if m.kind === 'dc'}
      <button class="dc" style:left="{g.box.x + 4}px" title={m.label} onclick={() => onpick(m)}>DC</button>
    {:else if b !== undefined}
      <button class="span {m.kind}" style:left="{a}px" style:width="{Math.max(2, b - a)}px" title={m.label} aria-label={m.label} onclick={() => onpick(m)}></button>
    {:else}
      <button class="at {m.kind}" style:left="{a}px" title={m.label} aria-label={m.label} onclick={() => onpick(m)}></button>
    {/if}
  {/each}
</div>

<style>
  .marks {
    position: absolute;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
  }
  button {
    position: absolute;
    min-height: 0;
    padding: 0;
    border: none;
    border-radius: 0;
    pointer-events: auto;
    cursor: pointer;
  }
  .span {
    top: 0;
    height: 6px;
  }
  .span.clip {
    background: var(--warn);
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--warn) 40%, transparent);
  }
  .span.silence {
    top: auto;
    bottom: 0;
    height: 4px;
    background: repeating-linear-gradient(135deg, var(--faint, #777) 0 3px, transparent 3px 6px);
    opacity: 0.8;
  }
  .at {
    width: 0;
    height: 0;
    margin-left: -5px;
    background: none;
  }
  .at.peak {
    top: 0;
    border-left: 5px solid transparent;
    border-right: 5px solid transparent;
    border-top: 8px solid var(--accent);
  }
  .at.onset {
    bottom: 0;
    width: 2px;
    height: 9px;
    margin-left: -1px;
    background: var(--k-static, #9cf);
    opacity: 0.85;
  }
  .at.onset::after,
  .at.peak::after {
    content: '';
    position: absolute;
    inset: -10px -8px;
  }
  .dc {
    top: 8px;
    padding: 0 0.3rem;
    font-size: 0.62rem;
    font-weight: 700;
    letter-spacing: 0.05em;
    border-radius: 3px;
    background: color-mix(in srgb, var(--accent) 25%, transparent);
    color: var(--accent);
  }
</style>
