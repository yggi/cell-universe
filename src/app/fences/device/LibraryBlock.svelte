<script lang="ts">
  // A ```library block (decision 221): what is on a device as last read (`of: on`), or what the library has for it
  // (`of: for`), the two sides of decision 087; what stands on a section of its own is left to it.
  import { driverFor } from '../../../core';
  import Blocks from '../../Blocks.svelte';
  import { blocksHere } from '../../contrib';
  import type { DeviceFenceProps } from '../../contrib/types';
  import { voicesSkips } from '../../device/tiers';
  import { groupsOf } from '../../relations.svelte';

  let { page, says }: DeviceFenceProps = $props();
  const subject = $derived({ type: 'page' as const, page });
  const side = $derived(says.of === 'on' ? ('on' as const) : ('for' as const));
  const skip = $derived(voicesSkips(page));
  const blocks = $derived(blocksHere(subject).filter((b) => b.side === side && !skip.includes(b.id)));
  /** What the library has for any device; a driver's own block says itself what it has. */
  const EVERY = ['for-it', 'documents', 'drums'];
  const any = $derived(
    side === 'on'
      ? blocks.length > 0
      : blocks.some((b) => !EVERY.includes(b.id)) || !!groupsOf(page).find((g) => g.key === 'for' && g.dir === 'in')?.pages.length || !!driverFor(page)?.documents?.length,
  );
</script>

<section aria-label={side === 'on' ? 'On it' : 'For it'}>
  {#if !any}<p class="soft">{side === 'on' ? `Nothing read from ${page.title} yet.` : 'Nothing in the library is for it yet.'}</p>{/if}
  <Blocks {subject} {side} {skip} />
</section>

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    min-width: 0;
  }
  p {
    margin: 0;
  }
</style>
