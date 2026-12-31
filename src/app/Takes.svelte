<script lang="ts">
  // This session's takes, newest first, each already a page in the library (decision 090): on the Record view and on
  // this computer's Play › Record (decision 150).
  import { recorder as r } from './record.svelte';
  import TakeRow from './TakeRow.svelte';
  import { Bar } from '@yggi/cell-ui/ui';
</script>

<Bar gap={5} class="takeshead">
  <h2>Takes <span class="soft">{r.takes.length ? `· ${r.takes.length} this session, in recordings/takes` : ''}</span></h2>
  {#snippet end()}{#if r.takes.length}<button class="ghost" onclick={() => r.clearList()} title="The pages stay in the library">Clear the list</button>{/if}{/snippet}
</Bar>
{#each r.takes as t, i (t.page + t.at)}
  <TakeRow take={t} fresh={i === 0 && !r.current} />
{:else}
  <p class="soft empty">Every take is saved as a recording the moment it ends, named by its time; rename, chop or drop it here.</p>
{/each}

<style>
  h2 {
    font-size: 1.05rem;
    margin: 0;
  }
  :global(.takeshead) {
    margin-bottom: 0.5rem;
  }
  .empty {
    margin: 0.75rem 0 0;
  }
  .soft {
    color: var(--soft);
    font-size: 0.9em;
  }
</style>
