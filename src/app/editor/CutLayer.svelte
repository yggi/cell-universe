<script lang="ts">
  // The cuts and what they make, over a picture of the take (decision 082): each cut a line dragged along the time, or
  // widened by its foot's grip into a dead band left out of every slice, its edges then dragged apart or together and
  // its body moved whole; Delete takes one off, Alt and the arrows widen it; a double tap takes a band back to a line.
  // With `labels`, the time of every edge it holds (the trim's and each cut's), a band's width, and each slice's number,
  // name and length at its foot, tapped to hear it. Drawn over cell-ui's Region and Ramps, as TrimGrips is; belongs
  // beside Markers in cell-ui (yggi/cell-ui), where it can move once there.
  import type { Geometry } from '@yggi/cell-ui/web';
  import { keyStep, pixelOf, stepped, valueAtPixel } from '@yggi/cell-ui/dsp';

  export interface SliceMark {
    readonly from: number;
    readonly to: number;
    readonly name: string;
    /** Left out of what is kept. */
    readonly off?: boolean;
  }

  let {
    g,
    cuts,
    bounds,
    slices = [],
    selected,
    placing = false,
    labels = false,
    format,
    onchange,
    onselect,
  }: {
    g: Geometry;
    /** Seconds, each `[from, to]`, a line where they are one, in order. */
    cuts: readonly (readonly [number, number])[];
    /** The trim: where cuts may go, s. */
    bounds: readonly [number, number];
    slices?: readonly SliceMark[];
    selected?: number;
    placing?: boolean;
    labels?: boolean;
    format: (s: number) => string;
    onchange: (cuts: [number, number][]) => void;
    onselect?: (i: number) => void;
  } = $props();

  let layer = $state<HTMLDivElement>();
  const px = (v: number) => g.box.x + pixelOf(g.x, v, g.box.w);
  const left = $derived(g.box.x);
  const right = $derived(g.box.x + g.box.w);
  const inView = (p: number) => p >= left - 1 && p <= right + 1;
  const valueOf = (e: PointerEvent) => {
    const r = layer!.getBoundingClientRect();
    return valueAtPixel(g.x, e.clientX - r.left - g.box.x, g.box.w);
  };

  // A cut stays between its neighbours and inside the trim, so the order never changes under a finger.
  const room = (i: number): [number, number] => [i > 0 ? cuts[i - 1]![1] : bounds[0], i + 1 < cuts.length ? cuts[i + 1]![0] : bounds[1]];
  const clamp = (v: number, [lo, hi]: [number, number]) => Math.min(hi, Math.max(lo, v));
  function put(i: number, a: number, b: number) {
    const next = cuts.map((c) => [c[0], c[1]] as [number, number]);
    next[i] = [Math.min(a, b), Math.max(a, b)];
    onchange(next);
  }

  type Part = 'move' | 'from' | 'to' | 'widen';
  let held: { i: number; part: Part; id: number; grab: number } | undefined;
  function down(e: PointerEvent, i: number, part: Part) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    if (part !== 'move' || el.getAttribute('role') === 'slider') el.focus({ preventScroll: true });
    held = { i, part, id: e.pointerId, grab: valueOf(e) - cuts[i]![0] };
  }
  function move(e: PointerEvent) {
    if (!held || held.id !== e.pointerId) return;
    const { i, part, grab } = held;
    const [a, b] = cuts[i]!;
    const r = room(i);
    const v = valueOf(e);
    if (part === 'move') {
      const w = b - a;
      const at = clamp(v - grab, [r[0], r[1] - w]);
      put(i, at, at + w);
    } else if (part === 'from') put(i, clamp(Math.min(v, b), r), b);
    else put(i, a, clamp(Math.max(v, a), r));
  }
  const up = (e: PointerEvent) => {
    if (held?.id === e.pointerId) held = undefined;
  };
  function key(e: KeyboardEvent, i: number) {
    const [a, b] = cuts[i]!;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      e.stopPropagation();
      onchange(cuts.filter((_, k) => k !== i).map((c) => [c[0], c[1]]));
      return;
    }
    const by = keyStep(e.key, e.shiftKey);
    if (by === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    const r = room(i);
    if (e.altKey) put(i, a, clamp(Math.max(a, stepped(g.x, b, by)), r));
    else {
      const at = clamp(stepped(g.x, a, by), [r[0], r[1] - (b - a)]);
      put(i, at, at + (b - a));
    }
  }
  function place(e: PointerEvent) {
    if (e.button !== 0) return;
    e.stopPropagation();
    const v = valueOf(e);
    if (v <= bounds[0] || v >= bounds[1] || cuts.some(([a, b]) => v >= a && v <= b)) return;
    const next: [number, number][] = [...cuts.map((c): [number, number] => [c[0], c[1]]), [v, v]];
    onchange(next.sort((x, y) => x[0] - y[0]));
  }

  /**
   * The times shown at the foot: the trim's two edges and each cut's, in order along the picture, any that would sit
   * over one before it left out (the trim's own first), so a narrow picture never draws one time over another.
   */
  const flags = $derived.by(() => {
    const wide = (t: string) => t.length * 6.6 + 10;
    const all = [
      { key: 'from', x: Math.max(left, px(bounds[0])) + 26, w: wide(format(bounds[0])), text: format(bounds[0]), kind: 'trim', rank: 0 },
      { key: 'to', x: Math.min(right, px(bounds[1])) - 26 - wide(format(bounds[1])), w: wide(format(bounds[1])), text: format(bounds[1]), kind: 'trim', rank: 0 },
      ...cuts.map(([a], i) => {
        const w = wide(format(a));
        return { key: `c${i}`, x: kept(px(a), w) - w / 2, w, text: format(a), kind: 'cut', rank: 1 };
      }),
    ].filter((f) => f.x + f.w >= left && f.x <= right);
    const shown: typeof all = [];
    for (const f of [...all].sort((p, q) => p.rank - q.rank || p.x - q.x)) if (!shown.some((o) => f.x < o.x + o.w + 4 && o.x < f.x + f.w + 4)) shown.push(f);
    return shown;
  });
  /** Where a label sits: centred on `x`, kept whole inside the picture. */
  const kept = (x: number, w: number) => Math.min(right - w / 2 - 2, Math.max(left + w / 2 + 2, x));
  const sliceBoxes = $derived(
    slices.map((s, i) => {
      const a = Math.max(left, px(s.from));
      const b = Math.min(right, px(s.to));
      return { ...s, i, a, b, w: b - a, shown: b - a > 14 };
    }),
  );
