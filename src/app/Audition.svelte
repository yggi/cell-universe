<script lang="ts" module>
  /**
   * Where an audition plays: a device's output on a channel (1–16); an instrument of cells', the text of the cells page
   * that takes it, rendered in cells' worker (decision 052), with drum scores offered when it is a kit; or this
   * browser's synth when it has neither.
   */
  export interface AuditionTarget {
    readonly id: string;
    readonly label: string;
    readonly output?: () => MIDIOutput | undefined;
    readonly channel?: number;
    readonly cells?: () => Promise<string>;
    readonly drums?: boolean;
  }
</script>

<script lang="ts">
  // A sound auditioned (decision 049): each page tagged `audition` a button, a score played as it is, an event processor
  // over the chords, through a target (a synth's channel on a device, or this browser), an octave up or down. Notes only,
  // as a remote control plays (decision 020); or through an instrument of cells', rendered (decision 052).
  import { writeMidi, type ItemPage, type MidiFile } from '../core';
  import { throughOf } from '../web/cells/client';
  import { play as playWav, stop as stopWav } from './audio';
  import { auditionFile, auditions, drumAuditions } from './auditions.svelte';
  import { play, timed, type Playing } from './player';
  import Icon from './Icon.svelte';

  let { targets, chosen }: { targets: readonly AuditionTarget[]; chosen?: string } = $props();

  let picked = $state<string | undefined>();
  const target = $derived(targets.find((t) => t.id === (picked ?? chosen)) ?? targets[0]);
  const list = $derived(target?.drums ? drumAuditions() : auditions());
  let octave = $state(0);
  let playing = $state<{ page: string; p: Pick<Playing, 'stop'> } | null>(null);
  let rendering = $state<string | null>(null);
  let problem = $state('');

  /** A score's notes an octave moved (drums kept on their keys), written as a MIDI file for cells to read. */
  const fileFor = (file: MidiFile): Uint8Array =>
    writeMidi({
      ppq: file.ppq,
      ...(file.tempos[0] ? { micros: file.tempos[0].micros } : {}),
      notes: file.notes.map((n) => (n.channel === 9 ? n : { ...n, key: Math.max(0, Math.min(127, n.key + 12 * octave)) })),
      end: file.end,
    });

  async function start(page: ItemPage) {
    stop();
    problem = '';
    try {
      const file = await auditionFile(page);
      if (target?.cells) {
        rendering = page.name;
        const r = await throughOf(fileFor(file), await target.cells());
        if (rendering !== page.name) return;
        rendering = null;
        await playWav(r.wav);
        const p = { stop: stopWav };
        playing = { page: page.name, p };
        setTimeout(() => playing?.p === p && (playing = null), r.seconds * 1000 + 300);
        return;
      }
      const output = target?.output?.();
      const channel = target?.channel;
      const notes = timed(file, 1, 0.5).map((n) => ({ ...n, key: Math.max(0, Math.min(127, n.key + 12 * octave)), ...(channel ? { channel: channel - 1 } : {}) }));
      const p = play(notes, output);
      playing = { page: page.name, p };
      setTimeout(() => playing?.p === p && (playing = null), p.seconds * 1000 + 500);
    } catch (e) {
      rendering = null;
      problem = e instanceof Error ? e.message : String(e);
    }
  }
  function stop() {
    playing?.p.stop();
    playing = null;
    rendering = null;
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
        {#if rendering === a.name}
          <button type="button" class="primary" onclick={stop} aria-busy="true"><Icon name="stop" />{a.title}…</button>
        {:else if playing?.page === a.name}
          <button type="button" class="primary" onclick={stop}><Icon name="stop" />{a.title}</button>
        {:else}
          <button type="button" title={a.kind === 'processor' ? `${a.title}, over the chords` : a.title} onclick={() => start(a)}><Icon name="play" />{a.title}</button>
        {/if}
      {/each}
    </div>
  {:else}
    <p class="soft">
      Nothing to audition with: add the seed (in the palette, Ctrl K), or tag a score {#if target?.drums}<code>drums</code>{:else}<code>audition</code>{/if}.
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
