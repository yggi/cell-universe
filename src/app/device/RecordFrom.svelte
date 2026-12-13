<script lang="ts">
  // An interface's or a recorder's Use › Record (decision 147): its audio input recorded in Record (decision 088), and a
  // recorder's card read in by Import's multitrack (decision 084). Arming and recording on the unit itself waits for a
  // vendor source (decision 004).
  import { driverOf, RECORDS_INTO_LIBRARY, type DevicePage } from '../../core';
  import { devices } from '../devices.svelte';
  import HostRecord from './HostRecord.svelte';
  import Icon from '../Icon.svelte';
  import { recorder } from '../record.svelte';
  import { hrefOf, route } from '../route.svelte';

  let { page }: { page: DevicePage } = $props();
  const input = $derived(devices.audioFor(page)?.input);
  const card = $derived(driverOf(page.driver)?.recorder);
  function record() {
    if (!input) return;
    recorder.close();
    recorder.deviceId = input.id;
    route.go('record');
  }
</script>

{#if card?.onto === RECORDS_INTO_LIBRARY}
  <!-- a recorder into the library (decision 167): this computer's sample and background recorders and their takes -->
  <HostRecord />
{:else}
  <section class="record" aria-label="Record">
    <div class="row">
      {#if input}
        <span>Its audio input, <b>{input.label}</b>, on this computer.</span>
        <span class="grow"></span>
        <button type="button" class="primary" onclick={record}><Icon name="record" size="0.9em" /> Record from it</button>
      {:else}
        <span class="soft">Its audio input isn’t heard on this computer: plugged in by USB and allowed in Record, it is.</span>
      {/if}
    </div>
    {#if card}
      <div class="row">
        <span>Recorded on its card: read in, each track a recording.</span>
        <span class="grow"></span>
        <a href={hrefOf('import')}>Import from its card</a>
      </div>
      <p class="soft small">Arming and recording on the unit waits for a vendor source: none documents it over MIDI (decision 004).</p>
    {/if}
  </section>
{/if}

<style>
  .record {
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
  }
  .row {
    display: flex;
    gap: 0.6rem;
    align-items: center;
    flex-wrap: wrap;
  }
  .row button {
    display: inline-flex;
    gap: 0.35rem;
    align-items: center;
  }
  .grow {
    flex: 1;
  }
  p {
    margin: 0;
  }
  .soft {
    color: var(--soft);
  }
  .small {
    font-size: 0.8rem;
  }
</style>
