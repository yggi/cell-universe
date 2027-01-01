<script lang="ts">
  // A stage's face (the one stage, step 1): an event processor's, an instrument's or a processor of audio's parameters
  // drawn alike, from the face core gives (`src/core/perform/face.ts`): a range a knob with its label and its reading
  // under it, a few short choices side by side and more in a list, a flag a switch; a step sequencer's steps as a row of
  // steps, each its semitones over the note held or a rest, an accent marked. It says what moves (`onchange`, a value as
  // the parameter takes it; `onlift` once a hand lets go of a knob) and keeps nothing itself; `after` draws what a
  // parameter carries beside it (a learn button, a sweep let go).
  import type { Snippet } from 'svelte';
  import { ChoiceKnob, Knob, Segmented, Toggle } from '@yggi/cell-ui/ui';
  import { accentsWith, readoutOf, shareOf, stepsWith, valueAt, type Face, type FaceParam } from '../../core/perform/face';

  let {
    face,
    label,
    onchange,
    onlift,
    onsteps,
    after,
    disabled = false,
  }: {
    face: Face;
    /** Whose face it is, before each control's name for a reader (`Channel 1: cutoff`); none, the names alone. */
    label?: string | undefined;
    onchange: (name: string, value: FaceParam['value']) => void;
    onlift?: ((name: string) => void) | undefined;
    /** A step sequencer's steps and accents changed. */
    onsteps?: ((steps: (number | null)[], accents: number[]) => void) | undefined;
    after?: Snippet<[FaceParam]> | undefined;
    disabled?: boolean | undefined;
  } = $props();

  /** Choices drawn side by side: a few, short enough together to fit a card in its column (an arpeggiator's order is not). */
  const SIDE_BY_SIDE = 5;
  const sideBySide = (choices: readonly string[]) => choices.length <= SIDE_BY_SIDE && choices.join('').length <= 20;
  /** Choices turned on a knob, a stop each (cell-ui's decision 023): up to this many, so a stop is a hand's turn; more, a list. */
  const TURNED = 12;
  const turned = (choices: readonly string[]) => !sideBySide(choices) && choices.length <= TURNED;
  const named = (p: FaceParam) => (label ? `${label}: ${p.label}` : p.label);
  const titleOf = (p: FaceParam) =>
    [p.about, p.fixed ? `set on it: ${p.fixed}` : '', p.later ? `heard on the next beat (${p.later})` : ''].filter(Boolean).join(' · ') || undefined;
  const steps = $derived(face.widget?.kind === 'steps' ? face.widget : undefined);
  const stepNote = (s: number | null) => (s === null ? '' : String(s));
  /** Where a range that runs through 0 (a pan's, a shift's) is drawn from and notched, cell-ui's decision 023. */
  const centreOf = (p: FaceParam) => (p.domain.kind === 'range' && p.domain.lo < 0 && p.domain.hi > 0 ? shareOf(p, 0) : undefined);
  /** A key on a knob of a coarse range (a few whole steps) moves it a step: the knob's own hundredth would round back. */
  function stepped(e: KeyboardEvent, p: FaceParam) {
    const by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
    const d = p.domain;
    if (disabled || p.fixed || !by || d.kind !== 'range' || !d.step || (d.hi - d.lo) / d.step >= 100) return;
    e.preventDefault();
    e.stopPropagation();
    const to = Math.max(d.lo, Math.min(d.hi, Number(p.value) + by * d.step));
    if (to !== p.value) onchange(p.name, valueAt(p, shareOf(p, to)));
  }
</script>

