<script lang="ts">
  // A sequence on a processor's face: every step of it at once, a column each. Its notes stand by how high they are over
  // the key held, as wide as they last, over the steps after where they are held, and as bright as they are struck, cut
  // where a step strikes more than once, hollow where chance may drop it. Under them a lane each for velocity, gate,
  // chance and repeats. A tap where a step has no note puts one there, beside those it has; a tap on a note takes it off.
  // A note pressed is dragged up and down, or across to hold it over the steps it is dragged to; pressed where none is,
  // dragging draws a line of them, a note a step. A lane is drawn on alike, each step taking the height it is passed at.
  // It says what changed (`onchange`, the whole sequence) and keeps nothing itself.
  import { CEIL, FLOOR, LANES, heldTo, laneShare, laneWith, laneWords, noteAdded, noteOff, notesMoved, notesWith, noteUnder, type Lane, type Step } from '../../core/perform/steps';

  let {
    steps,
    at,
    label = 'Sequence',
    onchange,
    onlift,
    disabled = false,
    chosen,
    onchoose,
  }: {
    steps: readonly Step[];
    /** The step heard now, from 0, while it plays. */
    at?: number | undefined;
    label?: string | undefined;
    onchange: (steps: Step[]) => void;
    /** A hand let go: what was drawn is whole. */
    onlift?: (() => void) | undefined;
    disabled?: boolean | undefined;
    /** The step keys are written on, where one is. */
    chosen?: number | undefined;
    /** A step chosen for them: the steps numbered over the notes, each a button. */
    onchoose?: ((step: number) => void) | undefined;
  } = $props();

  /** The steps' numbers walked by the arrows, one tab stop for them all. */
  function walk(e: KeyboardEvent, i: number) {
    const to = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? steps.length - 1 : undefined;
    if (to === undefined) return;
    e.preventDefault();
    const at = (to + steps.length) % steps.length;
    onchoose?.(at);
    (e.currentTarget as HTMLElement).parentElement?.querySelectorAll<HTMLElement>('button')[at]?.focus();
  }

  let pointed = $state<number | null>(null);
  const said = $derived(pointed === null ? undefined : steps[pointed]);
  /** The step whose notes are still held on the one pointed at, where it strikes none of its own. */
  const heldFrom = $derived(
    pointed === null || said?.notes.length ? -1 : steps.reduce((from, s, k) => (k < pointed! && s.notes.length > 0 && s.gate > pointed! - k + 1e-6 ? k : from), -1),
  );

  /**
   * What is drawn on now: a lane; a line of notes; or a note held by the hand, struck on `step`, as high as `note`, pressed
   * at a height and a column, and whether it has moved off them.
   */
  type Drawing =
    | { readonly lane: Lane }
    | { readonly lane: 'line' }
    | { readonly lane: 'note'; readonly step: number; note: number; from: number; readonly at: number; moved: boolean; held: boolean };
  let drawing: Drawing | null = null;
  /** Of the line drawn: the step last drawn on, and the note there. */
  let last: { i: number; note: number } | null = null;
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
    if (lane !== 'note') {
      drawing = { lane };
      return onchange(laneWith(steps, i, lane, share));
    }
    const under = noteUnder(steps, i, noteAt(share));
    if (under) {
      drawing = { lane: 'note', step: under.step, note: under.note, from: noteAt(share), at: i, moved: false, held: false };
      return;
    }
    drawing = { lane: 'line' };
    last = { i, note: noteAt(share) };
    onchange(noteAdded(steps, i, last.note));
  }
  function draw(e: PointerEvent) {
    const { i, share } = place(e);
    pointed = i;
    if (!drawing) return;
    const n = noteAt(share);
    if (drawing.lane === 'line') {
      if (!last || (last.i === i && last.note === n)) return;
      // (on the step it is on the note goes along; the next takes it alone)
      onchange(last.i === i ? noteAdded(noteOff(steps, i, last.note), i, n) : notesWith(steps, i, [n]));
      last = { i, note: n };
    } else if (drawing.lane === 'note') {
      const { step, at } = drawing;
      let next: readonly Step[] = steps;
      if (n !== drawing.from) {
        const to = drawing.note + n - drawing.from;
        if (!steps[step]!.notes.includes(to)) {
          next = noteAdded(noteOff(next, step, drawing.note), step, to);
          Object.assign(drawing, { note: to, from: n, moved: true });
        }
      }
      // (another column than it was pressed at: held to there)
      if (i !== at || drawing.held) {
        next = heldTo(next, step, i);
        drawing.held = drawing.moved = true;
      }
      if (next !== steps) onchange([...next]);
    } else onchange(laneWith(steps, i, drawing.lane, share));
  }
  function lift(e: PointerEvent) {
    if (drawing?.lane === 'note' && !drawing.moved && e.type === 'pointerup') {
      // (tapped where it is held on: it ends before; where it is struck: taken off)
      const { step, note, at } = drawing;
      onchange(at > step ? heldTo(steps, step, at - 1) : noteOff(steps, step, note));
    }
    if (drawing) onlift?.();
    drawing = last = null;
  }
  const signed = (n: number) => (n > 0 ? `+${n}` : String(n));
  const named = (s: Step) => (s.notes.length ? s.notes.map(signed).join(' ') : 'a rest');
  function key(e: KeyboardEvent, i: number, lane: Lane | 'note') {
    if (disabled) return;
    const s = steps[i]!;
    const by = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
    const next = lane === 'note' ? noteKey(e, s, i, by) : by ? laneWith(steps, i, lane, laneShare(s, lane) + by * (lane === 'repeats' ? 1 / 7 : 0.05)) : undefined;
    if (!next) return;
    e.preventDefault();
    onchange(next);
    onlift?.();
  }
  /** A step's notes by the keys: up and down (Shift, an octave), right and left held longer and shorter, + and - a note more and less, Delete a rest. */
  function noteKey(e: KeyboardEvent, s: Step, i: number, by: number): Step[] | undefined {
    if (e.key === 'Delete' || e.key === 'Backspace') return notesWith(steps, i, []);
    if (by) return s.notes.length ? notesMoved(steps, i, by * (e.shiftKey ? 12 : 1)) : notesWith(steps, i, [0]);
    if (e.key === '+') return noteAdded(steps, i, s.notes.length ? s.notes.at(-1)! + 3 : 0);
    if (!s.notes.length) return undefined;
    if (e.key === '-') return notesWith(steps, i, s.notes.slice(0, -1));
    const end = i + Math.max(1, Math.ceil(s.gate - 1e-6)) - 1;
    if (e.key === 'ArrowRight') return heldTo(steps, i, end + 1);
    if (e.key === 'ArrowLeft') return heldTo(steps, i, end - 1);
    return undefined;
  }
