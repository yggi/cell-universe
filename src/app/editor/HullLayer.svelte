<script lang="ts" module>
  /** A control point of the hull as the layer takes it: seconds and its level as shown, dB (`-Infinity` silent). */
  export interface HullHandle {
    /** `p:<i>` a point between edges, `s:<section>` or `e:<section>` an edge. */
    readonly key: string;
    readonly at: number;
    readonly db: number;
    /** An edge: locked to its mark, moved in level alone. */
    readonly edge?: 'start' | 'end';
    /** At full beside a neighbour at full: not drawn. */
    readonly hidden?: boolean;
  }
</script>

<script lang="ts">
  // A recording's hull over its waveform (decisions 084, 100 and 104): one line through every slice's control points,
  // its fades and the overall gain, broken over dead sections; what it takes away below full shaded. Each slice's two
  // edges are points locked to its marks, moved in level alone (to the foot for a fade); the points between them are
  // dragged anywhere. The line itself is never grabbed. Height is level as `level.ts` says: linear below full,
  // decibels above, snapping at full. Delete on a focused point takes it off (an edge back to full), the arrows move it.
  // Dimmed (`dim`), it draws no line and no point: the picture under it darkened by what the hull takes away, for a
  // picture that is not redrawn as the hull leaves it (a spectrogram, whose analysis would start over at each change).
  import type { Geometry } from '@yggi/cell-ui/web';
  import { pixelOf, valueAtPixel } from '@yggi/cell-ui/dsp';
  import { envelopeAt, shaped, type Curve, type EnvelopePoint } from '../../core';
  import { heightOf, levelAt, said } from '../../ui/level';
  import { dbOf as dbOfGain } from '../../ui/levels';

  let {
    g,
    slices,
    envelope,
    gain = 0,
    inCurve,
    outCurve,
    handles = [],
    interactive = false,
    dim = false,
    chosen,
    onmove,
    onrelease,
    onremove,
    onchoose,
  }: {
    g: Geometry;
    /** Each slice as the hull makes it, s, with its own gain and fade curves where it has them (decision 120). */
    slices: readonly {
      readonly from: number;
      readonly to: number;
      readonly fadeIn: number;
      readonly fadeOut: number;
      readonly gain?: number | undefined;
      readonly inCurve?: Curve | undefined;
      readonly outCurve?: Curve | undefined;
    }[];
    /** The envelope the hull makes, s and dB. */
    envelope: readonly EnvelopePoint[];
    gain?: number;
    inCurve?: Curve | undefined;
    outCurve?: Curve | undefined;
    handles?: readonly HullHandle[];
    interactive?: boolean;
    /** Darken the picture by what the hull takes away, instead of drawing it. */
    dim?: boolean;
    chosen?: string | undefined;
    /** A handle moved: its time (unchanged for an edge) and its level as shown. */
    onmove?: (key: string, at: number, db: number) => void;
    /** A hand let go: points that change nothing tidied away. */
    onrelease?: () => void;
    onremove?: (key: string) => void;
    onchoose?: (key: string | undefined) => void;
  } = $props();

  let layer = $state<HTMLDivElement>();
  const x = (s: number) => g.box.x + pixelOf(g.x, s, g.box.w);
  const yOf = (db: number) => g.box.y + (1 - heightOf(db)) * g.box.h;
  const dbOf = (y: number) => levelAt(1 - (y - g.box.y) / g.box.h);
  const secOf = (px: number) => valueAtPixel(g.x, px - g.box.x, g.box.w);

  /** The level shown at a time inside a slice: the gain, the envelope, the fades. */
  function shownAt(t: number, s: (typeof slices)[number]): number {
    let k = 1;
    if (s.fadeIn && t < s.from + s.fadeIn) k *= shaped(s.inCurve ?? inCurve, (t - s.from) / s.fadeIn);
    if (s.fadeOut && t > s.to - s.fadeOut) k *= shaped(s.outCurve ?? outCurve, (s.to - t) / s.fadeOut);
    return k <= 0 ? -Infinity : gain + (s.gain ?? 0) + envelopeAt(envelope, t) + dbOfGain(k);
  }

  /** The hull across the view, a path per slice, and the shade between it and full. */
  const drawn = $derived.by(() => {
    if (dim) return { lines: [], shades: [] };
    const lo = secOf(g.box.x);
    const hi = secOf(g.box.x + g.box.w);
    const step = (hi - lo) / Math.max(48, Math.round(g.box.w / 3));
    const full = yOf(0);
    const lines: string[] = [];
    const shades: string[] = [];
    for (const s of slices) {
      if (s.to <= lo || s.from >= hi) continue;
      const a = Math.max(lo, s.from);
      const b = Math.min(hi, s.to);
      const ts = new Set<number>([a, b]);
      for (let t = a; t < b; t += step) ts.add(t);
      for (const p of envelope) if (p.at > a && p.at < b) ts.add(p.at);
      for (const [f, n] of [
        [s.from, s.fadeIn],
        [s.to - s.fadeOut, s.fadeOut],
      ] as const)
        if (n) for (let i = 0; i <= 16; i++) ts.add(Math.min(b, Math.max(a, f + (n * i) / 16)));
      const pts = [...ts].sort((p, q) => p - q).map((t) => [x(t).toFixed(1), yOf(shownAt(t, s))] as const);
      lines.push(`M${pts.map(([px, py]) => `${px},${py.toFixed(1)}`).join(' L')}`);
      const under = pts.map(([px, py]) => `${px},${Math.max(py, full).toFixed(1)}`);
      shades.push(`M${x(a).toFixed(1)},${full.toFixed(1)} L${under.join(' L')} L${x(b).toFixed(1)},${full.toFixed(1)} Z`);
    }
    return { lines, shades };
  });
  /** The picture darkened, a column every 4 px: as much as the hull takes away, nothing where it adds. */
  const dims = $derived.by(() => {
    if (!dim) return [];
    const lo = secOf(g.box.x);
    const hi = secOf(g.box.x + g.box.w);
    const cols = Math.max(48, Math.round(g.box.w / 4));
    const out: { x: number; w: number; o: number }[] = [];
    for (let i = 0; i < cols; i++) {
      const t0 = lo + ((hi - lo) * i) / cols;
      const t1 = lo + ((hi - lo) * (i + 1)) / cols;
      const t = (t0 + t1) / 2;
      const s = slices.find((q) => t >= q.from && t < q.to);
      if (!s) continue;
      const db = shownAt(t, s);
      const k = db === -Infinity ? 0 : Math.min(1, 10 ** (db / 20));
      if (k < 0.98) out.push({ x: x(t0), w: x(t1) - x(t0) + 0.5, o: (1 - k) * 0.85 });
    }
    return out;
  });
  const hulled = $derived(!!envelope.length || !!gain || slices.some((s) => s.fadeIn || s.fadeOut || s.gain));

  let held: { key: string; id: number; edge: boolean } | undefined;
  const local = (e: PointerEvent) => {
    const r = layer!.getBoundingClientRect();
    return { px: e.clientX - r.left, py: e.clientY - r.top };
  };
  function grab(e: PointerEvent, h: HullHandle) {
    if (!interactive || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    (e.currentTarget as HTMLElement).focus({ preventScroll: true });
    held = { key: h.key, id: e.pointerId, edge: !!h.edge };
    onchoose?.(h.key);
  }
  function drag(e: PointerEvent) {
    if (!held || held.id !== e.pointerId) return;
    const { px, py } = local(e);
    const h = handles.find((q) => q.key === held!.key);
    if (h) onmove?.(h.key, held.edge ? h.at : secOf(px), dbOf(py));
  }
  function release(e: PointerEvent) {
    if (held?.id !== e.pointerId) return;
    held = undefined;
    onrelease?.();
  }
  function key(e: KeyboardEvent, h: HullHandle) {
    const span = secOf(g.box.x + g.box.w) - secOf(g.box.x);
    const big = e.shiftKey;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      e.stopPropagation();
      return onremove?.(h.key);
    }
    const dx = h.edge ? 0 : ({ ArrowLeft: -1, ArrowRight: 1 }[e.key] ?? 0);
    const dy = { ArrowUp: 1, ArrowDown: -1 }[e.key] ?? 0;
    if (!dx && !dy) return;
    e.preventDefault();
    e.stopPropagation();
    const from = h.db === -Infinity ? -60 : h.db;
    onmove?.(h.key, h.at + dx * (big ? 0.1 : 0.01) * span, dy ? from + dy * (big ? 6 : 0.5) : h.db);
    onrelease?.();
  }
  const inBox = (px: number) => px >= g.box.x - 8 && px <= g.box.x + g.box.w + 8;
  // an edge drawn a little inside its slice, so two meeting at a chop sit side by side
  const nudge = (h: HullHandle) => (h.edge === 'start' ? 6 : h.edge === 'end' ? -6 : 0);
