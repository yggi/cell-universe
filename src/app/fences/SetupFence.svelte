<script lang="ts">
  // A ```setup block (decision 089): a setup's diagram, the current one (`current`, the default) or a saved one by its
  // page's name, with the saved setups beside Now to look at instead; its wires checked from here, its page a link. A
  // device chosen on it brings its actions, as its providers declare them, into the strip below, beside its page. Large
  // on its corner's badge, as every picture is (decision 177).
  import { isHost, stateOf, type SetupPage } from '../../core';
  import Expand from '../../ui/Expand.svelte';
  import Hairline from '../../ui/Hairline.svelte';
  import TabList from '../../ui/TabList.svelte';
  import ActionBar from '../ActionBar.svelte';
  import { clocks } from '../clock.svelte';
  import type { FenceProps } from '../contrib/types';
  import { devices } from '../devices.svelte';
  import DeviceIcon from '../item/DeviceIcon.svelte';
  import { hrefOf } from '../route.svelte';
  import { session } from '../session.svelte';
  import SetupDiagram from '../setups/SetupDiagram.svelte';
  import { setups } from '../setups.svelte';

  let { text, fill = false }: FenceProps = $props();
  const saved = $derived(session.pages.filter((p): p is SetupPage => p.kind === 'setup').sort((a, b) => a.title.localeCompare(b.title)));
  const named = $derived(text.trim() && text.trim() !== 'current' ? text.trim() : null);
  let shown = $state<string | null | undefined>(undefined);
  const which = $derived(shown === undefined ? named : shown);
  const page = $derived(which ? saved.find((p) => p.name === which) : undefined);
  const setup = $derived.by(() => {
    void [devices.found, devices.audio, session.library];
    return page ?? setups.current();
  });
  const graph = $derived(setups.graph(setup));
  const plugged = $derived.by(() => {
    void [devices.found, devices.audio];
    return setups.plugged();
  });
  const unchecked = $derived(graph.wires.filter((w) => stateOf(w, plugged, setups.checks[w.key]) !== 'absent' && setups.checkable(w, graph) && !setups.checks[w.key]));
  async function checkAll() {
    for (const w of unchecked) await setups.check(w, graph);
  }
  const isApp = $derived(!page || (!!setup.clock && JSON.stringify(setup.clock) === JSON.stringify(clocks.chosen)));
  let chosen = $state<string | null>(null);
  /** Its diagram large, in the app's one sheet (decision 177). */
  let big = $state(false);
  const node = $derived(graph.nodes.find((n) => n.id === chosen && !isHost(n.id)));
  const device = $derived(node?.device);
  // the tabs: now, and the saved setups, so many as fit a line
  const tabs = $derived([{ name: null as string | null, title: 'Now' }, ...saved.slice(0, 4).map((p) => ({ name: p.name as string | null, title: p.title }))]);
</script>

{#snippet diagram()}
  <SetupDiagram {setup} {chosen} onchoose={(n) => (chosen = n)} ticking={isApp && (!!clocks.run || !!clocks.leading()?.running)} />
{/snippet}

<section class="setup" class:fill aria-label="Setup">
  <div class="head cell-ui-row nowrap">
    <h2 class="label">Setup</h2>
    <div class="tabs">
      <TabList
        tabs={tabs.map((t) => ({ id: t.name ?? '', label: t.title }))}
        value={which ?? ''}
        label="The setup shown"
        flush
        onselect={(id) => ((shown = id || null), (chosen = null))}
      />
    </div>
    <span data-grow></span>
    {#if unchecked.length || setups.checking}
      <button class="ghost check" disabled={!!setups.checking} onclick={checkAll}>
        {setups.checking ? 'Checking…' : `Check ${unchecked.length} wire${unchecked.length === 1 ? '' : 's'}`}
        {#if setups.checking}<Hairline motion="rotating" />{/if}
      </button>
    {/if}
    <a class="more" href={page ? hrefOf('setups', page.name) : hrefOf('setups')}>{page ? 'Its page' : 'Setups'}</a>
  </div>
  <div class="body">
    {#if setup.devices.length}
      <Expand bind:open={big} label="{page?.title ?? 'The setup now'}, its diagram" live fill>
        {#snippet peek()}{@render diagram()}{/snippet}
        {#snippet large()}{@render diagram()}{/snippet}
      </Expand>
    {:else}
      <p class="empty soft">
        Nothing of the library is plugged in. Plug a device in, connect MIDI or allow an audio input, then add it on <a href={hrefOf('devices')}>Devices</a>.
      </p>
    {/if}
  </div>
  {#if device}
    <div class="strip" aria-label="{device.title}: what it can do">
      <DeviceIcon driver={node?.driver} page={device} found={devices.foundFor(device)} online={!!devices.foundFor(device)} height={22} />
      <b>{device.title}</b>
      <div class="acts"><ActionBar subject={{ type: 'page', page: device }} keys={false} /></div>
      <a href={hrefOf('devices', device.name)}>Its page</a>
    </div>
  {/if}
</section>

<style>
  .setup {
    display: flex;
    flex-direction: column;
    min-height: 0;
    border: 1px solid var(--line-strong);
    background: color-mix(in srgb, var(--bg) 60%, var(--panel));
  }
  .fill {
    height: 100%;
  }
  .head {
    --lay-gap: var(--cell-ui-space-2);
    min-height: 38px;
    padding: 0 0.5rem 0 0.75rem;
    border-bottom: 1px solid var(--line);
    overflow: hidden;
  }
  h2 {
    margin: 0 0.6rem 0 0;
  }
  .tabs {
    display: flex;
    align-self: stretch;
    min-width: 0;
    overflow: hidden;
  }
  .check {
    position: relative;
    min-height: 37px;
    padding: 0 0.6rem;
    border-radius: 0;
    color: var(--soft);
    font-size: 0.8rem;
    white-space: nowrap;
  }
  .check {
    color: var(--text);
  }
  .more {
    padding: 0 0.4rem;
    color: var(--soft);
    font-size: 0.8rem;
    white-space: nowrap;
  }
  .body {
    flex: 1;
    min-height: 0;
  }
  .empty {
    margin: 0;
    padding: 1rem;
  }
  .strip {
    position: relative;
    display: flex;
    align-items: center;
    gap: 0.6rem;
    min-height: 52px;
    padding: 0.35rem 0.75rem;
    border-top: 1px solid var(--line-strong);
    background: var(--raise);
    flex-wrap: wrap;
  }
  .strip b {
    font-size: 0.85rem;
  }
  .acts {
    flex: 1 1 16rem;
    min-width: 0;
  }
  .acts :global(.actions) {
    margin: 0;
  }
  .strip a {
    font-size: 0.8rem;
    white-space: nowrap;
  }
</style>
