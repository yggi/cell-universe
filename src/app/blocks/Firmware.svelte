<script lang="ts">
  // What a device runs (decisions 077 and 091): the release known and how, its chain from MIDI 1.0, what each release in
  // it lets the app do and how far that stands, the way back its maker gives, and the maker's page where its updater is.
  // Nothing here writes firmware: changing it is the maker's tool's (decision 004).
  import { driverOf, firmwareKnown, type DevicePage } from '../../core';
  import { devices } from '../devices.svelte';
  import { askFirmware } from '../pages.svelte';

  let { page }: { page: DevicePage } = $props();
  const driver = $derived(driverOf(page.driver));
  const runs = $derived(driver ? firmwareKnown(driver, page, devices.live[page.name]?.state.firmware) : null);
  const STANDING: Readonly<Record<string, string>> = { done: 'done', next: 'next', planned: 'planned', blocked: 'blocked' };
</script>

<section class="firmware">
  <dl>
    <dt>Runs</dt>
    <dd>
      {#if runs}<code>{runs.release}</code> <span class="soft">{runs.how}</span>{:else}<span class="soft">its driver names no firmware</span>{/if}
      <button onclick={() => askFirmware(page, driver?.firmware && driver.firmware.version !== 'unread' ? [driver.firmware.id] : [])}>Say which…</button>
    </dd>
    {#if driver?.firmware}
      <dt>Its line</dt>
      <dd><code>{driver.firmware.chain.join(' → ')}</code></dd>
    {/if}
    <dt>Way back</dt>
    <dd>{driver?.recovery ?? 'not known'}</dd>
    <dt>Updated by</dt>
    <dd>
      {#if driver?.support}<a href={driver.support} target="_blank" rel="noopener">its maker’s page</a>
        <span class="soft">· its maker’s tool, never from here</span>{:else}<span class="soft">its maker’s tool</span>{/if}
    </dd>
  </dl>
  {#if driver?.capabilities.length}
    <h2 class="label">What it lets the app do</h2>
    <ul>
      {#each driver.capabilities as c, i (i)}
        <li class:done={c.standing === 'done'}>
          <span class="mark">{c.standing === 'done' ? '✓' : '·'}</span>
          <span class="what">{c.what}</span>
          <span class="soft">{STANDING[c.standing]} · {c.via}</span>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .firmware {
    display: grid;
    gap: 0.8rem;
  }
  dl {
    display: grid;
    grid-template-columns: max-content 1fr;
    gap: 0.4rem 1rem;
    margin: 0;
    align-items: baseline;
  }
  dt {
    font: 0.72rem var(--mono);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--soft);
  }
  dd {
    margin: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: baseline;
  }
  h2 {
    margin: 0;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    border-top: 1px solid var(--line);
  }
  li {
    display: grid;
    grid-template-columns: 1.2rem 1fr;
    padding: 0.35rem 0.25rem;
    border-bottom: 1px solid var(--line);
    font-size: 0.88rem;
  }
  li .soft {
    grid-column: 2;
    font-size: 0.78rem;
  }
  .done .mark {
    color: var(--text);
  }
</style>
