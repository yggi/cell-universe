<script lang="ts">
  // The MIDI connection, in the context of the devices (decision 033): connected or not, and why not.
  import { devices } from './devices.svelte';
  // a section of the context, given its subject (decision 033), which it does not need
  let {}: { subject?: unknown } = $props();
</script>

<p><span class="led" class:on={!!devices.midi}></span><strong>{devices.midi ? 'Connected' : 'Not connected'}</strong></p>
{#if devices.error}<p class="warn small">{devices.error}</p>{/if}
<p class="soft small">Reading a device sends only what its maker documents, or what its maker's own tool was recorded sending; nothing is written to a device (decision 004).</p>

<style>
  p {
    margin: 0 0 0.5rem;
  }
  .small {
    font-size: 0.8rem;
  }
  .warn {
    color: var(--warn);
  }
  .led {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--faint);
    margin-right: 0.5rem;
  }
  .led.on {
    background: var(--ok);
    box-shadow: 0 0 6px var(--ok);
  }
</style>
