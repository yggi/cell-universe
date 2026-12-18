<script lang="ts">
  // A device's face as it stands (decision 047), drawn from its driver's data (`RemoteControl.face`): a grid of areas,
  // each idle keys (there, dimmed, sending nothing), the buttons that choose what it shows, or a part, a webmidi panel
  // played and followed as any is. The parts of every choice stay alive in the remote control, so a track or a group not
  // shown still follows the device; leaving one releases what it holds, as the device does. The choice is the device's
  // page's (`chosen`), so a driver's cards, its editors and the device itself (when it says so) may make it too. A
  // driver may write the screen line (`Screen`); without one it says the choice and what it plays.
  import type { PanelRuntime } from '@yggi/webmidi/panels';
  import { PanelView } from '@yggi/webmidi/ui/panels';
  import type { Component } from 'svelte';
  import { isChoiceKey, partFor, partsOf, type DeviceFace, type DevicePage, type FaceKey } from '../../core';
  import { chosen } from './chosen.svelte';
  import type { ScreenProps } from './face';

  let {
    page,
    face,
    channels,
    runtimes,
    onsend,
    Screen,
  }: {
    page: DevicePage;
    face: DeviceFace;
    channels: Readonly<Record<string, number>>;
    runtimes: Readonly<Record<string, PanelRuntime>>;
    onsend: (data: readonly number[]) => void;
    Screen?: Component<ScreenProps>;
  } = $props();

  const choice = $derived(face.choices.find((c) => c.id === chosen.of(page, face.chosen)) ?? face.choices[0]!);
  const columns = $derived(face.columns.map((c) => (c === 'auto' ? 'auto' : `minmax(var(--unit), ${c}fr)`)).join(' '));
  const areas = $derived(face.areas.map((r) => `"${r}"`).join(' '));
  const byId = $derived(new Map(face.choices.map((c) => [c.id, c])));

  function choose(id: string): void {
    if (id === choice.id) return;
    // what the choice left holds is released, as the device does
    for (const name of partsOf(face, choice.id)) runtimes[name]?.silence().forEach(onsend);
    chosen.set(page, id);
  }
</script>

{#snippet key(k: FaceKey, tall: boolean)}
  <div class="key idle" class:tall aria-disabled="true" title="{k.label}: not reached by MIDI">
    {#if k.legend}<span class="legend">{k.legend}</span>{/if}
    <span class="cap">{k.label}</span>
  </div>
{/snippet}

<div
  class="face"
  style:--tint={choice.tint ?? face.look.accent ?? face.look.ink}
  style:--face={face.look.face}
  style:--key={face.look.key}
  style:--ink={face.look.ink}
  style:--edge={face.look.line}
  style:grid-template-columns={columns}
  style:grid-template-areas={areas}
>
  {#each Object.entries(face.cells) as [name, cell] (name)}
    <div class="area {cell.kind}" style:grid-area={name}>
      {#if cell.kind === 'screen'}
        {#if Screen}
          <Screen {page} {face} {channels} choice={choice.id} {runtimes} />
        {:else}
          <p class="screen">
            <span class="label">{choice.label}</span>{#if choice.title}<span class="soft">{choice.title}</span>{/if}
          </p>
        {/if}
      {:else if cell.kind === 'part'}
        {@const part = partFor(cell.part, choice.id)}
        {#key part}
          {#if runtimes[part]}<PanelView runtime={runtimes[part]} bar={false} {onsend} />{/if}
        {/key}
      {:else}
        <div
          class="keys"
          style:grid-template-columns="repeat({cell.columns}, minmax(var(--unit), 1fr))"
          role={cell.keys.some(isChoiceKey) ? 'radiogroup' : undefined}
          aria-label={cell.keys.some(isChoiceKey) ? 'Choose' : undefined}
        >
          {#each cell.keys as k, i (i)}
            {#if isChoiceKey(k)}
              {@const c = byId.get(k.choice)!}
              <button
                type="button"
                class="key choice"
                class:tall={cell.tall}
                role="radio"
                aria-checked={c.id === choice.id}
                style:--own={c.tint ?? face.look.accent ?? face.look.ink}
                title={c.title ?? c.label}
                onclick={() => choose(c.id)}
              >
                <span class="cap">{c.label}</span>
              </button>
            {:else}
              {@render key(k, !!cell.tall)}
            {/if}
          {/each}
        </div>
      {/if}
    </div>
  {/each}
</div>

<style>
  .face {
    --unit: var(--cell-ui-unit, 52px);
    display: grid;
    gap: 0.55rem 0.4rem;
    align-items: stretch;
    /* a face of columns as wide as what they hold stands as it is, centred, not stretched to the pane */
    justify-content: center;
    padding: 0.9rem;
    border-radius: 10px;
    background: var(--face);
    color: var(--ink);
    border: 1px solid color-mix(in oklab, var(--tint) 35%, var(--edge));
    overflow-x: auto;
    /* the panels (webmidi's, drawn by cell-ui) on the device's face */
    --cell-ui-panel: var(--face);
    --cell-ui-raise: color-mix(in oklab, var(--face) 85%, var(--ink));
    --cell-ui-text: var(--ink);
    --cell-ui-soft: color-mix(in oklab, var(--ink) 65%, var(--face));
    --cell-ui-faint: color-mix(in oklab, var(--ink) 45%, var(--face));
    --cell-ui-line: var(--edge);
  }
  .area {
    min-width: 0;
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
  .soft {
    color: color-mix(in oklab, var(--ink) 60%, var(--face));
    font-size: 0.85rem;
  }
  .keys {
    display: grid;
    gap: 0.4rem;
    height: 100%;
    align-content: stretch;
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
    border: 1px solid var(--edge);
    border-radius: 6px;
    background: var(--key);
    color: var(--ink);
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
    opacity: 0.75;
  }
  .choice {
    cursor: pointer;
    color: color-mix(in oklab, var(--own) 70%, var(--ink));
  }
  .choice:hover {
    border-color: var(--own);
  }
  .choice[aria-checked='true'] {
    background: color-mix(in oklab, var(--own) 30%, var(--key));
    border-color: var(--own);
    color: var(--ink);
    box-shadow: 0 0 10px color-mix(in oklab, var(--own) 45%, transparent);
  }
  .choice:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
</style>
