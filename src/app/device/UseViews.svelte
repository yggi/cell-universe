<script lang="ts">
  // A device's Use page in two views (decision 181, #339 step 3), switched as a recording's Atlas and Table are: Remote,
  // its face as it stands (decision 020), and Setup, its voices played in full, a tab each, its keys or pads and that
  // voice's knobs beside them. Setup only where it is an instrument; the view kept per device in this browser, and an
  // address of its own (`control/remote/setup`).
  import type { Component } from 'svelte';
  import type { DevicePage, RemoteControl as Control } from '../../core';
  import Segmented from '../../ui/Segmented.svelte';
  import { playableOf } from '../contrib/index';
  import RemoteControl from '../drivers/RemoteControl.svelte';
  import type { ScreenProps } from '../drivers/face';
  import { keepText, keptText } from '../kept';
  import { route, tierHref } from '../route.svelte';
  import DeviceSetup from './DeviceSetup.svelte';

  let { page, control, Screen }: { page: DevicePage; control: Control; Screen?: Component<ScreenProps> } = $props();

  type View = 'remote' | 'setup';
  const VIEWS: readonly { value: View; label: string; title: string }[] = [
    { value: 'remote', label: 'Remote', title: 'Its face, played and set as it stands' },
    { value: 'setup', label: 'Setup', title: 'Its voices played in full, each with its knobs' },
  ];
  const playable = $derived(!!playableOf(page));
  const keptKey = $derived(`use-view.${page.name}`);
  const asked = $derived(route.tier?.split('/')[2]);
  const view = $derived<View>(!playable ? 'remote' : asked === 'setup' || asked === 'remote' ? asked : keptText(keptKey) === 'setup' ? 'setup' : 'remote');
  function go(v: View) {
    keepText(keptKey, v);
    location.replace(tierHref(page, `control/remote/${v}`));
  }
</script>

<div class="use-views">
  {#if playable}
    <Segmented small label="Use’s view" options={VIEWS} value={view} onchange={go} />
  {/if}
  {#if view === 'setup'}
    <DeviceSetup {page} />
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
