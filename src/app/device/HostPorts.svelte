<script lang="ts">
  // This computer's own MIDI ports on its Manage › MIDI (decision 167): the ports no device found speaks for, a system's
  // Midi Through or a program's virtual port, once listed as "other MIDI ports" under the devices.
  import { devices } from '../devices.svelte';
  import { Section } from '@yggi/cell-ui/ui';

  const ports = $derived(devices.ownPorts());
  const ways = (p: { inputs: number; outputs: number }) =>
    [p.inputs && (p.inputs > 1 ? `${p.inputs} in` : 'in'), p.outputs && (p.outputs > 1 ? `${p.outputs} out` : 'out')].filter(Boolean).join(' · ');
</script>

<Section title="Its own MIDI ports" count={ports.length} level={3}>
  {#if ports.length}
    <ul class="rows" aria-label="Its own MIDI ports">
      {#each ports as p (p.name)}<li><b>{p.name}</b><span class="soft">{ways(p)}</span></li>{/each}
    </ul>
  {:else}
    <p class="soft">{devices.midi ? 'Every MIDI port is a device’s.' : 'MIDI is not connected.'}</p>
  {/if}
</Section>

<style>
  .rows {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.3rem;
  }
  li {
    display: flex;
    gap: 0.6rem;
    align-items: baseline;
  }
  .soft {
    color: var(--soft);
  }
</style>
