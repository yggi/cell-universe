<script lang="ts">
  // Proposed for the ui layer (2026-12-13): one thing as a line that opens into a card in place, the pill and the card of
  // one component. Its line: a picture, a title (never squeezed: it takes the room first and is cut last), a word on what it
  // is, a few facts, how it stands, one action and the chevron. Open, the same line heads a card whose body is the
  // caller's. A devices view's device, a setup table's row (rule 7 of the site's structure), a check's tier and a
  // probe's finding would all be this. Drawn dashed in the mockups: it is new.
  import type { Snippet } from 'svelte';
  import Glyph from '../../src/ui/Glyph.svelte';

  let {
    title,
    sub,
    open = $bindable(false),
    fresh = false,
    dim = false,
    picture,
    facts,
    status,
    action,
    children,
  }: {
    title: string;
    /** What it is, faint after the title; the first to go as the line narrows. */
    sub?: string | undefined;
    open?: boolean;
    /** Seen, not kept: drawn dashed. */
    fresh?: boolean;
    /** Kept, not seen: drawn greyed. */
    dim?: boolean;
    picture?: Snippet;
    facts?: Snippet;
    status?: Snippet;
    action?: Snippet;
    children?: Snippet;
  } = $props();
</script>

<article class="fold" class:open class:fresh class:dim aria-label={title}>
  <div class="line">
    <button type="button" class="toggle" aria-expanded={open} onclick={() => (open = !open)}>
      <span class="chev" class:down={open}><Glyph shape="chevron" size="0.8em" /></span>
      {#if picture}<span class="pic">{@render picture()}</span>{/if}
      <span class="name">
        <span class="t">{title}</span>{#if sub}<span class="sub">{sub}</span>{/if}
      </span>
    </button>
    {#if facts}<span class="facts">{@render facts()}</span>{/if}
    {#if status}<span class="status">{@render status()}</span>{/if}
    {#if action}<span class="act">{@render action()}</span>{/if}
  </div>
  {#if open && children}<div class="body">{@render children()}</div>{/if}
</article>

<style>
  .fold {
    border: 1px dashed var(--accent);
    background: var(--panel);
    min-width: 0;
    container-type: inline-size;
  }
  .fold.fresh {
    border-color: var(--line-strong);
  }
  .fold.dim .line {
    opacity: 0.6;
  }
  .line {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.45rem 0.7rem 0.45rem 0.4rem;
    min-height: 2.75rem;
    min-width: 0;
  }
  .toggle {
    all: unset;
    cursor: pointer;
    display: flex;
    align-items: center;
    gap: 0.6rem;
    flex: 1 1 14rem;
    min-width: 9rem;
  }
  .chev {
    display: inline-grid;
    color: var(--faint);
    transition: transform 0.15s;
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
    gap: 0.6rem;
    min-width: 0;
  }
  .t {
    font-weight: 600;
    white-space: nowrap;
    flex: none;
  }
  .sub {
    color: var(--faint);
    font-size: 0.8rem;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    min-width: 0;
  }
  .facts {
    flex: 0 2 auto;
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    font-size: 0.8rem;
    color: var(--soft);
  }
  .status,
  .act {
    flex: none;
    display: inline-flex;
    gap: 0.4rem;
    align-items: center;
  }
  .body {
    border-top: 1px solid var(--line);
    padding: 0.9rem 1rem 1rem;
    display: grid;
    gap: 0.9rem;
  }
  @container (max-width: 40rem) {
    .facts {
      display: none;
    }
  }
  @container (max-width: 28rem) {
    .sub {
      display: none;
    }
  }
</style>
