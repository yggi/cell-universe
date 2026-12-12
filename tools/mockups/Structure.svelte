<script lang="ts" module>
  export type StructureView = 'ct-use' | 'ct-edit' | 'sc-use' | 'st-flow' | 'st-table' | 'st-device' | 'st-routes' | 'st-settings';
</script>

<script lang="ts">
  // The site's structure proposed (2026-12-12): a tablet held sideways (1280 × 800), the tree a quarter of it. A device's
  // tiers open on their first sub-page, so the tree and the tabs list no child that is its tier again (Use › Remote, Edit ›
  // General, Manage › Device); the open tier's tab says its name beside its icon. A setup's tiers are its own nouns,
  // Devices, Routes and Settings, each a branch of the tree; its Overview a Flow or a Table, as a folder of samples is an
  // Atlas or a Table. The tree, the head and the tabs are the ui layer's; the device's names its driver's and the
  // sub-pages' the app's as built; the setup's routes and settings are illustrative, in the words its tables use today.
  import { driverOf } from '../../src/core';
  import DeviceIcon from '../../src/app/item/DeviceIcon.svelte';
  import Icon from '../../src/app/Icon.svelte';
  import type { IconName } from '../../src/app/icons';
  import Dot from '../../src/ui/Dot.svelte';
  import Head from '../../src/ui/Head.svelte';
  import Facts from '../../src/ui/Facts.svelte';
  import Segmented from '../../src/ui/Segmented.svelte';
  import Table from '../../src/ui/Table.svelte';
  import TreeEntry from '../../src/ui/TreeEntry.svelte';
  import TreeView, { type TreeNode } from '../../src/ui/TreeView.svelte';
  import type { Tone } from '../../src/ui/tone';
  import flowToday from './flow-today.png';

  let { view }: { view: StructureView } = $props();

  // ---- the tree -------------------------------------------------------------------------------------------------
  interface Row {
    readonly icon?: IconName;
    readonly driver?: string;
    readonly subtitle?: string;
    readonly count?: number | string;
    readonly tier?: boolean;
    readonly dot?: Tone;
    /** A row that is new here, or that this proposal takes away (drawn struck through, for the picture alone). */
    readonly mark?: 'new' | 'gone';
  }
  type N = TreeNode<Row>;
  const n = (id: string, label: string, data: Row = {}, children?: N[]): N => ({ id, label, data, ...(children ? { children } : {}) });

  const ctKids: N[] = [
    n('ct/use', 'Use', { tier: true, icon: 'play', count: 4 }, [
      n('ct/use/patches', 'Patches', { icon: 'read' }),
      n('ct/use/programs', 'Programs', { icon: 'read' }),
      n('ct/use/audition', 'Audition', { icon: 'play' }),
      n('ct/use/start', 'Start · stop', { icon: 'play' }),
    ]),
    n('ct/edit', 'Edit', { tier: true, icon: 'edit', count: 6 }, [
      n('ct/edit/midi', 'MIDI', { icon: 'midi' }),
      n('ct/edit/audio', 'Audio', { icon: 'plug' }),
      n('ct/edit/samples', 'Samples', { icon: 'list' }),
      n('ct/edit/settings', 'Settings', { icon: 'settings' }),
      n('ct/edit/patches', 'Patch editor', { icon: 'edit' }),
      n('ct/edit/nts', 'NTS-1 template', { icon: 'file', subtitle: 'a page for it' }),
    ]),
    n('ct/manage', 'Manage', { tier: true, icon: 'settings', count: 2 }, [n('ct/manage/probe', 'Probe', { icon: 'view' }), n('ct/manage/history', 'History', { icon: 'list' })]),
  ];
  const scKids: N[] = [
    n('sc/use', 'Use', { tier: true, icon: 'play' }),
    n('sc/edit', 'Edit', { tier: true, icon: 'edit' }),
    n('sc/manage', 'Manage', { tier: true, icon: 'settings' }),
  ];
  const studioKids: N[] = [
    n('st/devices', 'Devices', { tier: true, icon: 'device', count: 2 }, [
      n('st/devices/ct', 'Circuit Tracks', { driver: 'circuit-tracks', dot: 'on' }),
      n('st/devices/sc', 'Scarlett 2i2 USB', { driver: 'soundcard', dot: 'on' }),
    ]),
    n('st/routes', 'Routes', { tier: true, icon: 'plug', count: 4 }, [n('st/routes/patch', 'Patch', { icon: 'midi' }), n('st/routes/clock', 'Clock', { icon: 'clock' })]),
    n('st/settings', 'Settings', { tier: true, icon: 'settings', count: 4 }, [
      n('st/settings/controls', 'Controls', { icon: 'midi' }),
      n('st/settings/modes', 'Modes', { icon: 'settings' }),
    ]),
  ];
  const TREE: N[] = [
    n('home', 'Home', { icon: 'home' }),
    n('devices', 'Devices', { icon: 'device', count: 2 }, [
      n('ct', 'Circuit Tracks', { driver: 'circuit-tracks', subtitle: 'Novation Circuit Tracks · Circuit Tracks', dot: 'on' }, ctKids),
      n('sc', 'Scarlett 2i2 USB', { driver: 'soundcard', subtitle: 'an audio interface · audio Scarlett 2i2 USB', dot: 'on' }, scKids),
    ]),
    n('setups', 'Setups', { icon: 'setup', count: 1 }, [
      n('now', 'Plugged in now', { icon: 'plug', count: 2 }),
      n('studio', 'Studio', { icon: 'setup', subtitle: '2 of 2 here', dot: 'on' }, studioKids),
    ]),
    n('notes', 'Notes', { icon: 'note', count: 9 }),
    n('record', 'Record', { icon: 'resume' }),
    n('settings', 'Settings', { icon: 'settings' }),
  ];
  const AT: Record<StructureView, string> = {
    'ct-use': 'ct/use',
    'ct-edit': 'ct/edit',
    'sc-use': 'sc/use',
    'st-flow': 'studio',
    'st-table': 'studio',
    'st-device': 'st/devices/ct',
    'st-routes': 'st/routes',
    'st-settings': 'st/settings',
  };
  const OPEN: Record<StructureView, readonly string[]> = {
    'ct-use': ['devices', 'ct', 'ct/use', 'ct/edit', 'ct/manage', 'sc'],
    'ct-edit': ['devices', 'ct', 'ct/edit'],
    'sc-use': ['devices', 'ct', 'sc', 'setups'],
    'st-flow': ['devices', 'setups', 'studio'],
    'st-table': ['devices', 'setups', 'studio'],
    'st-device': ['devices', 'setups', 'studio', 'st/devices'],
    'st-routes': ['setups', 'studio', 'st/devices', 'st/routes', 'st/settings'],
    'st-settings': ['setups', 'studio', 'st/settings'],
  };
  let open = $state(new Set<string>());
  $effect.pre(() => {
    open = new Set(OPEN[view]);
  });

  // ---- the tabs: Overview, then each tier; the open one its icon and its name, then its other sub-pages -----------------
  interface Tier {
    readonly id: string;
    readonly label: string;
    readonly icon: IconName;
    /** Its sub-pages after its first, which is the tier itself. */
    readonly rest: readonly string[];
  }
  const DEVICE_TIERS: readonly Tier[] = [
    { id: 'use', label: 'Use', icon: 'play', rest: ['Patches', 'Programs', 'Audition', 'Start · stop'] },
    { id: 'edit', label: 'Edit', icon: 'edit', rest: ['MIDI', 'Audio', 'Samples', 'Settings', 'Patch editor'] },
    { id: 'manage', label: 'Manage', icon: 'settings', rest: ['Probe', 'History'] },
  ];
  const SC_TIERS: readonly Tier[] = [
    { id: 'use', label: 'Use', icon: 'play', rest: [] },
    { id: 'edit', label: 'Edit', icon: 'edit', rest: ['Audio'] },
    { id: 'manage', label: 'Manage', icon: 'settings', rest: [] },
  ];
  const SETUP_TIERS: readonly Tier[] = [
    { id: 'devices', label: 'Devices', icon: 'device', rest: ['Circuit Tracks', 'Scarlett 2i2 USB'] },
    { id: 'routes', label: 'Routes', icon: 'plug', rest: ['Patch', 'Clock'] },
    { id: 'settings', label: 'Settings', icon: 'settings', rest: ['Controls', 'Modes'] },
  ];
  const isSetup = $derived(view.startsWith('st-'));
  const tiers = $derived(isSetup ? SETUP_TIERS : view === 'sc-use' ? SC_TIERS : DEVICE_TIERS);
  const openTier: Record<StructureView, string | null> = {
    'ct-use': 'use',
    'ct-edit': 'edit',
    'sc-use': 'use',
    'st-flow': null,
    'st-table': null,
    'st-device': 'devices',
    'st-routes': 'routes',
    'st-settings': 'settings',
  };
  const openSub: Partial<Record<StructureView, string>> = { 'st-device': 'Circuit Tracks' };
  let overview = $state<'flow' | 'table'>('flow');
  $effect.pre(() => {
    overview = view === 'st-table' ? 'table' : 'flow';
  });

  // ---- a setup's devices, routes and settings (illustrative, in the words of `src/core/setups/tables.ts`) --------------
  interface RouteRow {
    readonly state: 'heard' | 'declared' | 'failed' | 'missing';
    readonly kind: string;
    readonly from: string;
    readonly to: string;
    readonly carries?: string;
    readonly device: 'ct' | 'sc' | 'both';
  }
  const ROUTES: readonly RouteRow[] = [
    { state: 'heard', kind: 'USB', from: 'Circuit Tracks · USB', to: 'This computer · USB', carries: 'MIDI in and out, clock', device: 'ct' },
    { state: 'heard', kind: 'Audio', from: 'Circuit Tracks · Outputs L/Mono and R', to: 'Scarlett 2i2 USB · Inputs 1 and 2', device: 'both' },
    { state: 'failed', kind: 'Audio', from: 'Circuit Tracks · Headphones', to: 'Scarlett 2i2 USB · Inputs', device: 'both' },
    { state: 'declared', kind: 'USB', from: 'Scarlett 2i2 USB · USB', to: 'This computer · USB', carries: 'audio, 2 in and 2 out', device: 'sc' },
  ];
  const STATE: Record<RouteRow['state'], Tone> = { heard: 'ok', declared: 'off', failed: 'warn', missing: 'look' };
  interface SettingRow {
    readonly order: number;
    readonly what: string;
    readonly how: string;
    readonly state: string;
    readonly tone: Tone;
    readonly device: 'ct' | 'sc';
  }
  const SETTINGS: readonly SettingRow[] = [
    { order: 1, what: 'Project', how: 'program change 3 on channel 16', state: 'loads', tone: 'on', device: 'ct' },
    { order: 2, what: 'Synth 1', how: 'Wobble Bass, from its page', state: 'loads', tone: 'on', device: 'ct' },
    { order: 3, what: 'Synth 2', how: 'patch 5 by program change', state: 'loads', tone: 'on', device: 'ct' },
    { order: 4, what: 'Input 1 and 2 gain', how: 'by hand: about 12 o’clock', state: 'checked by hand', tone: 'look', device: 'sc' },
  ];
  const DEVICES = [
    { id: 'ct' as const, title: 'Circuit Tracks', driver: 'circuit-tracks', stands: 'in it, here', roles: 'Synthesizer, Sampler, Sequencer' },
    { id: 'sc' as const, title: 'Scarlett 2i2 USB', driver: 'soundcard', stands: 'in it, here', roles: 'Interface' },
  ];
  const routesOf = (d: 'ct' | 'sc') => ROUTES.filter((r) => r.device === d || r.device === 'both');
  const settingsOf = (d: 'ct' | 'sc') => SETTINGS.filter((s) => s.device === d);
  let unfolded = $state(new Set<string>(['ct']));

  const ROUTE_COLUMNS = [
    { id: 'state', label: '', width: '1.6rem', quiet: true },
    { id: 'kind', label: 'Kind', width: '4.5rem' },
    { id: 'from', label: 'From' },
    { id: 'to', label: 'To' },
    { id: 'carries', label: 'Carries', width: '11rem' },
  ];
  const SETTING_COLUMNS = [
    { id: 'order', label: '#', width: '2rem' },
    { id: 'what', label: 'What', width: '11rem' },
    { id: 'how', label: 'How' },
    { id: 'state', label: 'Stands', width: '9rem' },
  ];
  const title = $derived(isSetup ? 'Studio' : view === 'sc-use' ? 'Scarlett 2i2 USB' : 'Circuit Tracks');
  const crumbs = $derived(
    view === 'ct-use'
      ? ['Devices', 'Circuit Tracks', 'Use']
      : view === 'ct-edit'
        ? ['Devices', 'Circuit Tracks', 'Edit']
        : view === 'sc-use'
          ? ['Devices', 'Scarlett 2i2 USB', 'Use']
          : view === 'st-device'
            ? ['Setups', 'Studio', 'Devices', 'Circuit Tracks']
            : view === 'st-routes'
              ? ['Setups', 'Studio', 'Routes']
              : view === 'st-settings'
                ? ['Setups', 'Studio', 'Settings']
                : ['Setups', 'Studio'],
  );
