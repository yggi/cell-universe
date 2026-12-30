<script lang="ts">
  // A setup's routes as a table (decisions 152 and 156, its Cables): one row a route, its state (heard, declared, failed,
  // missing, or found by a check and not on the page), its kind, its ends in their own words and its channels (127); a
  // device's USB cable one row. Grouped by kind or by the pair it joins. Add offers only the jacks no cable takes;
  // a found route added in a tap; Check, Works, Doesn't and Remove as the one column's rows had them.
  import {
    SETUP_KEYS,
    channelChoices,
    COMPUTER,
    freeEnds,
    groupRoutes,
    isHost,
    listenPath,
    routeRows,
    ROUTE_KIND_WORDS,
    SIGNAL_NAMES,
    SIGNALS,
    type RouteRow,
    type RouteState,
    type SetupPage,
    type Signal,
  } from '../../core';

  import { Dot, Segmented, Table, type Tone } from '@yggi/cell-ui/ui';
  import FromLayer from './FromLayer.svelte';
  import Icon from '../Icon.svelte';
  import { checks } from '../checks.svelte';
  import { keepText, keptText } from '../kept';
  import { session } from '../session.svelte';
  import { setups } from '../setups.svelte';
  import TierCheck from './TierCheck.svelte';
  import PickList from '../PickList.svelte';
  import { tableState } from './tables.svelte';

  let { page }: { page: SetupPage } = $props();
  const now = $derived(tableState(page));
  const rows = $derived(routeRows(now.shown, now.wireState, now.foundKeys));
  let by = $state<'kind' | 'pair'>(keptText('setup-routes-by') === 'pair' ? 'pair' : 'kind');
  const groups = $derived(groupRoutes(rows, by, (n) => setups.title(n)));
  const flat = $derived(groups.flatMap((g) => g.rows.map((r, i) => ({ ...r, head: i === 0 ? `${g.label} · ${g.rows.length}` : undefined }))));
  type Flat = (typeof flat)[number];
  // the stream a wire's end anchors to, for its channels' choices (cell-universe#204)
  const streamAt = (node: string, key: string | undefined) => (key ? now.shown.nodes.find((n) => n.id === node)?.anchors.find((a) => a.key === key)?.stream : undefined);

  const TONE: Record<RouteState, Tone> = { heard: 'ok', declared: 'on', failed: 'warn', missing: 'warn', found: 'look' };
  const COLUMNS = [
    { id: 'state', label: 'State', width: '7rem' },
    { id: 'kind', label: 'Kind', width: '7rem' },
    { id: 'from', label: 'From' },
    { id: 'to', label: 'To' },
    { id: 'channels', label: 'Channels', width: '12rem' },
    { id: 'acts', label: 'Actions', width: '1%', quiet: true, align: 'end' as const },
  ];
  // an audio route plugged in that no declared route carries on to the computer, where it could be heard
  const hearsNothing = (r: RouteRow) => r.kind === 'audio' && r.state !== 'missing' && r.state !== 'found' && !listenPath(now.graph.wires, r.wire, now.graph.nodes);
  const said = $derived(rows.filter((r) => r.kind !== 'usb' && (setups.findings[r.key] || setups.checks[r.key] || hearsNothing(r))));
  const count = (s: RouteState) => rows.filter((r) => r.state === s).length;
  const says = $derived(
    [count('found') ? `${count('found')} found, not on the page` : '', count('failed') ? `${count('failed')} failed` : '', count('missing') ? `${count('missing')} missing` : '']
      .filter(Boolean)
      .join(', ') || `${count('heard')} heard, ${count('declared')} not checked yet`,
  );

  /** A splitter in words: its plugs, and every way through it. */
  const splitterSays = (r: Flat) =>
    `One cable with ${r.splitter!.plugs} plugs: ${rows
      .filter((x) => x.splitter === r.splitter)
      .map((x) => `${setups.title(x.from)}${x.out ? ` ${x.out}` : ''} → ${setups.title(x.to)}${x.in ? ` ${x.in}` : ''}${x.channels ? ` (${x.channels})` : ''}`)
      .join('; ')}`;

  // a route being added: what it carries, its ends, each end's free jacks
  const members = $derived([COMPUTER, ...page.devices.filter((n) => !isHost(n))]);
  const memberChoices = $derived(members.map((n) => ({ value: n, title: setups.title(n) })));
  let signal = $state<Signal>('audio');
  let from = $state('');
  let to = $state('');
  let out = $state('');
  let into = $state('');
  const outs = $derived(from ? freeEnds(now.graph, from, signal, 'out') : []);
  const ins = $derived(to ? freeEnds(now.graph, to, signal, 'in') : []);
  $effect.pre(() => {
    if (!outs.some((o) => o.words === out)) out = outs[0]?.words ?? '';
  });
  $effect.pre(() => {
    if (!ins.some((o) => o.words === into)) into = ins[0]?.words ?? '';
  });
  function add() {
    if (!from || !to || from === to) return;
    void setups.addRoute(page, { from, to, signal, ...(out ? { out } : {}), ...(into ? { in: into } : {}) });
  }
