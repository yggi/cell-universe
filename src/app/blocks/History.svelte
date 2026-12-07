<script lang="ts">
  // A device's history (decision 087): its snapshots as spans, the newest first, each from when it was first seen so to
  // when it was last seen unchanged, with what changed from the span before; the first, what its history began with.
  // Snapshots are the app's own record: read here, kept on each Read and as the device's state settles.
  import { changeWords, driverOf, historyOf, snapshotsOf, type DevicePage } from '../../core';
  import { session } from '../session.svelte';

  let { page }: { page: DevicePage } = $props();
  const spans = $derived(historyOf(snapshotsOf(page.name, session.pages)));
  const parameters = $derived(driverOf(page.driver)?.parameters ?? []);
  const when = (t: string) => t.slice(0, 16).replace('T', ' ');
  const SHOWN = 12;
  let all = $state(false);
</script>

<section>
  <h2 class="label">History <span class="num">{spans.length}</span></h2>
  {#if !spans.length}
    <p class="soft">Nothing kept yet: a Read starts its history, and what it is heard or set to is kept once it settles.</p>
  {:else}
    <ol>
      {#each all ? spans : spans.slice(0, SHOWN) as s, i (s.snapshot)}
        <li>
          <div class="when">
            <time datetime={s.from}>{when(s.from)}</time>
            {#if s.until !== s.from}<span class="soft">until {when(s.until)}</span>{/if}
          </div>
          {#if i === spans.length - 1}
            <p class="soft">
              Began with {s.held.placements.length} slot{s.held.placements.length === 1 ? '' : 's'}{Object.keys(s.held.parameters).length
                ? ` and ${Object.keys(s.held.parameters).length} parameters known`
                : ''}.
            </p>
          {:else if !s.changes.length}
            <p class="soft">Nothing changed.</p>
          {:else}
            <ul>
              {#each s.changes.slice(0, 8) as c, k (k)}<li>{changeWords(c, parameters)}</li>{/each}
              {#if s.changes.length > 8}<li class="soft">and {s.changes.length - 8} more</li>{/if}
            </ul>
          {/if}
        </li>
      {/each}
    </ol>
    {#if spans.length > SHOWN && !all}<button onclick={() => (all = true)}>All {spans.length}</button>{/if}
  {/if}
</section>

<style>
  h2 {
    margin: 0 0 0.4rem;
  }
  ol {
    list-style: none;
    margin: 0;
    padding: 0;
    border-top: 1px solid var(--line);
  }
  ol > li {
    padding: 0.45rem 0.25rem;
    border-bottom: 1px solid var(--line);
    display: grid;
    gap: 0.2rem;
  }
  .when {
    display: flex;
    gap: 0.6rem;
    font-variant-numeric: tabular-nums;
    font-size: 0.85rem;
  }
  ul {
    margin: 0;
    padding-left: 1.1rem;
    font-size: 0.85rem;
  }
  p {
    margin: 0;
    font-size: 0.85rem;
  }
</style>
