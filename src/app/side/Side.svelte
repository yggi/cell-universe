<script lang="ts">
  // The right pane (decision 076): the tab the bar's icons chose, beside the view or in a drawer. A drawer covers the
  // bar, so it carries the tabs itself, with their names.
  import Context from '../Context.svelte';
  import Icon from '../Icon.svelte';
  import { sidebar, TAB_NAMES } from '../sidebar.svelte';
  import AudioTab from './AudioTab.svelte';
  import SystemTab from './SystemTab.svelte';
  import MidiTab from './MidiTab.svelte';
  import SideTabs from './SideTabs.svelte';

  let { drawer = false }: { drawer?: boolean } = $props();
</script>

<div class="side" id="side-pane" role="region" aria-label={TAB_NAMES[sidebar.tab]}>
  {#if drawer}
    <div class="strip"><SideTabs named /><button class="ghost close" aria-label="Close" onclick={() => sidebar.close()}><Icon name="close" /></button></div>
  {:else}
    <div class="head">
      <span class="label">{TAB_NAMES[sidebar.tab]}</span><button class="ghost close" aria-label="Close the side pane" onclick={() => sidebar.close()}><Icon name="close" /></button>
    </div>
  {/if}
  <div class="body">
    {#if sidebar.tab === 'context'}<Context />
    {:else if sidebar.tab === 'audio'}<AudioTab />
    {:else if sidebar.tab === 'midi'}<MidiTab />
    {:else}<SystemTab />{/if}
  </div>
</div>

<style>
  .side {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 0.3rem 0 1rem;
    min-height: 2.4rem;
    border-bottom: 1px solid var(--line);
    flex: none;
  }
  .strip {
    display: flex;
    align-items: stretch;
    flex: none;
  }
  .strip :global(.tabs) {
    flex: 1;
  }
  .close {
    min-width: 36px;
    padding: 0 0.5rem;
    flex: none;
  }
  .body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
  }
</style>
