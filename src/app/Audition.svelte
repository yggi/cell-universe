<script lang="ts" module>
  export type { AuditionTarget } from './targets.svelte';
</script>

<script lang="ts">
  // A sound auditioned (decision 049): on an instrument's or a device's page, the pages tagged `audition` each a button,
  // a score played as it is, an event processor over the chords, every part on the voice chosen (a synth's channel, a
  // group of pads, an instrument of cells', this browser; decision 068), moved by an interval: a performance of one
  // voice (decision 069), as the app's one playback with its loop and readhead (decision 067). Notes only (decision 020).
  import { TRANSPOSE_STEPS, intervalName, scorePartsOf, type ItemPage } from '../core';
  import Transpose from '../ui/Transpose.svelte';
  import { auditionFile, auditions, drumAuditions } from './auditions.svelte';
  import { allOn, perform } from './perform.svelte';
  import { playback } from './playback.svelte';
  import Readhead from './Readhead.svelte';
  import TargetPicker from './TargetPicker.svelte';
  import { chosen as kept, takesDrums, type AuditionTarget } from './targets.svelte';
  import Icon from './Icon.svelte';

  let { targets, chosen }: { targets: readonly AuditionTarget[]; chosen?: string } = $props();

  let picked = $state<string | undefined>();
  const target = $derived(targets.find((t) => t.id === (picked ?? chosen)) ?? targets[0]);
  const list = $derived(target && takesDrums(target) ? drumAuditions() : auditions());
  let transpose = $state(0);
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
      await perform(file, { ...allOn(scorePartsOf(file), target, transpose), loop: playback.loop }, { key: key(page), title: page.title, page: page.name });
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
    <Transpose compact value={transpose} steps={TRANSPOSE_STEPS} name={intervalName} label="Transpose" onchange={(v) => (transpose = v)} />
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
  button[aria-pressed='true'] {
    border-color: var(--accent);
    color: var(--accent);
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