</script>

<div class="hull" class:interactive bind:this={layer}>
  <svg aria-hidden="true">
    {#if dim}
      {#each dims as d, i (i)}<rect class="dim" x={d.x} y={g.box.y} width={d.w} height={g.box.h} fill-opacity={d.o} />{/each}
    {:else if hulled}
      {#each drawn.shades as d, i (i)}<path class="shade" {d} />{/each}
      <line class="unity" x1={g.box.x} x2={g.box.x + g.box.w} y1={yOf(0)} y2={yOf(0)} />
      {#each drawn.lines as d, i (i)}<path class="line" {d} />{/each}
    {/if}
  </svg>
  {#each dim ? [] : handles as h (h.key)}
    {@const px = x(h.at) + nudge(h)}
    {#if !h.hidden && inBox(px)}
      <button
        class="pt"
        class:edge={!!h.edge}
        class:chosen={chosen === h.key}
        style:left="{px}px"
        style:top="{yOf(h.db)}px"
        role="slider"
        aria-label={h.edge ? `The slice's ${h.edge} level` : 'Level point'}
        aria-valuemin={-120}
        aria-valuemax={12}
        aria-valuenow={h.db === -Infinity ? -120 : h.db}
        aria-valuetext={said(h.db)}
        title="{said(h.db)}: {h.edge ? 'drag up or down, to the foot for a fade' : 'drag anywhere'}"
        tabindex={interactive ? 0 : -1}
        data-handle
        onpointerdown={(e) => grab(e, h)}
        onpointermove={drag}
        onpointerup={release}
        onpointercancel={release}
        onkeydown={(e) => key(e, h)}
        onfocus={() => onchoose?.(h.key)}
      ></button>
      {#if chosen === h.key && interactive}<span class="tip num" style:left="{px}px" style:top="{yOf(h.db)}px">{said(h.db)}</span>{/if}
    {/if}
  {/each}
</div>

<style>
  .hull {
    position: absolute;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
  }
  svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
  }
  .shade {
    fill: var(--cell-ui-shade, var(--cell-ui-look-shade, rgba(10, 11, 13, 0.72)));
    opacity: 0.45;
  }
  .dim {
    fill: var(--cell-ui-shade, var(--cell-ui-look-shade, rgba(10, 11, 13, 0.72)));
  }
  .unity {
    stroke: var(--k-static, #9cf);
    stroke-dasharray: 2 4;
    opacity: 0.3;
  }
  .line {
    fill: none;
    stroke: var(--k-static, #9cf);
    stroke-width: 1.5;
    opacity: 0.9;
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
  .pt.edge {
    border-radius: 2px;
  }
  .interactive .pt {
    pointer-events: auto;
    cursor: grab;
  }
  .interactive .pt.edge {
    cursor: ns-resize;
  }
  .interactive .pt::after {
    /* a finger's reach */
    content: '';
    position: absolute;
    inset: -10px;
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
