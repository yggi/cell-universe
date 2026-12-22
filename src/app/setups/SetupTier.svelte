<script lang="ts">
  // A setup's tier open (decision 156): Devices (who is in it), a device in it, Routes, Patch, Clock, Settings, Controls
  // or Modes, each the table or block decision 152 built, filling what is left under the head and the row of tiers.
  import type { SetupPage } from '../../core';
  import SetupBlock from '../blocks/SetupBlock.svelte';
  import { devices } from '../devices.svelte';
  import DeviceIcon from '../item/DeviceIcon.svelte';
  import { isKept } from '../host-page';
  import { pageHref } from '../route.svelte';
  import { session } from '../session.svelte';
  import PatchBlock from './PatchBlock.svelte';
  import SetupControls from './SetupControls.svelte';
  import SetupDeviceDetails from './SetupDeviceDetails.svelte';
  import SetupDevices from './SetupDevices.svelte';
  import SetupRoutes from './SetupRoutes.svelte';
  import SetupRanges from './SetupRanges.svelte';
  import SetupSettings from './SetupSettings.svelte';
  import { driverOf, type DevicePage } from '../../core';
  import { Dot } from '@yggi/cell-ui/ui';
  import type { SetupTier as Tier } from './tiers';

  let { page, tier, sub }: { page: SetupPage; tier: Tier; sub?: string | undefined } = $props();
  // the current setup's patch and clock are the app's own, changed live as they were before it had a page (decision 095)
  const kept = $derived(isKept(page) ? page : undefined);
  const device = $derived(tier === 'devices' && sub ? (session.library?.pages.get(sub) as DevicePage | undefined) : undefined);
</script>

<div class="tier">
  {#if tier === 'devices' && sub}
    {#if device}
      <p class="who">
        <DeviceIcon driver={driverOf(device.driver)} page={device} online={devices.online(device)} height={28} />
        <b>{device.title}</b>
        <span class="stands">
          <Dot tone={devices.online(device) ? 'on' : 'warn'} />{page.devices.includes(device.name) ? 'in it' : 'left out'}, {devices.online(device) ? 'here' : 'away'}
        </span>
        <a class="own" href={pageHref(device)}>Its own page →</a>
      </p>
      <SetupDeviceDetails {page} device={device.name} />
    {:else}<p class="soft">{sub} is no device of the library.</p>{/if}
  {:else if tier === 'devices'}<SetupDevices {page} />
  {:else if tier === 'routes' && sub === 'patch'}<PatchBlock setup={page} page={kept} />
  {:else if tier === 'routes' && sub === 'clock'}<SetupBlock setup={page} page={kept} part="clock" />
  {:else if tier === 'routes'}<SetupRoutes {page} />
  {:else if tier === 'settings' && sub === 'controls'}<SetupControls {page} />
  {:else if tier === 'settings' && sub === 'ranges'}<SetupRanges {page} />
  {:else if tier === 'settings' && sub === 'modes'}<SetupBlock setup={page} {page} part="modes" />
  {:else if tier === 'settings'}<SetupSettings {page} />
  {/if}
</div>

<style>
  .tier {
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
    flex: 1;
    min-height: 0;
    overflow: auto;
  }
  /* the tier scrolls, its blocks never shrink: one scrolling sideways (the patch's matrix) would shrink to nothing once
     the tier holds more than it shows, cell-universe#403 */
  .tier > :global(*) {
    flex-shrink: 0;
  }
  .who {
    display: flex;
    align-items: center;
    gap: 0.7rem;
    margin: 0;
  }
  .stands {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    font-size: 0.86rem;
  }
  .own {
    margin-left: auto;
  }
</style>
