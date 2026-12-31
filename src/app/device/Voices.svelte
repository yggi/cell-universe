<script lang="ts">
  // A device's Edit › Voices (decision 215), or its Library where it sounds of nothing: what is on it as last read, beside
  // what the library has for it (decision 087's sides), and its programs by name, as its page says them (decision 212).
  // A sampler's samples and a synth's patches are sections of their own beside it. One no driver knows is its programs first.
  import { driverOf, type DevicePage } from '../../core';
  import Blocks from '../Blocks.svelte';
  import { blocksHere } from '../contrib';
  import Names from '../describe/Names.svelte';
  import { groupsOf } from '../relations.svelte';
  import { voicesSkips } from './tiers';

  let { page }: { page: DevicePage } = $props();
  const subject = $derived({ type: 'page' as const, page });
  const plain = $derived(!!driverOf(page.driver)?.generic);
  const skip = $derived(voicesSkips(page));
  const on = $derived(blocksHere(subject).some((b) => b.side === 'on' && !skip.includes(b.id)));
  /** What the library has for any device; a driver's own block says itself what it has. */
  const EVERY = ['for-it', 'documents', 'drums'];
  const any = $derived(
    blocksHere(subject).some((b) => b.side === 'for' && !skip.includes(b.id) && !EVERY.includes(b.id)) ||
      !!groupsOf(page).find((g) => g.key === 'for' && g.dir === 'in')?.pages.length ||
      !!driverOf(page.driver)?.documents?.length,
  );
</script>

<div class="voices">
  {#if plain}<Names {page} keys={['programs']} />{/if}
  <div class="sides" class:both={on}>
    {#if on}<section aria-label="On it">
        <Blocks {subject} side="on" {skip} />
      </section>{/if}
    <section aria-label="For it">
      {#if !any}<p class="soft">Nothing in the library is for it yet.</p>{/if}
      <Blocks {subject} side="for" {skip} />
    </section>
  </div>
  {#if !plain}<Names {page} keys={['programs']} />{/if}
</div>

<style>
  .voices {
    display: flex;
    flex-direction: column;
    gap: 1.2rem;
    min-height: 0;
    overflow: auto;
  }
  .sides {
    display: grid;
    gap: 1rem 1.4rem;
    align-items: start;
  }
  .sides.both {
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
  }
  .soft {
    margin: 0;
    color: var(--soft);
  }
  section {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    min-width: 0;
  }
</style>