</script>

<div class="lanes" class:disabled role="group" aria-label={label} style:--n={steps.length}>
  {#if onchoose}
    <span class="name">step</span>
    <div class="lane numbers" role="group" aria-label="The step the keys are written on">
      {#each steps as _, i (i)}
        <button
          type="button"
          class:chosen={chosen === i}
          class:beat={i % 4 === 0}
          aria-pressed={chosen === i}
          aria-label="Write on step {i + 1}"
          tabindex={i === (chosen ?? 0) ? 0 : -1}
          onclick={() => onchoose(i)}
          onkeydown={(e) => walk(e, i)}
        >
          {i + 1}
        </button>
      {/each}
    </div>
  {/if}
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
        class:chosen={chosen === i}
        role="slider"
        tabindex="0"
        aria-label="Step {i + 1}"
        aria-valuemin={FLOOR}
        aria-valuemax={CEIL}
        aria-valuenow={s.notes[0] ?? 0}
        aria-valuetext={s.notes.length ? `${named(s)} semitones${s.gate > 1 ? `, ${laneWords(s, 'gate')}` : ''}` : 'a rest'}
        title="Up and down move it, + adds a note, right holds it longer, Delete makes it a rest"
        onfocus={() => (pointed = i)}
        onkeydown={(e) => key(e, i, 'note')}
      >
        {#each s.notes as n (n)}
          <b
            class:maybe={s.chance > 0}
            style:bottom="{((Math.max(FLOOR, Math.min(CEIL, n)) - FLOOR) / (CEIL - FLOOR + 1)) * 100}%"
            style:width={s.gate > 1 ? `calc(${s.gate * 100}% + ${(Math.ceil(s.gate) - 1) * 2 - 2}px)` : `${Math.max(18, s.gate * 100)}%`}
            style:--v={s.velocity}
          >
            {#each { length: s.repeats - 1 } as _, k (k)}<u style:left="{((k + 1) / s.repeats) * 100}%"></u>{/each}
          </b>
        {/each}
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
          class:off={!s.notes.length}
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
      step {pointed + 1} · {!said.notes.length
        ? heldFrom < 0
          ? 'a rest'
          : `${named(steps[heldFrom]!)} held from step ${heldFrom + 1}`
        : `${named(said)} · ${LANES.map((l) => laneWords(said, l)).join(' · ')}`}
    {:else}{steps.length} steps · {steps.reduce((n, s) => n + s.notes.length, 0)} notes{/if}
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
    cursor: crosshair;
    /* (a note held past the last step ends with the lane) */
    overflow: hidden;
  }
  .step {
    position: relative;
    background: var(--panel);
    border-radius: 2px;
    box-shadow: inset 0 0 0 1px var(--line);
    overflow: hidden;
  }
  /* (a note held lies over the steps after its own) */
  .notes .step {
    overflow: visible;
  }
  .step.beat {
    background: var(--raise);
  }
  .numbers {
    cursor: default;
  }
  .numbers button {
    min-width: 0;
    padding: 0;
    border: 0;
    border-radius: 2px;
    background: var(--panel);
    font: 10px var(--mono);
    color: var(--soft);
    cursor: pointer;
  }
  .numbers button.beat {
    background: var(--raise);
  }
  .numbers button.chosen {
    background: var(--c, var(--accent));
    color: var(--bg);
  }
  .step.chosen {
    box-shadow: inset 0 0 0 1.5px var(--c, var(--accent));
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
    z-index: 2;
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
