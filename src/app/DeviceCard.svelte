<script lang="ts">
  // One of the person's devices: online or not, its driver, and what it holds: as read this session, or as last saved.
  import { driverOf, type DevicePage } from '../core';
  import { devices } from './devices.svelte';
  import { session } from './session.svelte';

  let { page }: { page: DevicePage } = $props();

  const driver = $derived(driverOf(page.driver));
  const found = $derived(devices.foundFor(page));
  const live = $derived(devices.live[page.name]);
  const last = $derived(devices.lastSnapshot(page));
  const facts = $derived(live ? live.state.facts.map((f) => [f.label, f.value] as const) : Object.entries((last?.meta.facts as Record<string, string> | undefined) ?? {}));
  const placements = $derived(live ? live.state.placements : (last?.placements ?? []));
  const itemOf = (hash: string | undefined) => (hash ? [...(session.library?.pages.values() ?? [])].find((p) => 'hash' in p && p.hash === hash) : undefined);
  const when = (iso: string) => iso.slice(0, 16).replace('T', ' ');
</script>

<section class="card">
  <header>
    <span class="dot" class:on={found} title={found ? 'online' : 'offline'}></span>
    <h3><a href="#/devices/{page.name}">{page.title}</a></h3>
    <span class="soft">{driver ? `${driver.maker} ${driver.name}` : `driver ${page.driver} (unknown)`}</span>
  </header>
  <p class="soft">
    {found ? `Online on ${found.name}` : devices.midi ? 'Offline: not plugged in' : 'Offline: MIDI not connected'}{page.port ? ` · port ${page.port}` : ''}
  </p>
  {#if found && driver?.read}
    <button disabled={session.busy} onclick={() => devices.sync(page)}>{devices.reading === page.name ? 'Reading…' : 'Read and save a snapshot'}</button>
  {/if}

  {#if live || last}
    <h4>{live ? `Holds now (read ${when(live.at)})` : `Last synced ${when(last!.taken)}`}</h4>
    {#if facts.length}
      <dl>
        {#each facts as [k, v] (k)}<dt>{k}</dt>
          <dd>{v}</dd>{/each}
      </dl>
    {/if}
    {#if placements.length}
      <ul>
        {#each placements as p (p.slot)}
          {@const item = itemOf(p.item)}
          <li>
            <span class="slot">{p.slot}</span>
            {#if item}<a href="#/instruments/{item.name}">{p.name ?? item.title}</a>{:else}{p.name ?? '—'}{/if}
          </li>
        {/each}
      </ul>
    {/if}
    {#if live?.state.problems.length}<p class="warn">{live.state.problems.join('; ')}</p>{/if}
    {#if !live && last}<p class="soft"><a href="#/bundles/{last.name}">The snapshot</a></p>{/if}
  {:else}
    <p class="soft">Never read{driver?.read ? '' : ': its driver reads nothing yet'}.</p>
  {/if}
</section>

<style>
  .card {
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 0.75rem 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    align-items: flex-start;
  }
  header {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    flex-wrap: wrap;
  }
  h3,
  h4 {
    margin: 0;
  }
  h4 {
    font-size: 0.95em;
  }
  .dot {
    width: 0.7rem;
    height: 0.7rem;
    border-radius: 50%;
    background: var(--line);
  }
  .dot.on {
    background: #2f9e5b;
  }
  .soft {
    color: var(--soft);
    font-size: 0.9em;
    margin: 0;
  }
  .warn {
    color: var(--warn);
    margin: 0;
  }
  dl {
    display: grid;
    grid-template-columns: max-content 1fr;
    gap: 0.2rem 1rem;
    margin: 0;
  }
  dt {
    color: var(--soft);
  }
  dd {
    margin: 0;
    font-family: ui-monospace, monospace;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    width: 100%;
  }
  li {
    display: flex;
    gap: 0.75rem;
    min-height: 36px;
    align-items: center;
    border-bottom: 1px solid var(--line);
  }
  .slot {
    min-width: 4.5rem;
    color: var(--soft);
    font-family: ui-monospace, monospace;
    font-size: 0.9em;
  }
</style>
