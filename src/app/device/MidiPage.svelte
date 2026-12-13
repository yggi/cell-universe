<script lang="ts">
  // A device's Edit › MIDI (decision 147), in sections of their own, each an address (`edit/midi/<section>`): Routes, its
  // MIDI jacks with the loaded setup's routes and the clock; Controls, what it sends and takes by name; and, where its
  // driver reads its configurable controls' templates, Templates, what each of its controls sends in each; where it routes
  // MIDI between any ports, Patchbay (the setup's matrix), and where it holds ports no device speaks for, Ports (decision 167).
  import { driverOf, type DevicePage } from '../../core';
  import Controls from './Controls.svelte';
  import { route, tierHref } from '../route.svelte';
  import Segmented from '../../ui/Segmented.svelte';
  import HostPorts from './HostPorts.svelte';
  import Jacks from './Jacks.svelte';
  import Patchbay from './Patchbay.svelte';
  import Templates from './Templates.svelte';

  let { page }: { page: DevicePage } = $props();
  type Section = 'routes' | 'patchbay' | 'ports' | 'controls' | 'templates';
  const driver = $derived(driverOf(page.driver));
  const store = $derived(driver?.templates);
  const sections = $derived([
    { value: 'routes' as Section, label: 'Routes' },
    ...(driver?.patchbay ? [{ value: 'patchbay' as Section, label: 'Patchbay' }] : []),
    ...(driver?.unclaimed?.midi ? [{ value: 'ports' as Section, label: 'Ports' }] : []),
    { value: 'controls' as Section, label: 'Controls' },
    ...(store ? [{ value: 'templates' as Section, label: store.label.replace(/^MIDI /, '').replace(/^./, (c) => c.toUpperCase()) }] : []),
  ]);
  const asked = $derived(route.tier?.split('/')[2] as Section | undefined);
  const section = $derived(sections.some((s) => s.value === asked) ? asked! : 'routes');
  const go = (s: Section) => location.replace(tierHref(page, s === 'routes' ? 'edit/midi' : `edit/midi/${s}`));
</script>

<div class="midi-page">
  <Segmented label="MIDI's sections" options={sections} value={section} onchange={go} small />
  {#if section === 'patchbay'}
    <Patchbay />
  {:else if section === 'ports'}
    <HostPorts />
  {:else if section === 'templates' && store}
    <Templates {page} {store} />
  {:else if section === 'controls'}
    <Controls {page} />
  {:else}
    <Jacks {page} signal="midi" />
  {/if}
</div>

<style>
  .midi-page {
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
    min-height: 0;
    flex: 1;
  }
  .midi-page > :global(:first-child) {
    align-self: flex-start;
  }
</style>