</script>

{#snippet cell(r: Flat, c: { id: string })}
  {@const w = r.wire}
  {#if c.id === 'state'}<span class="row" data-wire={r.key} data-state={r.state}><Dot tone={TONE[r.state]} />{r.state}</span>
  {:else if c.id === 'kind'}<span class="sig">{ROUTE_KIND_WORDS[r.kind]}</span>{#if r.splitter}<span class="soft splitter" data-splitter title={splitterSays(r)}>
        splitter
      </span>{/if}
  {:else if c.id === 'from'}{setups.title(r.from)}{#if r.out && r.kind !== 'usb'}<span class="soft"> · {r.out}</span>{/if}{#if w.route}<FromLayer
        {page}
        of="routes"
        row={SETUP_KEYS.routes(w.route)}
      />{/if}
  {:else if c.id === 'to'}
    {setups.title(r.to)}{#if r.in && r.kind !== 'usb'}<span class="soft"> · {r.in}</span>{/if}
  {:else if c.id === 'channels'}
    {@const choices = w.route && w.signal === 'audio' && w.channels ? channelChoices(streamAt(w.from, w.out), streamAt(w.to, w.in)) : []}
    {#if choices.length > 1 && w.route}
      {@const at = JSON.stringify(w.route.channels ?? null)}
      <select
        aria-label="Which channels it takes"
        title={r.problem ?? 'Which channels it takes: a stereo output into a mono input summed, a mono output into a stereo input the same on both, or one channel of each'}
        class:warn={!!r.problem}
        value={choices.some((x) => JSON.stringify(x.channels ?? null) === at) ? at : ''}
        onchange={(e) => {
          const v = (e.currentTarget as HTMLSelectElement).value;
          if (v) void setups.setChannels(page, w.route!, JSON.parse(v) ?? undefined);
        }}
      >
        {#if !choices.some((x) => JSON.stringify(x.channels ?? null) === at)}<option value="">{r.channels}</option>{/if}
        {#each choices as x (x.words)}<option value={JSON.stringify(x.channels ?? null)}>{x.words}</option>{/each}
      </select>
    {:else}<span class="soft" class:warn={!!r.problem} title={r.problem}>{r.carries ?? r.channels ?? ''}</span>{/if}
  {:else}
    <span class="acts">
      {#if r.state === 'found' && w.route}
        <button class="primary" disabled={session.busy} onclick={() => checks.add(now.scope, [w.route!])}>Add</button>
      {:else}
        {#if r.state !== 'missing' && setups.checkable(w, now.graph)}
          <button class="ghost" disabled={!!setups.checking} onclick={() => setups.check(w, now.graph)}>
            {setups.checking === w.key ? 'Checking…' : w.signal === 'midi' ? 'Ask it' : 'Play and listen'}
          </button>
        {/if}
        {#if r.state !== 'missing'}
          <button class="ghost mark" title="It gets through: checked by ear or by eye" aria-label="Works" onclick={() => setups.mark(w, true)}>✓</button>
          <button class="ghost mark" title="It doesn't get through" aria-label="Doesn't" onclick={() => setups.mark(w, false)}>✗</button>
        {/if}
        {#if w.route && !setups.from(page, 'routes', SETUP_KEYS.routes(w.route))}<button
            class="ghost mark"
            title="Take this cable off the setup"
            aria-label="Remove"
            onclick={() => setups.removeRoute(page, w.route!)}
          >
            <Icon name="trash" />
          </button>{/if}
      {/if}
    </span>
  {/if}
{/snippet}

<div class="tab">
  <TierCheck {page} tier="wire" {says} tone={count('found') || count('failed') || count('missing') ? 'look' : count('declared') ? 'on' : 'ok'} />
  <div class="row between">
    <Segmented
      options={[
        { value: 'kind', label: 'By kind' },
        { value: 'pair', label: 'By pair' },
      ]}
      bind:value={by}
      onchange={(v) => keepText('setup-routes-by', v)}
      label="Group the cables"
      small
    />
    <span class="soft small">{rows.length} rows · {rows.filter((r) => r.kind === 'usb').length} a device's USB cable, derived</span>
  </div>
  <Table
    columns={COLUMNS}
    rows={flat}
    key={(r) => r.key}
    {cell}
    label="{page.title}'s cables"
    group={(r) => r.head}
    empty="No cables yet: add how the devices are cabled below."
    compact
  />
  {#if said.length}
    <ul class="said" aria-label="What the checks found">
      {#each said as r (r.key)}
        {@const check = setups.checks[r.key]}
        <li data-finding={r.key}>
          <span class="soft">{setups.title(r.from)} → {setups.title(r.to)}:</span>
          {#if setups.findings[r.key]}<span class="finding">{setups.findings[r.key]}</span>
          {:else if check}<span title={check.at}>{check.detail}</span>{/if}
          {#if hearsNothing(r)}<span class="soft">Nothing hears it here: add a cable from {setups.title(r.wire.to)} on to an audio interface.</span>{/if}
        </li>
      {/each}
    </ul>
  {/if}

  <form class="add" onsubmit={(e) => (e.preventDefault(), add())}>
    <strong>Add a cable</strong>
    <select bind:value={signal} aria-label="What the cable carries">
      {#each SIGNALS as s (s)}<option value={s}>{SIGNAL_NAMES[s]}</option>{/each}
    </select>
    <PickList scope="from" label="Cable from" none="from…" value={from} choices={memberChoices} onchoose={(v) => (from = v)} />
    <select bind:value={out} aria-label="Its output" disabled={!outs.length}>
      {#each outs as o (o.words)}<option value={o.words}>{o.words}</option>{:else}<option value="">{from ? 'no free output' : 'its output'}</option>{/each}
    </select>
    <span>→</span>
    <PickList scope="to" label="Cable to" none="to…" value={to} choices={memberChoices} onchoose={(v) => (to = v)} />
    <select bind:value={into} aria-label="Its input" disabled={!ins.length}>
      {#each ins as o (o.words)}<option value={o.words}>{o.words}</option>{:else}<option value="">{to ? 'no free input' : 'its input'}</option>{/each}
    </select>
    <button class="primary" disabled={session.busy || !from || !to || from === to}>Add a cable</button>
    <span class="soft small">only the free jacks are offered; a cable can also be drawn on the graph</span>
  </form>
</div>

<style>
  .splitter {
    display: block;
  }
  .tab {
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
    overflow: auto;
    min-height: 0;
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
  .acts {
    display: inline-flex;
    gap: 0.2rem;
    white-space: nowrap;
  }
  .mark {
    padding-inline: 0.45rem;
  }
  .said {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    font-size: 0.85rem;
  }
  .finding {
    color: var(--warn);
  }
  .sig {
    font: 600 0.68rem var(--mono);
    letter-spacing: 0.04em;
  }
  .add {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    padding: 0.6rem 0.7rem;
    border: 1px solid var(--line);
    border-radius: 6px;
  }
  .small {
    font-size: 0.8rem;
  }
</style>
