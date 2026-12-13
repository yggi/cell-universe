<script lang="ts">
  // The setups (decision 048) as one table: the current one first, what is plugged in now, a setup page the app draws
  // (`#/setups/now`, as this computer is among the devices, decision 167), then those saved, those that match what is
  // plugged in before those partly here and those not; the columns the setups' providers declare, sorted by any.
  import { type LibraryPage, type SetupPage } from '../core';
  import { columnsFor } from './contrib';
  import { devices } from './devices.svelte';
  import PageTable from './PageTable.svelte';
  import { session } from './session.svelte';
  import { setups } from './setups.svelte';
  import ViewHead from './ViewHead.svelte';

  const saved = $derived(session.pages.filter((p): p is SetupPage => p.kind === 'setup'));
  const rows = $derived.by((): LibraryPage[] => {
    void [devices.found, devices.audio, session.library];
    return [setups.nowPage(), ...setups.byMatch(saved)];
  });
  const matching = $derived(rows.filter((p) => p.kind === 'setup' && setups.match(p).match === 'matches').length);
  const columns = $derived(columnsFor(['setup']));
</script>

<ViewHead title="Setups" about="What is plugged in and how it is wired: the setup plugged in now first, then those saved, those that match what is plugged in first.">
  <span class="num">{saved.length}</span> saved<span class="sep">·</span><span class="num">{matching}</span> match
</ViewHead>

<PageTable pages={rows} {columns} tickable={false} />
<p class="soft small">
  Change what is plugged in now, or keep it, to make it a setup of its own: then declare how the devices are cabled, and check it again whenever it is plugged in.
</p>

<style>
  .small {
    font-size: 0.8rem;
  }
</style>
