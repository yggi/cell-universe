<script lang="ts">
  // A device's Edit › MIDI (decision 147), in sections of their own, each an address (`edit/midi/<section>`): Routes, its
  // MIDI jacks with the loaded setup's routes and the clock; Controls, what it sends and takes by name; and, where its
  // driver reads its configurable controls' templates, Templates, what each of its controls sends in each.
  import { driverOf, type DevicePage } from '../../core';
  import DeviceControls from '../DeviceControls.svelte';
  import { route, tierHref } from '../route.svelte';
  import Segmented from '../../ui/Segmented.svelte';
  import Jacks from './Jacks.svelte';
  import Templates from './Templates.svelte';

  let { page }: { page: DevicePage } = $props();
  type Section = 'routes' | 'controls' | 'templates';
  const store = $derived(driverOf(page.driver)?.templates);
  const sections = $derived([
    { value: 'routes' as Section, label: 'Routes' },
    { value: 'controls' as Section, label: 'Controls' },
    ...(store ? [{ value: 'templates' as Section, label: store.label.replace(/^MIDI /, '').replace(/^./, (c) => c.toUpperCase()) }] : []),
  ]);
  const asked = $derived(route.tier?.split('/')[2] as Section | undefined);
  const section = $derived(sections.some((s) => s.value === asked) ? asked! : 'routes');
  const go = (s: Section) => location.replace(tierHref(page, s === 'routes' ? 'edit/midi' : `edit/midi/${s}`));
</script>

<div class="midi-page">
  <Segmented label="MIDI's sections" options={sections} value={section} onchange={go} small />
  {#if section === 'templates' && store}
    <Templates {page} {store} />
  {:else if section === 'controls'}
    <div class="scroll"><DeviceControls {page} /></div>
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
  .scroll {
    overflow: auto;
    min-height: 0;
  }
</style>
