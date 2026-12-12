<script lang="ts">
  // The proposed page of a setup (cell-universe#233): decision 147's tiers on a setup's page, decision 139's three tiers
  // its three tables: Manage › Devices (what it is, the Device check), Edit › Routes (how it is configured, the Wire
  // check), Use › Settings (the state it is put in, the Interplay check). The graph stays the Overview. Drawn with core's
  // rows (`deviceRows`, `routeRows`, `groupRoutes`, `freeEnds`, `planLoads`, `settingRows`) over the owner's studio:
  // the Circuit Tracks, the EP-133, the MS-70CDR and the L6max; what is online, each wire's state, the route found, the
  // captures and the checks' verdicts are illustrative.
  import {
    COMPUTER,
    deviceRows,
    driverOf,
    freeEnds,
    graphOf,
    groupRoutes,
    loadWords,
    planLoads,
    ROLE_WORDS,
    routeRows,
    settingRows,
    SIGNAL_NAMES,
    type DevicePage,
    type DeviceRow,
    type LibraryPage,
    type RouteRow,
    type RouteState,
    type SettingRow,
    type SetupPage,
    type Signal,
    type Wire,
    type WireState,
  } from '../../src/core';
  import DeviceIcon from '../../src/app/item/DeviceIcon.svelte';
  import SetupGraph from '../../src/app/setups/SetupGraph.svelte';
  import Dot from '../../src/ui/Dot.svelte';
  import Segmented from '../../src/ui/Segmented.svelte';
  import TabList from '../../src/ui/TabList.svelte';
  import Table from '../../src/ui/Table.svelte';
  import type { Tone } from '../../src/ui/tone';
  import Head from './Head.svelte';

  type View = 'overview' | 'devices' | 'routes' | 'pairs' | 'settings';
  let { view }: { view: View } = $props();

  // the owner's studio, as pages (illustrative titles and ports)
  const dev = (name: string, title: string, driver: string, extra: Partial<DevicePage> = {}): DevicePage =>
    ({ kind: 'device', name: `devices/${name}`, title, driver, meta: {}, body: '', ...extra }) as unknown as DevicePage;
  const CT = dev('circuit-tracks', 'Circuit Tracks', 'circuit-tracks', { port: 'Circuit Tracks' });
  const EP = dev('ep-133', 'EP-133', 'ep-133', { port: 'EP-133 KO II' });
  const MS = dev('ms-70cdr', 'MS-70CDR', 'zoom-ms-70cdr', { port: 'ZOOM MS Series' });
  const L6 = dev('l6max', 'L6max', 'zoom-livetrak-l6max', { port: 'L6max Mixer Control Port' });
  const NTS = dev('nts-1', 'NTS-1 mkII', 'nts-1-mk2', { port: 'NTS-1 digital kit mkII' });
  const PAGES = [CT, EP, MS, L6, NTS];
  const byName = new Map(PAGES.map((p) => [p.name, p]));
  const title = (n: string) => (n === COMPUTER ? 'This computer' : (byName.get(n)?.title ?? n));

  const SETUP: Pick<SetupPage, 'devices' | 'routes' | 'loads'> = {
    devices: [CT.name, EP.name, MS.name, L6.name],
    routes: [
      { from: CT.name, to: L6.name, signal: 'audio', out: 'Outputs L/Mono and R', in: 'INPUT 5 (L/R)' },
      { from: EP.name, to: L6.name, signal: 'audio', out: 'Output', in: 'INPUT 6 (L/R)' },
      { from: L6.name, to: MS.name, signal: 'audio', out: 'AUX SEND 1', in: 'INPUT (L/MONO, R)' },
      { from: MS.name, to: L6.name, signal: 'audio', out: 'OUTPUT (L/MONO, R)', in: 'INPUT 7 (L/R)' },
      { from: CT.name, to: EP.name, signal: 'clock', out: 'Sync', in: 'Sync in' },
    ],
    loads: [
      { device: L6.name, slot: 1 },
      { device: CT.name, part: 'synth1', slot: 11 },
      { device: CT.name, part: 'synth2', slot: 30 },
      { device: MS.name, slot: 7 },
    ],
  };
  // the route a Wire check found and the page lacks (illustrative)
  const FOUND = { from: CT.name, to: L6.name, signal: 'audio' as const, out: 'Headphones', in: 'INPUT 8 (L/R)' };
  const graph = graphOf(SETUP, (n) => byName.get(n), driverOf);
  const shown = graphOf({ ...SETUP, routes: [...SETUP.routes, FOUND] }, (n) => byName.get(n), driverOf);
  const found = new Set(shown.wires.filter((w) => w.route === FOUND || w.route?.out === 'Headphones').map((w) => w.key));

  // the MS-70CDR away; the NTS-1 plugged in and left out (illustrative)
  const online = (n: string) => n === COMPUTER || (n !== MS.name && n !== 'devices/gone');
  const stateOf = (w: Wire): WireState => {
    if (!online(w.from) || !online(w.to)) return 'absent';
    if (w.via === 'usb' || w.signal === 'clock' || w.route?.out === 'Outputs L/Mono and R') return 'verified';
    return 'unverified';
  };

  const devices = deviceRows(SETUP, graph, PAGES, online, driverOf);
  const routes = routeRows(shown, stateOf, found);
  let by = $state<'kind' | 'pair'>('kind');
  $effect.pre(() => {
    by = view === 'pairs' ? 'pair' : 'kind';
  });
  const groups = $derived(groupRoutes(routes, by, title));
  const flat = $derived(groups.flatMap((g) => g.rows.map((r, i) => ({ ...r, head: i === 0 ? `${g.label} · ${g.rows.length}` : undefined }))));
  type Flat = (typeof flat)[number];

  // a smart add: the from device's free outputs, the to device's free inputs, of the signal chosen
  let addFrom = $state(L6.name);
  let addTo = $state(EP.name);
  let addSignal = $state<Signal>('audio');
  const outs = $derived(freeEnds(graph, addFrom, addSignal, 'out'));
  const ins = $derived(freeEnds(graph, addTo, addSignal, 'in'));

  const plans = planLoads(
    SETUP,
    (n) => byName.get(n) as LibraryPage | undefined,
    driverOf,
    () => undefined,
    () => ({}),
  );
  const CAPTURES = [
    { page: 'setups/studio/routing', says: 'Routing map: what each input heard, kept 10 Dec' },
    { page: `${CT.name}/profile`, device: CT.name, says: 'Profile: its identity and its channels, kept 10 Dec' },
    { page: `${L6.name}/profile`, device: L6.name, says: 'Profile: its identity and its scenes, kept 10 Dec' },
  ];
  const settings = settingRows(plans, CAPTURES, (p) => loadWords(p, title(p.device)));

  const TIER: Record<View, 'overview' | 'control' | 'edit' | 'manage'> = { overview: 'overview', settings: 'control', routes: 'edit', pairs: 'edit', devices: 'manage' };
  const SUBS = {
    overview: [],
    control: [
      { id: 'settings', label: 'Settings' },
      { id: 'controls', label: 'Controls' },
      { id: 'soundcheck', label: 'Soundcheck' },
    ],
    edit: [
      { id: 'routes', label: 'Routes' },
      { id: 'patch', label: 'Patch' },
      { id: 'clock', label: 'Clock' },
      { id: 'modes', label: 'Modes' },
    ],
    manage: [
      { id: 'devices', label: 'Devices' },
      { id: 'checks', label: 'Checks' },
    ],
  } as const;
  let sub = $state('');
  $effect.pre(() => {
    sub = view === 'pairs' ? 'routes' : view;
  });

  const STANDING: Record<DeviceRow['standing'], { tone: Tone; words: string }> = {
    here: { tone: 'on', words: 'in it, here' },
    away: { tone: 'warn', words: 'in it, away' },
    outside: { tone: 'look', words: 'here, left out' },
    idle: { tone: 'off', words: 'neither' },
  };
  const ROUTE_TONE: Record<RouteState, Tone> = { heard: 'ok', declared: 'on', failed: 'warn', missing: 'warn', found: 'look' };

  const DEVICE_COLUMNS = [
    { id: 'in', label: 'In it', width: '4.5rem', align: 'center' as const },
    { id: 'title', label: 'Device' },
    { id: 'standing', label: 'Stands', width: '9rem' },
    { id: 'online', label: 'Online', width: '5rem', align: 'center' as const },
    { id: 'declared', label: 'Page', width: '5rem', align: 'center' as const },
    { id: 'roles', label: 'Roles', width: '16rem' },
    { id: 'jacks', label: 'Jacks used', width: '6.5rem', align: 'end' as const },
  ];
  const ROUTE_COLUMNS = [
    { id: 'state', label: 'State', width: '7rem' },
    { id: 'kind', label: 'Kind', width: '4.5rem' },
    { id: 'from', label: 'From' },
    { id: 'to', label: 'To' },
    { id: 'channels', label: 'Channels', width: '12rem' },
    { id: 'acts', label: 'Actions', width: '10rem', quiet: true, align: 'end' as const },
  ];
  const SETTING_COLUMNS = [
    { id: 'n', label: '#', width: '2.5rem', align: 'end' as const },
    { id: 'kind', label: 'Kind', width: '6rem' },
    { id: 'device', label: 'For', width: '11rem' },
    { id: 'says', label: 'What it does' },
    { id: 'acts', label: 'Actions', width: '8rem', quiet: true, align: 'end' as const },
  ];
  const counts = (s: RouteState) => routes.filter((r) => r.state === s).length;
