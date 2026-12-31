<script lang="ts">
  // This computer's Manage › Audio (decisions 150, 167 and 215): where it plays, as the audio tab chooses it, and the
  // interfaces no other driver claims, its own. Its cables are its own page's, as every device's are (decision 214).
  import { driverFor, type DevicePage } from '../../core';
  import { Section } from '@yggi/cell-ui/ui';
  import OutputPicker from '../OutputPicker.svelte';
  import OutputRouting from '../OutputRouting.svelte';
  import HostInterfaces from './HostInterfaces.svelte';

  let { page }: { page: DevicePage } = $props();
  const driver = $derived(driverFor(page));
</script>

<div class="audio">
  {#if driver?.output}
    <Section title="Its output" level={3}>
      <OutputPicker />
      <OutputRouting />
    </Section>
  {/if}
  {#if driver?.unclaimed?.audio}<HostInterfaces />{/if}
</div>

<style>
  .audio {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    overflow: auto;
    min-height: 0;
  }
</style>
