<script lang="ts">
  // A sheet's word on how it stands, beside its heading (cell-universe decision 091, staged for cell-ui's ui layer,
  // decision 061), drawn as decision 089 draws a lamp: grey while all is as it should be, quiet where there is nothing
  // to say, the hairline under it while it is live, amber to look and red to warn. A button where it leads somewhere.
  import type { Snippet } from 'svelte';
  import Hairline from './Hairline.svelte';

  let {
    tone = 'normal',
    title,
    onclick,
    children,
  }: {
    tone?: 'quiet' | 'normal' | 'live' | 'look' | 'warn';
    title?: string;
    onclick?: (() => void) | undefined;
    children: Snippet;
  } = $props();
</script>

{#snippet face()}
  <i></i>{@render children()}{#if tone === 'live'}<Hairline intensity="bright" />{/if}
{/snippet}

{#if onclick}
  <button type="button" class="pill {tone}" {title} {onclick}>{@render face()}</button>
{:else}
  <span class="pill {tone}" {title} role="status">{@render face()}</span>
{/if}

<style>
  .pill {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    min-height: 0;
    height: 1.6rem;
    padding: 0 0.6rem;
    overflow: hidden;
    border-radius: 999px;
    border: 1px solid var(--cell-ui-line-strong);
    background: transparent;
    color: var(--cell-ui-text);
    font: 600 0.75rem var(--cell-ui-sans);
    white-space: nowrap;
    flex: none;
  }
  i {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: currentColor;
  }
  .quiet {
    border-color: var(--cell-ui-line);
    color: var(--cell-ui-faint);
  }
  .quiet i {
    display: none;
  }
  .live {
    border-color: var(--cell-ui-text);
  }
  .look {
    border-color: var(--cell-ui-look);
    color: var(--cell-ui-look);
  }
  .warn {
    border-color: var(--cell-ui-danger);
    color: var(--cell-ui-danger);
  }
  .warn i {
    animation: blink 1s steps(2, jump-none) infinite;
  }
  @keyframes blink {
    to {
      opacity: 0.25;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .warn i {
      animation: none;
    }
  }
</style>
