<script lang="ts">
  // The library's changes kept (decision 062), under the bell's notices: each with its time and who made it, undone
  // from here while it isn't.
  import { changes, undoChange } from './changes.svelte';
  import { session } from './session.svelte';

  const time = (d: Date) => d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
</script>

{#if changes.list.length}
  <div class="head"><span class="label">Changes</span></div>
  <ol aria-label="Changes">
    {#each changes.list as c (c.id)}
      <li class:undone={c.undone}>
        <p>{c.what}<time class="num">{time(c.at)}{c.by === 'agent' ? ' · by the agent' : ''}{c.undone ? ' · undone' : ''}</time></p>
        {#if !c.undone}<button class="ghost" onclick={() => undoChange(c.id)} disabled={session.busy}>Undo</button>{/if}
      </li>
    {/each}
  </ol>
{/if}

<style>
  .head {
    padding: 0.5rem 0.8rem 0.3rem;
    border-bottom: 1px solid var(--line);
  }
  ol {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    padding: 0.5rem 0.8rem;
    border-bottom: 1px solid var(--line);
    font-size: 0.82rem;
  }
  p {
    margin: 0;
    flex: 1;
    overflow-wrap: anywhere;
  }
  .undone p {
    color: var(--soft);
  }
  time {
    display: block;
    color: var(--faint);
    font-size: 0.7rem;
  }
</style>
