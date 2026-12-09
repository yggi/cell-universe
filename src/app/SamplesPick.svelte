<script lang="ts">
  // How an instrument of cells is sampled (decision 128), a dialog of the app's own kind drawn in the ui layer's
  // `Dialogs`: its lowest and highest notes, every how many semitones, how long each is held and rings, how hard; the
  // count and length beside the buttons, and a spread over its bounds refused with why.
  import { noteName, sampleKeys, spreadProblem, spreadSeconds, type SampleSpread } from '../core';
  import type { Take } from '../ui/Dialogs.svelte';
  import NumberField from '../ui/NumberField.svelte';
  import type { SamplesOptions } from './samples.svelte';

  let { o, take }: { o: SamplesOptions; take: Take } = $props();

  // (the dialog's own copy, seeded once from what it was given)
  let s = $state<{ -readonly [K in keyof SampleSpread]: SampleSpread[K] }>({ ...(() => o.spread)() });
  const problem = $derived(spreadProblem(s));
  const keys = $derived(sampleKeys(s));
  $effect(() => take($state.snapshot(s), !problem, problem ?? `${keys.length} notes, ${Math.round(spreadSeconds(s))} s`));
</script>

<div class="spread">
  <span class="l">Lowest</span>
  <NumberField label="Lowest note" min={0} max={127} value={s.lo} onchange={(v) => (s.lo = v)} />
  <span class="soft">{noteName(s.lo)}</span>
  <span class="l">Highest</span>
  <NumberField label="Highest note" min={0} max={127} value={s.hi} onchange={(v) => (s.hi = v)} />
  <span class="soft">{noteName(s.hi)}</span>
  <span class="l">Every</span>
  <NumberField label="Step" min={1} max={24} value={s.step} onchange={(v) => (s.step = v)} />
  <span class="soft">semitones</span>
  <span class="l">Held</span>
  <NumberField label="Held" min={0.05} max={10} step={0.05} nudge={0.5} value={s.seconds} onchange={(v) => (s.seconds = v)} />
  <span class="soft">s</span>
  <span class="l">Tail</span>
  <NumberField label="Tail" min={0} max={10} step={0.05} nudge={0.5} value={s.tail} onchange={(v) => (s.tail = v)} />
  <span class="soft">s</span>
  <span class="l">Velocity</span>
  <NumberField label="Velocity" min={1} max={127} value={s.velocity} onchange={(v) => (s.velocity = v)} />
  <span></span>
</div>
<p class="soft keys" aria-label="Notes rendered">
  {o.range ? `Its range is ${noteName(o.range.lo)}–${noteName(o.range.hi)}. ` : ''}{keys.length ? keys.map(noteName).join(' ') : 'No notes.'}
</p>

<style>
  .spread {
    display: grid;
    grid-template-columns: auto minmax(0, 9rem) auto;
    gap: 6px 10px;
    align-items: center;
  }
  .l,
  .soft {
    color: var(--soft);
  }
  .keys {
    margin: 12px 0 0;
    font-size: 0.85em;
    overflow-wrap: anywhere;
  }
</style>
