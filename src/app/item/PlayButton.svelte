<script lang="ts">
  // Hear a page, or stop it: shown only where the page can be heard as it is (`hearing.svelte.ts`).
  import type { LibraryPage } from '../../core';
  import Icon from '../Icon.svelte';
  import { audible, hearing } from './hearing.svelte';
  import { drafts } from '../drafts.svelte';

  let { page, size = 'small' }: { page: LibraryPage; size?: 'small' | 'big' } = $props();
  const on = $derived(hearing.playing(page));
</script>

{#if audible(page)}
  <button
    class="play {size}"
    class:on
    aria-label="{on ? 'Stop' : 'Play'} {page.title}"
    title={on ? 'Stop' : page.kind === 'score' ? `Play as saved${drafts.has(page.name) ? ': what is open on its page left out' : ''}` : 'Play'}
    onclick={(e) => {
      e.stopPropagation();
      e.preventDefault();
      void hearing.toggle(page);
    }}
  >
    <Icon name={on ? 'stop' : 'play'} size={size === 'big' ? '1.1em' : '0.9em'} />
  </button>
{/if}

<style>
  .play {
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    border-radius: 50%;
    color: var(--text);
    background: var(--raise);
    border: 1px solid var(--line-strong);
  }
  .small {
    width: 26px;
    height: 26px;
    min-height: 0;
  }
  .big {
    width: 40px;
    height: 40px;
  }
  .play:hover {
    border-color: var(--accent);
    color: var(--accent);
  }
  .on {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--accent-ink);
  }
  .on:hover {
    color: var(--accent-ink);
  }
  @media (pointer: coarse) {
    .small {
      width: 36px;
      height: 36px;
    }
  }
</style>
