<script lang="ts">
  // A recording's hull over its picture (decision 084): each fade drawn along its curve, the part it takes away shaded,
  // and the gain envelope a line through its points. While `editing`, the layer takes the pointer: a tap places a point
  // where it is (its time, and its gain by its height: +12 dB at the top, −48 dB at the foot), a point is dragged between
  // its neighbours, a double tap or Delete takes it off, the arrows move the chosen one (Shift by more). Every value in
  // seconds and dB; the recipe keeps frames. Drawn over the waveform as CutLayer is, and belongs beside it in cell-ui.
  import type { Geometry } from '@yggi/cell-ui/web';
  import { pixelOf, valueAtPixel } from '@yggi/cell-ui/dsp';
  import { envelopeAt, shaped, type Curve } from '../../core';

  export interface ShapePoint {
    readonly at: number;
    readonly db: number;
    readonly curve?: Curve;
  }

  let {
    g,
    from,
    to,
    fadeIn = 0,
    fadeOut = 0,
    inCurve = 'linear',
    outCurve = 'linear',
    points = [],
    editing = false,
    chosen,
    onchange,
    onchoose,
  }: {
    g: Geometry;
    /** The trim, s. */
    from: number;
    to: number;
    fadeIn?: number;
    fadeOut?: number;
    inCurve?: Curve;
    outCurve?: Curve;
    points?: readonly ShapePoint[];
    editing?: boolean;
    chosen?: number;
    onchange?: (points: ShapePoint[]) => void;
    onchoose?: (i: number | undefined) => void;
  } = $props();

  const TOP = 12;
  const FOOT = -48;
  let layer = $state<HTMLDivElement>();
  const x = (s: number) => g.box.x + pixelOf(g.x, s, g.box.w);
  const yOf = (db: number) => g.box.y + ((TOP - Math.min(TOP, Math.max(FOOT, db))) / (TOP - FOOT)) * g.box.h;
  const dbOf = (y: number) => Math.round((TOP - ((y - g.box.y) / g.box.h) * (TOP - FOOT)) * 2) / 2;
  const secOf = (px: number) => valueAtPixel(g.x, px - g.box.x, g.box.w);

  /** A fade's shade: above its curve, from silence at one end to full at the other. */
  function fadePath(a: number, b: number, curve: Curve, rising: boolean): string {
    const top = g.box.y;
    const h = g.box.h;
    const n = 32;
    const pts: string[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const gain = shaped(curve, rising ? t : 1 - t);
      pts.push(`${x(a + (b - a) * t).toFixed(1)},${(top + (1 - gain) * h).toFixed(1)}`);
    }
    return `M${x(a).toFixed(1)},${top} L${pts.join(' L')} L${x(b).toFixed(1)},${top} Z`;
  }
  const inPath = $derived(fadeIn > 0 ? fadePath(from, Math.min(to, from + fadeIn), inCurve, true) : '');
  const outPath = $derived(fadeOut > 0 ? fadePath(Math.max(from, to - fadeOut), to, outCurve, false) : '');

  /** The envelope's line across the view, each stretch along its curve. */
  const line = $derived.by(() => {
    if (!points.length) return '';
    const lo = secOf(g.box.x);
    const hi = secOf(g.box.x + g.box.w);
    const step = (hi - lo) / Math.max(48, Math.round(g.box.w / 3));
    const env = points.map((p) => ({ at: p.at, db: p.db, ...(p.curve ? { curve: p.curve } : {}) }));
    const out: string[] = [];
    const stops = new Set(points.map((p) => p.at));
    const ts: number[] = [];
    for (let t = lo; t <= hi; t += step) ts.push(t);
    for (const s of stops) if (s > lo && s < hi) ts.push(s, s + step / 1000);
    ts.push(hi);
    ts.sort((a, b) => a - b);
    for (const t of ts) out.push(`${x(t).toFixed(1)},${yOf(envelopeAt(env, t)).toFixed(1)}`);
    return `M${out.join(' L')}`;
  });

  let held: { i: number; id: number } | undefined;
  function put(i: number, at: number, db: number) {
    const lo = i > 0 ? points[i - 1]!.at : 0;
    const hi = i + 1 < points.length ? points[i + 1]!.at : Infinity;
    const next = points.map((p) => ({ ...p }));
    next[i] = { ...next[i]!, at: Math.min(hi, Math.max(lo, at)), db: Math.min(TOP, Math.max(FOOT, db)) };
    onchange?.(next);
  }
  const local = (e: PointerEvent) => {
    const r = layer!.getBoundingClientRect();
    return { px: e.clientX - r.left, py: e.clientY - r.top };
  };
  function grab(e: PointerEvent, i: number) {
    if (!editing || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    (e.currentTarget as HTMLElement).focus({ preventScroll: true });
    held = { i, id: e.pointerId };
    onchoose?.(i);
  }
  function drag(e: PointerEvent) {
    if (!held || held.id !== e.pointerId) return;
    const { px, py } = local(e);
    put(held.i, secOf(px), dbOf(py));
  }
  const release = (e: PointerEvent) => held?.id === e.pointerId && (held = undefined);
  function placeAt(e: PointerEvent) {
    if (!editing || e.button !== 0 || (e.target as Element).closest('.pt')) return;
    e.preventDefault();
    e.stopPropagation();
    const { px, py } = local(e);
    const at = secOf(px);
    const db = points.length ? Math.round(envelopeAt(points, at) * 2) / 2 : dbOf(py);
    const next = [...points.map((p) => ({ ...p })), { at, db }].sort((a, b) => a.at - b.at);
    onchange?.(next);
    onchoose?.(next.findIndex((p) => p.at === at));
  }
  function remove(i: number) {
    onchange?.(points.filter((_, k) => k !== i).map((p) => ({ ...p })));
    onchoose?.(undefined);
  }
  function key(e: KeyboardEvent, i: number) {
    const p = points[i]!;
    const big = e.shiftKey;
    const span = secOf(g.box.x + g.box.w) - secOf(g.box.x);
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-(big ? 0.1 : 0.01) * span, 0],
      ArrowRight: [(big ? 0.1 : 0.01) * span, 0],
      ArrowUp: [0, big ? 6 : 0.5],
      ArrowDown: [0, big ? -6 : -0.5],
    };
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      e.stopPropagation();
      return remove(i);
    }
    const m = moves[e.key];
    if (!m) return;
    e.preventDefault();
    e.stopPropagation();
    put(i, p.at + m[0], p.db + m[1]);
  }
  const zero = $derived(yOf(0));
  const said = (db: number) => `${db > 0 ? '+' : ''}${db.toFixed(1)} dB`;
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (a pointer's way to place a point; each point is a slider) -->
<div class="shape" class:editing bind:this={layer} onpointerdown={placeAt} onpointermove={drag} onpointerup={release} onpointercancel={release}>
  <svg aria-hidden="true">
    {#if inPath}<path class="fade" d={inPath} />{/if}
    {#if outPath}<path class="fade" d={outPath} />{/if}
    {#if editing || points.length}<line class="unity" x1={g.box.x} x2={g.box.x + g.box.w} y1={zero} y2={zero} />{/if}
    {#if line}<path class="env" d={line} />{/if}
  </svg>
  {#each points as p, i (i)}
    {@const px = x(p.at)}
    {#if px >= g.box.x - 6 && px <= g.box.x + g.box.w + 6}
      <button
        class="pt"
        class:chosen={chosen === i}
        style:left="{px}px"
        style:top="{yOf(p.db)}px"
        role="slider"
        aria-label="Gain point {i + 1}"
        aria-valuemin={-48}
        aria-valuemax={12}
        aria-valuenow={p.db}
        aria-valuetext="{said(p.db)} at {p.at.toFixed(3)} s"
        title="{said(p.db)} · {p.curve ?? 'linear'} from the point before. Drag; double-click or Delete takes it off"
        tabindex={editing ? 0 : -1}
        onpointerdown={(e) => grab(e, i)}
        ondblclick={(e) => (e.stopPropagation(), remove(i))}
        onkeydown={(e) => key(e, i)}
        onfocus={() => onchoose?.(i)}
      ></button>
      {#if chosen === i && editing}<span class="tip num" style:left="{px}px" style:top="{yOf(p.db)}px">{said(p.db)}</span>{/if}
    {/if}
  {/each}
</div>

<style>
  .shape {
    position: absolute;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
  }
  .shape.editing {
    pointer-events: auto;
    cursor: crosshair;
    touch-action: none;
  }
  svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
  }
  .fade {
    fill: var(--cell-ui-shade, var(--cell-ui-look-shade, rgba(10, 11, 13, 0.72)));
    opacity: 0.7;
  }
  .unity {
    stroke: var(--k-static, #9cf);
    stroke-dasharray: 2 4;
    opacity: 0.35;
  }
  .env {
    fill: none;
    stroke: var(--k-static, #9cf);
    stroke-width: 1.5;
    opacity: 0.9;
  }
  .editing .env {
    stroke-width: 2;
  }
  .pt {
    position: absolute;
    width: 12px;
    height: 12px;
    min-height: 0;
    margin: -6px 0 0 -6px;
    padding: 0;
    border-radius: 50%;
    border: 2px solid var(--k-static, #9cf);
    background: var(--bg, #111);
    pointer-events: none;
    touch-action: none;
  }
  .editing .pt {
    pointer-events: auto;
    cursor: grab;
  }
  .editing .pt::after {
    /* a finger's reach */
    content: '';
    position: absolute;
    inset: -12px;
  }
  .pt.chosen {
    background: var(--k-static, #9cf);
  }
  .pt:focus-visible {
    outline: 2px solid var(--accent, #fc6);
    outline-offset: 2px;
  }
  .tip {
    position: absolute;
    transform: translate(-50%, -150%);
    padding: 0 0.3rem;
    font-size: 0.68rem;
    border-radius: 3px;
    background: color-mix(in srgb, var(--bg, #111) 85%, transparent);
    color: var(--text, #eee);
    pointer-events: none;
    white-space: nowrap;
  }
</style>
