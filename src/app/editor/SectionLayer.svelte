<script lang="ts">
  // The sections over a picture of the take (decisions 100 and 102): each vertical mark a line through it, grabbed
  // anywhere along it to move it (its handle on the time rail the one for a finger), a dead section shaded and hatched,
  // the slice chosen outlined. A drag anywhere else on the picture pans. Seconds throughout.
  import type { Geometry } from '@yggi/cell-ui/web';
  import { pixelOf, valueAtPixel } from '@yggi/cell-ui/dsp';

  let {
    g,
    marks,
    spans,
    selected,
    onmove,
  }: {
    g: Geometry;
    marks: readonly number[];
    spans: readonly { readonly from: number; readonly to: number; readonly on: boolean }[];
    /** The slice chosen, s. */
    selected?: readonly [number, number] | undefined;
    /** A mark's line dragged: where to, s. Without it the lines are drawn only. */
    onmove?: ((i: number, at: number) => void) | undefined;
  } = $props();

  let layer = $state<HTMLDivElement>();
  let held: { i: number; id: number } | undefined;
  function grab(e: PointerEvent, i: number) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    held = { i, id: e.pointerId };
  }
  function drag(e: PointerEvent) {
    if (held?.id !== e.pointerId) return;
    const r = layer!.getBoundingClientRect();
    onmove?.(held.i, Math.max(0, valueAtPixel(g.x, e.clientX - r.left - g.box.x, g.box.w)));
  }
  const release = (e: PointerEvent) => held?.id === e.pointerId && (held = undefined);

  const px = (v: number) => g.box.x + pixelOf(g.x, v, g.box.w);
  const left = $derived(g.box.x);
  const right = $derived(g.box.x + g.box.w);
  const box = (a: number, b: number) => {
    const x = Math.max(left, px(a));
    return { x, w: Math.min(right, px(b)) - x };
  };
</script>

<div class="sections" aria-hidden="true" bind:this={layer}>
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
    {#if x >= left - 1 && x <= right + 1}
      <div class="line" style:left="{x}px"></div>
      {#if onmove}
        <!-- svelte-ignore a11y_no_static_element_interactions (the line's reach for a mouse; the rail's handle and its keys are the line's for a finger and a keyboard) -->
        <div class="grip" style:left="{x}px" data-handle onpointerdown={(e) => grab(e, i)} onpointermove={drag} onpointerup={release} onpointercancel={release}></div>
      {/if}
    {/if}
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
  .grip {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 12px;
    margin-left: -6px;
    pointer-events: auto;
    cursor: ew-resize;
    touch-action: none;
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
