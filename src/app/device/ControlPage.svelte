<script lang="ts">
  // A device's Control or Edit part (decisions 130 and 134): the tool open, alone, filling what is left under the head
  // and the parts' row; the tools themselves are tabs in that row, and what is run rather than opened is the head's.
  // A group with no tool lists what is done in it.
  import type { DevicePage, LibraryPage } from '../../core';
  import Blocks from '../Blocks.svelte';
  import { activitiesHere, type DoGroup } from '../contrib';
  import DoPage from './DoPage.svelte';

  let { page, group, tool }: { page: LibraryPage; group: DoGroup; tool?: string | undefined } = $props();
  const tools = $derived(activitiesHere({ type: 'page', page }).filter((a) => a.group === group && a.block));
  // a tool's own sections follow its id (`midi/templates`): the tool is the first segment
  const chosen = $derived(tools.find((t) => t.id === tool?.split('/')[0]) ?? tools[0]);
</script>

{#if chosen}
  <div class="tool">
    {#key chosen.id}<Blocks subject={{ type: 'page', page }} only={chosen.id} panels />{/key}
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
  .scroll {
    overflow: auto;
  }
</style>
