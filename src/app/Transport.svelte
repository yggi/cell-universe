<script lang="ts">
  // The app's one playback in the shell's bar (decision 067): what plays and where it is heard, its readhead, the loop
  // and a stop, whichever view started it; a link back to its page. Nothing shown while nothing plays.
  import { pageNamed } from './remotes.svelte';
  import { pageHref } from './route.svelte';
  import { playback } from './playback.svelte';
  import Readhead from './Readhead.svelte';
  import Icon from './Icon.svelte';

  const now = $derived(playback.now);
  const page = $derived(now?.page ? pageNamed(now.page) : undefined);
</script>

{#if now || playback.preparing}
  <div class="transport" role="group" aria-label="Playing">
    <button type="button" class="ghost icon" aria-label="Stop" title="Stop (what plays)" onclick={() => playback.stop()}><Icon name="stop" /></button>
    <button
      type="button"
      class="ghost icon"
      aria-label="Loop"
      aria-pressed={playback.loop}
      title="Loop: what plays comes round at its end"
      onclick={() => playback.setLoop(!playback.loop)}
    >
      <Icon name="loop" />
    </button>
    {#if now}
      <span class="what">
        {#if page}<a href={pageHref(page)}>{now.title}</a>{:else}{now.title}{/if}{#if now.through}<span class="soft"> · {now.through}</span>{/if}
      </span>
      <Readhead />
    {:else}
      <span class="what soft">Preparing…</span>
    {/if}
  </div>
{/if}

<style>
  .transport {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    min-width: 0;
    max-width: 28rem;
  }
  .what {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    min-width: 0;
    font-size: 0.85rem;
  }
  .soft {
    color: var(--soft);
  }
  button[aria-pressed='true'] {
    color: var(--accent);
  }
  @media (max-width: 700px) {
    .transport :global(.readhead) {
      display: none;
    }
  }
</style>