</script>

<div class="cuts" bind:this={layer} class:placing>
  {#if placing}
    <!-- svelte-ignore a11y_no_static_element_interactions (a pointer's shortcut: C cuts by keyboard) -->
    <div class="place" data-handle onpointerdown={place}></div>
  {/if}

  {#each sliceBoxes as s (s.i)}
    {#if s.shown && (selected === s.i || s.off)}
      <div class="tint" class:sel={selected === s.i} class:off={s.off} style:left="{s.a}px" style:width="{s.w}px"></div>
    {/if}
  {/each}

  {#each cuts as [a, b], i (i)}
    {@const pa = px(a)}
    {@const pb = px(b)}
    {#if b > a && pb > left && pa < right}
      <!-- svelte-ignore a11y_no_static_element_interactions (moved by keys on its edge's slider) -->
      <div
        class="band"
        data-handle
        style:left="{Math.max(left, pa)}px"
        style:width="{Math.min(right, pb) - Math.max(left, pa)}px"
        onpointerdown={(e) => down(e, i, 'move')}
        onpointermove={move}
        onpointerup={up}
        onpointercancel={up}
        ondblclick={() => put(i, a, a)}
        title="A dead band: left out of the slices. Double-click to make it a cut again"
      >
        {#if labels && pb - pa > 46}<span class="width">{format(b - a)}</span>{/if}
      </div>
    {/if}
    {#if inView(pa)}
      <div
        class="edge"
        class:band-edge={b > a}
        style:left="{pa}px"
        data-handle
        role="slider"
        tabindex="0"
        aria-label="Cut {i + 1} of {cuts.length}"
        aria-valuemin={bounds[0]}
        aria-valuemax={bounds[1]}
        aria-valuenow={a}
        aria-valuetext={b > a ? `${format(a)} to ${format(b)}` : format(a)}
        aria-keyshortcuts="Delete Alt+ArrowRight Alt+ArrowLeft"
        onpointerdown={(e) => down(e, i, b > a ? 'from' : 'move')}
        onpointermove={move}
        onpointerup={up}
        onpointercancel={up}
        onkeydown={(e) => key(e, i)}
        ondblclick={() => b === a && onchange(cuts.filter((_, k) => k !== i).map((c) => [c[0], c[1]]))}
      ></div>
    {/if}
    {#if b > a && inView(pb)}
      <div
        class="edge band-edge"
        style:left="{pb}px"
        data-handle
        role="presentation"
        onpointerdown={(e) => down(e, i, 'to')}
        onpointermove={move}
        onpointerup={up}
        onpointercancel={up}
      ></div>
    {/if}
    {#if labels && inView(pb)}
      <!-- the foot's grip stays while a line becomes a band, so the drag that widens it is not lost -->
      <div
        class="widen"
        style:left="{pb}px"
        data-handle
        role="presentation"
        title={b > a ? 'Drag to change the dead band' : 'Drag to widen the cut into a dead band'}
        onpointerdown={(e) => down(e, i, 'widen')}
        onpointermove={move}
        onpointerup={up}
        onpointercancel={up}
      ></div>
    {/if}
  {/each}

  {#if labels}
    {#each flags as f (f.key)}
      <span class="flag" class:cut-flag={f.kind === 'cut'} style:left="{f.x}px">{f.text}</span>
    {/each}
    {#each sliceBoxes as s (s.i)}
      {#if s.shown}
        <button
          type="button"
          class="slice"
          class:sel={selected === s.i}
          class:off={s.off}
          data-handle
          style:left="{s.a + 2}px"
          style:max-width="{Math.max(0, s.w - 4)}px"
          onpointerdown={(e) => e.stopPropagation()}
          onclick={() => onselect?.(s.i)}
          title="{s.name}, {format(s.to - s.from)}: tap to hear it"
        >
          <b>{s.i + 1}</b>{#if s.w > 70}<span class="nm">{s.name}</span>{/if}{#if s.w > 120}<span class="len">{format(s.to - s.from)}</span>{/if}
        </button>
      {/if}
    {/each}
  {/if}
</div>

<style>
  .cuts {
    position: absolute;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
    font: 600 10.5px/1 var(--mono);
    font-variant-numeric: tabular-nums;
  }
  .place {
    position: absolute;
    inset: 0;
    cursor: crosshair;
    pointer-events: auto;
    background: color-mix(in srgb, var(--k-static) 5%, transparent);
  }
  .tint {
    position: absolute;
    top: 0;
    bottom: 0;
  }
  .tint.sel {
    background: color-mix(in srgb, var(--k-static) 12%, transparent);
    box-shadow:
      inset 0 2px 0 var(--k-static),
      inset 0 -2px 0 var(--k-static);
  }
  .tint.off {
    background: repeating-linear-gradient(-45deg, rgb(0 0 0 / 45%) 0 6px, rgb(0 0 0 / 25%) 6px 12px);
  }
  .band {
    position: absolute;
    top: 0;
    bottom: 0;
    pointer-events: auto;
    touch-action: none;
    cursor: grab;
    background: repeating-linear-gradient(-45deg, color-mix(in srgb, var(--k-static) 22%, transparent) 0 5px, color-mix(in srgb, var(--k-static) 8%, transparent) 5px 10px);
  }
  .band:active {
    cursor: grabbing;
  }
  .width {
    position: absolute;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    padding: 2px 4px;
    border-radius: 3px;
    background: var(--bg);
    color: var(--k-static);
    white-space: nowrap;
  }
  .edge {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 16px;
    margin-left: -8px;
    pointer-events: auto;
    touch-action: none;
    cursor: ew-resize;
    outline: none;
  }
  .edge::after {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0;
    left: 7px;
    width: 2px;
    background: var(--k-static);
  }
  .edge:focus-visible::after {
    left: 6px;
    width: 4px;
    box-shadow: 0 0 0 2px var(--bg);
  }
  .widen {
    position: absolute;
    bottom: 22px;
    z-index: 1;
    width: 24px;
    height: 24px;
    margin-left: -4px;
    pointer-events: auto;
    touch-action: none;
    cursor: col-resize;
  }
  .widen::after {
    content: '';
    position: absolute;
    left: 4px;
    top: 6px;
    width: 12px;
    height: 12px;
    border-radius: 2px;
    background: var(--k-static);
    clip-path: polygon(0 0, 100% 50%, 0 100%);
  }
  /* a handle's time beside it, at the foot where the grips are */
  .flag {
    position: absolute;
    bottom: 4px;
    padding: 2px 4px;
    border-radius: 3px;
    white-space: nowrap;
    background: color-mix(in srgb, var(--bg) 88%, transparent);
  }
  .cut-flag {
    color: var(--k-static);
  }
  /* each slice's number, name and length along its top */
  .slice {
    position: absolute;
    top: 3px;
    display: inline-flex;
    gap: 5px;
    align-items: center;
    min-height: 0;
    height: 18px;
    padding: 0 5px;
    border: 0;
    border-radius: 3px;
    overflow: hidden;
    white-space: nowrap;
    pointer-events: auto;
    background: color-mix(in srgb, var(--bg) 80%, transparent);
    color: var(--soft);
    font: inherit;
    cursor: pointer;
  }
  .slice b {
    color: var(--k-static);
  }
  .slice .nm {
    color: var(--text);
    overflow: hidden;
    text-overflow: ellipsis;
    font-family: var(--sans);
    font-weight: 550;
  }
  .slice.sel {
    background: var(--k-static);
    color: var(--bg);
  }
  .slice.sel b,
  .slice.sel .nm {
    color: var(--bg);
  }
  .slice.off .nm {
    text-decoration: line-through;
  }
  @media (pointer: coarse) {
    .edge {
      width: 32px;
      margin-left: -16px;
    }
    .edge::after {
      left: 15px;
    }
    .widen {
      width: 36px;
      height: 36px;
      margin-left: -8px;
    }
    .widen::after {
      left: 10px;
      top: 10px;
      width: 14px;
      height: 14px;
    }
    .slice {
      height: 24px;
    }
  }
</style>
