<script lang="ts">
  // One page of a device, drawn from its text (decision 221): the blocks its declaration makes of what the device is, or
  // the person's own, a note below the device's page; and that text changed over it, the page drawn from it as it is typed.
  // A page of one block fills what is left and scrolls within itself; one of several scrolls whole.
  import { blocksText, tierPageName, type DevicePage, type TierText } from '../../core';
  import { blocksHere, type Activity } from '../contrib';
  import Laid from '../Laid.svelte';
  import { session } from '../session.svelte';
  import TierEditor from './TierEditor.svelte';
  import { tierEdit } from './tier-edit.svelte';

  let { page, at, section }: { page: DevicePage; at: string; section: Activity } = $props();
  const subject = $derived({ type: 'page' as const, page });
  const first = $derived.by((): TierText => {
    const laid = blocksHere(subject).find((b) => b.id === section.id)?.laid as ((s: typeof subject) => TierText) | undefined;
    return laid?.(subject) ?? { body: blocksText([{ fence: 'block', says: { of: section.id } }]) };
  });
  const own = $derived(session.library?.pages.get(tierPageName(page.name, at)));
  const kept = $derived(own?.kind === 'prose' ? own : undefined);
  const saved = $derived<TierText>(kept ? { body: kept.body, ...(typeof kept.meta.layout === 'string' ? { layout: kept.meta.layout } : {}) } : first);
  let typed = $state.raw<TierText | undefined>();
  const text = $derived(typed ?? saved);
  const editing = $derived(tierEdit.at === page.name);
  const single = $derived(!text.layout && (text.body.match(/^```/gm)?.length ?? 0) === 2);
  $effect(() => () => {
    tierEdit.at = null;
  });
</script>

{#if editing}
  <TierEditor {page} {at} {section} {first} {saved} own={!!kept} bind:typed />
{/if}
<div class="text" class:single>
  {#if text.body.trim()}<Laid body={text.body} page={kept} device={page} layout={text.layout ?? ''} mine={!!kept} />
  {:else}<p class="soft">Nothing on this page.</p>{/if}
</div>

<style>
  .text {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    flex: 1;
    min-height: 0;
    overflow: auto;
  }
  .text.single {
    overflow: visible;
  }
  .text > :global(*) {
    flex-shrink: 0;
  }
  .text.single > :global(*) {
    flex-shrink: 1;
  }
</style>
