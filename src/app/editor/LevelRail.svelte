<script lang="ts" module>
  /** A point of the hull as the level rail holds it: a fade's knee or a point of the gain envelope. */
  export interface RailPoint {
    readonly key: string;
    /** Seconds. */
    readonly at: number;
    readonly kind: 'in' | 'out' | 'env';
    /** What it is, said: `Fade in, 120 ms`, `−12.0 dB`. */
    readonly says: string;
  }
</script>

<script lang="ts">
  // The level rail over the waveform (decision 100): the hull's points along the time, each dragged along it and its ×
  // taking it off; a tap on the rail makes one where it is smartly: near a slice's start a fade in, near its end a fade
  // out, in between a duck (`hullTap` in core). Their level is dragged on the waveform below. Seconds throughout, on the
  // pictures' view.
  let {
    view,
    duration,
    points,
    chosen,
    onadd,
    onmove,
    onremove,
    onchoose,
  }: {
    view: readonly [number, number];
    duration: number;
    points: readonly RailPoint[];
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
  const NAMES = { in: 'Fade in', out: 'Fade out', env: 'Gain point' } as const;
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
  <span class="hint" aria-hidden="true">level</span>
  {#each points as p (p.key)}
    {@const x = px(p.at)}
    {#if x >= -8 && x <= width + 8}
      <div class="pt {p.kind}" class:chosen={chosen === p.key} style:left="{x}px">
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
        <button
          type="button"
          class="x"
          aria-label="Take the {NAMES[p.kind].toLowerCase()} off"
          title="Take it off"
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
    background: var(--panel, var(--bg));
    border-bottom: 1px solid var(--line);
  }
  .hint {
    position: absolute;
    right: 6px;
    top: 50%;
    transform: translateY(-50%);
    font: 600 9px/1 var(--mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--faint);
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
    border: 2px solid var(--k-static);
    background: var(--bg);
    cursor: ew-resize;
    touch-action: none;
    outline: none;
  }
  .pt.in .knob,
  .pt.out .knob {
    border-radius: 50%;
    transform: none;
  }
  .pt.chosen .knob,
  .knob:focus-visible {
    background: var(--k-static);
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
    color: var(--soft);
    font: 600 12px/1 var(--sans);
    cursor: pointer;
  }
  .x:hover,
  .x:focus-visible {
    background: var(--hover);
    color: var(--warn, var(--text));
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
