<script lang="ts">
  // The Circuit Tracks' screen line on its face (decisions 045 and 047): the track chosen, its channel and, on a synth, the
  // patch it plays and whether it was edited. It also keeps the face's synth knobs where what each synth plays has its
  // macros, as it is read, loaded or edited, and listens for what the device says (a track chosen there, a knob turned).
  import { untrack } from 'svelte';
  import { patchMessages, trackOf } from '../../../core';
  import type { ScreenProps } from '../face';
  import { memory } from './memory.svelte';

  let { page, channels, choice, runtimes }: ScreenProps = $props();

  const mem = $derived(memory.of(page));
  const track = $derived(trackOf(choice));
  const synth = $derived(track?.kind === 'synth' ? (track.id === 'synth1' ? 0 : 1) : null);
  const patch = $derived(synth === null ? null : mem.synths[synth]);
  const patchName = $derived(patch?.body ? String.fromCharCode(...patch.body.subarray(0, 16)).replace(/[\0\s]+$/, '') : '');

  $effect(() => memory.watch(page));

  // a synth's macros stand where what it plays has them
  $effect(() => {
    for (const s of [0, 1] as const) {
      const body = mem.synths[s].body;
      const knobs = runtimes[`synth${s + 1}-knobs`];
      const channel = channels[s ? 'synth2' : 'synth1']!;
      // the runtime's own state is read and written as it takes each message: not this effect's to follow
      if (body && knobs) untrack(() => patchMessages(body, channel).forEach((m) => knobs.receive(m)));
    }
  });
</script>

{#if track}
  <p class="screen" style:--own={track.tint}>
    <span class="label">{track.label}</span>
    <span class="num">CH {channels[track.part]}</span>
    {#if patch}
      <span class="patch">{patchName || '—'}</span>{#if patch.edited}<span class="edited">edited</span>{/if}
    {:else if track.kind === 'midi'}
      <span class="soft">notes on its channel, for the gear it sequences</span>
    {:else}
      <span class="soft">its parameters on the knobs, the four drums on the pads</span>
    {/if}
  </p>
{/if}

<style>
  .screen {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem 0.8rem;
    align-items: baseline;
    margin: 0;
    min-height: 1.6rem;
  }
  .label {
    color: var(--own);
  }
  .patch {
    font: 700 1rem/1.2 var(--mono);
    letter-spacing: 0.03em;
  }
  .edited {
    font-size: 0.72rem;
    padding: 0.05rem 0.4rem;
    border-radius: 999px;
    color: #1f2023;
    background: var(--own);
  }
  .soft {
    color: #9a9ca3;
    font-size: 0.85rem;
  }
</style>