<div class="face" class:disabled>
  {#each face.params as p (p.name)}
    {@const d = p.domain}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      class="param {d.kind}"
      onkeydowncapture={(e) => stepped(e, p)}
      class:turned={d.kind === 'choice' && turned(d.choices)}
      class:fixed={p.fixed}
      class:unknown={p.unknown}
      title={titleOf(p)}
    >
      {#if p.fixed}
        <span class="name">{p.label}</span>
        <span class="reading">{readoutOf(p)}</span>
      {:else if d.kind === 'range'}
        <Knob
          value={shareOf(p)}
          label={named(p)}
          readout={readoutOf(p)}
          rest={p.rest !== undefined ? shareOf(p, p.rest) : 0}
          centre={centreOf(p)}
          onmove={(x) => !disabled && onchange(p.name, valueAt(p, x))}
          onlift={() => onlift?.(p.name)}
        />
        <span class="name">{p.label}</span>
        <span class="reading">{readoutOf(p)}</span>
      {:else if d.kind === 'choice' && sideBySide(d.choices)}
        <span class="name">{p.label}</span>
        <Segmented
          small
          label={named(p)}
          value={p.unknown ? '' : String(p.value)}
          options={d.choices.map((c) => ({ value: c, label: c }))}
          onchange={(v) => !disabled && onchange(p.name, v)}
        />
      {:else if d.kind === 'choice' && !turned(d.choices)}
        <span class="name">{p.label}</span>
        <select class="ghost small" aria-label={named(p)} value={p.unknown ? '' : String(p.value)} {disabled} onchange={(e) => onchange(p.name, e.currentTarget.value)}>
          {#if p.unknown}<option value="" disabled>not known</option>{/if}
          {#each d.choices as c (c)}<option value={c}>{c}</option>{/each}
        </select>
      {:else if d.kind === 'choice'}
        <!-- more than a row's worth: a knob turned through them, a stop each (cell-ui's decision 023), a controller's slot -->
        <ChoiceKnob
          label={named(p)}
          value={String(p.value)}
          options={d.choices.map((c) => ({ value: c, label: c }))}
          onchange={(v) => !disabled && onchange(p.name, v)}
          onlift={() => onlift?.(p.name)}
        />
        <span class="name">{p.label}</span>
        <span class="reading">{readoutOf(p)}</span>
      {:else}
        <span class="name">{p.label}</span>
        <Toggle kind="switch" look="slide" on={p.value === true} label={named(p)} onmove={(x) => !disabled && onchange(p.name, x > 0)} />
      {/if}
      {@render after?.(p)}
    </div>
  {/each}
  {#if steps}
    <div class="steps" role="group" aria-label={label ? `${label}: steps` : 'Steps'}>
      {#each steps.steps as s, i (i)}
        <div class="step" class:rest={s === null} class:accent={steps.accents.includes(i + 1)}>
          <input
            type="text"
            inputmode="numeric"
            aria-label="Step {i + 1}, semitones over the note held (empty a rest)"
            value={stepNote(s)}
            {disabled}
            onchange={(e) => {
              const t = e.currentTarget.value.trim();
              const n = Number(t);
              onsteps?.(stepsWith(steps.steps, { at: i, to: t === '' || !Number.isFinite(n) ? null : n }), [...steps.accents]);
            }}
          />
          <button
            type="button"
            class="ghost small"
            aria-pressed={steps.accents.includes(i + 1)}
            aria-label="Step {i + 1} accented"
            {disabled}
            onclick={() => onsteps?.([...steps.steps], accentsWith(steps.accents, i + 1))}
          >
            &gt;
          </button>
        </div>
      {/each}
      <button type="button" class="ghost small" aria-label="Add a step" {disabled} onclick={() => onsteps?.(stepsWith(steps.steps, 'add'), [...steps.accents])}>+</button>
      <button
        type="button"
        class="ghost small"
        aria-label="Take the last step off"
        disabled={disabled || steps.steps.length < 2}
        onclick={() =>
          onsteps?.(
            stepsWith(steps.steps, 'drop'),
            steps.accents.filter((a) => a < steps.steps.length),
          )}
      >
        −
      </button>
    </div>
  {/if}
  {#each face.said ?? [] as s (s.label)}
    <div class="said" title={s.about}><span class="name">{s.label}</span><span class="reading">{s.value}</span></div>
  {/each}
</div>

<style>
  .face {
    display: flex;
    flex-wrap: wrap;
    gap: var(--cell-ui-space-3) var(--cell-ui-space-4);
    align-items: flex-start;
  }
  .face.disabled {
    opacity: 0.6;
  }
  .param {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    min-width: 3.5rem;
    max-width: 100%;
  }
  .param.unknown :global([role='slider']) {
    opacity: 0.55;
  }
  .param select {
    max-width: 100%;
  }
  .param.range,
  .param.turned {
    --cell-ui-unit: 40px;
  }
  .param.flag {
    --cell-ui-unit: 36px;
  }
  .param.choice:not(.turned),
  .param.flag,
  .param.fixed,
  .said {
    align-items: flex-start;
  }
  .name {
    font-family: var(--mono);
    font-size: var(--fs-xs);
    color: var(--soft);
  }
  .reading {
    font-family: var(--mono);
    font-size: var(--fs-xs);
    font-variant-numeric: tabular-nums;
  }
  .steps {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    align-items: center;
    flex-basis: 100%;
  }
  .step {
    display: flex;
    flex-direction: column;
    align-items: center;
    border: 1px solid var(--line);
    border-radius: 4px;
    padding: 2px;
  }
  .step input {
    width: 2.4rem;
    text-align: center;
    font-family: var(--mono);
  }
  .step.rest input {
    color: var(--faint);
  }
  .step.accent {
    border-color: var(--accent);
  }
  .step button[aria-pressed='true'] {
    color: var(--accent);
  }
  .said {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
</style>
