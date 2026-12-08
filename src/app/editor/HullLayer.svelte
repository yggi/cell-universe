<script lang="ts" module>
  /** A gain envelope's point as the layer takes it: seconds and dB. */
  export interface HullPoint {
    readonly at: number;
    readonly db: number;
    readonly curve?: Curve;
  }
  import type { Curve } from '../../core';
</script>

<script lang="ts">
  // A recording's hull over its waveform (decisions 084 and 100): one line, the gain envelope with each slice's fades in
  // and out folded in, broken over dead sections, what it takes away shaded above it; +12 dB at the top, −48 dB and
  // silence at the foot. A fade is two points, silence at the slice's edge and full at its knee, the knee dragged along
  // the time; an envelope's point is dragged anywhere, its level by its height. Points are made and taken off on the
  // level rail above; here, Delete takes a focused one off and the arrows move it (Shift by more). Seconds and dB.
  import type { Geometry } from '@yggi/cell-ui/web';
  import { pixelOf, valueAtPixel } from '@yggi/cell-ui/dsp';
  import { envelopeAt, shaped } from '../../core';

  let {
    g,
    spans,
    inCurve = 'linear',
    outCurve = 'linear',
    points = [],
    interactive = false,
    chosen,
    onpoints,
    onfade,
    onchoose,
  }: {
    g: Geometry;
    /** Each section, s, with its fades. */
    spans: readonly { readonly index: number; readonly from: number; readonly to: number; readonly on: boolean; readonly fadeIn?: number; readonly fadeOut?: number }[];
    inCurve?: Curve | undefined;
    outCurve?: Curve | undefined;
    points?: readonly HullPoint[];
    interactive?: boolean;
    /** The point chosen: `env:<i>`, `in:<section>` or `out:<section>`. */
    chosen?: string | undefined;
    onpoints?: (points: HullPoint[]) => void;
    onfade?: (section: number, which: 'in' | 'out', length: number) => void;
    onchoose?: (key: string | undefined) => void;
  } = $props();

  const TOP = 12;
  const FOOT = -48;
  let layer = $state<HTMLDivElement>();
  const x = (s: number) => g.box.x + pixelOf(g.x, s, g.box.w);
  const yOf = (db: number) => g.box.y + ((TOP - Math.min(TOP, Math.max(FOOT, db))) / (TOP - FOOT)) * g.box.h;
  const dbOf = (y: number) => Math.round((TOP - ((y - g.box.y) / g.box.h) * (TOP - FOOT)) * 2) / 2;
  const secOf = (px: number) => valueAtPixel(g.x, px - g.box.x, g.box.w);

  /** The hull's level at a time inside a section that is on: the envelope's, less its fades. */
  function levelAt(t: number, s: (typeof spans)[number]): number {
    let k = 1;
    if (s.fadeIn && t < s.from + s.fadeIn) k *= shaped(inCurve, (t - s.from) / s.fadeIn);
    if (s.fadeOut && t > s.to - s.fadeOut) k *= shaped(outCurve, (s.to - t) / s.fadeOut);
    return envelopeAt(points, t) + (k <= 0 ? -200 : 20 * Math.log10(k));
  }

  /** The hull across the view, a path per section that is on, and the shade between it and full above each. */
  const drawn = $derived.by(() => {
    const unity = yOf(0);
    const lo = secOf(g.box.x);
    const hi = secOf(g.box.x + g.box.w);
    const step = (hi - lo) / Math.max(48, Math.round(g.box.w / 3));
    const lines: string[] = [];
    const shades: string[] = [];
    for (const s of spans) {
      if (!s.on || s.to <= lo || s.from >= hi) continue;
      const a = Math.max(lo, s.from);
      const b = Math.min(hi, s.to);
      const ts = new Set<number>([a, b]);
      for (let t = a; t < b; t += step) ts.add(t);
      for (const k of [s.from + (s.fadeIn ?? 0), s.to - (s.fadeOut ?? 0), ...points.map((p) => p.at)]) if (k > a && k < b) ts.add(k);
      // a fade's steep foot drawn closely
      for (const [f, n] of [
        [s.from, s.fadeIn],
        [s.to - (s.fadeOut ?? 0), s.fadeOut],
      ] as const)
        if (n) for (let i = 1; i < 12; i++) ts.add(Math.min(b, Math.max(a, f + (n * i) / 12)));
      const sorted = [...ts].sort((p, q) => p - q);
      const at = sorted.map((t) => [x(t).toFixed(1), yOf(levelAt(t, s))] as const);
      lines.push(`M${at.map(([px, py]) => `${px},${py.toFixed(1)}`).join(' L')}`);
      // what the hull takes away below full: from the unity line down to it
      const under = at.map(([px, py]) => `${px},${Math.max(py, unity).toFixed(1)}`);
      shades.push(`M${x(a).toFixed(1)},${unity.toFixed(1)} L${under.join(' L')} L${x(b).toFixed(1)},${unity.toFixed(1)} Z`);
    }
    return { lines, shades };
  });

  /** The fades' points: silence at the slice's edge, full at the knee dragged. */
  const knees = $derived(
    spans.flatMap((s) => [
      ...(s.on && s.fadeIn ? [{ key: `in:${s.index}`, which: 'in' as const, s, edge: s.from, knee: s.from + s.fadeIn }] : []),
      ...(s.on && s.fadeOut ? [{ key: `out:${s.index}`, which: 'out' as const, s, edge: s.to, knee: s.to - s.fadeOut }] : []),
    ]),
  );

  let held: { key: string; id: number } | undefined;
  const local = (e: PointerEvent) => {
    const r = layer!.getBoundingClientRect();
    return { px: e.clientX - r.left, py: e.clientY - r.top };
  };
  function grab(e: PointerEvent, key: string) {
    if (!interactive || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    (e.currentTarget as HTMLElement).focus({ preventScroll: true });
    held = { key, id: e.pointerId };
    onchoose?.(key);
  }
  function putPoint(i: number, at: number, db: number) {
    const lo = i > 0 ? points[i - 1]!.at : 0;
    const hi = i + 1 < points.length ? points[i + 1]!.at : Infinity;
    onpoints?.(points.map((p, k) => (k === i ? { ...p, at: Math.min(hi, Math.max(lo, at)), db: Math.min(TOP, Math.max(-120, db)) } : { ...p })));
  }
  function putKnee(key: string, at: number) {
    const k = knees.find((n) => n.key === key);
    if (k) onfade?.(k.s.index, k.which, k.which === 'in' ? at - k.s.from : k.s.to - at);
  }
  function drag(e: PointerEvent) {
    if (!held || held.id !== e.pointerId) return;
    const { px, py } = local(e);
    if (held.key.startsWith('env:')) putPoint(Number(held.key.slice(4)), secOf(px), dbOf(py));
    else putKnee(held.key, secOf(px));
  }
  const release = (e: PointerEvent) => held?.id === e.pointerId && (held = undefined);
  function key(e: KeyboardEvent, k: string) {
    const span = secOf(g.box.x + g.box.w) - secOf(g.box.x);
    const big = e.shiftKey;
    const dx = { ArrowLeft: -1, ArrowRight: 1 }[e.key] ?? 0;
    const dy = { ArrowUp: 1, ArrowDown: -1 }[e.key] ?? 0;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      e.stopPropagation();
      if (k.startsWith('env:')) onpoints?.(points.filter((_, i) => `env:${i}` !== k).map((p) => ({ ...p })));
      else {
        const n = knees.find((q) => q.key === k);
        if (n) onfade?.(n.s.index, n.which, 0);
      }
      return onchoose?.(undefined);
    }
    if (!dx && !dy) return;
    e.preventDefault();
    e.stopPropagation();
    if (k.startsWith('env:')) {
      const i = Number(k.slice(4));
      const p = points[i]!;
      putPoint(i, p.at + dx * (big ? 0.1 : 0.01) * span, p.db + dy * (big ? 6 : 0.5));
    } else {
      const n = knees.find((q) => q.key === k);
      if (n) putKnee(k, n.knee + dx * (big ? 0.1 : 0.01) * span);
    }
  }
  const zero = $derived(yOf(0));
  const said = (db: number) => `${db > 0 ? '+' : ''}${db.toFixed(1)} dB`;
  const inBox = (px: number) => px >= g.box.x - 8 && px <= g.box.x + g.box.w + 8;
