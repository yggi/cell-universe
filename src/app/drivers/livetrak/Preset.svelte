<script lang="ts">
  // A mixer preset's page (decision 056): the values it holds on its mixer's strips, "–" where it holds none, and sent to
  // one plugged in, asked first where it sets a control never heard there, with an Undo.
  import { givenBy, mixerNamed, mixerOfPreset, type DevicePage, type LibraryPage } from '../../../core';
  import { devices } from '../../devices.svelte';
  import { session } from '../../session.svelte';
  import { mixers } from './mixer.svelte';
  import Strips from './Strips.svelte';

  let { page }: { page: LibraryPage } = $props();
  const map = $derived(mixerOfPreset(page, (n) => session.library?.pages.get(n)));
  const values = $derived(map.presetValues(givenBy(page.meta)));
  const count = $derived(Object.keys(values).length);
  const mixersOnline = $derived(devices.pages().filter((p): p is DevicePage => mixerNamed(p.driver) === map && !!devices.foundFor(p)));
</script>

<section class="preset" aria-label="{page.title}'s values">
  <p class="head">
    <span class="soft small">{count} of the {map.model.model}'s controls; the rest are left as they are when it is sent.</span>
    {#each mixersOnline as d (d.name)}
      <button type="button" class="primary" disabled={!count} onclick={() => mixers.apply(d, values, page.title)}>Send to {d.title}</button>
    {:else}<span class="soft small">Plug in an {map.model.model} to send it.</span>{/each}
  </p>
  <Strips {map} {values} />
</section>

<style>
  .head {
    display: flex;
    gap: 0.6rem;
    align-items: center;
    flex-wrap: wrap;
    margin: 0 0 0.75rem;
  }
  .head span:first-child {
    margin-right: auto;
  }
  .small {
    font-size: 0.8rem;
  }
</style>
