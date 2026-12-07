<script lang="ts">
  import { hrefOf } from './route.svelte';
  // A device's state (decision 017): online or not, its driver, when it was last read and the facts it said; in a card on
  // the devices view, its name and the actions it offers first. What it holds is its driver's block (decision 037).
  import { driverOf, firmwareKnown, speaksMidi, type DevicePage } from '../core';
  import { askFirmware } from './pages.svelte';
  import ActionBar from './ActionBar.svelte';
  import Readout from './blocks/Readout.svelte';
  import { devices } from './devices.svelte';

  let { page, compact = false }: { page: DevicePage; compact?: boolean } = $props();

  const driver = $derived(driverOf(page.driver));
  const found = $derived(devices.foundFor(page));
  const audio = $derived(devices.audioFor(page));
  const online = $derived(!!found || !!audio);
  const where = $derived([found && found.name, audio && `audio ${audio.name}`].filter(Boolean).join(' · '));
  const holding = $derived(devices.holdingOf(page));
  const problems = $derived(devices.live[page.name]?.state.problems ?? []);
  const when = (iso: string) => iso.slice(0, 16).replace('T', ' ');
  // how its ports were told apart (decision 081): the name it was found by, and its other ports, each a role of its own
  const ports = $derived(
    found
      ? [
          `found by ${found.by?.system ? `its ${found.by.system} name` : 'its name'}${found.by?.nth !== undefined ? `, port ${found.by.nth + 1} of ${found.by.alike ?? 'those alike'}` : ''}`,
          `speaks by ${found.input ? devices.portLabel('rx', found.input.id) : devices.portLabel('tx', found.output?.id)}`,
          ...(found.others ?? []).map(
            (o) => `${o.role}: ${o.input ? devices.portLabel('rx', o.input.id) : devices.portLabel('tx', o.output?.id)}${o.input && o.output ? '' : o.input ? ' (in)' : ' (out)'}`,
          ),
        ].join(' · ')
      : '',
  );
  // what it runs, as far as is known (decision 077): read this visit, said or last read on its page, else assumed; its
  // features its driver's fold, a chain from MIDI 1.0
  const runs = $derived(driver ? firmwareKnown(driver, page, devices.live[page.name]?.state.firmware) : null);
  const firmware = $derived(runs ? `${runs.release} (${runs.how})` : '');
  const chain = $derived(driver?.firmware ? `${runs?.note ? `${runs.note}. ` : ''}Its features: ${driver.firmware.chain.join(' → ')}` : '');
  const known = $derived(driver?.firmware && driver.firmware.version !== 'unread' ? [driver.firmware.id] : []);
</script>

{#if compact}
  <header>
    <span class="led" class:on={online} title={online ? 'online' : 'offline'}></span>
    <div class="name">
      <h3><a href={hrefOf('devices', page.name)}>{page.title}</a></h3>
      <p class="soft">{driver ? `${driver.maker} ${driver.name}` : `driver ${page.driver} (unknown)`}</p>
    </div>
    <ActionBar subject={{ type: 'page', page }} only={['primary']} keys={false} />
  </header>
{/if}
<p class="status">
  {#if !compact}<span class="led" class:on={online} title={online ? 'online' : 'offline'}></span>{/if}
  <span class="label">{online ? 'Online' : 'Offline'}</span>
  <span class="soft">{online ? where : devices.midi || page.audio ? 'not plugged in' : 'MIDI not connected'}</span>
  {#if !compact}<span class="soft">· {driver ? `${driver.maker} ${driver.name}` : `driver ${page.driver} (unknown)`}</span>{/if}
  {#if driver?.read || holding}<span class="label right">{holding ? `Read ${when(holding.at)}` : 'Never read'}</span>
  {:else if speaksMidi(driver)}<span class="label right">Never read: its driver reads nothing yet</span>{/if}
</p>
{#if !compact && (ports || firmware)}
  <p class="soft small">
    {#if ports}<span>{ports}</span>{/if}
    {#if firmware}<span title={`What it can do is its hardware and the firmware it runs (decision 077). ${chain}`}>
        Firmware {firmware}{#if runs?.note}<span class="warn"> · {runs.note}</span>{/if}
        <button class="ghost small" onclick={() => askFirmware(page, known)}>Say…</button>
      </span>{/if}
  </p>
{/if}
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
  p.small {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem 1rem;
    margin: 0;
  }
  .warn {
    color: var(--warn);
  }
</style>