</script>

{#snippet face()}<span class="glyph">⌘</span>{/snippet}

{#snippet check(name: string, tone: Tone, says: string)}
  <p class="check row"><Dot {tone} /><strong>{name} check</strong><span class="soft">{says}</span><button type="button" class="ghost dotted">Run</button></p>
{/snippet}

{#snippet deviceCell(r: DeviceRow, c: { id: string })}
  {#if c.id === 'in'}<input type="checkbox" checked={r.inSetup} aria-label="{r.title} in this setup" class="new-row" />
  {:else if c.id === 'title'}<span class="row">
      {#if r.driver}<DeviceIcon driver={r.driver} online={r.online} height={18} />{/if}{r.title}
    </span>
  {:else if c.id === 'standing'}<span class="row"><Dot tone={STANDING[r.standing].tone} />{STANDING[r.standing].words}</span>
  {:else if c.id === 'online'}<Dot tone={r.online ? 'on' : 'off'} title={r.online ? 'online' : 'not online'} />
  {:else if c.id === 'declared'}{#if r.declared}<Dot tone="on" title="has a page" />{:else}<span class="warn">none</span>{/if}
  {:else if c.id === 'roles'}<span class="soft">{r.roles.map((x) => ROLE_WORDS[x.role]?.label ?? x.role).join(', ') || '–'}</span>
  {:else}<span class="num">{r.inSetup ? `${r.jacks.used} of ${r.jacks.of}` : '–'}</span>{/if}
{/snippet}

{#snippet routeCell(r: RouteRow, c: { id: string })}
  {#if c.id === 'state'}<span class="row"><Dot tone={ROUTE_TONE[r.state]} /><span class:new={r.state === 'found'}>{r.state}</span></span>
  {:else if c.id === 'kind'}<span class="sig">{r.kind === 'usb' ? 'USB' : r.kind === 'sync' ? 'Sync' : SIGNAL_NAMES[r.kind]}</span>
  {:else if c.id === 'from'}{title(r.from)}{#if r.out && r.kind !== 'usb'}<span class="soft jack">{r.out}</span>{/if}
  {:else if c.id === 'to'}{title(r.to)}{#if r.in}<span class="soft jack">{r.in}</span>{/if}
  {:else if c.id === 'channels'}<span class="soft" class:warn={!!r.problem}>{r.carries ?? r.channels ?? ''}</span>
  {:else if r.state === 'found'}<span class="acts"><button type="button" class="new">Add</button></span>
  {:else if r.kind !== 'usb'}<span class="acts"><button type="button" class="ghost">Check</button><button type="button" class="ghost">Remove</button></span>
  {:else}<span class="acts"><button type="button" class="ghost">Check</button></span>{/if}
{/snippet}

{#snippet settingCell(r: SettingRow, c: { id: string })}
  {#if c.id === 'n'}<span class="num soft">{settings.indexOf(r) + 1}</span>
  {:else if c.id === 'kind'}<span class="sig">{r.kind === 'load' ? 'Load' : 'Verify'}</span>
  {:else if c.id === 'device'}{r.device ? title(r.device) : 'the setup'}{#if r.part}<span class="soft"> · {r.part}</span>{/if}
  {:else if c.id === 'says'}<span class:warn={r.problems.length > 0}>{r.says}</span>
  {:else if r.kind === 'load'}<button type="button" class="ghost">Edit</button><button type="button" class="ghost">↑↓</button>
  {:else}<button type="button" class="ghost dotted">Verify</button>{/if}
{/snippet}

<div class="page">
  <Head
    title="Studio"
    kind="SETUP"
    {face}
    facts={[`${SETUP.devices.length} devices`, `${SETUP.routes.length} routes`, `${SETUP.loads!.length} loads`]}
    status={{ tone: 'look', text: '3 of 4 here' }}
    actions={[
      { label: 'Run the app on it', icon: 'play', primary: true },
      { label: 'Load Studio', icon: 'read' },
    ]}
    parts={[
      { id: 'overview', label: 'Overview' },
      { id: 'control', label: 'Use', count: 3 },
      { id: 'edit', label: 'Edit', count: 4 },
      { id: 'manage', label: 'Manage', count: 2 },
    ]}
    part={TIER[view]}
  />
  {#if TIER[view] !== 'overview'}
    <div class="subs"><TabList tabs={SUBS[TIER[view]]} bind:value={sub} label="Its sub-pages" /></div>
  {/if}

  {#if view === 'overview'}
    <div class="graph">
      <SetupGraph nodes={shown.nodes} wires={shown.wires} {stateOf} {online} {title} checking={null} selected={null} onselect={() => {}} proposed={[...found]} />
    </div>
    <section class="cards">
      <article class="card">
        <header>
          <h2>Devices</h2>
          <span class="soft small">Manage › Devices</span>
        </header>
        <p class="row"><Dot tone="on" /> 3 of 4 here</p>
        <p class="row"><Dot tone="warn" /> MS-70CDR away</p>
        <p class="row"><Dot tone="look" /> NTS-1 mkII here, left out</p>
        <p class="row soft small"><Dot tone="look" /> Device check: one away</p>
      </article>
      <article class="card">
        <header>
          <h2>Routes</h2>
          <span class="soft small">Edit › Routes</span>
        </header>
        <p class="row"><Dot tone="ok" /> {counts('heard')} heard · <Dot tone="on" /> {counts('declared')} declared</p>
        <p class="row"><Dot tone="warn" /> {counts('missing')} missing</p>
        <p class="row"><Dot tone="look" /> {counts('found')} found, not on the page</p>
        <p class="row soft small"><Dot tone="look" /> Wire check: kept 10 Dec</p>
      </article>
      <article class="card">
        <header>
          <h2>Settings</h2>
          <span class="soft small">Use › Settings</span>
        </header>
        <p class="row"><Dot tone="on" /> {plans.length} loads, in order</p>
        <p class="row"><Dot tone="on" /> {CAPTURES.length} captures to verify</p>
        <p class="row soft small"><Dot tone="off" /> Interplay check: never run</p>
      </article>
    </section>
  {:else if view === 'devices'}
    {@render check('Device', 'look', 'MS-70CDR is away; the rest each the one it says it is')}
    <div class="new-row box">
      <Table
        columns={DEVICE_COLUMNS}
        rows={devices}
        key={(r) => r.name}
        cell={deviceCell}
        label="The setup's devices"
        group={(r, i) => (i === 0 ? 'In this setup' : r.inSetup ? undefined : devices[i - 1]?.inSetup ? 'Not in it' : undefined)}
      />
    </div>
    <p class="row">
      <button type="button" class="dotted">Add device…</button><span class="soft small">
        by family and model, as the Devices view's (decision 126); ticking a row takes it in or out with an Undo, its routes with it
      </span>
    </p>
  {:else if view === 'routes' || view === 'pairs'}
    {@render check('Wire', 'look', '1 route found and not on the page, 3 missing while the MS-70CDR is away')}
    <div class="row between">
      <Segmented
        options={[
          { value: 'kind', label: 'By kind' },
          { value: 'pair', label: 'By pair' },
        ]}
        bind:value={by}
        label="Group the routes"
        small
      />
      <span class="soft small">{routes.length} rows · {routes.filter((r) => r.kind === 'usb').length} of them a device's USB cable, derived</span>
    </div>
    <div class="new-row box">
      <Table columns={ROUTE_COLUMNS} rows={flat} key={(r: Flat) => r.key} cell={routeCell} label="The setup's routes" group={(r: Flat) => r.head} compact />
    </div>
    <form class="add new-row box" onsubmit={(e) => e.preventDefault()}>
      <strong>Add a route</strong>
      <select bind:value={addSignal} aria-label="What it carries">
        {#each ['audio', 'midi', 'clock'] as s (s)}<option value={s}>{SIGNAL_NAMES[s as Signal]}</option>{/each}
      </select>
      <select bind:value={addFrom} aria-label="From">
        {#each SETUP.devices as n (n)}<option value={n}>{title(n)}</option>{/each}
      </select>
      <select aria-label="Its output">
        {#each outs as o (o.words)}<option>{o.words}</option>{:else}<option>no free output</option>{/each}
      </select>
      <span>→</span>
      <select bind:value={addTo} aria-label="To">
        {#each SETUP.devices as n (n)}<option value={n}>{title(n)}</option>{/each}
      </select>
      <select aria-label="Its input">
        {#each ins as o (o.words)}<option>{o.words}</option>{:else}<option>no free input</option>{/each}
      </select>
      <button type="button" class="primary">Add</button>
      <span class="soft small">only the jacks no cable takes: {title(addFrom)} has {outs.length} free outputs, {title(addTo)} {ins.length} free inputs</span>
    </form>
  {:else}
    {@render check('Interplay', 'off', 'never run: voices played and measured, programs swept, the clock heard back')}
    <div class="new-row box">
      <Table
        columns={SETTING_COLUMNS}
        rows={settings}
        key={(r) => r.key}
        cell={settingCell}
        label="What the setup applies, in order"
        group={(r, i) => (i === 0 ? 'Loads, in the order they are sent' : r.kind === 'capture' && settings[i - 1]?.kind === 'load' ? 'Captures to verify' : undefined)}
      />
    </div>
    <p class="row">
      <button type="button" class="primary">Load Studio</button><button type="button" class="dotted">Add a load…</button><span class="soft small">
        one question before anything is sent, one Undo after (decision 074)
      </span>
    </p>
  {/if}
</div>

<style>
  .page {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }
  .subs {
    margin-top: -0.5rem;
  }
  .glyph {
    font-size: 1.4rem;
  }
  .graph {
    position: relative;
    overflow: hidden;
    height: 30rem;
    border: 1px solid var(--line);
    border-radius: 6px;
  }
  .cards {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.7rem;
  }
  .card,
  .box {
    border: 1px solid var(--line);
    border-radius: 6px;
    padding: 0.6rem 0.7rem;
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }
  .card header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.5rem;
  }
  h2 {
    font-size: 0.95rem;
    margin: 0;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    margin: 0;
    flex-wrap: wrap;
  }
  .between {
    justify-content: space-between;
  }
  .check {
    border: 1px dotted var(--soft);
    border-radius: 6px;
    padding: 0.4rem 0.6rem;
  }
  .dotted {
    border-style: dotted;
  }
  .new-row {
    border: 1px dashed var(--soft);
  }
  .new {
    border: 1px dashed var(--soft);
    border-radius: 3px;
    padding: 0 0.3rem;
  }
  .add {
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
  }
  .jack::before {
    content: ' · ';
  }
  .acts {
    display: inline-flex;
    gap: 0.3rem;
    white-space: nowrap;
  }
  .sig {
    font: 600 0.68rem var(--mono);
    letter-spacing: 0.04em;
  }
  .small {
    font-size: 0.8rem;
  }
</style>
