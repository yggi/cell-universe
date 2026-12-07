<script lang="ts" module>
  export type { AuditionTarget } from './targets.svelte';
</script>

<script lang="ts">
  // A sound auditioned (decision 049): each page tagged `audition` a button, a score played as it is, an event processor
  // over the chords, through a target chosen by device (a synth's channel, a group of pads, an instrument of cells', this
  // browser, decision 068), an octave up or down, as the app's one playback with its loop and readhead (decision 067).
  // Notes only, as a remote control plays (decision 020).
  import type { ItemPage } from '../core';
  import { auditionFile, auditions, drumAuditions } from './auditions.svelte';
  import { playback } from './playback.svelte';
  import Readhead from './Readhead.svelte';
  import TargetPicker from './TargetPicker.svelte';
  import { chosen as kept, takesDrums, type AuditionTarget } from './targets.svelte';
  import { playThrough } from './through';
  import Icon from './Icon.svelte';

  // `plays`: the pages offered, in place of the library's auditions (a score's or a processor's own page)
  let { targets, chosen, plays }: { targets: readonly AuditionTarget[]; chosen?: string; plays?: readonly ItemPage[] } = $props();

  let picked = $state<string | undefined>();
  const target = $derived(targets.find((t) => t.id === (picked ?? chosen)) ?? targets[0]);
  const list = $derived(plays ?? (target && takesDrums(target) ? drumAuditions() : auditions()));
  let octave = $state(0);
  let problem = $state('');
  const key = (page: ItemPage) => `audition:${page.name}`;

  function choose(t: AuditionTarget) {
    picked = t.id;
    kept.choose(t);
  }

  async function start(page: ItemPage) {
    problem = '';
    if (!target) return;
    try {
      playback.prepare(key(page));
      const file = await auditionFile(page);
      if (playback.preparing !== key(page)) return; // stopped while its notes were made
      await playThrough(file, target, { key: key(page), title: page.title, page: page.name, octave });
    } catch (e) {
      playback.prepare(null);
      problem = e instanceof Error ? e.message : String(e);
    }
  }
</script>

<section class="audition" aria-label="Audition">
  <header>
    <h4 class="label">Audition</h4>
    {#if targets.length}<TargetPicker {targets} chosen={target} onchoose={choose} />{/if}
    <span class="octave" aria-label="Octave">
      <button type="button" class="icon" aria-label="An octave down" onclick={() => (octave = Math.max(-3, octave - 1))}><Icon name="minus" /></button>
      <span class="num">{octave > 0 ? `+${octave}` : octave} oct</span>
      <button type="button" class="icon" aria-label="An octave up" onclick={() => (octave = Math.min(3, octave + 1))}><Icon name="plus" /></button>
    </span>
    <button
      type="button"
      class="icon"
      aria-label="Loop"
      aria-pressed={playback.loop}
      title="Loop: what plays comes round at its end"
      onclick={() => playback.setLoop(!playback.loop)}
    >
      <Icon name="loop" />
    </button>
  </header>
  {#if list.length}
    <div class="plays">
      {#each list as a (a.name)}
        {#if playback.preparing === key(a)}
          <button type="button" class="primary" onclick={() => playback.stop()} aria-busy="true"><Icon name="stop" />{a.title}…</button>
        {:else if playback.playing(key(a))}
          <button type="button" class="primary" onclick={() => playback.stop()}><Icon name="stop" />{a.title}</button>
        {:else}
          <button type="button" title={a.kind === 'processor' ? `${a.title}, over the chords` : a.title} onclick={() => start(a)}><Icon name="play" />{a.title}</button>
        {/if}
      {/each}
    </div>
    {#if list.some((a) => playback.playing(key(a)))}<Readhead />{/if}
  {:else}
    <p class="soft">
      Nothing to audition with: add the seed (in the palette, Ctrl K), or tag a score {#if target && takesDrums(target)}<code>drums</code>{:else}<code>audition</code>{/if}.
    </p>
  {/if}
  {#if problem}<p class="warn">{problem}</p>{/if}
</section>

<style>
  .audition {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    padding-top: 0.8rem;
    border-top: 1px solid var(--line);
  }
  header,
  .plays {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 1rem;
    align-items: center;
  }
  .plays {
    gap: 0.4rem;
  }
  h4 {
    margin: 0;
  }
  .octave {
    display: inline-flex;
    gap: 0.25rem;
    align-items: center;
  }
  button[aria-pressed='true'] {
    border-color: var(--accent);
    color: var(--accent);
  }
  .num {
    min-width: 3.5rem;
    text-align: center;
    font-variant-numeric: tabular-nums;
  }
  .soft {
    color: var(--soft);
    margin: 0;
  }
  .warn {
    color: var(--warn);
    margin: 0;
  }
</style>
