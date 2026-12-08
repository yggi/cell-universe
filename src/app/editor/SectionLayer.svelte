<script lang="ts">
  // The sections over a picture of the take (decision 100): each vertical mark a line through it, a dead section shaded
  // and hatched, the slice chosen outlined. Drawn only: the marks are dragged on the time rail, sections toggled on the
  // strip, so a drag on the picture always pans. Seconds throughout.
  import type { Geometry } from '@yggi/cell-ui/web';
  import { pixelOf } from '@yggi/cell-ui/dsp';

  let {
    g,
    marks,
    spans,
    selected,
  }: {
    g: Geometry;
    marks: readonly number[];
    spans: readonly { readonly from: number; readonly to: number; readonly on: boolean }[];
    /** The slice chosen, s. */
    selected?: readonly [number, number] | undefined;
  } = $props();

  const px = (v: number) => g.box.x + pixelOf(g.x, v, g.box.w);
  const left = $derived(g.box.x);
  const right = $derived(g.box.x + g.box.w);
  const box = (a: number, b: number) => {
    const x = Math.max(left, px(a));
    return { x, w: Math.min(right, px(b)) - x };
  };
</script>

<div class="sections" aria-hidden="true">
  {#each spans as s, i (i)}
    {#if !s.on}
      {@const b = box(s.from, s.to)}
      {#if b.w > 0}<div class="dead" style:left="{b.x}px" style:width="{b.w}px"></div>{/if}
    {/if}
  {/each}
  {#if selected}
    {@const b = box(selected[0], selected[1])}
    {#if b.w > 0}<div class="sel" style:left="{b.x}px" style:width="{b.w}px"></div>{/if}
  {/if}
  {#each marks as m, i (i)}
    {@const x = px(m)}
    {#if x >= left - 1 && x <= right + 1}<div class="line" style:left="{x}px"></div>{/if}
  {/each}
</div>

<style>
  .sections {
    position: absolute;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
  }
  .dead {
    position: absolute;
    top: 0;
    bottom: 0;
    background: repeating-linear-gradient(-45deg, rgb(0 0 0 / 55%) 0 6px, rgb(0 0 0 / 38%) 6px 12px);
  }
  .sel {
    position: absolute;
    top: 0;
    bottom: 0;
    background: color-mix(in srgb, var(--k-static) 10%, transparent);
    box-shadow:
      inset 0 2px 0 var(--k-static),
      inset 0 -2px 0 var(--k-static);
  }
  .line {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 2px;
    margin-left: -1px;
    background: var(--k-static);
  }
</style>
