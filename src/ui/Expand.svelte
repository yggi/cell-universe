<script lang="ts">
  // A picture small on its page and large on a tap (cell-universe decision 079): `peek` drawn small and inert inside
  // one button, `children` beside it as they are, and `large` in a modal sheet while open, near the whole screen, Escape
  // or the backdrop or the close button to put it back. The peek and its neighbours are not drawn while the sheet is
  // open, so a live picture runs once and a control is in one place. A `live` picture (a graph, an atlas, a face) is
  // touched where it is: drawn as it is with the same badge at its corner to open it large (decision 177), the one way
  // every picture of the app goes full screen.
  import type { Snippet } from 'svelte';
  import Glyph from './Glyph.svelte';

  let {
    open = $bindable(false),
    label,
    peek,
    large,
    head,
    children,
    expand = (l: string) => `Open ${l} large`,
    close = 'Close',
    fill = false,
    live = false,
    whole = false,
  }: {
    open?: boolean;
    /** What it is, for its sheet's heading and its buttons' names. */
    label: string;
    /** The small picture, tapped to open. */
    peek: Snippet;
    /** What the sheet holds. */
    large: Snippet;
    /** Beside the sheet's heading. */
    head?: Snippet;
    /** Beside the peek while it is small. */
    children?: Snippet;
    expand?: (label: string) => string;
    close?: string;
    /** The sheet's body is the large snippet's to lay out, edge to edge and never scrolled: it keeps its own parts in view. */
    fill?: boolean;
    /** The peek is touched where it is, its badge a button of its own; `large` is then drawn in its place while open. */
    live?: boolean;
    /** The sheet is the whole screen, edge to edge: a face played large (decision 134). */
    whole?: boolean;
  } = $props();

  let sheet = $state<HTMLDialogElement>();
  $effect(() => {
    if (!sheet) return;
    if (open && !sheet.open) sheet.showModal();
    else if (!open && sheet.open) sheet.close();
  });
</script>

<div class="expand" class:live>
  {#if live}
    <div class="peek">
      {#if !open}{@render peek()}{/if}
      <button type="button" class="badge" aria-label={expand(label)} title={expand(label)} onclick={() => (open = true)}><Glyph shape="expand" size="0.9em" /></button>
    </div>
  {:else}
    <button type="button" class="peek" aria-label={expand(label)} title={expand(label)} onclick={() => (open = true)}>
      {#if !open}<span class="inert" inert>{@render peek()}</span>{/if}
      <span class="badge" aria-hidden="true"><Glyph shape="expand" size="0.9em" /></span>
    </button>
  {/if}
  {#if !open}{@render children?.()}{/if}
</div>

<dialog bind:this={sheet} class="sheet" class:whole aria-label={label} onclose={() => (open = false)} onclick={(e) => e.target === sheet && (open = false)}>
  {#if open}
    <header>
      <h3>{label}</h3>
      {@render head?.()}
      <span class="spacer"></span>
      <button type="button" class="ghost x" aria-label={close} title={close} onclick={() => (open = false)}><Glyph shape="close" /></button>
    </header>
    <div class="body" class:fill>{@render large()}</div>
  {/if}
</dialog>

<style>
  .expand {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    min-width: 0;
  }
  .peek {
    position: relative;
    display: block;
    width: 100%;
    padding: 0;
    min-height: 0;
    border: 1px solid var(--cell-ui-line);
    border-radius: var(--cell-ui-radius);
    background: transparent;
    overflow: hidden;
    cursor: zoom-in;
    text-align: left;
    font: inherit;
    color: inherit;
  }
  /* the pictures inside are seen, not touched: the tap is the button's */
  .peek > :global(*:not(.badge)) {
    pointer-events: none;
  }
  .inert {
    display: contents;
  }
  /* a live picture: touched where it is, only its badge opens it large */
  .live {
    height: 100%;
  }
  .live > .peek {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
    border: 0;
    border-radius: 0;
    overflow: visible;
    cursor: auto;
  }
  .live > .peek > :global(*:not(.badge)) {
    flex: 1 1 auto;
    min-height: 0;
    pointer-events: auto;
  }
  .live .badge {
    z-index: 2;
    margin: 0;
    min-height: 0;
    border: 1px solid var(--cell-ui-line);
    cursor: zoom-in;
  }
  .live .badge:hover,
  .live .badge:focus-visible {
    color: var(--cell-ui-accent);
    border-color: var(--cell-ui-accent);
    opacity: 1;
  }
  .peek:hover,
  .peek:focus-visible {
    border-color: var(--cell-ui-accent);
  }
  .badge {
    position: absolute;
    top: 0.3rem;
    right: 0.3rem;
    display: inline-flex;
    padding: 0.25rem;
    border-radius: var(--cell-ui-radius);
    background: var(--cell-ui-panel);
    color: var(--cell-ui-soft);
    opacity: 0.85;
  }
  .peek:hover .badge,
  .peek:focus-visible .badge {
    color: var(--cell-ui-accent);
    opacity: 1;
  }
  .sheet {
    width: min(100vw - 2rem, 1280px);
    max-width: none;
    height: calc(100dvh - 2rem);
    max-height: none;
    padding: 0;
    border: 1px solid var(--cell-ui-line-strong);
    border-radius: var(--cell-ui-radius);
    background: var(--cell-ui-panel);
    color: var(--cell-ui-text);
    box-shadow: var(--cell-ui-shadow);
  }
  .sheet.whole {
    width: 100vw;
    height: 100dvh;
    margin: 0;
    border: 0;
    border-radius: 0;
    background: var(--cell-ui-panel);
    overscroll-behavior: contain;
  }
  .sheet[open] {
    display: flex;
    flex-direction: column;
  }
  .sheet::backdrop {
    background: rgb(0 0 0 / 55%);
  }
  header {
    display: flex;
    gap: 0.6rem;
    align-items: center;
    padding: 0.5rem 0.6rem 0.5rem 1rem;
    border-bottom: 1px solid var(--cell-ui-line);
    flex: none;
    min-width: 0;
  }
  h3 {
    margin: 0;
    font: 600 1rem var(--cell-ui-sans);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    min-width: 0;
  }
  .spacer {
    flex: 1;
  }
  .x {
    min-width: var(--cell-ui-ctl);
    min-height: var(--cell-ui-ctl);
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 1rem;
  }
  .body.fill {
    overflow: hidden;
    padding: 0;
    display: flex;
    flex-direction: column;
  }
  @media (max-width: 640px) {
    .sheet {
      width: 100vw;
      height: 100dvh;
      border-radius: 0;
      border: 0;
    }
    .body:not(.fill) {
      padding: 0.75rem;
    }
  }
</style>
