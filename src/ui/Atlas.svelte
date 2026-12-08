<script lang="ts">
  // Sounds on an atlas (cell-universe decision 101, staged for cell-ui's ui layer, decision 061): each point a cartouche
  // where its place says, a circle while its length at the zoom's scale is shorter than it is tall and a pill once
  // longer, its outline as heavy as it is loud, its waveform inside once it is tall enough; too many near each other a
  // cluster (its count, a ring of its sounds' colours, its word) that opens as the atlas zooms or as it is tapped.
  // Dragged to pan, wheeled or pinched to zoom, a region ticked by a Shift-drag or the tick tool; a point tapped is
  // chosen, twice opened. It knows no page: points in, keys out.
  import { untrack } from 'svelte';
  import { cartouche, cut, fitting, held, levelsOf, MARGIN, toScreen, WAVE_FROM, wavePath, WHOLE, wordOf, zoomAbout, type AtlasPoint, type View } from './atlas';
  import Glyph from './Glyph.svelte';

  let {
    points,
    label,
    rules = [],
    words = { top: 'short', bottom: 'long', left: 'noise', right: 'sine' },
    ticked = () => false,
    chosen,
    wave,
    pxPerSecond = 0.5,
    onchoose,
    onopen,
    ontick,
  }: {
    points: readonly AtlasPoint[];
    /** What the atlas shows, for a screen reader. */
    label: string;
    /** Rows ruled across it, by where they stand down it (0 to 1). */
    rules?: readonly { readonly v: number; readonly label: string }[];
    /** The words at its four edges. */
    words?: { readonly top: string; readonly bottom: string; readonly left: string; readonly right: string };
    ticked?: (key: string) => boolean;
    chosen?: string | undefined;
    /** A point's waveform as peaks 0 to 255, asked only while its cartouche is tall enough to show one. */
    wave?: (key: string) => ArrayLike<number> | undefined;
    /** How wide a second is at the whole atlas, px: a cartouche is a pill once its length at the zoom is wider than it is tall. */
    pxPerSecond?: number;
    onchoose?: (key: string) => void;
    onopen?: (key: string) => void;
    /** Keys ticked by a region, added to what is ticked or in its place. */
    ontick?: (keys: string[], add: boolean) => void;
  } = $props();

  let box = $state<HTMLDivElement>();
  let w = $state(0);
  let h = $state(0);
  let view = $state<View>(WHOLE);
  let tickTool = $state(false);
  let brush = $state<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  let hover = $state<{ p: AtlasPoint; x: number; y: number } | null>(null);

  // the longest drawn first, so a short sound's circle stands over a piece's pill
  const sorted = $derived([...points].sort((a, b) => b.seconds - a.seconds));
  const levels = $derived(levelsOf(sorted));
  const shown = $derived(w ? cut(levels, view, w) : null);
  const byKey = $derived(new Map(points.map((p) => [p.key, p])));

  // another atlas (another query, another crate: its label) starts at the whole of it; points arriving as they are
  // measured leave the view where it is
  $effect(() => {
    void label;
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
      view = zoomAbout(view, Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0012)), e.clientX - r.left, e.clientY - r.top, w, h);
    };
    box.addEventListener('wheel', wheel, { passive: false });
    return () => (ro.disconnect(), box!.removeEventListener('wheel', wheel));
  });

  const at = (p: { u: number; v: number }) => toScreen(p, view, w, h);
  const visible = (x: number, y: number, half: number) => x + half > -8 && x - half < w + 8 && y > -40 && y < h + 40;

  // a cluster's ring: up to 36 of its sounds' colours, in the order of their hues, around it
  function ring(c: readonly AtlasPoint[]): string[] {
    const s = [...c].sort((a, b) => (a.hue ?? 999) - (b.hue ?? 999));
    const n = Math.min(36, s.length);
    return Array.from({ length: n }, (_, i) => s[Math.floor((i * s.length) / n)]!.colour);
  }
  const radius = (n: number) => 9 + 2.4 * Math.sqrt(n);

  // pointers: one drags or ticks, two pinch
  const fingers = new Map<number, [number, number]>();
  let drag: { x: number; y: number; from: View; moved: boolean; target: EventTarget | null } | null = null;
  let pinch: { d: number; from: View; cx: number; cy: number } | null = null;
  const local = (e: PointerEvent): [number, number] => {
    const r = box!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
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
    const key = (e.target as Element).closest?.('[data-key]')?.getAttribute('data-key');
    const p = key ? byKey.get(key) : undefined;
    hover = p && e.pointerType === 'mouse' ? { p, x, y } : null;
  }
  function up(e: PointerEvent): void {
    fingers.delete(e.pointerId);
    if (fingers.size < 2) pinch = null;
    if (brush) {
      const x0 = Math.min(brush.x0, brush.x1);
      const x1 = Math.max(brush.x0, brush.x1);
      const y0 = Math.min(brush.y0, brush.y1);
      const y1 = Math.max(brush.y0, brush.y1);
      if (x1 - x0 > 4 || y1 - y0 > 4)
        ontick?.(
          points
            .filter((p) => {
              const [x, y] = at(p);
              return x >= x0 && x <= x1 && y >= y0 && y <= y1;
            })
            .map((p) => p.key),
          e.shiftKey || tickTool,
        );
      brush = null;
      return;
    }
    if (drag && !drag.moved) {
      const t = drag.target as Element | null;
      const cluster = t?.closest?.('[data-cluster]')?.getAttribute('data-cluster');
      const key = t?.closest?.('[data-key]')?.getAttribute('data-key');
      if (cluster && shown) view = fitting(shown.level.cells.get(cluster) ?? [], view, w, h);
      else if (key) onchoose?.(key);
    }
    drag = null;
  }
  function dbl(e: MouseEvent): void {
    const key = (e.target as Element).closest?.('[data-key]')?.getAttribute('data-key');
    if (key) onopen?.(key);
  }
  function keys(e: KeyboardEvent): void {
    if (e.key === '+' || e.key === '=') view = zoomAbout(view, 1.6, w / 2, h / 2, w, h);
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
  {#if w && shown}
    <svg width={w} height={h} viewBox="0 0 {w} {h}" aria-hidden="true">
      {#each rules as r (r.label)}
        {@const y = (MARGIN.top + r.v * (h - MARGIN.top - MARGIN.bottom)) * view.k + view.y}
        {#if y > 12 && y < h - 4}
          <line class="rule" x1="0" x2={w} y1={y} y2={y} />
          <text class="rulet" x="8" y={y - 4}>{r.label}</text>
        {/if}
      {/each}
      <text class="edge" x={w / 2} y="14" text-anchor="middle">{words.top}</text>
      <text class="edge" x={w / 2} y={h - 7} text-anchor="middle">{words.bottom}</text>
      <text class="edge" x="12" y={h / 2} text-anchor="middle" transform="rotate(-90 12 {h / 2})">{words.left}</text>
      <text class="edge" x={w - 10} y={h / 2} text-anchor="middle" transform="rotate(90 {w - 10} {h / 2})">{words.right}</text>

      {#each shown.points as p (p.key)}
        {@const [x, y] = at(p)}
        {@const c = cartouche(p.seconds, view.k, pxPerSecond)}
        {#if visible(x, y, c.w / 2)}
          {@const on = ticked(p.key)}
          <g data-key={p.key} class="mark" class:chosen={chosen === p.key}>
            {#if on || chosen === p.key}<rect class="halo" x={x - c.w / 2 - 4} y={y - c.h / 2 - 4} width={c.w + 8} height={c.h + 8} rx={c.h / 2 + 4} />{/if}
            <rect
              x={x - c.w / 2}
              y={y - c.h / 2}
              width={c.w}
              height={c.h}
              rx={c.h / 2}
              fill={p.colour}
              fill-opacity={on ? 0.55 : 0.26}
              stroke={p.colour}
              stroke-width={0.6 + 2.8 * p.weight}
            />
            {#if c.h >= WAVE_FROM && wave}
              {@const peaks = wave(p.key)}
              {#if peaks}<path class="wave" d={wavePath(peaks, x, y, c.w, c.h)} stroke={p.colour} />{/if}
            {/if}
            {#if c.h >= WAVE_FROM}<text class="name" {x} y={y + c.h / 2 + 13} text-anchor="middle">{p.label}</text>{/if}
          </g>
        {/if}
      {/each}

      {#each shown.clusters as cl (cl.key)}
        {@const n = cl.points.length}
        {@const sx = cl.points.reduce((s, p) => s + at(p)[0], 0) / n}
        {@const sy = cl.points.reduce((s, p) => s + at(p)[1], 0) / n}
        {@const r = radius(n)}
        {#if visible(sx, sy, r)}
          {@const colours = ring(cl.points)}
          {@const C = 2 * Math.PI * r}
          {@const word = wordOf(cl.points)}
          {@const some = cl.points.some((p) => ticked(p.key))}
          <g data-cluster={cl.key} class="cluster">
            <circle class="disc" class:some cx={sx} cy={sy} {r} />
            {#each colours as col, i (i)}
              <circle
                cx={sx}
                cy={sy}
                {r}
                fill="none"
                stroke={col}
                stroke-width="3.5"
                stroke-dasharray="{C / colours.length} {C}"
                stroke-dashoffset={(-C * i) / colours.length}
                transform="rotate(-90 {sx} {sy})"
              />
            {/each}
            <text class="count" x={sx} y={sy + 4} text-anchor="middle">{n}</text>
            {#if word}<text class="name" x={sx} y={sy + r + 13} text-anchor="middle">{word}</text>{/if}
          </g>
        {/if}
      {/each}

      {#if brush}
        <rect class="brush" x={Math.min(brush.x0, brush.x1)} y={Math.min(brush.y0, brush.y1)} width={Math.abs(brush.x1 - brush.x0)} height={Math.abs(brush.y1 - brush.y0)} />
      {/if}
    </svg>
    <span class="read">×{view.k.toFixed(1)}{shown.clusters.length ? ` · ${shown.clusters.length} cluster${shown.clusters.length > 1 ? 's' : ''}` : ''}</span>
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
