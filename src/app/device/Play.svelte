<script lang="ts">
  // A device's Play page (decision 214): its inside, the place pressed with its face under it, and the keys or pads of
  // the part it is of, one part chosen for both. This computer's inside is what the setup it runs on plays through it
  // (decision 184); a device whose driver tells no inside has its voices' keys and their knobs alone. What the person
  // learned on a voice's channel that no graph shows stands beside its keys. A place of its inside has an address
  // (`control/play/<node>`, decision 215): what its page's table opens.
  import { driverFor, type DevicePage, type NodeAt } from '../../core';
  import { Expand } from '@yggi/cell-ui/ui';
  import { playableOf } from '../contrib/index';
  import PlayPanel from '../PlayPanel.svelte';
  import { route } from '../route.svelte';
  import { session } from '../session.svelte';
  import ComputerStage from '../setups/ComputerStage.svelte';
  import { setups } from '../setups.svelte';
  import DeviceStage from './DeviceStage.svelte';
  import VoiceKnobs from './VoiceKnobs.svelte';

  let { page }: { page: DevicePage } = $props();
  const driver = $derived(driverFor(page));
  const playable = $derived(playableOf(page));
  const voice = $derived(playable?.voice);
  const parts = $derived(driver?.graph && driver.graph !== 'setup' ? playable?.parts : undefined);
  const asked = $derived(route.tier?.split('/')[2]);
  // svelte-ignore state_referenced_locally
  let chosen = $state.raw<NodeAt | undefined>(asked ? { node: asked } : undefined);
  $effect(() => {
    if (asked) chosen = { node: asked };
  });
  let large = $state(false);
  // (where its graph sets its knobs, those learned alone)
  const knobs = $derived((voice?.knobs ?? []).filter((k) => !parts || k.learned));
</script>

{#snippet inside()}
  {#if driver?.graph === 'setup'}
    {@const loaded = (void session.library, setups.loadedPage())}
    <ComputerStage page={loaded} heading={false} />
  {:else}<DeviceStage {page} bind:chosen keep={asked !== undefined} part={parts?.now} onpart={(p) => parts?.choose(p)} />{/if}
{/snippet}

<div class="play-page">
  {#if driver?.graph}
    <section class="inside" aria-label="Its inside">
      <Expand bind:open={large} label="Inside {page.title}" live peek={inside} large={inside} />
    </section>
  {/if}
  {#if playable}<PlayPanel {page} />{/if}
  {#if voice?.control && voice.channel && knobs.length}
    {#key voice.id}<VoiceKnobs target={{ ...voice, knobs }} />{/key}
  {/if}
</div>

<style>
  .play-page {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    overflow: auto;
    min-height: 0;
  }
  .inside {
    min-width: 0;
  }
</style>
