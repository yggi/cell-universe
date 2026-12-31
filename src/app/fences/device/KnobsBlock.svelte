<script lang="ts">
  // A ```knobs block (decision 221): the knobs of the part played, nothing where it has none; those the person learned
  // alone where its graph's faces set the rest.
  import { driverFor } from '../../../core';
  import { playableOf } from '../../contrib/index';
  import type { DeviceFenceProps } from '../../contrib/types';
  import VoiceKnobs from '../../device/VoiceKnobs.svelte';

  let { page }: DeviceFenceProps = $props();
  const graph = $derived(driverFor(page)?.graph);
  const playable = $derived(playableOf(page));
  const voice = $derived(playable?.voice);
  const parts = $derived(graph && graph !== 'setup' ? playable?.parts : undefined);
  const knobs = $derived((voice?.knobs ?? []).filter((k) => !parts || k.learned));
</script>

{#if voice?.control && voice.channel && knobs.length}
  {#key voice.id}<VoiceKnobs target={{ ...voice, knobs }} />{/key}
{/if}
