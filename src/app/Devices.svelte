<script lang="ts">
  // The person's devices (decision 013): found on the MIDI ports and not yet added, then those in the library, each as a
  // panel its driver fills (decision 017). The MIDI connection and the drivers are in the context pane.
  import type { DevicePage } from '../core';
  import DevicePanel from './DevicePanel.svelte';
  import { devices } from './devices.svelte';
  import { session } from './session.svelte';

  const mine = $derived([...(session.library?.pages.values() ?? [])].filter((p): p is DevicePage => p.kind === 'device'));
  const fresh = $derived(devices.found.filter((f) => !devices.pageFor(f)));
  const otherPorts = $derived.by(() => {
    if (!devices.midi) return [];
    const known = new Set(devices.found.flatMap((f) => [f.input?.id, f.output?.id]));
    const { inputs, outputs } = devices.midi.ports();
    return [...new Set([...inputs, ...outputs].filter((p) => !known.has(p.id)).map((p) => p.name))];
  });
</script>

<header class="viewhead">
  <p class="label">Hold · {mine.length} in the library · {devices.found.length} online</p>
  <h1>Devices</h1>
  <a class="log" href="#/midi">⇄ MIDI log</a>
</header>

{#if !devices.midi}
  <div class="banner">
    <p>Devices are found on their MIDI ports. Reading one sends only what its maker documents; nothing is written to a device.</p>
    <button class="primary" onclick={() => devices.connect()}>Connect MIDI</button>
    {#if devices.error}<p class="warn">{devices.error}</p>{/if}
  </div>
{/if}

{#if fresh.length}
  <h2 class="label">Found, not in the library</h2>
  <ul class="found">
    {#each fresh as f (f.name + f.driver.id)}
      <li>
        <span class="led"></span>
        <span class="what">
          <strong>{f.name}</strong> <span class="soft">{f.driver.maker} {f.driver.name}{f.input && f.output ? '' : ` · ${f.input ? 'input' : 'output'} only`}</span>
        </span>
        <button class="primary" disabled={session.busy || !session.library} onclick={() => devices.add(f)}>Add to the library</button>
      </li>
    {/each}
  </ul>
{/if}

<h2 class="label">In the library</h2>
{#if mine.length}
  <div class="panels">
    {#each mine as page (page.name)}<DevicePanel {page} compact />{/each}
  </div>
{:else}
  <p class="soft">None yet: plug one in, connect MIDI, and add it when it is found.</p>
{/if}
{#if otherPorts.length}<p class="soft small">Other MIDI ports: {otherPorts.join(', ')}.</p>{/if}

<style>
  .log {
    margin-left: auto;
    font-size: 0.85rem;
  }
  h2 {
    margin: 1.75rem 0 0.75rem;
  }
  .banner {
    border: 1px solid var(--accent);
    background: var(--accent-soft);
    padding: 0.9rem 1rem;
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    align-items: center;
  }
  .banner p {
    margin: 0;
    flex: 1 1 20rem;
  }
  .found {
    list-style: none;
    margin: 0;
    padding: 0;
    border: 1px solid var(--line);
  }
  .found li {
    display: flex;
    gap: 0.75rem;
    align-items: center;
    padding: 0.6rem 0.9rem;
    flex-wrap: wrap;
  }
  .found li + li {
    border-top: 1px solid var(--line);
  }
  .what {
    flex: 1;
  }
  .led {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--ok);
    box-shadow: 0 0 6px var(--ok);
  }
  .panels {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 26rem), 1fr));
    gap: var(--gap);
    align-items: start;
  }
  .warn {
    color: var(--warn);
  }
  .small {
    font-size: 0.85rem;
  }
</style>
