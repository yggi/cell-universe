<script lang="ts">
  // A pattern snipped from a bigger score (decision 205): which of its parts, from which bar, how many, and the steps they
  // make, seen before they are taken. It says what is taken and changes nothing before.
  import type { MidiFile } from '../../core';
  import { STEPS_MOST } from '../../core/cells/sequence';
  import type { FaceParam } from '../../core/perform/face';
  import { scoreBars, snipParts, scoreSteps, type ScoreSteps } from '../../core/perform/score-steps';
  import Face from './Face.svelte';
  import StepLanes from './StepLanes.svelte';

  let { file, title, ontake, onclose }: { file: MidiFile; title: string; ontake: (got: ScoreSteps, bars: string) => void; onclose: () => void } = $props();

  const parts = $derived(snipParts(file));
  const all = $derived(scoreBars(file));
  let part = $state<string>();
  let from = $state(1);
  let bars = $state(2);
  const chosen = $derived(parts.find((p) => p.label === part) ?? parts[0]);
  const first = $derived(Math.min(from, all));
  const long = $derived(Math.min(bars, all - first + 1));
  const got = $derived(scoreSteps(file, STEPS_MOST, { ...(chosen ? { part: chosen.id } : {}), from: first - 1, bars: long }));
  const words = $derived(`${parts.length > 1 && chosen ? `${chosen.label}, ` : ''}${long === 1 ? `bar ${first}` : `bars ${first} to ${first + long - 1}`}`);
  // (32 steps are two bars of sixteenths, or eight of quarters)
  const MOST_BARS = 8;
  const params = $derived<FaceParam[]>([
    ...(parts.length > 1 ? [{ name: 'part', label: 'part', domain: { kind: 'choice' as const, choices: parts.map((p) => p.label) }, value: chosen!.label }] : []),
    ...(all > 1
      ? [
          { name: 'from', label: 'from bar', domain: { kind: 'range' as const, lo: 1, hi: all, step: 1 }, value: first, rest: 1 },
          { name: 'bars', label: 'bars', domain: { kind: 'range' as const, lo: 1, hi: Math.min(MOST_BARS, all), step: 1 }, value: long, rest: 2 },
        ]
      : []),
  ]);
  function turn(name: string, x: FaceParam['value']) {
    if (name === 'part') part = String(x);
    else if (name === 'from') from = Number(x);
    else bars = Number(x);
  }
</script>

<section class="snip" aria-label="A pattern from {title}">
  <Face face={{ params }} label="What is taken from {title}" onchange={turn} />
  {#if 'problem' in got}
    <p class="soft small">No steps: {got.problem}.</p>
  {:else}
    <StepLanes steps={got.steps} label="{title}, {words}" onchange={() => {}} disabled />
    {#if got.left.length}<p class="soft small">{got.left.join(', ')}.</p>{/if}
  {/if}
  <div class="row">
    <button type="button" class="small" disabled={'problem' in got} onclick={() => 'steps' in got && ontake(got, words)}>Take these steps</button>
    <button type="button" class="ghost small" onclick={onclose}>Cancel</button>
  </div>
</section>

<style>
  .snip {
    display: grid;
    gap: 0.75rem;
    padding: 0.75rem;
    border: 1px solid var(--line);
    border-radius: 0.5rem;
    min-width: 0;
  }
  .snip p {
    margin: 0;
  }
  .snip > :global(.lanes) {
    overflow-x: auto;
  }
  .row {
    display: flex;
    gap: 0.4rem;
  }
</style>
