<script lang="ts">
  // A setup's Overview as a Table (decision 156): a device of it a row, its look, its roles and how it stands, its routes
  // and settings counted, a failed or missing route said; unfolded, its routes and its settings (`SetupDeviceDetails`, as
  // its own sub-page draws them) and a link there. Devices it leaves out are Devices' to list.
  import { deviceRows, driverOf, loadWords, ofDevice, routeRows, ROLE_WORDS, settingRows, type DeviceRow, type SetupPage } from '../../core';
  import Dot from '../../ui/Dot.svelte';
  import { devices } from '../devices.svelte';
  import Icon from '../Icon.svelte';
  import DeviceIcon from '../item/DeviceIcon.svelte';
  import { tierHref } from '../route.svelte';
  import { setups } from '../setups.svelte';
  import SetupDeviceDetails from './SetupDeviceDetails.svelte';
  import { tableState } from './tables.svelte';

  let { page }: { page: SetupPage } = $props();
  const now = $derived(tableState(page));
  const members = $derived(deviceRows(page, now.graph, devices.pages(), now.online, driverOf).filter((r) => r.inSetup));
  const routes = $derived(routeRows(now.shown, now.wireState, now.foundKeys));
  const settings = $derived(settingRows(setups.plans(page), [], (p) => loadWords(p, setups.title(p.device))));
  let open = $state<ReadonlySet<string>>(new Set());
  const toggle = (name: string) => {
    const o = new Set(open);
    if (o.has(name)) o.delete(name);
    else o.add(name);
    open = o;
  };
  const STANDS: Record<DeviceRow['standing'], string> = { here: 'in it, here', away: 'in it, away', outside: 'here, left out', idle: 'not here' };
  const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
</script>

<section class="table" aria-label="{page.title} as a table">
  {#each members as d (d.name)}
    {@const mine = ofDevice(d.name, routes, settings)}
    {@const bad = mine.routes.filter((r) => r.state === 'failed' || r.state === 'missing').length}
    {@const unfolded = open.has(d.name)}
    <article class="device" class:open={unfolded} data-device={d.name}>
      <button type="button" class="sum" aria-expanded={unfolded} onclick={() => toggle(d.name)}>
        <span class="chev" class:down={unfolded} aria-hidden="true"><Icon name="down" size="0.9em" /></span>
        <DeviceIcon driver={d.driver} online={d.online} height={26} />
        <span class="who">
          <b>{d.title}</b>
          <span class="soft small">{d.roles.map((r) => ROLE_WORDS[r.role]?.label ?? r.role).join(', ')}</span>
        </span>
        <span class="stands"><Dot tone={d.online ? 'on' : 'warn'} />{STANDS[d.standing]}</span>
        <span class="count" class:bad={bad > 0}>
          <Icon name="plug" size="0.9em" />{plural(mine.routes.length, 'route')}{#if bad}, {bad} failed{/if}
        </span>
        <span class="count"><Icon name="settings" size="0.9em" />{plural(mine.settings.length, 'setting')}</span>
      </button>
      {#if unfolded}
        <div class="more">
          <SetupDeviceDetails {page} device={d.name} compact />
          <a href={tierHref(page, `devices/${d.name}`)}>{d.title} in {page.title} →</a>
        </div>
      {/if}
    </article>
  {:else}
    <p class="soft">No device in it yet. <a href={tierHref(page, 'devices')}>Devices</a></p>
  {/each}
  <p class="foot"><a href={tierHref(page, 'devices')}>Add device…</a></p>
</section>

<style>
  .table {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .device {
    border: 1px solid var(--line);
    border-radius: 4px;
  }
  .sum {
    all: unset;
    box-sizing: border-box;
    width: 100%;
    display: grid;
    grid-template-columns: 1rem auto minmax(0, 1fr) 9rem 11rem 8rem;
    align-items: center;
    gap: 0.8rem;
    padding: 0.5rem 0.8rem;
    cursor: pointer;
  }
  .sum:focus-visible {
    outline: 2px solid var(--accent);
  }
  .chev {
    display: inline-flex;
    color: var(--soft);
    transform: rotate(-90deg);
    transition: transform 0.12s;
  }
  .chev.down {
    transform: none;
  }
  .who {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .who .small {
    font-size: 0.76rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .stands,
  .count {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    font-size: 0.84rem;
  }
  .bad {
    color: var(--warn);
  }
  .more {
    border-top: 1px solid var(--line);
    padding: 0.3rem 0.8rem 0.7rem 2.6rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .more > a {
    font-size: 0.84rem;
  }
  .foot {
    margin: 0;
  }
  @media (max-width: 40rem) {
    .sum {
      grid-template-columns: 1rem auto minmax(0, 1fr);
    }
    .stands,
    .count {
      grid-column: 3;
    }
  }
</style>
