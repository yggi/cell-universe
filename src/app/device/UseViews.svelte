<script lang="ts">
  // A device's Use page in two views (decision 181, #339 step 3), switched as a recording's Atlas and Table are: Remote,
  // its face as it stands (decision 020), and Voices, its voices played in full, a tab each, its keys or pads and that
  // voice's knobs beside them. Voices only where it is an instrument; the view kept per device in this browser, and an
  // address of its own (`control/remote/voices`).
  import type { Component } from 'svelte';
  import type { DevicePage, RemoteControl as Control } from '../../core';
  import { Segmented } from '@yggi/cell-ui/ui';
  import { playableOf } from '../contrib/index';
  import RemoteControl from '../drivers/RemoteControl.svelte';
  import type { ScreenProps } from '../drivers/face';
  import { keepText, keptText } from '../kept';
  import { route, tierHref } from '../route.svelte';
  import DeviceVoices from './DeviceVoices.svelte';

  let { page, control, Screen }: { page: DevicePage; control: Control; Screen?: Component<ScreenProps> } = $props();

  type View = 'remote' | 'voices';
  const VIEWS: readonly { value: View; label: string; title: string }[] = [
    { value: 'remote', label: 'Remote', title: 'Its face, played and set as it stands' },
    { value: 'voices', label: 'Voices', title: 'Each played in full, with its knobs' },
  ];
  const playable = $derived(!!playableOf(page));
  const keptKey = $derived(`use-view.${page.name}`);
  const asked = $derived(route.tier?.split('/')[2]);
  const view = $derived<View>(
    !playable ? 'remote' : asked === 'voices' || asked === 'remote' ? asked : asked === 'setup' || ['voices', 'setup'].includes(keptText(keptKey) ?? '') ? 'voices' : 'remote',
  );
  function go(v: View) {
    keepText(keptKey, v);
    location.replace(tierHref(page, `control/remote/${v}`));
  }
</script>

<div class="use-views">
  {#if playable}
    <Segmented small label="Use’s view" options={VIEWS} value={view} onchange={go} />
  {/if}
  {#if view === 'voices'}
    <DeviceVoices {page} />
  {:else if Screen}
    <RemoteControl {page} {control} {Screen} />
  {:else}
    <RemoteControl {page} {control} />
  {/if}
</div>

<style>
  .use-views {
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
    min-height: 0;
    flex: 1;
  }
  .use-views > :global(:first-child) {
    align-self: flex-start;
  }
</style>
