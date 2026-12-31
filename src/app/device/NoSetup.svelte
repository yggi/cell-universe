<script lang="ts">
  // Said where a device's cables would stand and no setup is loaded (decisions 147 and 214): what isn't known without one,
  // a setup made of what is plugged in and the app run on it, or one of those kept.
  import type { SetupPage } from '../../core';
  import { Dot } from '@yggi/cell-ui/ui';
  import { hrefOf } from '../route.svelte';
  import { session } from '../session.svelte';
  import { setups } from '../setups.svelte';

  /** `unknown`: what is not known of it without a setup. */
  let { unknown }: { unknown: string } = $props();
  let busy = $state(false);
  /** A setup made of what is plugged in, saved and the app run on it (as Learn makes one, decision 129). */
  async function make() {
    busy = true;
    try {
      const name = await setups.save('What is plugged in', setups.current());
      const made = name ? session.library?.pages.get(name) : undefined;
      if (made?.kind === 'setup') setups.runOn(made as SetupPage);
    } finally {
      busy = false;
    }
  }
</script>

<div class="none">
  <p><Dot tone="look" /> No setup loaded: the app runs on what is plugged in, so {unknown} is not known.</p>
  <p class="acts">
    <button type="button" class="primary" disabled={busy} onclick={make}>Make a setup of what is plugged in</button>
    <a href={hrefOf('setups')}>Run the app on a setup…</a>
  </p>
</div>

<style>
  .none {
    border: 1px dashed var(--line-strong);
    border-radius: 6px;
    padding: 0.8rem 1rem;
  }
  .none p {
    margin: 0.2rem 0;
    display: flex;
    gap: 0.6rem;
    align-items: center;
    flex-wrap: wrap;
  }
</style>
