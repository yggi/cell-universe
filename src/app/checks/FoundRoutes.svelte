<script lang="ts">
  // The audio routes an evaluation found that a setup lacks (decision 109): the routing probe's and each device's
  // profile's, each in words, added to the setup's page together (one change, one Undo) or waved away; without a page,
  // saved with what is plugged in as a new setup.
  import type { Route } from '../../core';
  import { checks } from '../checks.svelte';
  import type { CheckScope } from '../contrib/types';
  import { route as at } from '../route.svelte';
  import { session } from '../session.svelte';
  import { setups } from '../setups.svelte';
  import { Section } from '@yggi/cell-ui/ui';

  let { scope, level = 3 }: { scope: CheckScope; level?: 2 | 3 | 4 } = $props();
  const found = $derived(checks.found(scope));
  const words = (r: Route) => `${setups.title(r.from)}${r.out ? ` (${setups.jackSaid(r, 'out')})` : ''} → ${setups.title(r.to)}${r.in ? ` (${setups.jackSaid(r, 'in')})` : ''}`;
  async function saveWith() {
    const name = await setups.save(checks.title.trim() || 'Probed', { ...scope.setup, routes: [...scope.setup.routes, ...found] });
    if (name) at.go('checks', name);
  }
</script>

{#if found.length}
  <Section title="Found, not in the setup" count={found.length} {level} class="found">
    {#snippet actions()}
      {#if scope.page}
        <button class="primary" disabled={session.busy} onclick={() => checks.add(scope, found)}>Add {found.length === 1 ? 'it' : `all ${found.length}`}</button>
      {:else}
        <button class="primary" disabled={session.busy || !session.library} onclick={saveWith}>Save as a setup with {found.length === 1 ? 'it' : 'them'}</button>
      {/if}
      <button class="ghost" onclick={() => checks.dismiss(scope, found)}>Dismiss</button>
    {/snippet}
    <ul class="routes">
      {#each found as r (`${r.from}>${r.to}:${r.out ?? ''}:${r.in ?? ''}`)}
        <li>
          <span class="sig">audio</span>
          <span class="what">{words(r)}</span>
          {#if scope.page}<button class="ghost" title="Add this cable to {scope.page.title}" onclick={() => checks.add(scope, [r])}>Add</button>{/if}
          <button class="ghost" title="Not so: leave it out" onclick={() => checks.dismiss(scope, [r])}>×</button>
        </li>
      {/each}
    </ul>
  </Section>
{/if}

<style>
  .routes {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: var(--cell-ui-space-2);
  }
  .routes li {
    display: flex;
    align-items: center;
    gap: var(--cell-ui-space-3);
    padding: var(--cell-ui-space-2) var(--cell-ui-space-3);
    border: 1px dashed var(--accent);
    border-radius: 6px;
  }
  .what {
    flex: 1;
    min-width: 0;
  }
  .sig {
    font-family: var(--mono);
    font-size: 0.7rem;
    color: var(--soft);
  }
</style>
