<script lang="ts">
  // A device preset's page (decision 145): the controls it sets, each by its driver's name and in its words, and sent to a
  // device of its driver that is plugged in as a setup's load is (decision 074): asked once, with an Undo. A setup chooses
  // it as what a device loads, after the program its slot recalls.
  import { driverOf, presetDriver, presetFor, valueWords, type DevicePage, type LibraryPage } from '../../core';
  import { devices } from '../devices.svelte';
  import { setups } from '../setups.svelte';
  import { session } from '../session.svelte';
  import { notify } from '../notify.svelte';

  let { page }: { page: LibraryPage } = $props();
  const forDriver = $derived(presetDriver(page, (n) => session.library?.pages.get(n)));
  const driver = $derived(driverOf(forDriver ?? ''));
  const values = $derived(driver ? presetFor(page, driver.parameters ?? []) : {});
  const rows = $derived((driver?.parameters ?? []).filter((p) => values[p.id] !== undefined));
  const online = $derived(devices.pages().filter((p): p is DevicePage => p.driver === driver?.id && !!devices.foundFor(p)));

  async function send(d: DevicePage): Promise<void> {
    // a load of its own, as a setup's: its plan against what the device is known to hold, asked once
    const said = await setups.load({ title: `${page.title} on ${d.title}`, loads: [{ device: d.name, preset: page.name }] });
    // what was loaded says so itself, with its Undo; what wasn't is said here
    if (!said.startsWith('Loaded')) notify(said, 'warn');
  }
</script>

<section class="preset" aria-label="{page.title}'s values">
  {#if !driver}
    <p class="soft">{forDriver ? `Its driver, ${forDriver}, isn’t one this app knows.` : 'The device it sets isn’t in the library.'}</p>
  {:else}
    <p class="head">
      <span class="soft small">{rows.length} of {driver.name}’s controls; the rest are left as they are when it is sent.</span>
      {#each online as d (d.name)}
        <button type="button" class="primary" disabled={!rows.length} onclick={() => void send(d)}>Send to {d.title}</button>
      {:else}<span class="soft small">Plug in a {driver.name} to send it.</span>{/each}
    </p>
    <table>
      <tbody>
        {#each rows as p (p.id)}<tr><th scope="row">{p.name}</th><td class="num">{valueWords(p, values[p.id]!)}</td></tr>{/each}
      </tbody>
    </table>
  {/if}
</section>

<style>
  .head {
    display: flex;
    gap: 0.6rem;
    align-items: center;
    flex-wrap: wrap;
    margin: 0 0 0.75rem;
  }
  .head span:first-child {
    margin-right: auto;
  }
  .small {
    font-size: 0.8rem;
  }
  table {
    border-collapse: collapse;
  }
  th {
    text-align: left;
    font-weight: normal;
    padding: 0.2rem 1rem 0.2rem 0;
  }
  td {
    font-family: var(--mono);
  }
</style>
