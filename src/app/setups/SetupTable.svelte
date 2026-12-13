<script lang="ts">
  // A setup's Overview as a Table (decisions 156 and 158): a device of it a `Fold`, its look, its title and roles, its
  // routes and settings counted with a failed or missing route said, and how it stands; open, its routes and its settings
  // (`SetupDeviceDetails`, as its own sub-page draws them) and a link there. Devices it leaves out are Devices' to list.
  import { deviceRows, driverOf, loadWords, ofDevice, routeRows, ROLE_WORDS, settingRows, type DeviceRow, type SetupPage } from '../../core';
  import Fold from '../../ui/Fold.svelte';
  import Pill from '../../ui/Pill.svelte';
  import { devices } from '../devices.svelte';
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
  let open = $state<Record<string, boolean>>({});
  const STANDS: Record<DeviceRow['standing'], string> = { here: 'here', away: 'away', outside: 'here, left out', idle: 'not here' };
  const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
</script>

<section class="table" aria-label="{page.title} as a table">
  {#each members as d (d.name)}
    {@const mine = ofDevice(d.name, routes, settings)}
    {@const bad = mine.routes.filter((r) => r.state === 'failed' || r.state === 'missing').length}
    <div class="device" data-device={d.name}>
      <Fold
        title={d.title}
        sub={d.roles
          .slice(0, 3)
          .map((r) => ROLE_WORDS[r.role]?.label ?? r.role)
          .join(', ')}
        dim={!d.online}
        bind:open={() => open[d.name] ?? false, (v) => (open = { ...open, [d.name]: v })}
      >
        {#snippet picture()}<DeviceIcon driver={d.driver} online={d.online} height={24} />{/snippet}
        {#snippet facts()}{mine.routes.length ? plural(mine.routes.length, 'route') : 'no routes'}{#if bad}, <span class="bad">{bad} failed</span>{/if}{#if mine.settings.length}
            · {plural(mine.settings.length, 'setting')}{/if}{/snippet}
        {#snippet status()}<Pill tone={d.online ? 'normal' : 'look'}>{STANDS[d.standing]}</Pill>{/snippet}
        <SetupDeviceDetails {page} device={d.name} compact />
        <a class="more" href={tierHref(page, `devices/${d.name}`)}>{d.title} in {page.title} →</a>
      </Fold>
    </div>
  {:else}
    <p class="soft">No device in it yet. <a href={tierHref(page, 'devices')}>Devices</a></p>
  {/each}
  <p class="foot"><a href={tierHref(page, 'devices')}>Add device…</a></p>
</section>

<style>
  .table {
    display: flex;
    flex-direction: column;
    gap: var(--cell-ui-space-3);
  }
  .bad {
    color: var(--warn);
  }
  .more {
    font-size: 0.84rem;
  }
  .foot {
    margin: 0;
  }
</style>
