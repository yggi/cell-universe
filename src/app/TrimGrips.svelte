<script lang="ts">
  // Grips for a finger at the trim's two edges (decision 075): a round knob at the foot of each edge, its reach 44 px
  // across, dragged along the picture's time; drawn over cell-ui's Region, which keeps its thin edges, its keys and its
  // shade. Belongs beside Region in cell-ui (yggi/cell-ui), where it can move once there.
  import type { Geometry } from '@yggi/cell-ui/web';
  import { pixelOf, valueAtPixel } from '@yggi/cell-ui/dsp';

  let { g, from, to, bounds, onchange }: { g: Geometry; from: number; to: number; bounds: readonly [number, number]; onchange: (from: number, to: number) => void } = $props();

  let layer = $state<HTMLDivElement>();
  let held: { edge: 0 | 1; id: number } | undefined;
  const px = (v: number) => g.box.x + pixelOf(g.x, v, g.box.w);
  const inBox = (p: number) => p >= g.box.x - 1 && p <= g.box.x + g.box.w + 1;
  // a knob at the take's very edge is kept whole inside the picture, its edge line where it is
  const R = 13;
  const placed = (p: number) => Math.min(g.box.x + g.box.w - R, Math.max(g.box.x + R, p));

  function down(e: PointerEvent, edge: 0 | 1) {
    e.preventDefault();
    held = { edge, id: e.pointerId };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent) {
    if (!held || held.id !== e.pointerId || !layer) return;
    const r = layer.getBoundingClientRect();
    const v = Math.min(bounds[1], Math.max(bounds[0], valueAtPixel(g.x, e.clientX - r.left - g.box.x, g.box.w)));
    if (held.edge === 0) onchange(Math.min(v, to), to);
    else onchange(from, Math.max(v, from));
  }
  const up = (e: PointerEvent) => {
    if (held?.id === e.pointerId) held = undefined;
  };
</script>

<div class="grips" bind:this={layer}>
  {#each [from, to] as v, edge (edge)}
    {#if inBox(px(v))}
      <div
        class="grip"
        style:left="{placed(px(v))}px"
        data-handle
        role="presentation"
        data-grip={edge === 0 ? 'start' : 'end'}
        onpointerdown={(e) => down(e, edge as 0 | 1)}
        onpointermove={move}
        onpointerup={up}
        onpointercancel={up}
      ></div>
    {/if}
  {/each}
</div>

<style>
  .grips {
    position: absolute;
    inset: 0;
    pointer-events: none;
    overflow: hidden;
  }
  .grip {
    position: absolute;
    bottom: 0;
    width: 44px;
    height: 44px;
    margin-left: -22px;
    pointer-events: auto;
    touch-action: none;
    cursor: ew-resize;
  }
  .grip::after {
    content: '';
    position: absolute;
    left: 12px;
    bottom: 6px;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: var(--accent);
    border: 2px solid var(--bg);
    box-shadow: 0 1px 4px rgb(0 0 0 / 40%);
  }
  @media (pointer: fine) {
    .grip {
      width: 24px;
      height: 24px;
      margin-left: -12px;
    }
    .grip::after {
      left: 5px;
      bottom: 4px;
      width: 14px;
      height: 14px;
    }
  }
</style>
