<script lang="ts">
  // A sub-page of a device's tier (decisions 130, 134 and 215), filling what is left under the head and the tabs: the one
  // thing it holds, or its sections, each an address (`edit/voices/samples`), one shown at a time, drawn from its text (decision 221). A tier with none lists
  // what is done in it.
  import type { DevicePage, LibraryPage } from '../../core';
  import { Segmented } from '@yggi/cell-ui/ui';
  import { shownAt, addressOf, type DoGroup } from '../contrib';
  import { tierHref } from '../route.svelte';
  import DoPage from './DoPage.svelte';
  import TierPage from './TierPage.svelte';

  let { page, group, tool }: { page: LibraryPage; group: DoGroup; tool?: string | undefined } = $props();
  const subject = $derived({ type: 'page' as const, page });
  const at = $derived(shownAt(subject, tool ? `${group}/${tool}` : group));
  const go = (id: string) => location.replace(tierHref(page, addressOf(subject, { id, group })));
</script>

{#if at}
  <div class="tool">
    {#if at.page.sections.length > 1}
      <div class="sections">
        <Segmented label="{at.page.label}: its sections" options={at.page.sections.map((s) => ({ value: s.id, label: s.label }))} value={at.section.id} onchange={go} small />
      </div>
    {/if}
    {#key at.section.id}<TierPage page={page as DevicePage} at={addressOf(subject, at.section)} section={at.section} />{/key}
  </div>
{:else}
  <div class="tool scroll"><DoPage page={page as DevicePage} groups={[group]} /></div>
{/if}

<style>
  .tool {
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
    flex: 1;
    min-height: 0;
  }
  .sections {
    display: flex;
    flex: none;
    overflow-x: auto;
  }
  .scroll {
    overflow: auto;
  }
</style>
