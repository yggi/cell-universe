<script lang="ts">
  // A ```setup block (decision 088): a setup as a mimic, the current one (`current`, the default) or a saved one by its
  // page's name, with the saved setups beside Now to look at instead; its wires checked from here, its page a link. A
  // device chosen on it brings its actions, as its providers declare them, into the strip below, beside its page.
  import { COMPUTER, stateOf, type SetupPage } from '../../core';
  import Hairline from '../../ui/Hairline.svelte';
  import ActionBar from '../ActionBar.svelte';
  import { clocks } from '../clock.svelte';
  import type { FenceProps } from '../contrib/types';
  import { devices } from '../devices.svelte';
  import DeviceIcon from '../item/DeviceIcon.svelte';
  import { hrefOf } from '../route.svelte';
  import { session } from '../session.svelte';
  import Mimic from '../setups/Mimic.svelte';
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
  const node = $derived(graph.nodes.find((n) => n.id === chosen && n.id !== COMPUTER));
  const device = $derived(node?.device);
  // the tabs: now, and the saved setups, so many as fit a line
  const tabs = $derived([{ name: null as string | null, title: 'Now' }, ...saved.slice(0, 4).map((p) => ({ name: p.name as string | null, title: p.title }))]);
</script>

<section class="setup" class:fill aria-label="Mimic">
  <div class="head">
    <h2 class="label">Mimic</h2>
    <div class="tabs" role="tablist" aria-label="The setup shown">
      {#each tabs as t (t.name ?? '')}
        <button role="tab" class="ghost tab" aria-selected={which === t.name} onclick={() => ((shown = t.name), (chosen = null))}>
          {t.title}{#if which === t.name}<Hairline intensity="bright" />{/if}
        </button>
      {/each}
    </div>
    <span class="grow"></span>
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
      <Mimic {setup} {chosen} onchoose={(n) => (chosen = n)} ticking={isApp && (!!clocks.run || !!clocks.leading()?.running)} />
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
    display: flex;
    align-items: center;
    gap: 0.25rem;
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
  .tab,
  .check {
    position: relative;
    min-height: 37px;
    padding: 0 0.6rem;
    border-radius: 0;
    color: var(--soft);
    font-size: 0.8rem;
    white-space: nowrap;
  }
  .tab[aria-selected='true'] {
    color: var(--text);
    font-weight: 650;
  }
  .grow {
    flex: 1;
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
