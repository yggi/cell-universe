<script lang="ts">
  // The Circuit Tracks' face as the device stands (decision 045; User Guide v3 p. 15): the chosen track's knobs across the
  // top, the row of buttons, Preset, the eight track buttons and Patterns, then the chosen track's pads between their side
  // columns. The track buttons choose as the device's do, and follow the device when it says a track was chosen there;
  // the knobs and pads are webmidi's panels (`RemoteControl.faces`), every track's kept playing and following while
  // another is shown. The buttons MIDI doesn't reach are drawn idle. A synth's macros stand where its patch has them.
  import { untrack } from 'svelte';
  import { PanelView } from '@yggi/webmidi/ui/panels';
  import { FUNCTION_ROW, LEFT_COLUMN, PATTERNS, PRESET, RIGHT_COLUMN, TRACKS, patchMessages, type FaceButton, type TrackId } from '../../../core';
  import type { FaceProps } from '../face';
  import { memory } from './memory.svelte';

  let { page, channels, runtimes, onsend }: FaceProps = $props();

  const mem = $derived(memory.of(page));
  const track = $derived(TRACKS.find((t) => t.id === mem.track) ?? TRACKS[0]!);
  const synth = $derived(track.kind === 'synth' ? (track.id === 'synth1' ? 0 : 1) : null);
  const patch = $derived(synth === null ? null : mem.synths[synth]);
  const patchName = $derived(patch?.body ? String.fromCharCode(...patch.body.subarray(0, 16)).replace(/[\0\s]+$/, '') : '');

  $effect(() => memory.watch(page));

  // a synth's macros stand where what it plays has them, as it is read, loaded or edited
  $effect(() => {
    for (const s of [0, 1] as const) {
      const body = mem.synths[s].body;
      const knobs = runtimes[`synth${s + 1}-knobs`];
      const channel = channels[s ? 'synth2' : 'synth1']!;
      // the runtime's own state is read and written as it takes each message: not this effect's to follow
      if (body && knobs) untrack(() => patchMessages(body, channel).forEach((m) => knobs.receive(m)));
    }
  });

  function choose(id: TrackId): void {
    if (id === track.id) return;
    // a note held on the track left is released, as the device does
    runtimes[`${track.id}-pads`]?.silence().forEach(onsend);
    memory.choose(page, id);
  }
</script>

{#snippet idle(b: FaceButton, cls = '')}
  <div class="key idle {cls}" aria-disabled="true" title="{b.label}: not reached by MIDI">
    {#if b.legend}<span class="legend">{b.legend}</span>{/if}
    <span class="cap">{b.label}</span>
  </div>
{/snippet}

<div class="face" style:--tint={track.tint}>
  <p class="screen">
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

  <div class="band knobs">
    {#key track.id}
      {#if runtimes[`${track.id}-knobs`]}<PanelView runtime={runtimes[`${track.id}-knobs`]} bar={false} {onsend} />{/if}
    {/key}
  </div>

  <div class="row ten" aria-label="Buttons">
    {#each FUNCTION_ROW as b (b.label)}{@render idle(b)}{/each}
  </div>

  <div class="row ten" role="radiogroup" aria-label="Tracks">
    {@render idle(PRESET)}
    {#each TRACKS as t (t.id)}
      <button
        type="button"
        class="key track"
        role="radio"
        aria-checked={t.id === track.id}
        style:--own={t.tint}
        title="{t.label}, channel {channels[t.part]}"
        onclick={() => choose(t.id)}
      >
        <span class="cap">{t.label}</span>
      </button>
    {/each}
    {@render idle(PATTERNS)}
  </div>

  <div class="grid">
    <div class="side">
      {#each LEFT_COLUMN as b (b.label)}{@render idle(b, 'tall')}{/each}
    </div>
    <div class="band pads">
      {#key track.id}
        {#if runtimes[`${track.id}-pads`]}<PanelView runtime={runtimes[`${track.id}-pads`]} bar={false} {onsend} />{/if}
      {/key}
    </div>
    <div class="side">
      {#each RIGHT_COLUMN as b (b.label)}{@render idle(b, 'tall')}{/each}
    </div>
  </div>
</div>

<style>
  .face {
    --unit: var(--wm-panel-unit, 52px);
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
    padding: 0.9rem;
    border-radius: 10px;
    background: #1f2023;
    color: #e9e9ec;
    border: 1px solid color-mix(in oklab, var(--tint) 35%, #34363b);
    overflow-x: auto;
    /* webmidi's panels on the device's face */
    --wm-panel: #1f2023;
    --wm-panel-2: #2a2b2f;
    --wm-text: #e9e9ec;
    --wm-line: #3a3c42;
  }
  .screen {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem 0.8rem;
    align-items: baseline;
    margin: 0;
    min-height: 1.6rem;
  }
  .screen .label {
    color: var(--tint);
  }
  .screen .patch {
    font: 700 1rem/1.2 var(--mono);
    letter-spacing: 0.03em;
  }
  .screen .edited {
    font-size: 0.72rem;
    padding: 0.05rem 0.4rem;
    border-radius: 999px;
    color: #1f2023;
    background: var(--tint);
  }
  .screen .soft {
    color: #9a9ca3;
    font-size: 0.85rem;
  }
  .row.ten {
    display: grid;
    grid-template-columns: repeat(10, minmax(var(--unit), 1fr));
    gap: 0.4rem;
  }
  .grid {
    display: grid;
    grid-template-columns: minmax(var(--unit), 1fr) auto minmax(var(--unit), 1fr);
    gap: 0.4rem;
    align-items: stretch;
  }
  .side {
    display: grid;
    grid-template-rows: repeat(4, 1fr);
    gap: 0.4rem;
  }
  .band {
    min-width: 0;
  }
  .key {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.1rem;
    min-height: 44px;
    padding: 0.25rem 0.2rem;
    border: 1px solid #3a3c42;
    border-radius: 6px;
    background: #141517;
    color: #d6d7db;
    font: 600 0.68rem/1.1 var(--sans);
    text-align: center;
  }
  .key.tall {
    min-height: var(--unit);
  }
  .key.idle {
    opacity: 0.55;
  }
  .legend {
    font-size: 0.6rem;
    font-weight: 500;
    color: #9a9ca3;
  }
  .track {
    cursor: pointer;
    color: color-mix(in oklab, var(--own) 70%, #d6d7db);
  }
  .track:hover {
    border-color: var(--own);
  }
  .track[aria-checked='true'] {
    background: color-mix(in oklab, var(--own) 30%, #141517);
    border-color: var(--own);
    color: #fff;
    box-shadow: 0 0 10px color-mix(in oklab, var(--own) 45%, transparent);
  }
  .track:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
</style>
