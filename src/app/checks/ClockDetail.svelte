<script lang="ts">
  // The clock check's extras (decision 109): each follower that can be heard back and what it last passed back; who
  // leads is chosen on the setup's graph or in the MIDI tab.
  import type { CheckMode } from '../../core';
  import { clocks } from '../clock.svelte';
  import type { CheckScope, CheckTarget } from '../contrib/types';
  import { devices } from '../devices.svelte';
  import { hrefOf } from '../route.svelte';
  import { setups } from '../setups.svelte';
  import { Dot } from '@yggi/cell-ui/ui';

  let { scope }: { scope: CheckScope; target: CheckTarget; mode: CheckMode } = $props();
  const followers = $derived.by(() => {
    void devices.found;
    return (scope.setup.clock?.followers ?? []).map((n) => {
      const p = devices.pages().find((d) => d.name === n);
      const f = p && devices.foundFor(p);
      return { name: n, title: setups.title(n), back: !!p && !!f?.input && !!f.output && clocks.passesBack(p) };
    });
  });
</script>

{#if followers.length}
  <ul class="followers" aria-label="Who follows">
    {#each followers as f (f.name)}
      {@const b = clocks.backs[f.name]}
      <li>
        <Dot tone={b ? (b.ok ? 'ok' : 'warn') : 'off'} title={b ? b.words : 'not heard back yet'} />
        <span class="what">{f.title}</span>
        <span class="soft small">
          {clocks.hearing === f.name ? 'hearing…' : b ? b.words : f.back ? 'can be heard back' : "can't be heard back: it passes no clock on, or isn't plugged in both ways"}
        </span>
      </li>
    {/each}
  </ul>
{/if}
<p class="soft small">
  Who leads is chosen on {#if scope.page}<a href={hrefOf('setups', scope.page.name)}>the setup's graph</a>{:else}the setup's graph{/if} or in the MIDI tab.
</p>

<style>
  .followers {
    list-style: none;
    padding: 0;
    margin: var(--cell-ui-space-3) 0;
    display: grid;
    gap: var(--cell-ui-space-2);
  }
  .followers li {
    display: flex;
    align-items: center;
    gap: var(--cell-ui-space-3);
  }
  .small {
    font-size: 0.8rem;
  }
</style>
