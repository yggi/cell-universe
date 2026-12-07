<script lang="ts">
  // What is heard, seen (decision 067, in the audio tab since 076): a picture (a level, a scope, a spectrum, a waterfall,
  // a tuner) of the app's output or of a device's audio input, where a device's own sound comes back. Listened to only
  // while it is shown: opened with the tab, let go when the tab closes.
  import { LevelMeter, Scope, Spectrum, Tuner, Waterfall } from '@yggi/cell-ui/widgets';
  import { onMount } from 'svelte';
  import { listen, listenable, VIEWS, type ListenView } from '../listen.svelte';
  import { pictures } from '../pictures.svelte';
  import { playback } from '../playback.svelte';

  const NAMES: Record<ListenView, string> = { level: 'Level', scope: 'Scope', spectrum: 'Spectrum', waterfall: 'Waterfall', tuner: 'Tuner' };
  const sources = $derived(listenable());
  onMount(() => {
    void listen.open(listen.guess());
    return () => listen.close();
  });
</script>

<div class="switch" role="radiogroup" aria-label="Seen from">
  <button type="button" role="radio" aria-checked={listen.source === ''} onclick={() => void listen.open('')}>The app's output</button>
  {#each sources as p (p.name)}
    <button
      type="button"
      role="radio"
      aria-checked={listen.source === p.name}
      title="{p.title}'s audio input, where its own sound comes back"
      onclick={() => void listen.open(p.name)}
    >
      {p.title}
    </button>
  {/each}
</div>
<div class="switch" role="radiogroup" aria-label="Picture">
  {#each VIEWS as v (v)}<button type="button" role="radio" aria-checked={listen.view === v} onclick={() => listen.setView(v)}>{NAMES[v]}</button>{/each}
</div>
<div class="picture">
  {#if listen.tap}
    {#key `${listen.source}:${listen.view}`}
      {#if listen.view === 'level'}<LevelMeter tap={listen.tap} look={pictures.tube} label="The level of what is heard" />
      {:else if listen.view === 'scope'}<Scope tap={listen.tap} look={pictures.tube} ms={20} label="What is heard, as a scope" />
      {:else if listen.view === 'spectrum'}<Spectrum tap={listen.tap} look={pictures.tube} pitch={pictures.byPitch} label="The spectrum of what is heard" />
      {:else if listen.view === 'waterfall'}<Waterfall
          tap={listen.tap}
          look={pictures.look}
          colour={pictures.byPitch ? 'pitch' : 'ramp'}
          seconds={6}
          label="The last 6 seconds of what is heard"
        />
      {:else}<Tuner tap={listen.tap} look={pictures.look} a4={pictures.a4} band={pictures.inTune} label="The tuning of what is heard" />{/if}
    {/key}
  {:else if !listen.problem}<p class="soft small">Opening…</p>{/if}
</div>
{#if listen.problem}<p class="warn small">{listen.problem}</p>{/if}
{#if playback.now?.kind === 'notes' || playback.now?.kind === 'performance'}
  <p class="soft small">Notes sent to a device sound there; see them here from its audio input, where it comes back into the computer.</p>
{/if}

<style>
  .switch {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
    margin-bottom: 0.4rem;
  }
  .switch button {
    min-height: 1.7rem;
    padding: 0 0.45rem;
    font-size: 0.8rem;
  }
  .switch button[aria-checked='true'] {
    border-color: var(--accent);
    color: var(--accent);
  }
  .picture {
    height: 160px;
    margin: 0.2rem 0 0.4rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .picture > :global(*) {
    width: 100%;
    height: 100%;
  }
</style>
