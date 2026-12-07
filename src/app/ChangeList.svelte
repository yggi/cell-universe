<script lang="ts">
  // The library's changes kept (decision 062), in the system tab (decision 076): each with its time and who made it, undone
  // from here while it isn't.
  import { changes, undoChange } from './changes.svelte';
  import { session } from './session.svelte';

  const time = (d: Date) => d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
</script>

{#if !changes.list.length}
  <p class="soft small">No change to the library yet this visit.</p>
{:else}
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
  ol {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    padding: 0.4rem 0;
    border-top: 1px solid var(--line);
    font-size: 0.82rem;
  }
  li:first-child {
    border-top: 0;
  }
  p {
    margin: 0;
    flex: 1;
    overflow-wrap: anywhere;
  }
  .small {
    font-size: 0.8rem;
  }
  .soft,
  .undone p {
    color: var(--soft);
  }
  time {
    display: block;
    color: var(--faint);
    font-size: 0.7rem;
  }
</style>
