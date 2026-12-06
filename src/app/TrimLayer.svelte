<script lang="ts">
  // An edit layer over a view of a take (decision 027): what lies outside the selection shaded, its fades drawn,
  // its cuts marked, its two edges and its cuts dragged; given the view's geometry by the cell-ui widget it lies
  // over (`overlay`), and every value in seconds. It knows nothing of pages or recipes, so it can move to cell-ui
  // as its edit layer (yggi/cell-ui#25). Panning stays the widget's: only the handles stop it (`data-handle`).
  import { fraction, valueAt } from '@yggi/cell-ui/dsp';
  import type { Geometry } from '@yggi/cell-ui/web';

  interface Props {
    g: Geometry;
    start: number;
    end: number;
    fadeIn?: number;
    fadeOut?: number;
    cuts?: readonly number[];
    /** Chopping: a tap inside the selection places a cut. */
    chopping?: boolean;
    onstart?: (s: number) => void;
    onend?: (s: number) => void;
    oncuts?: (cuts: number[]) => void;
    /** Draw no handles: a second view of the same selection. */
    passive?: boolean;
  }

  let { g, start, end, fadeIn = 0, fadeOut = 0, cuts = [], chopping = false, onstart, onend, oncuts, passive = false }: Props = $props();

  const pct = (s: number) => `${Math.max(-1, Math.min(2, fraction(g.x, s))) * 100}%`;
  let layer: HTMLDivElement;
  const secondsAt = (e: PointerEvent) => {
    const r = layer.getBoundingClientRect();
    return valueAt(g.x, Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)));
  };

  let dragging: { what: 'start' | 'end' | number; el: Element } | undefined;
  function grab(what: 'start' | 'end' | number, e: PointerEvent) {
    if (e.button !== 0) return;
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    dragging = { what, el: e.currentTarget as Element };
  }
  function drag(e: PointerEvent) {
    if (!dragging) return;
    const s = secondsAt(e);
    if (dragging.what === 'start') onstart?.(Math.min(s, end));
    else if (dragging.what === 'end') onend?.(Math.max(s, start));
    else {
      const i = dragging.what;
      oncuts?.(cuts.map((c, k) => (k === i ? Math.min(end, Math.max(start, s)) : c)).sort((a, b) => a - b));
    }
  }
  const drop = () => (dragging = undefined);
  function cut(e: PointerEvent) {
    if (e.button !== 0) return;
    e.stopPropagation();
    const s = secondsAt(e);
    if (s > start && s < end) oncuts?.([...cuts, s].sort((a, b) => a - b));
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (pointer only: the editor's fields set the same values by keyboard) -->
<div class="layer" bind:this={layer} onpointermove={drag} onpointerup={drop} onpointercancel={drop}>
  {#if chopping && !passive}
    <!-- svelte-ignore a11y_no_static_element_interactions (pointer only: the editor's fields set the same values by keyboard) -->
    <div class="chop" data-handle onpointerdown={cut}></div>{/if}
  <div class="out" style:left="0" style:right="calc(100% - {pct(start)})"></div>
  <div class="out" style:left={pct(end)} style:right="0"></div>
  {#if fadeIn > 0}<div class="fade in" style:left={pct(start)} style:right="calc(100% - {pct(start + fadeIn)})"></div>{/if}
  {#if fadeOut > 0}<div class="fade out-fade" style:left={pct(end - fadeOut)} style:right="calc(100% - {pct(end)})"></div>{/if}
  {#each cuts as c, i (i)}
    <!-- svelte-ignore a11y_no_static_element_interactions (pointer only: the editor's fields set the same values by keyboard) -->
    <div class="cut" style:left={pct(c)} data-handle={passive ? undefined : ''} onpointerdown={(e) => !passive && grab(i, e)}></div>
  {/each}
  {#if !passive}
    <div class="edge" style:left={pct(start)} data-handle onpointerdown={(e) => grab('start', e)} aria-hidden="true"></div>
    <div class="edge" style:left={pct(end)} data-handle onpointerdown={(e) => grab('end', e)} aria-hidden="true"></div>
  {:else}
    <div class="line" style:left={pct(start)}></div>
    <div class="line" style:left={pct(end)}></div>
  {/if}
</div>

<style>
  .layer {
    position: absolute;
    inset: 0;
    overflow: hidden;
  }
  .chop {
    position: absolute;
    inset: 0;
    cursor: crosshair;
  }
  .out {
    position: absolute;
    top: 0;
    bottom: 0;
    background: var(--bg);
    opacity: 0.72;
    pointer-events: none;
  }
  .fade {
    position: absolute;
    top: 0;
    bottom: 0;
    background: var(--bg);
    opacity: 0.5;
    pointer-events: none;
  }
  .fade.in {
    clip-path: polygon(0 0, 100% 0, 0 100%);
  }
  .fade.out-fade {
    clip-path: polygon(0 0, 100% 0, 100% 100%);
  }
  .cut {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 14px;
    margin-left: -7px;
    cursor: ew-resize;
    touch-action: none;
  }
  .cut::after {
    content: '';
    position: absolute;
    left: 6px;
    top: 0;
    bottom: 0;
    width: 2px;
    background: var(--k-static);
  }
  .edge {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 16px;
    margin-left: -8px;
    cursor: ew-resize;
    touch-action: none;
  }
  .edge::after,
  .line {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0;
    width: 3px;
    background: var(--text);
  }
  .edge::after {
    left: 6.5px;
  }
  .line {
    margin-left: -1px;
    width: 2px;
    opacity: 0.8;
    pointer-events: none;
  }
  @media (pointer: coarse) {
    .edge {
      width: 32px;
      margin-left: -16px;
    }
    .edge::after {
      left: 14.5px;
    }
  }
</style>
