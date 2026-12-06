<script lang="ts" module>
  /** Where an audition plays: a device's output on a channel (1–16), or this browser's synth when it has no output. */
  export interface AuditionTarget {
    readonly id: string;
    readonly label: string;
    readonly output?: () => MIDIOutput | undefined;
    readonly channel?: number;
  }
</script>

<script lang="ts">
  // A sound auditioned (decision 048): each page tagged `audition` a button, a score played as it is, an event processor
  // over the chords, through a target (a synth's channel on a device, or this browser), an octave up or down. Notes only,
  // as a remote control plays (decision 020).
  import type { ItemPage } from '../core';
  import { auditionFile, auditions } from './auditions.svelte';
  import { play, timed, type Playing } from './player';
  import Icon from './Icon.svelte';

  let { targets, chosen }: { targets: readonly AuditionTarget[]; chosen?: string } = $props();

  const list = $derived(auditions());
  let picked = $state<string | undefined>();
  const target = $derived(targets.find((t) => t.id === (picked ?? chosen)) ?? targets[0]);
  let octave = $state(0);
  let playing = $state<{ page: string; p: Playing } | null>(null);
  let problem = $state('');

  async function start(page: ItemPage) {
    stop();
    problem = '';
    try {
      const file = await auditionFile(page);
      const output = target?.output?.();
      const channel = target?.channel;
      const notes = timed(file, 1, 0.5).map((n) => ({ ...n, key: Math.max(0, Math.min(127, n.key + 12 * octave)), ...(channel ? { channel: channel - 1 } : {}) }));
      const p = play(notes, output);
      playing = { page: page.name, p };
      setTimeout(() => playing?.p === p && (playing = null), p.seconds * 1000 + 500);
    } catch (e) {
      problem = e instanceof Error ? e.message : String(e);
    }
  }
  function stop() {
    playing?.p.stop();
    playing = null;
  }
  $effect(() => () => playing?.p.stop());
</script>

<section class="audition" aria-label="Audition">
  <header>
    <h4 class="label">Audition</h4>
    {#if targets.length > 1}
      <div class="which" role="radiogroup" aria-label="Through">
        {#each targets as t (t.id)}
          <button type="button" role="radio" aria-checked={t.id === target?.id} onclick={() => (picked = t.id)}>{t.label}</button>
        {/each}
      </div>
    {/if}
    <span class="octave" aria-label="Octave">
      <button type="button" class="icon" aria-label="An octave down" onclick={() => (octave = Math.max(-3, octave - 1))}><Icon name="minus" /></button>
      <span class="num">{octave > 0 ? `+${octave}` : octave} oct</span>
      <button type="button" class="icon" aria-label="An octave up" onclick={() => (octave = Math.min(3, octave + 1))}><Icon name="plus" /></button>
    </span>
  </header>
  {#if list.length}
    <div class="plays">
      {#each list as a (a.name)}
        {#if playing?.page === a.name}
          <button type="button" class="primary" onclick={stop}><Icon name="stop" />{a.title}</button>
        {:else}
          <button type="button" title={a.kind === 'processor' ? `${a.title}, over the chords` : a.title} onclick={() => start(a)}><Icon name="play" />{a.title}</button>
        {/if}
      {/each}
    </div>
  {:else}
    <p class="soft">Nothing to audition with: add the seed (in the palette, Ctrl K), or tag a score <code>audition</code>.</p>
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
  .which,
  .octave {
    display: inline-flex;
    gap: 0.25rem;
    align-items: center;
  }
  .which button[aria-checked='true'] {
    border-color: var(--accent);
    color: var(--text);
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
