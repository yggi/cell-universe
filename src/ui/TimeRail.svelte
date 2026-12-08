<script lang="ts">
  // The time rail under the waveform (cell-universe decision 100): the seconds along it, and each vertical mark's handle, its time on
  // it, dragged along the time, its × taking it off. A tap on the rail chops there; a tab at either end is dragged in to
  // make a mark from that side, the first from a side a trim. Keys on a focused handle: the arrows move it (Shift by
  // more), Delete takes it off. Seconds throughout, on the same view as the pictures above and below it.
  let {
    view,
    duration,
    marks,
    format,
    onadd,
    onmove,
    onremove,
  }: {
    /** The seconds shown. */
    view: readonly [number, number];
    duration: number;
    /** Seconds, in order. */
    marks: readonly number[];
    format: (s: number) => string;
    onadd: (at: number, side?: 'start' | 'end') => void;
    onmove: (i: number, at: number) => void;
    onremove: (i: number) => void;
  } = $props();

  let width = $state(1);
  let rail = $state<HTMLDivElement>();
  const span = $derived(Math.max(1e-9, view[1] - view[0]));
  const px = (t: number) => ((t - view[0]) / span) * width;
  const secOf = (clientX: number) => {
    const r = rail!.getBoundingClientRect();
    return Math.min(duration, Math.max(0, view[0] + ((clientX - r.left) / r.width) * span));
  };

  /** The seconds marked along the rail: a step of 1, 2 or 5 in a power of ten, about one every 90 px. */
  const ticks = $derived.by(() => {
    const raw = (span * 90) / Math.max(1, width);
    const p = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 5, 10].map((k) => k * p).find((s) => s >= raw) ?? raw;
    const out: number[] = [];
    for (let t = Math.ceil(view[0] / step) * step; t <= view[1] && out.length < 64; t += step) out.push(t);
    return { step, list: out };
  });
  /** Whether a tick's seconds would sit under a mark's handle, and are left unsaid. */
  const covered = (x: number) => marks.some((m) => x - px(m) > -36 && x - px(m) < 100);
  const tickWord = (t: number) => (ticks.step < 1 ? `${+t.toFixed(3)}` : `${+t.toFixed(0)}`);

  // one pointer at a time: a handle held, a tab dragged in, or a tap on the rail
  let held = $state<{ kind: 'mark'; i: number; id: number } | { kind: 'side'; side: 'start' | 'end'; id: number; at: number; x0: number; moved: boolean } | undefined>();
  let tap: { id: number; x: number } | undefined;
  /** The mark last grabbed or focused: shown whole (its time, its ×) though its room is short. */
  let active = $state<number | undefined>(undefined);
  /** Whether a mark has room for its time and its × beside it: a wide rail, its next mark (or the end) 110 px on. */
  const roomy = (i: number) => width >= 480 && px(marks[i + 1] ?? duration) - px(marks[i]!) > 110;

  function grab(e: PointerEvent, i: number) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    (e.currentTarget as HTMLElement).focus({ preventScroll: true });
    held = { kind: 'mark', i, id: e.pointerId };
    active = i;
  }
  function fromSide(e: PointerEvent, side: 'start' | 'end') {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    held = { kind: 'side', side, id: e.pointerId, at: secOf(e.clientX), x0: e.clientX, moved: false };
  }
  function drag(e: PointerEvent) {
    if (!held || held.id !== e.pointerId) return;
    if (held.kind === 'mark') onmove(held.i, secOf(e.clientX));
    else held = { ...held, at: secOf(e.clientX), moved: held.moved || Math.abs(e.clientX - held.x0) > 6 };
  }
  function release(e: PointerEvent) {
    if (!held || held.id !== e.pointerId) return;
    const h = held;
    held = undefined;
    if (h.kind === 'side' && h.moved && h.at > 0 && h.at < duration) onadd(h.at, h.side);
  }
  function down(e: PointerEvent) {
    if (e.button !== 0) return;
    tap = { id: e.pointerId, x: e.clientX };
    active = undefined;
  }
  function up(e: PointerEvent) {
    if (!tap || tap.id !== e.pointerId) return;
    const moved = Math.abs(e.clientX - tap.x) > 4;
    tap = undefined;
    if (!moved) onadd(secOf(e.clientX));
  }
  function key(e: KeyboardEvent, i: number) {
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      return onremove(i);
    }
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (by === undefined) return;
    e.preventDefault();
    onmove(i, marks[i]! + by * (e.shiftKey ? span / 20 : span / 400));
  }
  const shown = (t: number) => {
    const x = px(t);
    return x >= -1 && x <= width + 1;
  };
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (a pointer's way to chop; the keys chop with C) -->
<div class="rail" bind:this={rail} bind:clientWidth={width} onpointerdown={down} onpointerup={up} onpointercancel={() => (tap = undefined)} title="Tap to chop here">
  {#each ticks.list as t (t)}
    <span class="tick" style:left="{px(t)}px">
      {#if !covered(px(t))}<span class="tw">{tickWord(t)}</span>{/if}
    </span>
  {/each}
  {#if !marks.length}
    <span class="empty" aria-hidden="true"><span>click here to chop · drag a mark in from either end to trim</span></span>
  {/if}
  {#each marks as m, i (i)}
    {#if shown(m)}
      <!-- a mark short of room a slim grip alone, so a tap beside it chops; grabbed or focused, its time and its × -->
      <div class="mark" class:slim={!roomy(i) && active !== i} style:left="{px(m)}px">
        <div
          class="handle"
          role="slider"
          tabindex="0"
          aria-label="Mark {i + 1} of {marks.length}"
          aria-valuemin={0}
          aria-valuemax={duration}
          aria-valuenow={m}
          aria-valuetext={format(m)}
          aria-keyshortcuts="ArrowLeft ArrowRight Delete"
          onpointerdown={(e) => grab(e, i)}
          onpointermove={drag}
          onpointerup={release}
          onpointercancel={release}
          onkeydown={(e) => key(e, i)}
          onfocus={() => (active = i)}
        >
          <span class="time">{format(m)}</span>
        </div>
        <button
          type="button"
          class="x"
          aria-label="Take mark {i + 1} off"
          title="Take this mark off"
          onpointerdown={(e) => e.stopPropagation()}
          onpointerup={(e) => e.stopPropagation()}
          onclick={() => onremove(i)}
        >
          ×
        </button>
      </div>
    {/if}
  {/each}
  {#if held?.kind === 'side' && held.moved}
    <div class="ghost-mark" style:left="{px(held.at)}px"><span class="time">{format(held.at)}</span></div>
  {/if}
  <div
    class="side start"
    role="button"
    tabindex="-1"
    aria-label="Drag in a mark from the start"
    title="Drag in: the first from this side trims"
    onpointerdown={(e) => fromSide(e, 'start')}
    onpointermove={drag}
    onpointerup={release}
    onpointercancel={release}
  ></div>
  <div
    class="side end"
    role="button"
    tabindex="-1"
    aria-label="Drag in a mark from the end"
    title="Drag in: the first from this side trims"
    onpointerdown={(e) => fromSide(e, 'end')}
    onpointermove={drag}
    onpointerup={release}
    onpointercancel={release}
  ></div>
</div>

<style>
  .rail {
    position: relative;
    height: 100%;
    overflow: hidden;
    cursor: copy;
    touch-action: none;
    user-select: none;
    background: var(--cell-ui-panel, var(--cell-ui-field));
    border-top: 1px solid var(--cell-ui-line);
    border-bottom: 1px solid var(--cell-ui-line);
    font: 600 10px/1 var(--cell-ui-mono);
    font-variant-numeric: tabular-nums;
  }
  .empty {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    pointer-events: none;
    font: 500 10px/1 var(--cell-ui-sans);
    color: var(--cell-ui-faint);
  }
  .empty span {
    /* on a ground of its own, over the ticks' words it would cross */
    padding: 3px 8px;
    border-radius: 999px;
    background: var(--cell-ui-panel, var(--cell-ui-field));
    box-shadow: 0 0 0 1px var(--cell-ui-line);
  }
  .tick {
    position: absolute;
    top: 0;
    height: 5px;
    border-left: 1px solid var(--cell-ui-line-strong, var(--cell-ui-faint));
    pointer-events: none;
  }
  .tw {
    position: absolute;
    top: 6px;
    left: 3px;
    color: var(--cell-ui-faint);
    white-space: nowrap;
  }
  .mark,
  .ghost-mark {
    position: absolute;
    top: 0;
    bottom: 0;
    display: flex;
    align-items: center;
    gap: 2px;
    z-index: 1;
  }
  .handle,
  .ghost-mark .time {
    display: flex;
    align-items: center;
    height: 18px;
    margin-left: -1px;
    padding: 0 5px 0 4px;
    border-left: 2px solid var(--cell-ui-cool);
    border-radius: 0 3px 3px 0;
    background: color-mix(in srgb, var(--cell-ui-cool) 22%, var(--cell-ui-field));
    color: var(--cell-ui-text);
    white-space: nowrap;
    cursor: ew-resize;
    touch-action: none;
    outline: none;
  }
  .slim .handle {
    padding: 0 4px 0 3px;
  }
  .slim .time,
  .slim .x {
    display: none;
  }
  .handle:focus-visible {
    box-shadow: 0 0 0 2px var(--cell-ui-accent);
  }
  .ghost-mark {
    opacity: 0.7;
    pointer-events: none;
  }
  .x {
    min-height: 0;
    width: 16px;
    height: 16px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    display: grid;
    place-items: center;
    background: transparent;
    color: var(--cell-ui-soft);
    font: 600 13px/1 var(--cell-ui-sans);
    cursor: pointer;
  }
  .x:hover,
  .x:focus-visible {
    background: var(--cell-ui-hover);
    color: var(--cell-ui-danger, var(--cell-ui-text));
  }
  .side {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 14px;
    z-index: 2;
    cursor: col-resize;
    touch-action: none;
    background: color-mix(in srgb, var(--cell-ui-cool) 30%, var(--cell-ui-field));
  }
  .side::after {
    content: '';
    position: absolute;
    top: 50%;
    width: 0;
    height: 0;
    margin-top: -4px;
    border: 4px solid transparent;
  }
  .side.start {
    left: 0;
  }
  .side.start::after {
    left: 4px;
    border-left-color: var(--cell-ui-cool);
  }
  .side.end {
    right: 0;
  }
  .side.end::after {
    right: 4px;
    border-right-color: var(--cell-ui-cool);
  }
  .side:hover {
    background: color-mix(in srgb, var(--cell-ui-cool) 50%, var(--cell-ui-field));
  }
  @media (pointer: coarse) {
    .side {
      width: 24px;
    }
    .handle {
      height: 26px;
    }
    .x {
      width: 26px;
      height: 26px;
    }
  }
</style>
