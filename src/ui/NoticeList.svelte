<script lang="ts">
  // What an app said, to read again (cell-universe decisions 023 and 075): the last notices kept, the newest first, each
  // with its time and its tone. Shown, they count as read.
  import Glyph from './Glyph.svelte';
  import type { Notices } from './notices.svelte';

  let { notices, label = 'Notifications', empty = 'Nothing yet.' }: { notices: Notices; label?: string; empty?: string } = $props();
  const GLYPH = { ok: 'check', info: 'info', warn: 'info', error: 'close' } as const;
  const time = (d: Date) => d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  // what comes while it is shown is read as it comes
  $effect(() => {
    void notices.history.length;
    if (notices.unread) notices.read();
  });
</script>

{#if !notices.history.length}
  <p class="empty">{empty}</p>
{:else}
  <ol aria-label={label}>
    {#each notices.history as n (n.id)}
      <li class={n.tone}>
        <span class="glyph" aria-hidden="true"><Glyph shape={GLYPH[n.tone]} size="0.8em" /></span>
        <p>{n.text}<time>{time(n.at)}</time></p>
      </li>
    {/each}
  </ol>
{/if}

<style>
  .empty {
    margin: 0;
    color: var(--cell-ui-soft);
    font-size: 0.8rem;
  }
  ol {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    display: flex;
    gap: 0.6rem;
    padding: 0.4rem 0;
    border-top: 1px solid var(--cell-ui-line);
    font-size: 0.82rem;
  }
  li:first-child {
    border-top: 0;
  }
  li p {
    margin: 0;
    flex: 1;
    overflow-wrap: anywhere;
  }
  time {
    display: block;
    font-family: var(--cell-ui-mono);
    font-variant-numeric: tabular-nums;
    color: var(--cell-ui-faint);
    font-size: 0.7rem;
  }
  .glyph {
    flex: none;
    width: 1rem;
    text-align: center;
    font-weight: 800;
    color: var(--cell-ui-ok);
  }
  .info .glyph {
    color: var(--cell-ui-soft);
  }
  .warn .glyph {
    color: var(--cell-ui-accent);
  }
  .error .glyph {
    color: var(--cell-ui-danger);
  }
</style>
