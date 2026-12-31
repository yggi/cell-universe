<script lang="ts">
  // A device's Manage › MIDI › Patchbay (decision 167), where its driver routes MIDI between any ports (`Driver.patchbay`):
  // this computer's, the patch of the setup the app runs on as webmidi's matrix draws it (decisions 095 and 106), its
  // keys and its clock's followers among its rows; with no setup loaded, the app's own patch over what is plugged in. The
  // same matrix as the setup's Cables › Patch: one patch, two ways to it.
  import PatchBlock from '../setups/PatchBlock.svelte';
  import { pageHref, tierHref } from '../route.svelte';
  import { setups } from '../setups.svelte';

  const loaded = $derived(setups.loadedPage());
</script>

<section class="patchbay" aria-label="Patchbay">
  <p class="soft">
    {#if loaded}
      The patch of <a href={pageHref(loaded)}>{loaded.title}</a>, the setup the app runs on: what comes in on a row goes out on the columns it crosses.
      <a href={tierHref(loaded, 'cables/patch')}>Its Cables › Patch</a>
    {:else}
      No setup loaded: the patch over what is plugged in, kept in this browser. What comes in on a row goes out on the columns it crosses.
    {/if}
  </p>
  <PatchBlock setup={loaded ?? setups.current()} page={loaded} />
</section>

<style>
  .patchbay {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    min-height: 0;
  }
  .soft {
    color: var(--soft);
    margin: 0;
  }
</style>
