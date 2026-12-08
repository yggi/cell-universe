<script lang="ts">
  // The tags a recording's features suggest, under its own (decision 033): each a chip that adds it, its reason on
  // hover and in the list below; Add all takes the measures and leaves the guesses. Measured in a worker. With them the
  // titles and the tags of its name the naming engine suggests (decision 084), a title taken by a tap with an Undo.
  import type { Features, ItemPage } from '../core';
  import { suggestFor } from '../core';
  import { addTags, retitle } from './pages.svelte';
  import { session } from './session.svelte';
  import { featuresFor, freshOf, isGuess } from './suggest.svelte';
  import { dbWord } from '../ui/levels';

  let { page }: { page: ItemPage } = $props();
  let features = $state.raw<Features | undefined | null>(null);
  $effect(() => {
    const p = page;
    features = null;
    void featuresFor(p).then((f) => p === page && (features = f));
  });
  const both = $derived(features ? suggestFor(features, { title: page.title, taken: [...(session.library?.pages.values() ?? [])].map((p) => p.title) }) : { names: [], tags: [] });
  const fresh = $derived(features ? freshOf(page, both.tags) : []);
  const names = $derived(both.names.filter((n) => n.title !== page.title).slice(0, 3));
  const add = (tags: string[]) => addTags([{ page, tags }]);
  const db = (v: number) => `${dbWord(v)} dB`;
</script>

<div class="suggest" aria-label="Suggested tags">
  {#if features === null}
    <p class="soft small">Measuring…</p>
  {:else if features === undefined}
    <p class="soft small">Its file couldn't be measured.</p>
  {:else}
    {#if names.length}
      <div class="chips">
        <span class="label">Title</span>
        {#each names as n (n.title)}
          <button class="chip name" title={n.why} disabled={session.busy} onclick={() => retitle(page, n.title)}>{n.title}</button>
        {/each}
      </div>
    {/if}
    {#if fresh.length}
      <div class="chips">
        <span class="label">Suggested</span>
        {#each fresh as s (s.tag)}
          <button class="chip" class:guess={isGuess(s)} title={s.why} disabled={session.busy} onclick={() => add([s.tag])}>+ {s.tag}</button>
        {/each}
        {#if fresh.some((s) => !isGuess(s))}
          <button class="ghost all" disabled={session.busy} onclick={() => add(fresh.filter((s) => !isGuess(s)).map((s) => s.tag))}>Add all</button>
        {/if}
      </div>
    {:else}
      <p class="soft small">Its tags already say what its sound suggests.</p>
    {/if}
    <details>
      <summary class="soft small">Measured</summary>
      <dl>
        <dt>Level</dt>
        <dd>peak {db(features.peakDb)}FS, {db(features.loudnessDb)} RMS{features.clips ? `, ${features.clips} clips` : ''}</dd>
        <dt>Envelope</dt>
        <dd>
          loudest at {features.attackMs} ms, {features.fallDb >= 0.5 ? `−${features.fallDb.toFixed(0)} dB` : 'no fall'} in 500 ms, {Math.round(features.sustain * 100)} % held
        </dd>
        <dt>Spectrum</dt>
        <dd>centred at {Math.round(features.centroidHz)} Hz, flatness {features.flatness.toFixed(2)}, {Math.round(features.lowShare * 100)} % under 150 Hz</dd>
        <dt>Pitch</dt>
        <dd>{features.pitchHz ? `${features.pitchHz.toFixed(1)} Hz` : 'none clear'}</dd>
      </dl>
      {#if fresh.length}
        <ul>
          {#each fresh as s (s.tag)}<li><b>{s.tag}</b>: {s.why}</li>{/each}
        </ul>
      {/if}
    </details>
  {/if}
</div>

<style>
  .suggest {
    margin-top: 0.5rem;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
    align-items: center;
  }
  .label {
    font-size: 0.7rem;
    color: var(--soft);
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  .chip {
    min-height: 0;
    padding: 0.1rem 0.45rem;
    font-size: 0.75rem;
    border: 1px dashed var(--look);
    color: var(--look);
    background: none;
    border-radius: 2px;
  }
  .chip.name {
    border-style: solid;
    border-color: var(--line-strong);
    color: var(--text);
  }
  .chips + .chips {
    margin-top: 0.35rem;
  }
  .chip.guess {
    border-color: var(--line-strong);
    color: var(--soft);
  }
  .all {
    min-height: 0;
    font-size: 0.75rem;
  }
  .small {
    font-size: 0.8rem;
    margin: 0.3rem 0 0;
  }
  .soft {
    color: var(--soft);
  }
  details {
    margin-top: 0.4rem;
  }
  summary {
    cursor: pointer;
  }
  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 0.15rem 0.6rem;
    font-size: 0.8rem;
    margin: 0.4rem 0;
  }
  dt {
    color: var(--soft);
  }
  dd {
    margin: 0;
    font-variant-numeric: tabular-nums;
  }
  ul {
    margin: 0.3rem 0 0;
    padding-left: 1rem;
    font-size: 0.8rem;
  }
</style>
