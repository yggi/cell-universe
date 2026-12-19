<script lang="ts">
  import { playWith } from '../run-setup';
  // A setup (decisions 048 and 051): its graph, its devices as nodes and its wires between them, then its wires as lists, the USB ones each device has to the
  // computer and the routes the person declared, each absent, unverified, verified or failed, checked here where it can
  // be (a MIDI round trip, a sound played and listened for) or by the person's word; what a failed check found, in a
  // sentence. On a setup's page, routes are added and removed, or drawn on the graph from one node to another. Its
  // clock (decision 080): who leads and who follows, the wires that carry it lit, what stands in its way in words, and
  // the app run on it; on the current setup, the app's own clock. Its run drawn over the graph's foot: who leads, where
  // the clock is and its tempo, Start, Continue and Stop where this computer leads (decision 109). The audio routes an
  // evaluation found and the setup lacks drawn on the graph dashed, and added from under it.
  import {
    COMPUTER,
    isHost,
    hostLeads,
    SIGNAL_NAMES,
    SIGNALS,
    TEMPO_RANGE,
    listenPath,
    positionText,
    loadWords,
    modeMismatches,
    partOfParameter,
    presetFor,
    clockRoles,
    channelChoices,
    routeEnd,
    valueWords,
    stateOf,
    type Anchor,
    type ItemPage,
    type Node,
    type Route,
    type SetupClock,
    type SetupPage,
    type Signal,
    type Wire,
    type WireState,
  } from '../../core';
  import { checks } from '../checks.svelte';
  import { isKept } from '../host-page';
  import FoundRoutes from '../checks/FoundRoutes.svelte';
  import { clocks } from '../clock.svelte';
  import { NumberField, PlayButton } from '@yggi/cell-ui/ui';
  import { patchbay } from '../patch.svelte';
  import PatchBlock from '../setups/PatchBlock.svelte';
  import { devices } from '../devices.svelte';
  import { setups, type SetupShape } from '../setups.svelte';
  import { states } from '../states.svelte';
  import { session } from '../session.svelte';
  import { notify } from '../notify.svelte';

  // On a setup's page in tiers (decisions 152 and 156), one part of it: its overview (the graph), its summary alone (the
  // line over the Overview's Table), its clock or its modes; with none, the whole of it in one column, as the current
  // setup is drawn.
  let { setup, page, part }: { setup: SetupShape; page?: SetupPage; part?: 'overview' | 'summary' | 'clock' | 'modes' } = $props();
  const whole = $derived(part === undefined);
  const shows = (p: 'overview' | 'clock' | 'modes') => part === undefined || part === p;
  const summed = $derived(shows('overview') || part === 'summary');

  const graph = $derived(setups.graph(setup));
  // the stream a wire's end anchors to, for its channels' choices (cell-universe#204)
  const streamAt = (node: string, key: string | undefined) => (key ? graph.nodes.find((n) => n.id === node)?.anchors.find((a) => a.key === key)?.stream : undefined);
  // the routes an evaluation found that it lacks (decision 109), drawn on the graph beside its own until added
  // (the current setup's page, drawn by the app, is what is plugged in: its found routes saved with a new setup, as before)
  const scope = $derived({ setup, ...(page && isKept(page) ? { page } : {}) });
  const found = $derived(checks.found(scope));
  // the devices plugged in that a setup's page leaves out (cell-universe#282): drawn faint on its Overview, with an Add
  const outside = $derived.by(() => {
    if (!page || part !== 'overview') return [];
    void [devices.found, devices.audio];
    const p = setups.plugged();
    const there = new Set(graph.nodes.map((n) => n.id));
    return devices
      .pages()
      .filter((d) => !there.has(d.name) && !isHost(d.name) && (p.midi(d.name) || p.audioIn(d.name) || p.audioOut(d.name)))
      .map((d) => d.name);
  });
  const shown = $derived(found.length || outside.length ? setups.graph({ ...setup, devices: [...setup.devices, ...outside], routes: [...setup.routes, ...found] }) : graph);
  const proposed = $derived(
    shown.wires
      .filter(
        (w) => w.route && found.some((r) => r.from === w.route!.from && r.to === w.route!.to && r.signal === w.route!.signal && r.out === w.route!.out && r.in === w.route!.in),
      )
      .map((w) => w.key),
  );
  const plugged = $derived.by(() => {
    void [devices.found, devices.audio];
    return setups.plugged();
  });
  const stateOfWire = (w: Wire): WireState => stateOf(w, plugged, setups.checks[w.key]);
  const online = (n: string) => isHost(n) || plugged.midi(n) || plugged.audioIn(n) || plugged.audioOut(n);
  const counts = $derived.by(() => {
    const c: Record<WireState, number> = { verified: 0, failed: 0, unverified: 0, absent: 0 };
    for (const w of graph.wires) c[stateOfWire(w)]++;
    return c;
  });
  const usb = $derived(graph.wires.filter((w) => w.via === 'usb'));
  // the jacks used one way or another (decision 055): each in its mode in this setup, chosen on its page
  const moded = $derived(graph.nodes.flatMap((n) => n.jacks.filter((j) => j.modes.length > 1).map((j) => ({ node: n, jack: j }))));
  // where the device's state knows a jack's mode otherwise than this setup says (decision 074): by node, then jack
  const mismatched = $derived(
    new Map(
      graph.nodes.flatMap((n) =>
        n.device && n.driver?.parameters?.length ? modeMismatches(states.of(n.device), n.driver.parameters, n.jacks, n.modes).map((m) => [`${n.id}:${m.jack}`, m] as const) : [],
      ),
    ),
  );
  const HOW = { read: 'read from it', heard: 'heard from it', sent: 'sent from here', said: 'said', assumed: 'assumed' } as const;
  const cables = $derived(graph.wires.filter((w) => w.via === 'cable'));
  // what each device with parameters loads when the setup is applied (decision 074): its slot, then a preset that sets its parameters
  const loadable = $derived(graph.nodes.filter((n) => n.device && n.driver?.parameters?.length));
  const plans = $derived(page ? setups.plans(page) : []);
  // a row for each part that recalls a set of its own (the Circuit Tracks' synths), else one for the device
  const loadRows = $derived(
    loadable.flatMap((n) => {
      const recallers = (n.driver?.parameters ?? []).filter((p) => p.recalls);
      if (recallers.length <= 1) return [{ node: n, recaller: recallers[0], part: undefined as string | undefined, label: n.title }];
      return recallers.map((r) => ({ node: n, recaller: r, part: partOfParameter(r), label: `${n.title} · ${r.name}` }));
    }),
  );
  const presetsFor = (n: Node, part: string | undefined) => {
    const ps = (n.driver?.parameters ?? []).filter((p) => part === undefined || partOfParameter(p) === part);
    // and the pages its driver loads whole into this part (a Circuit Tracks patch into a synth, cell-universe#93)
    const wholes = n.driver?.wholePresets;
    const whole = !!wholes && (part === undefined ? wholes.parts.length === 1 : wholes.parts.includes(part));
    return [...(session.library?.pages.values() ?? [])].filter((p): p is ItemPage => 'meta' in p && ((whole && wholes!.fits(p)) || Object.keys(presetFor(p, ps)).length > 0));
  };
  let loading = $state(false);
  async function loadAll() {
    if (!page) return;
    loading = true;
    try {
      const said = await setups.load(page);
      if (said.startsWith('Not loaded') || said.startsWith('Stopped')) notify(said, 'warn');
    } finally {
      loading = false;
    }
  }
  // the clock: where it goes from its leader, and what stands in its way
  const clock = $derived(setups.clock(setup, graph));
  const clockNodes = $derived(graph.nodes.map((n) => n.id));
  const isApp = $derived(!!setup.clock && JSON.stringify(setup.clock) === JSON.stringify(clocks.chosen));
  // whether the app runs on this setup's clock and patch both (decision 095)
  const runsOn = $derived(JSON.stringify(setup.clock ?? null) === JSON.stringify(clocks.chosen ?? null) && JSON.stringify(setup.patch ?? []) === JSON.stringify(patchbay.chosen));
  // a follower whose driver passes on the clock it follows, plugged in both ways, can be heard back (decision 106)
  const hearable = (n: string) => {
    const p = devices.pages().find((d) => d.name === n);
    const f = p && devices.foundFor(p);
    return !!p && !!f?.input && !!f.output && clocks.passesBack(p);
  };
  async function hearBack(n: string) {
    const p = devices.pages().find((d) => d.name === n);
    if (p) notify(await clocks.hearBack(p));
  }
  function runOn() {
    void clocks.choose(setup.clock);
    patchbay.choose(setup.patch ?? []);
    // the setup run on is the one loaded, its devices expected in the tree (decision 096), the play kept in it started (184)
    if (page) {
      setups.setLoaded(page.name);
      playWith(page);
    }
  }
  // the beat the graph's badges keep while the app runs on this setup's clock
  const beatMs = $derived.by(() => {
    const bpm = clocks.run?.bpm ?? clocks.leading()?.bpm;
    return bpm ? 60_000 / bpm : undefined;
  });
  /** The clock changed: on the page, with an Undo; on the current setup, the app's own. */
  function changeClock(next: SetupClock | undefined) {
    if (page) void setups.setClock(page, next);
    else void clocks.choose(next);
  }
  function lead(leader: string) {
    if (!leader) return changeClock(undefined);
    const followers = (setup.clock?.followers ?? clockNodes.filter((n) => !isHost(n))).filter((f) => f !== leader);
    changeClock({ leader, followers, ...(setup.clock?.tempo !== undefined ? { tempo: setup.clock.tempo } : {}) });
  }
  function follows(node: string, on: boolean) {
    const c = setup.clock;
    if (!c) return;
    changeClock({ ...c, followers: on ? [...c.followers, node] : c.followers.filter((f) => f !== node) });
  }
  function tempo(v: number) {
    const c = setup.clock;
    if (!c || !Number.isFinite(v)) return;
    const { tempo: _, ...rest } = c;
    changeClock(v >= TEMPO_RANGE.lo && v <= TEMPO_RANGE.hi ? { ...rest, tempo: Math.round(v * 10) / 10 } : rest);
  }
  /** A wire's end in words: at the computer's own interface, that interface (cell-universe#80). */
  const end = (w: Wire, n: string) => setups.title(isHost(n) && w.port ? w.port : n);
  const SAY: Record<WireState, string> = { verified: 'checked', failed: 'failed', unverified: 'unverified', absent: 'absent' };

  async function checkAll() {
    for (const w of graph.wires) if (stateOfWire(w) !== 'absent' && setups.checkable(w, graph) && !setups.checks[w.key]) await setups.check(w, graph);
  }

  // the graph, and Svelte Flow with it, fetched when a setup is first shown
  const graphView = import('../setups/SetupGraph.svelte');

  // the wire chosen on the graph, shown in the lists
  let selected = $state<string | null>(null);
  let lists = $state<HTMLElement>();
  $effect(() => {
    if (selected) lists?.querySelector(`[data-wire="${CSS.escape(selected)}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });

  // a route being added: from, to, what it carries, its jacks
  let from = $state(COMPUTER);
  let to = $state('');
  let signal = $state<Signal>('audio');
  let out = $state('');
  let into = $state('');
  /** A route drawn on the graph from an output to an input: its signal and its jacks are known, so it is added, with an Undo. */
  function drawn(a: { node: Node; anchor: Anchor }, b: { node: Node; anchor: Anchor }) {
    if (!page) return;
    // an end at the computer's own interface is written as that interface's page and its jack (cell-universe#80)
    const x = routeEnd(a.node, a.anchor);
    const y = routeEnd(b.node, b.anchor);
    void setups.addRoute(page, { from: x.node, to: y.node, signal: a.anchor.stream.signal as Signal, out: x.words, in: y.words });
  }
  // the jacks the form suggests: the from device's outputs and the to device's inputs that carry the signal
  // (one of the computer's own interfaces has its jacks on the computer, said in its own words: cell-universe#80)
  const jackWords = (node: string, direction: 'in' | 'out') => {
    const computer = graph.nodes.find((n) => isHost(n.id))!;
    const own = !graph.nodes.some((n) => n.id === node) && Object.values(computer.ports ?? {}).some((p) => p.device === node);
    const at = own ? computer : graph.nodes.find((n) => n.id === node);
    const fits = (at?.anchors ?? []).filter(
      (a) => a.stream.signal === signal && a.stream.direction === direction && !a.jack.usb && (!own || at!.ports?.[a.jack.id]?.device === node),
    );
    return [...new Set(fits.map((a) => routeEnd(at!, a).words))];
  };
  const outs = $derived(jackWords(from, 'out'));
  const ins = $derived(jackWords(to, 'in'));
  const listId = $props.id();
  const ends = $derived([COMPUTER, ...devices.pages().map((p) => p.name)]);
  function add() {
    if (!page || !to || from === to) return;
    const route: Route = { from, to, signal, ...(out.trim() ? { out: out.trim() } : {}), ...(into.trim() ? { in: into.trim() } : {}) };
    void setups.addRoute(page, route);
    out = into = '';
  }
</script>

<section class="setup">
  {#if summed}<p class="sum">
      <span class="ok num">{counts.verified}</span> checked · <span class="bad num">{counts.failed}</span> failed ·
      <span class="num">{counts.unverified}</span> unverified · <span class="soft num">{counts.absent}</span> absent
      <button class="ghost" disabled={!!setups.checking} onclick={checkAll}>{setups.checking ? 'Checking…' : 'Check all'}</button>
      {#if (part === 'overview' || part === 'summary') && page && (setup.clock || setup.patch?.length)}
        {#if runsOn}<span class="soft small">The app runs on it.</span>
        {:else}<button class="ghost" title="The app runs on this setup's clock and patch" onclick={runOn}>Run the app on it</button>{/if}
      {/if}
    </p>{/if}

  {#snippet clockRun()}
    {@const c = setup.clock!}
    {@const own = isApp && isHost(c.leader)}
    {@const runs = isApp && clocks.runs()}
    {@const heard = isApp && !isHost(c.leader) ? clocks.leading() : undefined}
    <div class="run" role="group" aria-label="The clock's run">
      <span class="who"><span class="soft">clock</span> {setups.title(c.leader)}</span>
      {#if own}
        <span class="place num" title="Bar, beat and sixteenth">{positionText(Math.floor(runs ? clocks.place : clocks.own.place))}</span>
        <NumberField
          value={runs ? (clocks.run?.bpm ?? clocks.own.bpm) : clocks.own.bpm}
          min={TEMPO_RANGE.lo}
          max={TEMPO_RANGE.hi}
          step={0.1}
          nudge={1}
          label="The clock's tempo"
          down={() => 'Slower'}
          up={() => 'Faster'}
          onchange={(v) => clocks.setTempo(v)}
        />
        <PlayButton
          playing={runs}
          label="Start"
          title={runs ? 'Send Stop: the followers stop where they are' : 'Send Start and a clock: the followers start from the top'}
          onplay={() => clocks.begin('top')}
          onstop={() => clocks.halt()}
        />
        {#if !runs && clocks.own.place > 0}<button class="ghost" title="Send Song Position and Continue" onclick={() => clocks.begin('place')}>Continue</button>{/if}
      {:else if heard}
        <span class="place num">{heard.position !== undefined ? positionText(heard.position) : '–.–.–'}</span>
        <span class="num">{heard.bpm ? `${heard.bpm.toFixed(1)} BPM` : '–'}</span>
        <span class="soft small">{heard.running ? 'running' : 'stopped'}</span>
      {:else if !isApp && page}
        <button class="ghost" title="The app runs on this setup's clock and patch" onclick={runOn}>Run the app on it</button>
      {:else if !isApp}
        <span class="soft small">not the app's clock</span>
      {/if}
    </div>
  {/snippet}

  {#if shows('overview')}{#await graphView then { default: SetupGraph }}
      <SetupGraph
        nodes={shown.nodes}
        wires={shown.wires}
        stateOf={stateOfWire}
        {online}
        title={(n) => setups.title(n)}
        checking={setups.checking}
        {selected}
        onselect={(k) => (selected = k)}
        onconnect={page ? drawn : undefined}
        kept={page?.places ?? []}
        onkeep={page ? (places) => setups.keepPlaces(page, places) : undefined}
        clocked={clock.carries}
        ticking={isApp && (!!clocks.run || !!clocks.leading()?.running)}
        roles={clockRoles(setup.clock, clock, isApp ? (clocks.run?.bpm ?? clocks.leading()?.bpm) : undefined)}
        beat={isApp ? beatMs : undefined}
        {proposed}
        run={setup.clock && (isApp || part !== 'overview') ? clockRun : undefined}
        {page}
        {outside}
        onadd={page ? (d) => setups.patchChanged(page, { devices: [...page.devices, d] }) : undefined}
        tall={part === 'overview'}
      />
    {:catch}
      <p class="soft small">The graph couldn't be fetched (offline before it was first shown here): the lists below say the same.</p>
    {/await}
    <FoundRoutes {scope} />
    {#if page}<p class="soft small tip">
        Draw a route from an output on a device's right to an input on another's left{whole ? '; choose a wire to find it below' : ''}.
      </p>{/if}{/if}

  {#snippet row(w: Wire)}
    {@const s = stateOfWire(w)}
    {@const check = setups.checks[w.key]}
    <li data-state={s} data-wire={w.key} class:selected={selected === w.key}>
      <span class="state {s}">{SAY[s]}</span>
      <span class="what">
        <span class="sig">{SIGNAL_NAMES[w.signal]}</span>
        {#if clock.carries.includes(w.key)}<span class="sig" title="It carries the setup's clock">clock</span>{/if}
        {end(w, w.from)}{w.route?.out ? ` (${w.route.out})` : ''} → {end(w, w.to)}{w.route?.in ? ` (${w.route.in})` : ''}
        {#if w.channels?.words}<span class="sig" class:warn={!!w.channels.problem} title={w.channels.problem ?? 'How its channels meet'}>{w.channels.words}</span>{/if}
        {#if check && check.detail !== setups.findings[w.key]}<span class="soft small" title={check.at}> · {check.detail}</span>{/if}
        {#if setups.findings[w.key]}<span class="finding">{setups.findings[w.key]}</span>{/if}
      </span>
      <span class="acts">
        {#if s !== 'absent' && setups.checkable(w, graph)}
          <button class="ghost" disabled={!!setups.checking} onclick={() => setups.check(w, graph)}>
            {setups.checking === w.key ? 'Checking…' : w.signal === 'midi' ? 'Ask it' : 'Play and listen'}
          </button>
        {/if}
        {#if s !== 'absent'}
          <button class="ghost" title="It gets through: checked by ear or by eye" onclick={() => setups.mark(w, true)}>Works</button>
          <button class="ghost" title="It doesn't get through" onclick={() => setups.mark(w, false)}>Doesn't</button>
        {/if}
        {#if page && w.route && w.signal === 'audio' && w.channels}
          {@const choices = channelChoices(streamAt(w.from, w.out), streamAt(w.to, w.in))}
          {#if choices.length > 1}
            {@const now = JSON.stringify(w.route.channels ?? null)}
            <select
              aria-label="Which channels it takes"
              title="Which channels it takes: a stereo output into a mono input summed, a mono output into a stereo input the same on both, or one channel of each"
              value={choices.some((c) => JSON.stringify(c.channels ?? null) === now) ? now : ''}
              onchange={(e) => {
                const v = (e.currentTarget as HTMLSelectElement).value;
                if (v) void setups.setChannels(page, w.route!, JSON.parse(v) ?? undefined);
              }}
            >
              {#if !choices.some((c) => JSON.stringify(c.channels ?? null) === now)}<option value="">{w.channels.words}</option>{/if}
              {#each choices as c (c.words)}<option value={JSON.stringify(c.channels ?? null)}>{c.words}</option>{/each}
            </select>
          {/if}
        {/if}
        {#if page && w.route}<button class="ghost" title="Take this route off the setup" onclick={() => setups.removeRoute(page, w.route!)}>Remove</button>{/if}
      </span>
      {#if w.signal === 'audio' && s !== 'absent' && !listenPath(graph.wires, w, graph.nodes)}<span class="soft small hint">
          Nothing hears it here: add a route from {setups.title(w.to)} on to an audio interface.
        </span>{/if}
    </li>
  {/snippet}

  {#if whole}<div bind:this={lists}>
      <h3 class="label">Over USB</h3>
      {#if usb.length}<ul class="wires">
          {#each usb as w (w.key)}{@render row(w)}{/each}
        </ul>{:else}<p class="soft">No device in it reaches the computer over USB.</p>{/if}

      <h3 class="label">Routes</h3>
      {#if cables.length}<ul class="wires">
          {#each cables as w (w.key)}{@render row(w)}{/each}
        </ul>
      {:else}<p class="soft">{page ? 'None declared yet: add how the devices are cabled below.' : 'Save this setup as a page to declare how the devices are cabled.'}</p>{/if}
    </div>{/if}

  {#if whole && page && loadable.length}
    <h3 class="label">Loads</h3>
    <ul class="loads" aria-label="What {page.title}'s devices load">
      {#each loadRows as { node: n, recaller, part, label } (`${n.id}:${part ?? ''}`)}
        {@const load = page.loads?.find((l) => l.device === n.id && l.part === part)}
        {@const plan = plans.find((p) => p.device === n.id && p.load.part === part)}
        <li>
          <span class="what">{label}</span>
          {#if recaller && recaller.domain.kind === 'choice'}
            <select
              aria-label="{label}'s slot to recall"
              value={load?.slot === undefined ? '' : String(load.slot)}
              onchange={(e) => {
                const v = (e.currentTarget as HTMLSelectElement).value;
                void setups.setLoad(page, n.id, part, { ...(v === '' ? {} : { slot: Number(v) }), ...(load?.preset ? { preset: load.preset } : {}) });
              }}
            >
              <option value="">No {recaller.name.toLowerCase()}</option>
              {#each recaller.domain.choices as c (c.from)}<option value={String(c.from)}>{recaller.name} {c.label}</option>{/each}
            </select>
          {/if}
          <select
            aria-label="{label}'s preset"
            value={load?.preset ?? ''}
            onchange={(e) => {
              const v = (e.currentTarget as HTMLSelectElement).value;
              void setups.setLoad(page, n.id, part, { ...(load?.slot !== undefined ? { slot: load.slot } : {}), ...(v ? { preset: v } : {}) });
            }}
          >
            <option value="">No preset</option>
            {#each presetsFor(n, part) as p (p.name)}<option value={p.name}>{p.title}</option>{/each}
          </select>
          {#if plan}<span class="soft small plan">{loadWords(plan, label)}</span>{/if}
        </li>
      {/each}
    </ul>
    {#if plans.length}<p><button type="button" class="primary" disabled={loading} onclick={loadAll}>Load {page.title}</button></p>{/if}
  {/if}

  {#if shows('modes') && moded.length}
    <h3 class="label">Modes</h3>
    <ul class="modes">
      {#each moded as { node, jack } (`${node.id}:${jack.id}`)}
        {@const chosen = node.modes[jack.id] ?? jack.modes[0]!.id}
        {@const off = mismatched.get(`${node.id}:${jack.id}`)}
        <li class:off>
          <span class="what">{node.title} · {jack.label}</span>
          {#if page}
            <select
              value={chosen}
              aria-label="{node.title}'s {jack.label} used as"
              onchange={(e) => setups.setMode(page, node, jack, (e.currentTarget as HTMLSelectElement).value)}
            >
              {#each jack.modes as m (m.id)}<option value={m.id}>{m.label}</option>{/each}
            </select>
          {:else}<span class="soft">{jack.modes.find((m) => m.id === chosen)?.label}</span>{/if}
          {#if off}
            <span class="known small" role="status">
              {node.title} is {jack.modes.find((m) => m.id === off.known.mode)?.label ?? off.known.mode}: {off.known.parameter.name}
              {valueWords(off.known.parameter, off.known.known.value)}, {HOW[off.known.known.how]}
              {#if page}<button type="button" class="ghost" onclick={() => setups.setMode(page, node, jack, off.known.mode)}>Use that</button>{/if}
            </span>
          {/if}
        </li>
      {/each}
    </ul>
    {#if !page}<p class="soft small">Save this setup as a page to choose how its jacks are used.</p>{/if}
  {/if}

  {#if shows('clock')}<h3 class="label">Clock</h3>
    <div class="clock">
      <label>
        Leads
        <select value={setup.clock?.leader ?? ''} aria-label="Who leads the clock" onchange={(e) => lead((e.currentTarget as HTMLSelectElement).value)}>
          <option value="">Nobody</option>
          {#each graph.nodes as n (n.id)}<option value={n.id}>{n.title}</option>{/each}
        </select>
      </label>
      {#if hostLeads(setup.clock)}
        <label>
          Tempo <input
            type="number"
            min={TEMPO_RANGE.lo}
            max={TEMPO_RANGE.hi}
            step="0.1"
            value={setup.clock.tempo ?? ''}
            placeholder="the score's"
            aria-label="The clock's tempo"
            onchange={(e) => tempo((e.currentTarget as HTMLInputElement).valueAsNumber)}
          /> BPM
        </label>
      {/if}
      {#if page && (setup.clock || setup.patch?.length)}
        {#if runsOn}<span class="soft small">The app runs on it.</span>
        {:else}<button class="ghost" title="The app runs on this setup's clock and patch" onclick={runOn}>Run the app on it</button>{/if}
      {/if}
    </div>
    {#if setup.clock}
      <ul class="modes" aria-label="Who follows the clock">
        {#each clockNodes.filter((n) => n !== setup.clock?.leader && !isHost(n)) as n (n)}
          {@const f = clock.follows.find((x) => x.node === n)}
          <li>
            <label class="what">
              <input type="checkbox" checked={setup.clock.followers.includes(n)} onchange={(e) => follows(n, e.currentTarget.checked)} />
              {setups.title(n)}
            </label>
            <span class="soft small">{f ? 'follows' : setup.clock.followers.includes(n) ? "doesn't follow yet" : 'not following'}</span>
            {#if setup.clock.followers.includes(n) && hearable(n)}
              {@const back = clocks.backs[n]}
              {#if back}<span class="small" class:warn={!back.ok}>{back.words}</span>{/if}
              <button class="ghost" disabled={!!clocks.hearing} title="Send it Start, 96 clocks and Stop, and count those it passes back" onclick={() => hearBack(n)}>
                {clocks.hearing === n ? 'Hearing…' : 'Hear it back'}
              </button>
            {/if}
          </li>
        {/each}
      </ul>
      {#if clock.problems.length}
        <ul class="problems" aria-label="What stands in the clock's way">
          {#each clock.problems as p, i (i)}<li class="warn small">{p}</li>{/each}
        </ul>
      {/if}
    {:else}<p class="soft small">Nobody leads: the devices run on their own clocks, and the app sends none.</p>{/if}{/if}

  {#if whole}<PatchBlock {setup} {page} />{/if}

  {#if whole && page}
    <form class="add" onsubmit={(e) => (e.preventDefault(), add())}>
      <select bind:value={from} aria-label="Route from">
        {#each ends as n (n)}<option value={n}>{setups.title(n)}</option>{/each}
      </select>
      <input bind:value={out} placeholder="its output (optional)" aria-label="Its output" list="{listId}-outs" />
      <datalist id="{listId}-outs">
        {#each outs as o, i (i)}<option value={o}></option>{/each}
      </datalist>
      <span>→</span>
      <select bind:value={to} aria-label="Route to">
        <option value="" disabled>to…</option>{#each ends as n (n)}<option value={n}>{setups.title(n)}</option>{/each}
      </select>
      <input bind:value={into} placeholder="its input (optional)" aria-label="Its input" list="{listId}-ins" />
      <datalist id="{listId}-ins">
        {#each ins as o, i (i)}<option value={o}></option>{/each}
      </datalist>
      <select bind:value={signal} aria-label="What the route carries">
        {#each SIGNALS as s (s)}<option value={s}>{SIGNAL_NAMES[s]}</option>{/each}
      </select>
      <button class="primary" disabled={!to || from === to}>Add a route</button>
    </form>
  {/if}
</section>

<style>
  .run {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--cell-ui-space-3);
    padding: var(--cell-ui-space-1) var(--cell-ui-space-3);
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--panel);
    font-size: 0.8rem;
  }
  .run .place {
    font-size: 1rem;
    min-width: 4.5ch;
  }
  .setup h3 {
    margin: 1.25rem 0 0.5rem;
  }
  .sum {
    display: flex;
    gap: 0.4rem;
    align-items: center;
    flex-wrap: wrap;
    margin: 0 0 0.75rem;
  }
  .sum button {
    margin-left: auto;
  }
  .ok {
    color: var(--text);
  }
  .bad {
    color: var(--warn);
  }
  .wires {
    list-style: none;
    margin: 0;
    padding: 0;
    border-top: 1px solid var(--line);
  }
  .wires li {
    display: flex;
    gap: 0.6rem;
    align-items: center;
    flex-wrap: wrap;
    min-height: 40px;
    padding: 0.3rem 0.25rem;
    border-bottom: 1px solid var(--line);
  }
  .wires li.selected {
    background: var(--accent-soft);
  }
  .tip {
    margin: 0.4rem 0 0;
  }
  .state {
    font-size: var(--fs-xs);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    min-width: 6.5rem;
    color: var(--soft);
  }
  .state.verified {
    color: var(--text);
  }
  .state.failed {
    color: var(--warn);
  }
  .state.absent {
    color: var(--faint);
  }
  [data-state='absent'] .what {
    color: var(--soft);
  }
  .what {
    flex: 1;
    min-width: 12rem;
  }
  .sig {
    font-family: var(--mono);
    font-size: var(--fs-xs);
    color: var(--soft);
    margin-right: 0.4rem;
  }
  .sig.warn {
    color: var(--warn);
  }
  .finding {
    display: block;
    color: var(--warn);
    font-size: 0.85rem;
    margin-top: 0.2rem;
  }
  [data-state='verified'] .finding {
    color: var(--soft);
  }
  .acts {
    display: flex;
    gap: 0.3rem;
    flex-wrap: wrap;
  }
  .hint {
    flex-basis: 100%;
    padding-left: 7.1rem;
  }
  .small {
    font-size: 0.8rem;
  }
  .modes {
    list-style: none;
    margin: 0;
    padding: 0;
    border-top: 1px solid var(--line);
  }
  .modes li {
    display: flex;
    gap: 0.6rem;
    align-items: center;
    min-height: 40px;
    padding: 0.3rem 0.25rem;
    border-bottom: 1px solid var(--line);
    flex-wrap: wrap;
  }
  .loads {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .loads li {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
    align-items: center;
    min-height: 40px;
    padding: 0.3rem 0.25rem;
    border-bottom: 1px solid var(--line);
  }
  .loads .plan {
    flex-basis: 100%;
  }
  .modes li.off {
    background: var(--warn-soft);
  }
  .known {
    flex-basis: 100%;
    color: var(--warn);
  }
  .clock {
    display: flex;
    gap: 0.75rem;
    flex-wrap: wrap;
    align-items: center;
    margin-bottom: 0.5rem;
  }
  .clock input[type='number'] {
    width: 5.5rem;
  }
  .problems {
    margin: 0.5rem 0 0;
    padding-left: 1.2rem;
  }
  .add {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
    align-items: center;
    margin-top: 0.75rem;
  }
  .add input {
    width: 10rem;
  }
</style>
