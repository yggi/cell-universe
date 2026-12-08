<script lang="ts">
  // Sounds on an atlas (cell-universe decision 103, staged for cell-ui's ui layer, decision 061): each point a cartouche
  // where its shape places it (scattered, a row of a stack, a cell of a grid), a circle while its length at the zoom's
  // scale is shorter than it is tall and a pill once longer, its outline as heavy as it is loud, its waveform inside
  // once it is tall enough, tinted along its time by its shade; a scatter balanced by `layout` (at most so many marks,
  // pushed free of each other, grown where there is room, a crowd a cluster that opens as the atlas zooms or is tapped).
  // Dragged to pan, wheeled or pinched to zoom, a region ticked by a Shift-drag or the tick tool; a point tapped is
  // chosen, twice opened; focused, the arrows choose the nearest that way and Enter opens it. On a phone (narrower than
  // `NARROW`) its margins are slim and its tools a row at its foot. It knows no page: points in, keys out.
  import { untrack } from 'svelte';
  import {
    fitting,
    held,
    layout,
    toScreen,
    marginOf,
    NARROW,
    SCATTER,
    shadeStops,
    WAVE_FROM,
    wavePath,
    WHOLE,
    wordOf,
    zoomAbout,
    type AtlasPoint,
    type Item,
    type Shape,
    type View,
  } from './atlas';
  import Glyph from './Glyph.svelte';

  let {
    points,
    label,
    shape = SCATTER,
    rules = [],
    words = { top: 'short', bottom: 'long', left: 'noise', right: 'sine' },
    ticked = () => false,
    chosen,
    wave,
    shade,
    onchoose,
    onopen,
    ontick,
  }: {
    points: readonly AtlasPoint[];
    /** What the atlas shows, for a screen reader. */
    label: string;
    /** How the points stand: scattered (the default), a stack of rows, a grid. */
    shape?: Shape;
    /** Rows ruled across a scatter, by where they stand down it (0 to 1). */
    rules?: readonly { readonly v: number; readonly label: string }[];
    /** The words at its four edges; null for none. */
    words?: { readonly top: string; readonly bottom: string; readonly left: string; readonly right: string } | null;
    ticked?: (key: string) => boolean;
    chosen?: string | undefined;
    /** A point's waveform as peaks 0 to 255, asked only while its cartouche is tall enough to show one. */
    wave?: (key: string) => ArrayLike<number> | undefined;
    /** A point's shade along its time, two bytes a column (hue, strength), to tint its waveform by. */
    shade?: (key: string) => ArrayLike<number> | undefined;
    onchoose?: (key: string) => void;
    onopen?: (key: string) => void;
    /** Keys ticked by a region, added to what is ticked or in its place. */
    ontick?: (keys: string[], add: boolean) => void;
  } = $props();

  const uid = Math.random().toString(36).slice(2, 8);
  let box = $state<HTMLDivElement>();
  let w = $state(0);
  let h = $state(0);
  let view = $state<View>(WHOLE);
  let tickTool = $state(false);
  let brush = $state<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  let hover = $state<{ p: AtlasPoint; x: number; y: number } | null>(null);

  const laid = $derived(w ? layout(points, shape, view, w, h) : null);
  const byKey = $derived(new Map((laid?.items ?? []).map((i) => [i.key, i])));
  const clusters = $derived(laid ? laid.items.filter((i) => i.cluster).length : 0);
  // a cluster's word drawn once in its neighbourhood: the largest first, none within four marks of one of the same word
  const clusterWords = $derived.by(() => {
    const out = new Map<string, string>();
    if (!laid) return out;
    const drawn: { x: number; y: number; word: string }[] = [];
    const reach = Math.max(4 * laid.size, 96);
    for (const it of laid.items.filter((i) => i.cluster).sort((a, b) => b.points.length - a.points.length)) {
      const word = wordOf(it.points);
      if (!word || drawn.some((d) => d.word === word && Math.hypot(d.x - it.x, d.y - it.y) < reach)) continue;
      drawn.push({ x: it.x, y: it.y, word });
      out.set(it.key, word);
    }
    return out;
  });

  // another atlas (another query, another crate, another arrangement: its label) starts at the whole of it; points
  // arriving as they are measured leave the view where it is
  $effect(() => {
    void label;
    void shape;
    untrack(() => (view = WHOLE));
  });

  $effect(() => {
    if (!box) return;
    const ro = new ResizeObserver(() => {
      w = box!.clientWidth;
      h = box!.clientHeight;
      view = held(view, w, h);
    });
    ro.observe(box);
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = box!.getBoundingClientRect();
      const [cx, cy] = about(e.target, e.clientX - r.left, e.clientY - r.top);
      view = zoomAbout(view, Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0012)), cx, cy, w, h);
    };
    box.addEventListener('wheel', wheel, { passive: false });
    return () => (ro.disconnect(), box!.removeEventListener('wheel', wheel));
  });

  // a zoom over a mark is about its points' place, not where it was pushed to, so it stays in view as it opens
  function about(target: EventTarget | null, x: number, y: number): [number, number] {
    const it = itemAt(target);
    if (!it) return [x, y];
    const at = it.points.map((p) => toScreen(p, view, w, h, shape));
    return [at.reduce((s, a) => s + a[0], 0) / at.length, at.reduce((s, a) => s + a[1], 0) / at.length];
  }

  // a name under its mark kept inside the atlas: about 6 px a letter at 11 px, its middle held that far from each side
  const nameX = (x: number, name: string) => {
    const half = Math.min(w / 2, name.length * 3.1 + 3);
    return Math.min(w - half, Math.max(half, x));
  };
  const visible = (i: { x: number; y: number; w: number; h: number }) => i.x + i.w / 2 > -8 && i.x - i.w / 2 < w + 8 && i.y + i.h / 2 > -40 && i.y - i.h / 2 < h + 40;

  // a cluster's ring: up to 36 of its sounds' colours, in the order of their hues, around it
  function ring(c: readonly AtlasPoint[]): string[] {
    const s = [...c].sort((a, b) => (a.hue ?? 999) - (b.hue ?? 999));
    const n = Math.min(36, s.length);
    return Array.from({ length: n }, (_, i) => s[Math.floor((i * s.length) / n)]!.colour);
  }

  // pointers: one drags or ticks, two pinch
  const fingers = new Map<number, [number, number]>();
  let drag: { x: number; y: number; from: View; moved: boolean; target: EventTarget | null } | null = null;
  let pinch: { d: number; from: View; cx: number; cy: number } | null = null;
  const local = (e: PointerEvent): [number, number] => {
    const r = box!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const itemAt = (t: EventTarget | null): Item | undefined => {
    const key = (t as Element | null)?.closest?.('[data-item]')?.getAttribute('data-item');
    return key ? byKey.get(key) : undefined;
  };
  function down(e: PointerEvent): void {
    if ((e.target as Element).closest('.tools')) return;
    box!.setPointerCapture(e.pointerId);
    const [x, y] = local(e);
    fingers.set(e.pointerId, [x, y]);
    if (fingers.size === 2) {
      const [a, b] = [...fingers.values()] as [[number, number], [number, number]];
      pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, from: view, cx: (a[0] + b[0]) / 2, cy: (a[1] + b[1]) / 2 };
      drag = null;
      brush = null;
      return;
    }
    if (tickTool || e.shiftKey) brush = { x0: x, y0: y, x1: x, y1: y };
    else drag = { x, y, from: view, moved: false, target: e.target };
  }
  function move(e: PointerEvent): void {
    const [x, y] = local(e);
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [x, y]);
    if (pinch && fingers.size === 2) {
      const [a, b] = [...fingers.values()] as [[number, number], [number, number]];
      view = zoomAbout(pinch.from, Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d, pinch.cx, pinch.cy, w, h);
      return;
    }
    if (brush) {
      brush = { ...brush, x1: x, y1: y };
      return;
    }
    if (drag) {
      if (Math.abs(x - drag.x) + Math.abs(y - drag.y) > 4) drag.moved = true;
      if (drag.moved) view = held({ k: drag.from.k, x: drag.from.x + x - drag.x, y: drag.from.y + y - drag.y }, w, h);
      return;
    }
    const it = itemAt(e.target);
    hover = it && !it.cluster && e.pointerType === 'mouse' ? { p: it.points[0]!, x, y } : null;
  }
  function up(e: PointerEvent): void {
    fingers.delete(e.pointerId);
    if (fingers.size < 2) pinch = null;
    if (brush) {
      const x0 = Math.min(brush.x0, brush.x1);
      const x1 = Math.max(brush.x0, brush.x1);
      const y0 = Math.min(brush.y0, brush.y1);
      const y1 = Math.max(brush.y0, brush.y1);
      if (laid && (x1 - x0 > 4 || y1 - y0 > 4))
        ontick?.(
          laid.items.filter((i) => i.x >= x0 && i.x <= x1 && i.y >= y0 && i.y <= y1).flatMap((i) => i.points.map((p) => p.key)),
          e.shiftKey || tickTool,
        );
      brush = null;
      return;
    }
    if (drag && !drag.moved) {
      const it = itemAt(drag.target);
      if (it?.cluster) view = fitting(it.points, view, w, h, shape);
      else if (it) onchoose?.(it.key);
    }
    drag = null;
  }
  function dbl(e: MouseEvent): void {
    const it = itemAt(e.target);
    if (it && !it.cluster) onopen?.(it.key);
  }
  const STEP: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  /** The sound an arrow moves the choice to: the nearest that way, straying sideways counted twice; the top left first. */
  function stepped(dx: number, dy: number): string | undefined {
    const marks = (laid?.items ?? []).filter((i) => !i.cluster && visible(i));
    const from = marks.find((i) => i.points[0]!.key === chosen);
    if (!from) return marks.sort((a, b) => a.y + a.x - (b.y + b.x))[0]?.points[0]!.key;
    let best: { key: string; score: number } | undefined;
    for (const i of marks) {
      const along = (i.x - from.x) * dx + (i.y - from.y) * dy;
      if (i === from || along <= 0) continue;
      const score = along + 2 * Math.abs((i.x - from.x) * dy - (i.y - from.y) * dx);
      if (!best || score < best.score) best = { key: i.points[0]!.key, score };
    }
    return best?.key;
  }
  function keys(e: KeyboardEvent): void {
    const step = STEP[e.key];
    if (step) {
      const key = stepped(...step);
      if (key) onchoose?.(key);
    } else if (e.key === 'Enter' && chosen) onopen?.(chosen);
    else if (e.key === '+' || e.key === '=') view = zoomAbout(view, 1.6, w / 2, h / 2, w, h);
    else if (e.key === '-') view = zoomAbout(view, 1 / 1.6, w / 2, h / 2, w, h);
    else if (e.key === '0') view = WHOLE;
    else if (e.key === 'Escape') brush = null;
    else return;
    e.preventDefault();
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
  class="atlas"
  class:ticking={tickTool}
  class:narrow={w > 0 && w < NARROW}
  bind:this={box}
  role="figure"
  aria-label={label}
  tabindex="0"
  onpointerdown={down}
  onpointermove={move}
  onpointerup={up}
  onpointercancel={up}
  onpointerleave={() => (hover = null)}
  ondblclick={dbl}
  onkeydown={keys}
>
  {#if w && laid}
    <svg width={w} height={h} viewBox="0 0 {w} {h}" aria-hidden="true">
      {#if shape.kind === 'scatter'}
        {#each rules as r (r.label)}
          {@const m = marginOf(w)}
          {@const y = (m.top + r.v * (h - m.top - m.bottom)) * view.k + view.y}
          {#if y > 12 && y < h - 4}
            <line class="rule" x1="0" x2={w} y1={y} y2={y} />
            <text class="rulet" x="8" y={y - 4}>{r.label}</text>
          {/if}
        {/each}
      {/if}
      {#if words}
        <text class="edge" x={w / 2} y="14" text-anchor="middle">{words.top}</text>
        <text class="edge" x={w / 2} y={h - 7} text-anchor="middle">{words.bottom}</text>
        <text class="edge" x="12" y={h / 2} text-anchor="middle" transform="rotate(-90 12 {h / 2})">{words.left}</text>
        <text class="edge" x={w - 10} y={h / 2} text-anchor="middle" transform="rotate(90 {w - 10} {h / 2})">{words.right}</text>
      {/if}

      {#each laid.cells as c, i (i)}
        {#if visible({ x: c.x, y: c.y, w: c.d, h: c.d })}
          <circle class="cell" cx={c.x} cy={c.y} r={c.d / 2} />
          {#if c.word && !c.filled}<text class="cellword" x={c.x} y={c.y + c.d / 2 - 6} text-anchor="middle">{c.word}</text>{/if}
        {/if}
      {/each}

      {#each laid.items as it (it.key)}
        {#if visible(it)}
          {#if it.cluster}
            {@const r = it.w / 2}
            {@const colours = ring(it.points)}
            {@const C = 2 * Math.PI * r}
            {@const some = it.points.some((p) => ticked(p.key))}
            <g data-item={it.key} class="cluster">
              <circle class="disc" class:some cx={it.x} cy={it.y} {r} />
              {#each colours as col, i (i)}
                <circle
                  cx={it.x}
                  cy={it.y}
                  {r}
                  fill="none"
                  stroke={col}
                  stroke-width="3.5"
                  stroke-dasharray="{C / colours.length} {C}"
                  stroke-dashoffset={(-C * i) / colours.length}
                  transform="rotate(-90 {it.x} {it.y})"
                />
              {/each}
              <text class="count" x={it.x} y={it.y + 4} text-anchor="middle">{it.points.length}</text>
            </g>
          {:else}
            {@const p = it.points[0]!}
            {@const on = ticked(p.key)}
            {@const big = it.h >= WAVE_FROM}
            {@const peaks = big && wave ? wave(p.key) : undefined}
            {@const stops = peaks && shade ? shadeStops(shade(p.key) ?? []) : []}
            {@const id = `${uid}-${it.key.replace(/[^\w-]/g, '_')}`}
            <g data-item={it.key} data-key={p.key} class="mark" class:chosen={chosen === p.key}>
              {#if on || chosen === p.key}<rect class="halo" x={it.x - it.w / 2 - 4} y={it.y - it.h / 2 - 4} width={it.w + 8} height={it.h + 8} rx={it.h / 2 + 4} />{/if}
              <rect
                x={it.x - it.w / 2}
                y={it.y - it.h / 2}
                width={it.w}
                height={it.h}
                rx={it.h / 2}
                fill={p.colour}
                fill-opacity={on ? 0.55 : peaks ? 0.14 : 0.26}
                stroke={p.colour}
                stroke-width={0.6 + 2.8 * p.weight}
              />
              {#if peaks}
                {#if stops.length > 1}
                  <defs>
                    <linearGradient {id} gradientUnits="userSpaceOnUse" x1={it.x - it.w / 2} x2={it.x + it.w / 2} y1="0" y2="0">
                      {#each stops as s, i (i)}<stop offset={s.at} stop-color={s.colour} />{/each}
                    </linearGradient>
                  </defs>
                {/if}
                <path class="wave" d={wavePath(peaks, it.x, it.y, it.w, it.h)} stroke={stops.length > 1 ? `url(#${id})` : p.colour} />
              {/if}
            </g>
          {/if}
        {/if}
      {/each}

      <!-- the names and the clusters' words over every mark, so no mark drawn later covers a name -->
      {#each laid.items as it (it.key)}
        {@const word = clusterWords.get(it.key)}
        {@const p = it.points[0]!}
        {#if !it.cluster && visible(it)}
          {#if shape.kind === 'rows'}
            {#if it.h >= 14}<text class="name" x={it.x - it.w / 2 + it.h / 2} y={it.y - it.h / 2 - 4}>{p.label}</text>{/if}
          {:else if it.h >= WAVE_FROM && (shape.kind !== 'grid' || it.w >= 56)}
            <text class="name" x={nameX(it.x, p.label)} y={it.y + it.h / 2 + 13} text-anchor="middle">{p.label}</text>
          {/if}
        {:else if word && visible(it)}<text class="name" x={nameX(it.x, word)} y={it.y + it.h / 2 + 13} text-anchor="middle">{word}</text>{/if}
      {/each}

      {#if brush}
        <rect class="brush" x={Math.min(brush.x0, brush.x1)} y={Math.min(brush.y0, brush.y1)} width={Math.abs(brush.x1 - brush.x0)} height={Math.abs(brush.y1 - brush.y0)} />
      {/if}
    </svg>
    <span class="read">×{view.k.toFixed(1)} · {laid.items.length} drawn{clusters ? ` · ${clusters} cluster${clusters > 1 ? 's' : ''}` : ''}</span>
  {/if}

  <div class="tools">
    <button title="Zoom in (+)" aria-label="Zoom in" onclick={() => (view = zoomAbout(view, 1.6, w / 2, h / 2, w, h))}><Glyph shape="plus" /></button>
    <button title="Zoom out (−)" aria-label="Zoom out" onclick={() => (view = zoomAbout(view, 1 / 1.6, w / 2, h / 2, w, h))}><Glyph shape="minus" /></button>
    <button title="All of it (0)" aria-label="All of it" onclick={() => (view = WHOLE)}><Glyph shape="expand" /></button>
    <button title="Tick a region (or Shift-drag)" aria-label="Tick a region" aria-pressed={tickTool} onclick={() => (tickTool = !tickTool)}>
      <Glyph shape="M5 5h3M11 5h2M16 5h3v3M19 11v2M19 16v3h-3M13 19h-2M8 19H5v-3M5 13v-2M5 8V5" />
    </button>
  </div>

  {#if hover}
    <div class="tip" style:left="{Math.min(hover.x + 14, Math.max(0, w - 230))}px" style:top="{Math.max(4, hover.y - 48)}px">
      <b>{hover.p.label}</b>{#if hover.p.detail}<span>{hover.p.detail}</span>{/if}
    </div>
  {/if}
</div>

<style>
  .atlas {
    position: relative;
    width: 100%;
    height: 100%;
    min-height: 0;
    overflow: hidden;
    background: var(--cell-ui-field);
    touch-action: none;
    cursor: grab;
    outline: none;
    user-select: none;
  }
  .atlas:focus-visible {
    box-shadow: inset 0 0 0 1px var(--cell-ui-line-strong);
  }
  .atlas.ticking {
    cursor: crosshair;
  }
  svg {
    position: absolute;
    inset: 0;
    display: block;
    font-family: var(--cell-ui-sans);
  }
  .rule {
    stroke: var(--cell-ui-line);
    stroke-dasharray: 2 4;
  }
  .rulet {
    font: 11px var(--cell-ui-mono);
    fill: var(--cell-ui-faint);
    paint-order: stroke;
    stroke: var(--cell-ui-field);
    stroke-width: 3px;
  }
  .edge {
    font-size: 11px;
    fill: var(--cell-ui-faint);
  }
  .mark {
    cursor: pointer;
  }
  .halo {
    fill: none;
    stroke: var(--cell-ui-text);
    stroke-width: 1.2;
    stroke-dasharray: 2 2;
  }
  .chosen .halo {
    stroke-dasharray: none;
  }
  .wave {
    fill: none;
    stroke-width: 1.4;
    stroke-linecap: round;
    opacity: 0.9;
    pointer-events: none;
  }
  .name {
    font-size: 11px;
    fill: var(--cell-ui-soft);
    paint-order: stroke;
    stroke: var(--cell-ui-field);
    stroke-width: 3px;
    pointer-events: none;
  }
  .cell {
    fill: none;
    stroke: var(--cell-ui-line);
    stroke-dasharray: 2 3;
  }
  .cellword {
    font: 10px var(--cell-ui-mono);
    fill: var(--cell-ui-faint);
    pointer-events: none;
  }
  .cluster {
    cursor: zoom-in;
  }
  .disc {
    fill: var(--cell-ui-panel);
    stroke: var(--cell-ui-line-strong);
  }
  .disc.some {
    fill: var(--cell-ui-accent-soft);
  }
  .count {
    font: 12px var(--cell-ui-mono);
    fill: var(--cell-ui-text);
    pointer-events: none;
  }
  .brush {
    fill: var(--cell-ui-accent-soft);
    stroke: var(--cell-ui-text);
    stroke-dasharray: 4 3;
  }
  .read {
    position: absolute;
    left: 8px;
    bottom: 6px;
    font: 11px var(--cell-ui-mono);
    color: var(--cell-ui-faint);
    pointer-events: none;
  }
  .tools {
    position: absolute;
    right: 8px;
    top: 8px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  /* on a phone, a row at the foot, where the margin is kept for it, so no mark is under it */
  .narrow .tools {
    top: auto;
    bottom: 8px;
    flex-direction: row;
  }
  .narrow .read {
    bottom: 14px;
  }
  .tools button {
    width: var(--cell-ui-ctl-s);
    height: var(--cell-ui-ctl-s);
    display: grid;
    place-items: center;
    padding: 0;
    border: 1px solid var(--cell-ui-line-strong);
    border-radius: var(--cell-ui-radius);
    background: var(--cell-ui-panel);
    color: var(--cell-ui-soft);
    cursor: pointer;
  }
  .tools button:hover {
    color: var(--cell-ui-text);
  }
  .tools button[aria-pressed='true'] {
    background: var(--cell-ui-text);
    color: var(--cell-ui-field);
  }
  .tip {
    position: absolute;
    pointer-events: none;
    max-width: 220px;
    padding: 5px 8px;
    border: 1px solid var(--cell-ui-line-strong);
    border-radius: var(--cell-ui-radius);
    background: var(--cell-ui-panel);
    box-shadow: var(--cell-ui-shadow);
    font-size: 12px;
    color: var(--cell-ui-text);
    display: flex;
    flex-direction: column;
  }
  .tip span {
    font: 11px var(--cell-ui-mono);
    color: var(--cell-ui-soft);
  }
</style>
