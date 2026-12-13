<script lang="ts">
  // One thing as a line that opens into its card in place (cell-universe decision 158): the pill and the card of one
  // component. Its line: a chevron, a picture, a title that takes its room first and is cut last, a word on what it is,
  // a few facts, how it stands, and what it does; the facts go first as it narrows, then the word. Open, the same line
  // heads a card whose body is the caller's. `fresh` draws it dashed (seen, not kept), `dim` greyed (not here). A
  // devices view's device, a probe's plan and each of its findings are this.
  import type { Snippet } from 'svelte';
  import Glyph from './Glyph.svelte';

  let {
    title,
    sub,
    open = $bindable(false),
    fresh = false,
    dim = false,
    label,
    picture,
    facts,
    status,
    action,
    children,
  }: {
    title: string;
    /** What it is, faint after the title; the first to go as the line narrows past its facts. */
    sub?: string | undefined;
    open?: boolean;
    /** Seen, not kept: drawn dashed. */
    fresh?: boolean;
    /** Kept, not here: its line greyed. */
    dim?: boolean;
    /** Its name for a reader, where the title alone would not say it. */
    label?: string | undefined;
    picture?: Snippet | undefined;
    /** A line of what it is doing now, cut to its room. */
    facts?: Snippet | undefined;
    /** How it stands (a Pill). */
    status?: Snippet | undefined;
    /** What it does, at the line's end. */
    action?: Snippet | undefined;
    /** Its card's body, drawn while it is open; without one the line does not open. */
    children?: Snippet | undefined;
  } = $props();
</script>

<article class="cell-ui-fold" class:open class:fresh class:dim aria-label={label ?? title}>
  <div class="line">
    {#if children}
      <button type="button" class="toggle" aria-expanded={open} onclick={() => (open = !open)}>
        <span class="chev" class:down={open}><Glyph shape="chevron" size="0.8em" /></span>
        {#if picture}<span class="pic">{@render picture()}</span>{/if}
        <span class="name">
          <span class="t">{title}</span>{#if sub}<span class="sub">{sub}</span>{/if}
        </span>
      </button>
    {:else}
      <span class="toggle still">
        <span class="chev"></span>
        {#if picture}<span class="pic">{@render picture()}</span>{/if}
        <span class="name">
          <span class="t">{title}</span>{#if sub}<span class="sub">{sub}</span>{/if}
        </span>
      </span>
    {/if}
    {#if facts}<span class="facts">{@render facts()}</span>{/if}
    {#if status}<span class="status">{@render status()}</span>{/if}
    {#if action}<span class="act">{@render action()}</span>{/if}
  </div>
  {#if open && children}<div class="body">{@render children()}</div>{/if}
</article>

<style>
  .cell-ui-fold {
    border: 1px solid var(--cell-ui-line);
    border-radius: var(--cell-ui-radius);
    background: var(--cell-ui-panel);
    min-width: 0;
    container-type: inline-size;
  }
  .fresh {
    border-style: dashed;
    border-color: var(--cell-ui-line-strong);
  }
  .dim .line {
    opacity: 0.6;
  }
  .line {
    display: flex;
    align-items: center;
    gap: var(--cell-ui-space-4);
    padding: var(--cell-ui-space-2) var(--cell-ui-space-4) var(--cell-ui-space-2) var(--cell-ui-space-2);
    min-height: 2.75rem;
    min-width: 0;
  }
  .toggle {
    all: unset;
    cursor: pointer;
    display: flex;
    align-items: center;
    gap: var(--cell-ui-space-3);
    flex: 1 1 auto;
    min-width: 8rem;
    border-radius: var(--cell-ui-radius);
  }
  .toggle.still {
    cursor: default;
  }
  .toggle:focus-visible {
    outline: 2px solid var(--cell-ui-accent);
    outline-offset: 2px;
  }
  .chev {
    display: inline-grid;
    width: 0.8em;
    color: var(--cell-ui-faint);
    transition: transform 0.15s var(--cell-ui-ease);
  }
  .chev.down {
    transform: rotate(90deg);
  }
  .pic {
    display: inline-grid;
    flex: none;
  }
  .name {
    display: flex;
    align-items: baseline;
    gap: var(--cell-ui-space-3);
    min-width: 0;
    overflow: hidden;
  }
  .t {
    font-weight: 600;
    color: var(--cell-ui-text);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    flex: none;
    max-width: 100%;
  }
  .sub {
    color: var(--cell-ui-faint);
    font-size: 0.8rem;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    flex: 0 1000 auto;
    min-width: 0;
  }
  .facts {
    flex: 0 0 auto;
    max-width: 45%;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.8rem;
    color: var(--cell-ui-soft);
  }
  .status,
  .act {
    flex: none;
    display: inline-flex;
    gap: var(--cell-ui-space-2);
    align-items: center;
  }
  /* how it stands gives way before the title: a long line of words is cut, a pill never is */
  .status {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
  }
  .status > :global(*) {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .body {
    border-top: 1px solid var(--cell-ui-line);
    padding: var(--cell-ui-space-4) var(--cell-ui-space-5) var(--cell-ui-space-5);
    display: grid;
    gap: var(--cell-ui-space-4);
    min-width: 0;
  }
  @container (max-width: 30rem) {
    .facts {
      display: none;
    }
  }
  @container (max-width: 22rem) {
    .sub {
      display: none;
    }
  }
</style>
