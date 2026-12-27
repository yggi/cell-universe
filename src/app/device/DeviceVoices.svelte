<script lang="ts">
  // A device's Use › Voices (decision 181, #339 step 3): its voices played in full, a tab each (a Circuit Tracks' Synth 1,
  // Synth 2, Drums, MIDI 1 and 2), the chosen one's keys or pads and its auto-play (decision 160), and that voice's knobs
  // beside them (decision 117): what its driver documents of the voice's part and what the person learned on its channel.
  import type { DevicePage } from '../../core';
  import { playableOf } from '../contrib/index';
  import PlayPanel from '../PlayPanel.svelte';
  import VoiceKnobs from './VoiceKnobs.svelte';

  let { page }: { page: DevicePage } = $props();
  const voice = $derived(playableOf(page)?.voice);
</script>

<div class="device-setup">
  <PlayPanel {page} />
  {#if voice?.knobs?.length && voice.control && voice.channel}
    {#key voice.id}<VoiceKnobs target={voice} />{/key}
  {/if}
</div>

<style>
  .device-setup {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    overflow: auto;
    min-height: 0;
  }
</style>
