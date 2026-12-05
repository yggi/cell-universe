<script lang="ts">
  // A kind's pages: the tree on one side, the page open on the other; on a tablet or a phone, the page slides over the
  // list as a sheet, a native dialog (Escape or a tap beside it closes it).
  import type { LibraryPage } from '../core';
  import Detail from './Detail.svelte';
  import { sheet } from './layout.svelte';
  import PageList from './PageList.svelte';
  import { route } from './route.svelte';
  import { session } from './session.svelte';

  let { kinds, intro = '', empty = 'Nothing here yet.' }: { kinds: readonly LibraryPage['kind'][]; intro?: string; empty?: string } = $props();

  const pages = $derived(session.library ? [...session.library.pages.values()].filter((p) => kinds.includes(p.kind)) : []);
  const open = $derived(route.page ? (session.library?.pages.get(route.page) ?? null) : null);
  let dialog = $state<HTMLDialogElement>();

  $effect(() => {
    if (!dialog) return;
    if (open && sheet.current && !dialog.open) dialog.showModal();
    else if ((!open || !sheet.current) && dialog.open) dialog.close();
  });
  const close = () => route.go(route.view);
</script>

<div class="browser" class:sheeted={sheet.current}>
  <div class="side">
    {#if intro}<p class="soft">{intro}</p>{/if}
    <PageList {pages} {empty} selected={open?.name ?? null} onpick={(p) => route.go(route.view, p.name)} />
  </div>
  {#if !sheet.current}
    <div class="main">
      {#if open}
        {#key open.name}<Detail page={open} />{/key}
      {:else}
        <p class="soft">Pick a page to see it.</p>
      {/if}
    </div>
  {/if}
</div>

<dialog
  bind:this={dialog}
  class="sheet"
  aria-label={open?.title ?? 'Page'}
  onclose={() => open && close()}
  onclick={(e) => {
    if (e.target === dialog) close();
  }}
>
  {#if open && sheet.current}
    <div class="bar">
      <button onclick={close} aria-label="Close the page">✕ Close</button>
    </div>
    <div class="body">
      {#key open.name}<Detail page={open} />{/key}
    </div>
  {/if}
</dialog>

<style>
  .browser {
    display: grid;
    grid-template-columns: minmax(16rem, 2fr) minmax(0, 3fr);
    gap: var(--gap);
    align-items: start;
  }
  .browser.sheeted {
    grid-template-columns: minmax(0, 1fr);
  }
  .side {
    position: sticky;
    top: 0;
    max-height: calc(100dvh - 8rem);
    overflow: auto;
  }
  .sheeted .side {
    position: static;
    max-height: none;
    max-width: 48rem;
  }
  .soft {
    color: var(--soft);
  }
  .sheet {
    margin: 0 0 0 auto;
    padding: 0;
    border: 0;
    border-left: 1px solid var(--line);
    width: min(44rem, 100vw);
    max-width: 100vw;
    height: 100dvh;
    max-height: 100dvh;
    background: Canvas;
    color: CanvasText;
    box-shadow: -12px 0 32px color-mix(in srgb, CanvasText 18%, transparent);
  }
  .sheet[open] {
    animation: slide 160ms ease-out;
  }
  .sheet::backdrop {
    background: color-mix(in srgb, CanvasText 25%, transparent);
  }
  @keyframes slide {
    from {
      transform: translateX(2rem);
      opacity: 0.6;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .sheet[open] {
      animation: none;
    }
  }
  .bar {
    position: sticky;
    top: 0;
    z-index: 1;
    display: flex;
    justify-content: flex-end;
    padding: 0.5rem 16px;
    background: Canvas;
    border-bottom: 1px solid var(--line);
  }
  .body {
    padding: 0.5rem 16px 2rem;
  }
</style>