</script>

{#snippet routeCell(r: RouteRow, c: { id: string })}
  {#if c.id === 'state'}<span title={r.state}><Dot tone={STATE[r.state]} /></span>
  {:else if c.id === 'kind'}{r.kind}
  {:else if c.id === 'from'}{r.from}
  {:else if c.id === 'to'}{r.to}
  {:else if c.id === 'carries'}<span class="soft" class:new={!!r.carries}>{r.carries ?? ''}</span>{/if}
{/snippet}
{#snippet settingCell(s: SettingRow, c: { id: string })}
  {#if c.id === 'order'}<span class="num">{s.order}</span>
  {:else if c.id === 'what'}{s.what}
  {:else if c.id === 'how'}<span class="soft">{s.how}</span>
  {:else if c.id === 'state'}<span class="stands"><Dot tone={s.tone} />{s.state}</span>{/if}
{/snippet}
{#snippet routes(rows: readonly RouteRow[])}
  <Table columns={ROUTE_COLUMNS} {rows} key={(r) => r.from + r.to} cell={routeCell} label="Routes" compact />
{/snippet}
{#snippet settings(rows: readonly SettingRow[])}
  <Table columns={SETTING_COLUMNS} {rows} key={(s) => s.what} cell={settingCell} label="Settings" compact />
{/snippet}

<div class="tablet" data-mock="site-{view}">
  <header class="bar">
    <span class="brand">CELL UNIVERSE</span>
    {#each crumbs as c, i (i)}<span class="crumb" class:last={i === crumbs.length - 1}>{c}</span>{/each}
  </header>
  <aside class="side">
    <div class="search">Search 12 pages</div>
    <TreeView
      nodes={TREE}
      label="Library"
      isOpen={(x) => open.has(x.id)}
      toggle={(x) => {
        const o = new Set(open);
        if (o.has(x.id)) o.delete(x.id);
        else o.add(x.id);
        open = o;
      }}
      onactivate={() => undefined}
      selected={(x) => x.id === AT[view]}
    >
      {#snippet row(x)}
        <span class="rowx" class:tier={x.data.tier}>
          <TreeEntry
            title={x.data.tier ? x.label.toUpperCase() : x.label}
            subtitle={x.data.subtitle}
            count={x.data.count}
            strong={!x.id.includes('/') && !x.data.driver && !x.data.subtitle}
          >
            {#snippet icon()}
              {#if x.data.driver}<DeviceIcon driver={driverOf(x.data.driver)} online height={18} />
              {:else if x.data.icon && !x.data.tier}<Icon name={x.data.icon} size="0.95em" />{/if}
            {/snippet}
          </TreeEntry>
        </span>
      {/snippet}
    </TreeView>
  </aside>

  <main class="page">
    <Head {title} compact>
      {#snippet picture()}
        {#if isSetup}<span class="setup-ico"><Icon name="setup" size="1.4em" /></span>
        {:else}<DeviceIcon driver={driverOf(view === 'sc-use' ? 'soundcard' : 'circuit-tracks')} online height={32} />{/if}
      {/snippet}
      {#snippet end()}<span class="stands"><Dot tone="on" />{isSetup ? '2 of 2 here' : 'here'}</span>{/snippet}
      {#snippet actions()}
        <span class="acts">
          {#if isSetup}<button type="button"><Icon name="check" size="0.9em" /> Check all</button><button type="button">Soundcheck</button>
          {:else}<button type="button" class="primary">Read</button>{/if}
          <button type="button" aria-label="More"><Icon name="more" /></button>
        </span>
      {/snippet}
      {#if isSetup}<Facts dots num facts={[{ text: 'setup' }, { text: '2 devices' }, { text: '4 routes' }, { text: '4 settings' }]} />
      {:else}<Facts dots num facts={[{ text: view === 'sc-use' ? 'soundcard' : 'circuit-tracks' }]} />{/if}
    </Head>

    <nav class="parts" aria-label="Its tiers">
      <a href="#{view}" aria-current={openTier[view] === null ? 'page' : undefined}>Overview</a>
      {#each tiers as t (t.id)}
        {@const isOpen = openTier[view] === t.id}
        <span class="part" class:grouped={isOpen}>
          <a class="name" class:open={isOpen} href="#{view}" title={t.label} aria-current={isOpen && !openSub[view] ? 'page' : undefined}>
            <Icon name={t.icon} size="1.1em" />{#if isOpen}<span class="tiername">{t.label}</span>{/if}
          </a>
          {#if isOpen}{#each t.rest as s (s)}<a class="tool" href="#{view}" aria-current={openSub[view] === s ? 'page' : undefined}>{s}</a>{/each}{/if}
        </span>
      {/each}
      {#if openTier[view] === null && isSetup}
        <span class="switch">
          <Segmented
            small
            options={[
              { value: 'flow', label: 'Flow' },
              { value: 'table', label: 'Table' },
            ]}
            bind:value={overview}
            label="The setup as"
          />
        </span>
      {/if}
    </nav>

    <div class="body">
      {#if view === 'ct-use'}
        <div class="asis">as today’s Use › Remote: the face, its channels and Keep as preset, at the tier’s own address <code>~control</code></div>
        <div class="face"><DeviceIcon driver={driverOf('circuit-tracks')} online height={330} /></div>
      {:else if view === 'ct-edit'}
        <div class="asis">as today’s Edit › General: its setups, its checks, what it holds, its documents; the pages made for it are rows under Edit in the tree</div>
        <div class="cols">
          <section>
            <h4>Setups</h4>
            <p>In <a href="#st-table">Studio</a>.</p>
          </section>
          <section>
            <h4>Checks</h4>
            <p><Dot tone="off" /> Not probed yet · <a href="#ct-edit">Probe</a></p>
          </section>
          <section>
            <h4>What it holds</h4>
            <p><a href="#ct-edit">Samples</a> not read yet<br /><a href="#ct-edit">Patches</a> its synths, what each plays<br /><a href="#ct-edit">History</a> nothing kept yet</p>
          </section>
        </div>
      {:else if view === 'sc-use'}
        <div class="asis">as today’s Use › Record, its one sub-page: the tab says Use, nothing after it, and the tree no row under it</div>
        <p class="line">Its audio input, <b>Scarlett 2i2 USB</b>, on this computer. <button type="button" class="primary">● Record from it</button></p>
      {:else if view === 'st-flow'}
        <p class="line"><span>2 checked · <span class="bad">1 failed</span> · 1 unverified · 0 absent</span></p>
        <div class="flow">
          <img src={flowToday} alt="The setup's graph as drawn today" />
          <span class="full" title="Full screen"><Icon name="fit" /></span>
          <div class="asis over">as today’s graph, the whole room under the tabs and full screen a tap away; what it should show is its own issue</div>
        </div>
      {:else if view === 'st-table'}
        <p class="line"><span>2 checked · <span class="bad">1 failed</span> · 1 unverified · 0 absent</span><a class="add" href="#st-table">Add device…</a></p>
        <div class="devs new-box">
          {#each DEVICES as d (d.id)}
            {@const rs = routesOf(d.id)}
            {@const ss = settingsOf(d.id)}
            {@const isUnfolded = unfolded.has(d.id)}
            <section class="dev" class:open={isUnfolded}>
              <button
                type="button"
                class="sum"
                aria-expanded={isUnfolded}
                onclick={() => {
                  const u = new Set(unfolded);
                  if (u.has(d.id)) u.delete(d.id);
                  else u.add(d.id);
                  unfolded = u;
                }}
              >
                <span class="chev">{isUnfolded ? '▾' : '▸'}</span>
                <DeviceIcon driver={driverOf(d.driver)} online height={26} />
                <span class="dt"><b>{d.title}</b><span class="soft">{d.roles}</span></span>
                <span class="stands"><Dot tone="on" />{d.stands}</span>
                <span class="cnt">
                  <Icon name="plug" size="0.9em" />{rs.length} routes{#if rs.some((r) => r.state === 'failed')}<span class="bad"> · 1 failed</span>{/if}
                </span>
                <span class="cnt"><Icon name="settings" size="0.9em" />{ss.length} {ss.length === 1 ? 'setting' : 'settings'}</span>
              </button>
              {#if isUnfolded}
                <div class="details">
                  <h5>Routes</h5>
                  {@render routes(rs)}
                  <h5>Settings, in the order they are applied</h5>
                  {@render settings(ss)}
                  <a class="more" href="#st-device">Circuit Tracks in Studio →</a>
                </div>
              {/if}
            </section>
          {/each}
        </div>
      {:else if view === 'st-device'}
        <p class="line">
          <DeviceIcon driver={driverOf('circuit-tracks')} online height={26} /><b>Circuit Tracks</b><span class="stands"><Dot tone="on" />in it, here</span><span class="soft">
            8 jacks, 3 used
          </span><a class="add" href="#ct-use">Its own page →</a>
        </p>
        <div class="new-box">
          <h5>Its routes in Studio</h5>
          {@render routes(routesOf('ct'))}
          <h5>Its settings in Studio, in the order they are applied</h5>
          {@render settings(settingsOf('ct'))}
          <h5>Its controls in Studio</h5>
          <p class="soft">none bound · Learn from the MIDI log</p>
        </div>
      {:else if view === 'st-routes'}
        <div class="asis">as today’s Edit › Routes: one row a route, by kind or by pair, Add offering free jacks alone</div>
        {@render routes(ROUTES)}
      {:else if view === 'st-settings'}
        <div class="asis">as today’s Use › Settings: its loads in the order they are applied, then what is checked by hand</div>
        {@render settings(SETTINGS)}
      {/if}
    </div>
  </main>
</div>

<style>
  .tablet {
    width: 1280px;
    height: 800px;
    display: grid;
    grid-template-columns: 320px minmax(0, 1fr);
    grid-template-rows: 48px minmax(0, 1fr);
    overflow: hidden;
    background: var(--bg);
  }
  .bar {
    grid-column: 1 / -1;
    display: flex;
    align-items: center;
    gap: 0.9rem;
    padding: 0 1rem;
    border-bottom: 1px solid var(--line);
    font-size: 0.86rem;
    color: var(--soft);
  }
  .brand {
    font: 600 0.8rem var(--mono);
    letter-spacing: 0.2em;
    color: var(--text);
  }
  .crumb::before {
    content: '›';
    margin-right: 0.9rem;
    color: var(--line-strong);
  }
  .crumb.last {
    color: var(--text);
    font-weight: 600;
  }
  .side {
    border-right: 1px solid var(--line);
    overflow: hidden;
    padding: 0.6rem 0.4rem;
  }
  .search {
    border: 1px solid var(--line);
    border-radius: 4px;
    padding: 0.45rem 0.7rem;
    color: var(--soft);
    font-size: 0.86rem;
    margin: 0 0.3rem 0.6rem;
  }
  .rowx {
    display: flex;
    flex: 1;
    min-width: 0;
  }
  .rowx.tier :global(.title) {
    font: 600 0.7rem var(--mono);
    letter-spacing: 0.08em;
    color: var(--soft);
  }
  .page {
    padding: 0.9rem 1.4rem;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    min-width: 0;
  }
  .setup-ico {
    color: var(--k-setup, #e66ac8);
  }
  .acts {
    display: flex;
    gap: 0.4rem;
  }
  .stands {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    font-size: 0.84rem;
  }
  .parts {
    display: flex;
    align-items: stretch;
    gap: 0.1rem;
    border-bottom: 1px solid var(--line);
  }
  .parts a {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    min-height: 34px;
    padding: 0 0.65rem;
    color: var(--soft);
    text-decoration: none;
    font-size: 0.86rem;
    white-space: nowrap;
    border-bottom: 2px solid transparent;
    margin-bottom: -1px;
  }
  .parts a[aria-current='page'] {
    color: var(--text);
    border-bottom-color: var(--accent);
  }
  .part {
    display: flex;
  }
  .part.grouped {
    background: color-mix(in srgb, var(--panel) 60%, transparent);
    border-radius: 4px 4px 0 0;
  }
  .name {
    min-width: 40px;
    justify-content: center;
  }
  .name.open {
    color: var(--accent) !important;
    outline: 1px dashed var(--accent);
    outline-offset: -3px;
  }
  .tiername {
    font-size: 0.86rem;
    color: var(--text);
  }
  .switch {
    margin-left: auto;
    align-self: center;
    outline: 1px dashed var(--accent);
    outline-offset: 3px;
  }
  .body {
    flex: 1;
    min-height: 0;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }
  .asis {
    border: 1px dashed var(--line-strong);
    border-radius: 4px;
    padding: 0.4rem 0.7rem;
    font-size: 0.8rem;
    color: var(--soft);
  }
  .asis.over {
    position: absolute;
    left: 0.8rem;
    bottom: 0.8rem;
    background: var(--bg);
  }
  .new-box {
    outline: 1px dashed var(--accent);
    outline-offset: 4px;
    border-radius: 4px;
  }
  .face {
    display: flex;
    justify-content: center;
    padding-top: 0.5rem;
  }
  .cols {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1rem 2rem;
  }
  h4,
  h5 {
    font: 600 0.68rem var(--mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--soft);
    margin: 0.6rem 0 0.3rem;
  }
  a {
    color: var(--text);
  }
  .line {
    display: flex;
    align-items: center;
    gap: 0.7rem;
    margin: 0.2rem 0;
  }
  .add {
    margin-left: auto;
  }
  .bad {
    color: var(--bad, #ff6b5b);
  }
  .soft {
    color: var(--soft);
  }
  .new {
    outline: 1px dashed var(--accent);
    outline-offset: 2px;
  }
  .num {
    font-family: var(--mono);
  }
  .flow {
    position: relative;
    flex: 1;
    border: 1px solid var(--line);
    border-radius: 4px;
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--bg);
  }
  .flow img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
  .full {
    position: absolute;
    top: 0.6rem;
    right: 0.6rem;
    border: 1px solid var(--line);
    padding: 0.3rem;
    border-radius: 4px;
  }
  .devs {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .dev {
    border: 1px solid var(--line);
    border-radius: 4px;
  }
  .sum {
    all: unset;
    box-sizing: border-box;
    width: 100%;
    display: grid;
    grid-template-columns: 1rem auto minmax(0, 1fr) 8rem 11rem 8rem;
    align-items: center;
    gap: 0.8rem;
    padding: 0.5rem 0.8rem;
    cursor: pointer;
  }
  .dt {
    display: flex;
    flex-direction: column;
    font-size: 0.86rem;
  }
  .dt .soft {
    font-size: 0.76rem;
  }
  .cnt {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    font-size: 0.84rem;
  }
  .details {
    border-top: 1px solid var(--line);
    padding: 0.2rem 0.8rem 0.7rem 2.6rem;
  }
  .more {
    display: inline-block;
    margin-top: 0.5rem;
    font-size: 0.84rem;
  }
</style>
