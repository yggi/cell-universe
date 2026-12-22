<script lang="ts">
  // A sequence on a processor's face: every step of it at once, a column each. Its notes stand by how high they are over
  // the key held, as wide as they last and as bright as they are struck, cut where a step strikes more than once, hollow
  // where chance may drop it. Under them a lane each for velocity, gate, chance and repeats. A lane is drawn on: pressed
  // and dragged across, each step takes the height it is passed at; a note tapped is a rest, a rest tapped a note there.
  // It says what changed (`onchange`, the whole sequence) and keeps nothing itself.
  import { CEIL, FLOOR, LANES, laneShare, laneWith, laneWords, noteWith, type Lane, type Step } from '../../core/perform/steps';

  let {
    steps,
    at,
    label = 'Sequence',
    onchange,
    onlift,
    disabled = false,
  }: {
    steps: readonly Step[];
    /** The step heard now, from 0, while it plays. */
    at?: number | undefined;
    label?: string | undefined;
    onchange: (steps: Step[]) => void;
    /** A hand let go: what was drawn is whole. */
    onlift?: (() => void) | undefined;
    disabled?: boolean | undefined;
  } = $props();

  let pointed = $state<number | null>(null);
  const said = $derived(pointed === null ? undefined : steps[pointed]);

  /** What is drawn on now, and whether the hand has moved off the height it pressed at. */
  let drawing: { lane: Lane | 'note'; from: number; note: number | null; moved: boolean } | null = null;
  function place(e: PointerEvent) {
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return {
      i: Math.max(0, Math.min(steps.length - 1, Math.floor(((e.clientX - box.left) / box.width) * steps.length))),
      share: Math.max(0, Math.min(1, 1 - (e.clientY - box.top) / box.height)),
    };
  }
  const noteAt = (share: number) => Math.round(FLOOR + share * (CEIL - FLOOR + 1) - 0.5);
  function press(e: PointerEvent, lane: Lane | 'note') {
    if (disabled || e.button !== 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const { i, share } = place(e);
    drawing = { lane, from: noteAt(share), note: steps[i]!.note, moved: false };
    if (lane !== 'note') onchange(laneWith(steps, i, lane, share));
    else if (steps[i]!.note === null) (onchange(noteWith(steps, i, noteAt(share))), (drawing.moved = true));
  }
  function draw(e: PointerEvent) {
    const { i, share } = place(e);
    pointed = i;
    if (!drawing) return;
    if (drawing.lane !== 'note') return onchange(laneWith(steps, i, drawing.lane, share));
    const n = noteAt(share);
    if (n !== drawing.from) drawing.moved = true;
    if (drawing.moved && steps[i]!.note !== n) onchange(noteWith(steps, i, n));
  }
  function lift(e: PointerEvent) {
    if (drawing?.lane === 'note' && !drawing.moved) onchange(noteWith(steps, place(e).i, null));
    if (drawing) onlift?.();
    drawing = null;
  }
  const signed = (n: number) => (n > 0 ? `+${n}` : String(n));
  function key(e: KeyboardEvent, i: number, lane: Lane | 'note') {
    const by = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
    const s = steps[i]!;
    if (disabled || (!by && !(lane === 'note' && (e.key === 'Delete' || e.key === 'Backspace')))) return;
    e.preventDefault();
    if (lane === 'note') onchange(noteWith(steps, i, by ? (s.note ?? 0) + by * (e.shiftKey ? 12 : s.note === null ? 0 : 1) : null));
    else onchange(laneWith(steps, i, lane, laneShare(s, lane) + by * (lane === 'repeats' ? 1 / 7 : 0.05)));
    onlift?.();
  }
</script>

<div class="lanes" class:disabled role="group" aria-label={label} style:--n={steps.length}>
  <span class="name">note</span>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div
    class="lane notes"
    data-lane="note"
    onpointerdown={(e) => press(e, 'note')}
    onpointermove={draw}
    onpointerup={lift}
    onpointercancel={lift}
    onpointerleave={() => (pointed = null)}
  >
    {#each [0, 12] as o (o)}<i class="line" class:root={o === 0} style:bottom="{((o - FLOOR) / (CEIL - FLOOR + 1)) * 100}%"></i>{/each}
    {#each steps as s, i (i)}
      <span
        class="step"
        class:beat={i % 4 === 0}
        class:now={at === i}
        role="slider"
        tabindex="0"
        aria-label="Step {i + 1}"
        aria-valuemin={FLOOR}
        aria-valuemax={CEIL}
        aria-valuenow={s.note ?? 0}
        aria-valuetext={s.note === null ? 'a rest' : `${signed(s.note)} semitones`}
        onfocus={() => (pointed = i)}
        onkeydown={(e) => key(e, i, 'note')}
      >
        {#if s.note !== null}
          <b
            class:maybe={s.chance > 0}
            style:bottom="{((Math.max(FLOOR, Math.min(CEIL, s.note)) - FLOOR) / (CEIL - FLOOR + 1)) * 100}%"
            style:width="{Math.max(18, Math.min(1, s.gate) * 100)}%"
            style:--v={s.velocity}
          >
            {#each { length: s.repeats - 1 } as _, k (k)}<u style:left="{((k + 1) / s.repeats) * 100}%"></u>{/each}
          </b>
        {/if}
      </span>
    {/each}
  </div>
  {#each LANES as lane (lane)}
    <span class="name">{lane}</span>
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="lane" data-lane={lane} onpointerdown={(e) => press(e, lane)} onpointermove={draw} onpointerup={lift} onpointercancel={lift} onpointerleave={() => (pointed = null)}>
      {#each steps as s, i (i)}
        <span
          class="step"
          class:beat={i % 4 === 0}
          class:now={at === i}
          class:off={s.note === null}
          role="slider"
          tabindex="0"
          aria-label="Step {i + 1} {lane}"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(laneShare(s, lane) * 100)}
          aria-valuetext={laneWords(s, lane)}
          onfocus={() => (pointed = i)}
          onkeydown={(e) => key(e, i, lane)}
        >
          {#if lane === 'repeats'}<em>{s.repeats > 1 ? s.repeats : '·'}</em>{:else}<i class="bar" style:height="{laneShare(s, lane) * 100}%"></i>{/if}
        </span>
      {/each}
    </div>
  {/each}
  <span></span>
  <p class="said">
    {#if said && pointed !== null}
      step {pointed + 1} · {said.note === null ? 'a rest' : `${signed(said.note)} · ${LANES.map((l) => laneWords(said, l)).join(' · ')}`}
    {:else}{steps.length} steps · {steps.filter((s) => s.note !== null).length} notes{/if}
  </p>
</div>

<style>
  .lanes {
    display: grid;
    grid-template-columns: max-content minmax(calc(var(--n) * 18px), 1fr);
    gap: 3px 8px;
    align-items: center;
    user-select: none;
  }
  .lanes.disabled {
    opacity: 0.6;
  }
  .name,
  .said {
    font: 10px var(--mono);
    color: var(--soft);
  }
  .said {
    margin: 2px 0 0;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .lane {
    position: relative;
    display: grid;
    grid-template-columns: repeat(var(--n), 1fr);
    gap: 2px;
    height: 26px;
    touch-action: none;
    cursor: ns-resize;
  }
  .lane.notes {
    height: 148px;
  }
  .step {
    position: relative;
    background: var(--panel);
    border-radius: 2px;
    box-shadow: inset 0 0 0 1px var(--line);
    overflow: hidden;
  }
  .step.beat {
    background: var(--raise);
  }
  .step.now {
    background: color-mix(in srgb, var(--look) 26%, var(--panel));
  }
  .step:focus-visible {
    outline: 2px solid var(--text);
    outline-offset: 0;
  }
  .line {
    position: absolute;
    left: 0;
    right: 0;
    z-index: 1;
    border-bottom: 1px dotted var(--line-strong);
    pointer-events: none;
  }
  .line.root {
    border-bottom-style: solid;
  }
  b {
    position: absolute;
    left: 1px;
    height: 6px;
    border-radius: 2px;
    background: color-mix(in srgb, var(--c, var(--accent)) calc(35% + 65% * var(--v)), var(--panel));
  }
  b.maybe {
    background: none;
    box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--c, var(--accent)) calc(35% + 65% * var(--v)), var(--panel));
  }
  u {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 1px;
    background: var(--bg);
  }
  .bar {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    background: color-mix(in srgb, var(--c, var(--accent)) 70%, transparent);
  }
  .off .bar,
  .off em {
    opacity: 0.25;
  }
  em {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    font: 10px var(--mono);
    color: var(--text);
  }
</style>
