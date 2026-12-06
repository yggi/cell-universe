<script lang="ts">
  // A device's state (decision 017): online or not, its driver, when it was last read and the facts it said; in a card on
  // the devices view, its name and the actions it offers first. What it holds is its driver's block (decision 037).
  import { driverOf, type DevicePage } from '../core';
  import ActionBar from './ActionBar.svelte';
  import Readout from './blocks/Readout.svelte';
  import { devices } from './devices.svelte';

  let { page, compact = false }: { page: DevicePage; compact?: boolean } = $props();

  const driver = $derived(driverOf(page.driver));
  const found = $derived(devices.foundFor(page));
  const holding = $derived(devices.holdingOf(page));
  const problems = $derived(devices.live[page.name]?.state.problems ?? []);
  const when = (iso: string) => iso.slice(0, 16).replace('T', ' ');
</script>

{#if compact}
  <header>
    <span class="led" class:on={found} title={found ? 'online' : 'offline'}></span>
    <div class="name">
      <h3><a href="#/devices/{page.name}">{page.title}</a></h3>
      <p class="soft">{driver ? `${driver.maker} ${driver.name}` : `driver ${page.driver} (unknown)`}</p>
    </div>
    <ActionBar subject={{ type: 'page', page }} only={['primary']} keys={false} />
  </header>
{/if}
<p class="status">
  {#if !compact}<span class="led" class:on={found} title={found ? 'online' : 'offline'}></span>{/if}
  <span class="label">{found ? 'Online' : 'Offline'}</span>
  <span class="soft">{found ? found.name : devices.midi ? 'not plugged in' : 'MIDI not connected'}</span>
  {#if !compact}<span class="soft">· {driver ? `${driver.maker} ${driver.name}` : `driver ${page.driver} (unknown)`}</span>{/if}
  <span class="label right">{holding ? `Read ${when(holding.at)}` : `Never read${driver?.read ? '' : ': its driver reads nothing yet'}`}</span>
</p>
<Readout facts={holding?.facts ?? []} small />
{#if problems.length}<p class="warn small">{problems.join('; ')}</p>{/if}

<style>
  header {
    display: flex;
    gap: 0.7rem;
    align-items: center;
  }
  .name {
    flex: 1;
    min-width: 0;
  }
  h3 {
    margin: 0;
    font-size: 1.05rem;
  }
  h3 a {
    color: var(--text);
    text-decoration: none;
  }
  h3 a:hover {
    color: var(--accent);
  }
  p {
    margin: 0;
  }
  .led {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--line-strong);
    flex: none;
    align-self: center;
  }
  .led.on {
    background: var(--ok);
    box-shadow: 0 0 8px var(--ok);
  }
  .status {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
    align-items: baseline;
    font-size: 0.85rem;
    padding-bottom: 0.6rem;
    border-bottom: 1px solid var(--line);
  }
  .right {
    margin-left: auto;
  }
  .small {
    font-size: 0.85rem;
  }
  .warn {
    color: var(--warn);
  }
</style>
