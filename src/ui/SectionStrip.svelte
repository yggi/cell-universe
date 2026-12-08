<script lang="ts">
  // The toggle strip under the pictures (cell-universe decision 100): each section between two marks a cell on the pictures' view, a
  // tap turning it on (a slice, its number and name) or off (dead, left out of every slice). Seconds throughout.
  import { timeScale } from './scale';

  let {
    view,
    sections,
    selected,
    ontoggle,
  }: {
    view: readonly [number, number];
    sections: readonly { readonly from: number; readonly to: number; readonly on: boolean; readonly slice?: number; readonly name?: string }[];
    /** The section of the slice chosen. */
    selected?: number | undefined;
    ontoggle: (i: number) => void;
  } = $props();

  let width = $state(1);
  const scale = $derived(timeScale(view, width));
  const px = (t: number) => scale.px(t);
  const cells = $derived(
    sections.map((s, i) => {
      const a = Math.max(0, px(s.from));
      const b = Math.min(width, px(s.to));
      return { ...s, i, a, w: b - a };
    }),
  );
</script>

<div class="strip" bind:clientWidth={width} role="group" aria-label="Sections: each a slice or dead">
  {#each cells as c (c.i)}
    {#if c.w > 0}
      <button
        type="button"
        class="cell"
        class:on={c.on}
        class:sel={selected === c.i}
        style:left="{c.a}px"
        style:width="{c.w}px"
        aria-pressed={c.on}
        aria-label={c.on ? `Slice ${c.slice}${c.name ? `, ${c.name}` : ''}: tap to leave it out` : 'Dead: tap to make it a slice'}
        title={c.on ? `${c.name ?? `Slice ${c.slice}`}: tap to leave it out` : 'Dead: tap to make it a slice'}
        onclick={() => ontoggle(c.i)}
      >
        {#if c.w > 18}
          {#if c.on}<b>{c.slice}</b>{#if c.w > 70 && c.name}<span class="nm">{c.name}</span>{/if}{:else if c.w > 40}<span class="off">off</span>{/if}
        {/if}
      </button>
    {/if}
  {/each}
</div>

<style>
  .strip {
    position: relative;
    height: 100%;
    overflow: hidden;
    border-top: 1px solid var(--cell-ui-line);
    background: var(--cell-ui-field);
  }
  .cell {
    position: absolute;
    top: 2px;
    bottom: 2px;
    min-height: 0;
    min-width: 0;
    padding: 0 6px;
    display: flex;
    align-items: center;
    gap: 6px;
    overflow: hidden;
    white-space: nowrap;
    border: 0;
    border-left: 1px solid var(--cell-ui-field);
    border-right: 1px solid var(--cell-ui-field);
    border-radius: 3px;
    font: 600 11px/1 var(--cell-ui-mono);
    color: var(--cell-ui-faint);
    background: repeating-linear-gradient(-45deg, var(--cell-ui-hover) 0 5px, transparent 5px 10px);
    cursor: pointer;
  }
  .cell.on {
    color: var(--cell-ui-text);
    background: color-mix(in srgb, var(--cell-ui-cool) 26%, var(--cell-ui-field));
  }
  .cell.on b {
    color: var(--cell-ui-cool);
  }
  .cell.sel {
    box-shadow: inset 0 0 0 2px var(--cell-ui-cool);
  }
  .nm {
    overflow: hidden;
    text-overflow: ellipsis;
    font-family: var(--cell-ui-sans);
    font-weight: 550;
  }
  .off {
    text-transform: uppercase;
    letter-spacing: 0.06em;
    font-size: 9.5px;
  }
  .cell:focus-visible {
    outline: 2px solid var(--cell-ui-accent);
    outline-offset: -2px;
  }
</style>