</script>

<div class="hull" class:interactive bind:this={layer}>
  <svg aria-hidden="true">
    {#if points.length || knees.length}
      {#each drawn.shades as d, i (i)}<path class="shade" {d} />{/each}
      <line class="unity" x1={g.box.x} x2={g.box.x + g.box.w} y1={zero} y2={zero} />
      {#each drawn.lines as d, i (i)}<path class="line" {d} />{/each}
    {/if}
    {#each knees as k (k.key)}
      {#if inBox(x(k.edge))}<circle class="edge" cx={x(k.edge)} cy={g.box.y + g.box.h - 4} r="3" />{/if}
    {/each}
  </svg>
  {#each knees as k (k.key)}
    {@const px = x(k.knee)}
    {#if inBox(px)}
      <button
        class="pt knee"
        class:chosen={chosen === k.key}
        style:left="{px}px"
        style:top="{yOf(envelopeAt(points, k.knee))}px"
        role="slider"
        aria-label={k.which === 'in' ? 'Fade in' : 'Fade out'}
        aria-valuemin={0}
        aria-valuemax={k.s.to - k.s.from}
        aria-valuenow={k.knee - k.s.from}
        aria-valuetext="{(Math.abs(k.knee - k.edge) * 1000).toFixed(0)} ms"
        title="{k.which === 'in' ? 'Fade in' : 'Fade out'}, {(Math.abs(k.knee - k.edge) * 1000).toFixed(0)} ms: drag along the time"
        tabindex={interactive ? 0 : -1}
        data-handle
        onpointerdown={(e) => grab(e, k.key)}
        onpointermove={drag}
        onpointerup={release}
        onpointercancel={release}
        onkeydown={(e) => key(e, k.key)}
        onfocus={() => onchoose?.(k.key)}
      ></button>
    {/if}
  {/each}
  {#each points as p, i (i)}
    {@const px = x(p.at)}
    {#if inBox(px)}
      <button
        class="pt"
        class:chosen={chosen === `env:${i}`}
        style:left="{px}px"
        style:top="{yOf(p.db)}px"
        role="slider"
        aria-label="Gain point {i + 1}"
        aria-valuemin={-120}
        aria-valuemax={TOP}
        aria-valuenow={p.db}
        aria-valuetext="{said(p.db)} at {p.at.toFixed(3)} s"
        title="{said(p.db)}: drag; its level by its height"
        tabindex={interactive ? 0 : -1}
        data-handle
        onpointerdown={(e) => grab(e, `env:${i}`)}
        onpointermove={drag}
        onpointerup={release}
        onpointercancel={release}
        onkeydown={(e) => key(e, `env:${i}`)}
        onfocus={() => onchoose?.(`env:${i}`)}
      ></button>
      {#if chosen === `env:${i}` && interactive}<span class="tip num" style:left="{px}px" style:top="{yOf(p.db)}px">{said(p.db)}</span>{/if}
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
    opacity: 0.55;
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
  .edge {
    fill: var(--k-static, #9cf);
    opacity: 0.8;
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
  .pt.knee {
    border-radius: 2px;
  }
  .interactive .pt {
    pointer-events: auto;
    cursor: grab;
  }
  .interactive .pt.knee {
    cursor: ew-resize;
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
