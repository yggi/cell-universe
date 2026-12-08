<script lang="ts" module>
  /** A control point of the hull as the level rail holds it: a slice's edge, locked to its mark, or a point between. */
  export interface RailPoint {
    readonly key: string;
    /** Seconds. */
    readonly at: number;
    readonly kind: 'edge' | 'point';
    /** An edge's side of its slice: its knob drawn just outside it, so a point beside it never covers it. */
    readonly side?: 'start' | 'end';
    /** What it is, said: `silent`, `−12.0 dB`. */
    readonly says: string;
  }
</script>

<script lang="ts">
  // The level rail over the waveform (cell-universe decisions 100 and 104): the hull's points along the time, a point between edges
  // dragged along it, an edge shown where it is not at full, each with its × (an edge's sets it back to full); a tap
  // on the rail makes one smartly: near a slice's start a fade in, near its end a fade out, in between a duck
  // (what it makes is the app's: cell-universe's `hullTap`), each slice without a point saying so in its place. Levels are dragged on the waveform below.
  // Seconds throughout, on the pictures' view.
  let {
    view,
    duration,
    points,
    slices = [],
    chosen,
    onadd,
    onmove,
    onremove,
    onchoose,
  }: {
    view: readonly [number, number];
    duration: number;
    points: readonly RailPoint[];
    /** The slices with no point shown, s: their hint in their place. */
    slices?: readonly (readonly [number, number])[];
    chosen?: string | undefined;
    onadd: (at: number) => void;
    onmove: (key: string, at: number) => void;
    onremove: (key: string) => void;
    onchoose?: (key: string) => void;
  } = $props();

  let width = $state(1);
  let rail = $state<HTMLDivElement>();
  const span = $derived(Math.max(1e-9, view[1] - view[0]));
  const px = (t: number) => ((t - view[0]) / span) * width;
  const secOf = (clientX: number) => {
    const r = rail!.getBoundingClientRect();
    return Math.min(duration, Math.max(0, view[0] + ((clientX - r.left) / r.width) * span));
  };
  let held: { key: string; id: number } | undefined;
  let tap: { id: number; x: number } | undefined;

  function grab(e: PointerEvent, key: string) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    (e.currentTarget as HTMLElement).focus({ preventScroll: true });
    held = { key, id: e.pointerId };
    onchoose?.(key);
  }
  function drag(e: PointerEvent) {
    if (held?.id === e.pointerId) onmove(held.key, secOf(e.clientX));
  }
  const release = (e: PointerEvent) => held?.id === e.pointerId && (held = undefined);
  function key(e: KeyboardEvent, p: RailPoint) {
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      return onremove(p.key);
    }
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (by === undefined) return;
    e.preventDefault();
    onmove(p.key, p.at + by * (e.shiftKey ? span / 20 : span / 400));
  }
  /** Whether a point has room for its × beside it: a wide rail, the next point 40 px on; else shown once chosen. */
  const roomy = (i: number) => width >= 480 && (points[i + 1] ? px(points[i + 1]!.at) - px(points[i]!.at) : Infinity) > 40;
  const NAMES = { edge: 'Edge level', point: 'Level point' } as const;
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (a pointer's way to shape the hull; the Edit tab has its fields) -->
<div
  class="rail"
  bind:this={rail}
  bind:clientWidth={width}
  onpointerdown={(e) => e.button === 0 && (tap = { id: e.pointerId, x: e.clientX })}
  onpointerup={(e) => {
    if (tap?.id === e.pointerId && Math.abs(e.clientX - tap.x) <= 4) onadd(secOf(e.clientX));
    tap = undefined;
  }}
  onpointercancel={() => (tap = undefined)}
  title="Tap: a fade in near a slice's start, a fade out near its end, a duck between"
>
  {#if !slices.length}<span class="label" aria-hidden="true">level</span>{/if}
  {#each slices as [a, b], i (i)}
    {@const x0 = Math.max(0, px(a))}
    {@const x1 = Math.min(width, px(b))}
    {#if x1 - x0 > 200}
      <span class="hints" aria-hidden="true" style:left="{x0}px" style:width="{x1 - x0}px"><i>fade in</i><i>gain</i><i>fade out</i></span>
    {:else if x1 - x0 > 100}
      <span class="hints" aria-hidden="true" style:left="{x0}px" style:width="{x1 - x0}px"><i>level</i></span>
    {/if}
  {/each}
  {#each points as p, i (p.key)}
    {@const x = px(p.at) + (p.side === 'start' ? -9 : p.side === 'end' ? 9 : 0)}
    {#if x >= -8 && x <= width + 8}
      <div class="pt {p.kind}" class:chosen={chosen === p.key} class:slim={!roomy(i) && chosen !== p.key} style:left="{x}px">
        {#if p.kind === 'point'}
          <div
            class="knob"
            role="slider"
            tabindex="0"
            aria-label={NAMES[p.kind]}
            aria-valuemin={0}
            aria-valuemax={duration}
            aria-valuenow={p.at}
            aria-valuetext={p.says}
            title="{p.says}: drag along the time; its level on the waveform"
            onpointerdown={(e) => grab(e, p.key)}
            onpointermove={drag}
            onpointerup={release}
            onpointercancel={release}
            onkeydown={(e) => key(e, p)}
            onfocus={() => onchoose?.(p.key)}
          ></div>
        {:else}
          <button
            type="button"
            class="knob"
            aria-label="{NAMES[p.kind]}, {p.says}"
            title="{p.says}: locked to its mark; its level on the waveform"
            onpointerdown={(e) => e.stopPropagation()}
            onpointerup={(e) => e.stopPropagation()}
            onclick={() => onchoose?.(p.key)}
          ></button>
        {/if}
        <button
          type="button"
          class="x"
          aria-label={p.kind === 'edge' ? 'Set the edge back to full' : 'Take the level point off'}
          title={p.kind === 'edge' ? 'Back to full' : 'Take it off'}
          onpointerdown={(e) => e.stopPropagation()}
          onpointerup={(e) => e.stopPropagation()}
          onclick={() => onremove(p.key)}
        >
          ×
        </button>
      </div>
    {/if}
  {/each}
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
    border-bottom: 1px solid var(--cell-ui-line);
  }
  .hints {
    position: absolute;
    top: 0;
    bottom: 0;
    display: flex;
    justify-content: space-between;
    align-items: center;
    /* clear of an edge's point at either end */
    padding: 0 24px;
    pointer-events: none;
    font: 500 10px/1 var(--cell-ui-sans);
    color: var(--cell-ui-faint);
  }
  .hints i {
    font-style: normal;
  }
  .label {
    position: absolute;
    right: 6px;
    top: 50%;
    transform: translateY(-50%);
    font: 600 9px/1 var(--cell-ui-mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--cell-ui-faint);
    pointer-events: none;
  }
  .pt {
    position: absolute;
    top: 0;
    bottom: 0;
    display: flex;
    align-items: center;
    z-index: 1;
  }
  .knob {
    width: 10px;
    height: 10px;
    margin-left: -5px;
    transform: rotate(45deg);
    border: 2px solid var(--cell-ui-cool);
    background: var(--cell-ui-field);
    cursor: ew-resize;
    touch-action: none;
    outline: none;
  }
  .pt.edge .knob {
    min-height: 0;
    padding: 0;
    border-radius: 2px;
    transform: none;
    cursor: pointer;
  }
  .slim .x {
    display: none;
  }
  .pt.chosen {
    z-index: 2;
  }
  .pt.chosen .knob,
  .knob:focus-visible {
    background: var(--cell-ui-cool);
  }
  .x {
    min-height: 0;
    width: 14px;
    height: 14px;
    margin-left: 1px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    display: grid;
    place-items: center;
    background: transparent;
    color: var(--cell-ui-soft);
    font: 600 12px/1 var(--cell-ui-sans);
    cursor: pointer;
  }
  .x:hover,
  .x:focus-visible {
    background: var(--cell-ui-hover);
    color: var(--cell-ui-danger, var(--cell-ui-text));
  }
  @media (pointer: coarse) {
    .knob {
      width: 16px;
      height: 16px;
      margin-left: -8px;
    }
    .x {
      width: 22px;
      height: 22px;
    }
  }
</style>
