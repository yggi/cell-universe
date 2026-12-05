<script lang="ts">
  // The person's devices: found on the MIDI ports, added to the library, online or not, read into snapshots; and every
  // driver, each capability with its write tier (decision 004) and where it stands.
  import { DRIVERS, type DevicePage, type Driver } from '../core';
  import DeviceCard from './DeviceCard.svelte';
  import { devices } from './devices.svelte';
  import { session } from './session.svelte';

  const TIER = { read: 'read only', spec: "vendor's spec", replay: 'replays vendor traces' } as const;
  const mine = $derived([...(session.library?.pages.values() ?? [])].filter((p): p is DevicePage => p.kind === 'device'));
  const fresh = $derived(devices.found.filter((f) => !devices.pageFor(f)));
  const facts = (d: Driver) =>
    [d.engines.length ? `Engines: ${d.engines.join(', ')}` : '', d.sampleRate ? `Samples: mono 16-bit, ${d.sampleRate.toLocaleString('en')} Hz` : '', `Way back: ${d.recovery}`]
      .filter(Boolean)
      .join(' · ');
  const issue = (ref: string) => {
    const [repo, n] = ref.includes('#') && !ref.startsWith('#') ? ref.split('#') : ['yggi/cell-universe', ref.slice(1)];
    return `https://github.com/${repo}/issues/${n}`;
  };
  const otherPorts = $derived.by(() => {
    if (!devices.midi) return [];
    const known = new Set(devices.found.flatMap((f) => [f.input?.id, f.output?.id]));
    const { inputs, outputs } = devices.midi.ports();
    return [...new Set([...inputs, ...outputs].filter((p) => !known.has(p.id)).map((p) => p.name))];
  });
</script>

<section class="midi">
  {#if devices.midi}
    <p>
      <strong>MIDI connected.</strong>
      {devices.found.length ? `${devices.found.length} device${devices.found.length === 1 ? '' : 's'} recognised.` : 'No device a driver knows is plugged in.'}
      {#if otherPorts.length}<span class="soft">Other ports: {otherPorts.join(', ')}.</span>{/if}
    </p>
    <button onclick={() => devices.scan()}>Look again</button>
  {:else}
    <p>
      Devices are found on their MIDI ports. Reading one sends it only what its maker documents, or what its maker's own tool was recorded sending; nothing is written to a device
      (decision 004).
    </p>
    <button onclick={() => devices.connect()}>Connect MIDI</button>
    {#if devices.error}<p class="warn">{devices.error}</p>{/if}
  {/if}
</section>

{#if fresh.length}
  <h2>Found</h2>
  <ul class="found">
    {#each fresh as f (f.name + f.driver.id)}
      <li>
        <span class="dot on"></span>
        <span class="what">
          <strong>{f.name}</strong> <span class="soft">{f.driver.maker} {f.driver.name}{f.input && f.output ? '' : ` · ${f.input ? 'input' : 'output'} only`}</span>
        </span>
        <button disabled={session.busy || !session.library} onclick={() => devices.add(f)}>{session.library ? 'Add to the universe' : 'Open a library first'}</button>
      </li>
    {/each}
  </ul>
{/if}

<h2>Your devices</h2>
{#if mine.length}
  <div class="cards">
    {#each mine as page (page.name)}<DeviceCard {page} />{/each}
  </div>
{:else}
  <p class="soft">None yet: plug one in and connect MIDI, and add it when it is found.</p>
{/if}

<h2>Drivers</h2>
<div class="cards">
  {#each DRIVERS as d (d.id)}
    <details class="card">
      <summary>
        <strong>{d.name}</strong> <span class="soft">{d.maker}</span>
      </summary>
      <p class="soft">{facts(d)}</p>
      {#if d.ports.length}<p class="soft">Found by its port: {d.ports.map((p) => p.seen).join('; ')}</p>{/if}
      <ul>
        {#each d.capabilities as c (c.what)}
          <li>
            <span class="standing {c.standing}">{c.standing}</span>
            <span class="what">{c.what}<br /><span class="soft">{TIER[c.tier]} · {c.via}</span></span>
            {#if c.issue}<a href={issue(c.issue)} target="_blank" rel="noreferrer">{c.issue}</a>{/if}
          </li>
        {/each}
      </ul>
    </details>
  {/each}
</div>

<style>
  .midi {
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 0 1rem 1rem;
  }
  h2 {
    margin: 1.5rem 0 0.5rem;
  }
  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 22rem), 1fr));
    gap: var(--gap);
    align-items: start;
  }
  .card {
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 0.75rem 1rem;
  }
  summary {
    cursor: pointer;
    min-height: 32px;
  }
  .soft {
    color: var(--soft);
    font-size: 0.9em;
  }
  .warn {
    color: var(--warn);
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 0;
  }
  li {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    padding: 0.35rem 0;
    border-bottom: 1px solid var(--line);
  }
  .what {
    flex: 1;
  }
  .dot {
    width: 0.7rem;
    height: 0.7rem;
    border-radius: 50%;
    background: var(--line);
    flex: none;
  }
  .dot.on {
    background: #2f9e5b;
  }
  .standing {
    font-size: 0.75em;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    border-radius: 4px;
    padding: 0.1rem 0.4rem;
    min-width: 4.5rem;
    text-align: center;
    border: 1px solid var(--line);
    align-self: flex-start;
  }
  .done {
    background: var(--ok-soft);
  }
  .next {
    background: var(--accent-soft);
  }
  .blocked {
    background: var(--warn-soft);
  }
</style>
