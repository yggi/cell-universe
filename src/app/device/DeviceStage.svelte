<script lang="ts">
  // A device's inside (decisions 196 and 207): its graph drawn as a net or as a grid, as this browser keeps it, from what
  // comes into its jacks to where it is heard, each cell what its state knows, each jack what the setup has plugged in. What it holds is read once as this is
  // shown, where its driver says how, as its remote control reads it. A place chosen opens what is set there under the
  // graph (decision 200), by one rule for every node, sent as it is turned, with what its driver adds; a node with a graph
  // inside it opens in its place.
  import {
    cellOf,
    deviceNet,
    deviceGraph,
    deviceValue,
    driverOf,
    heardNow,
    isHost,
    panelOf,
    pluggedIn,
    soundingParts,
    type DevicePage,
    type DeviceStageKnows,
    type NodeAt,
  } from '../../core';
  import { netOf, type Graph } from '../../core/graph';
  import { groupHex } from '@yggi/cell-ui/dsp';
  import { Segmented } from '@yggi/cell-ui/ui';
  import { devices } from '../devices.svelte';
  import { DRIVER_PROVIDERS } from '../drivers';
  import { channelsSet } from '../drivers/channels';
  import Grid from '../graph/Grid.svelte';
  import NetGraph from '../graph/NetGraph.svelte';
  import type { NetView } from '../graph/view';
  import Icon from '../Icon.svelte';
  import { keepText, keptText } from '../kept';
  import { pageHref } from '../route.svelte';
  import { session } from '../session.svelte';
  import { setups } from '../setups.svelte';
  import Face from '../stage/Face.svelte';
  import { states } from '../states.svelte';
  import { steady } from '../steady';
  import { targets as declared } from '../targets.svelte';
  import DeviceClock from './DeviceClock.svelte';
  import { deviceStage } from './node-set.svelte';
  import { untrack } from 'svelte';

  let { page }: { page: DevicePage } = $props();

  // (the setup its graph is drawn in: the loaded one where it holds the device, else what is plugged in now)
  const around = $derived.by(() => {
    void [session.library, devices.found, devices.audio];
    return setups.around(page.name);
  });
  const wires = $derived(setups.graph(around.setup).wires);
  /** The controllers its setup's live parts play into it, each on its voice's channel (decision 202). */
  const controllers = $derived(
    (around.page?.parts ?? []).flatMap((x) => {
      const i = x.chain?.instrument;
      if (x.from === undefined || i?.to !== page.name) return [];
      const channel = i.voice ? declared().find((t) => t.id === `${i.to}#${i.voice}`)?.channel : i.channel;
      return [{ from: x.from, ...(channel !== undefined ? { channel } : {}) }];
    }),
  );
  const driver = $derived((void devices.found, driverOf(page.driver)));
  const held = $derived(states.of(page));
  /** A parameter's value as something told it, not as it is assumed. */
  const known = (id: string) => (held.values[id]?.how === 'assumed' ? undefined : held.values[id]?.value);
  const brings = $derived(DRIVER_PROVIDERS.map((p) => p.stageNodes).find((x) => x?.when(page)));
  const knows: DeviceStageKnows = $derived({
    id: page.name,
    value: known,
    channels: channelsSet(page),
    wires,
    controllers,
    title: (n: string) => (isHost(n) ? 'This computer' : setups.title(n)),
    ...brings?.knows?.(page),
  });
  const whole = $derived(driver && deviceGraph(driver));
  /** The nodes gone into, outermost first: what is inside the last is drawn. */
  let within = $state<readonly string[]>([]);
  const trail = $derived.by(() => {
    const out: { readonly id: string; readonly title: string; readonly graph: Graph }[] = [];
    let g = whole;
    for (const id of within) {
      const n = g?.nodes.find((x) => x.id === id);
      if (!n?.graph) break;
      out.push({ id, title: n.title, graph: n.graph });
      g = n.graph;
    }
    return out;
  });
  const graph = $derived(trail.at(-1)?.graph ?? whole);
  const DRAWN = [
    { value: 'net', label: 'Net', title: 'Its nodes and every wire between them' },
    { value: 'grid', label: 'Grid', title: 'A line a part, read across' },
  ] as const;
  type Drawn = (typeof DRAWN)[number]['value'];
  let drawn = $state<Drawn>(keptText('device.flow') === 'grid' ? 'grid' : 'net');
  const draw = (v: Drawn) => {
    drawn = v;
    keepText('device.flow', v);
  };
  /** Whether the parts that play another's instrument are drawn too. */
  let all = $state(false);
  // (what is known is read every second or so: laid and drawn anew only where that says something else)
  const same = steady<ReturnType<typeof netOf> | undefined>();
  const now = $derived(driver && deviceNet(driver, knows));
  const alias = $derived(new Set(Object.keys(now?.alias ?? {})));
  const net = $derived(same(graph && now && netOf(graph, { ...now, all })));
  const parts = $derived(whole ? soundingParts(whole) : []);
  const used = $derived(parts.filter((p) => !alias.has(p)));
  const online = $derived((void devices.found, devices.online(page)));
  $effect(() => {
    const control = driver?.remoteControl;
    if (!online || !control?.recall) return;
    const at = page;
    untrack(async () => {
      const got = await devices.recall(at, control, channelsSet(at));
      if (typeof got !== 'string') states.read(at, got.messages);
    });
  });
  // (by its name: a library read again makes its page anew)
  const name = $derived(page.name);
  $effect(() => {
    const watch = brings?.watch;
    if (!online || !name || !watch) return;
    return untrack(() => watch(page, () => used));
  });
  let chosen = $state.raw<NodeAt>();
  const node = $derived(graph?.nodes.find((n) => n.id === chosen?.node));
  const row = $derived(node?.rows.find((r) => r.id === chosen?.row));
  const panel = $derived(driver && whole && chosen && node && panelOf(driver, whole, chosen, knows, alias));
  const title = $derived(row ? `${node!.title} · ${row.label}` : node ? (now?.titles[node.id] ?? node.title) : '');

  const set = (id: string, value: number | string | boolean) => {
    const to = driver && deviceValue(driver, id, value, knows);
    if (to) deviceStage.set(page, to.parameter, to.to);
  };
  const isAt = (a: NodeAt | undefined, b: NodeAt) => a?.node === b.node && a.row === b.row;
  const into = (depth: number) => {
    within = within.slice(0, depth);
    chosen = undefined;
  };
  const view: NetView = {
    cell: (r, column) => {
      const id = r.cells[column];
      const c = graph?.nodes.find((n) => n.id === r.of?.node)?.columns?.find((x) => x.id === column);
      if (!driver || !now || id === undefined || !c) return undefined;
      const words = now.words[`${r.of!.node}/${r.of!.row}/${column}`];
      return words === undefined ? cellOf(driver, c, id, knows) : { is: 'words', words };
    },
    get own() {
      return brings?.glance ? own : undefined;
    },
    plugged: (n) => {
      if (!driver || !n.jack || trail.length) return undefined;
      return pluggedIn(driver, n.jack.id, n.jack.side, knows).map((p) => {
        const at = p.page === undefined ? undefined : session.library?.pages.get(p.page);
        return { ...p, ...(at ? { href: pageHref(at) } : {}) };
      });
    },
    get chosen() {
      return chosen;
    },
    choose: (at) => (chosen = isAt(chosen, at) ? undefined : at),
    aliases: () => (all = !all),
    enter: (id) => {
      within = [...trail.map((t) => t.id), id];
      chosen = undefined;
    },
    heard: (when) => !driver || heardNow(driver, when, knows),
  };
</script>

{#snippet own(at: NodeAt, column: string)}
  {#if brings?.glance}<brings.glance {page} {at} {column} />{/if}
{/snippet}

{#if net}
  <div class="over">
    {#if driver}<DeviceClock {driver} {knows} running={!!brings?.running?.(page)} disabled={!online} onset={set} />{/if}
    <Segmented small label="How it is drawn" options={DRAWN} value={drawn} onchange={draw} />
    {#if trail.length}
      <nav aria-label="Where in {page.title}">
        <button type="button" class="ghost small" onclick={() => into(0)}>{page.title}</button>
        {#each trail as t, i (t.id)}
          <span aria-hidden="true">›</span>
          {#if i < trail.length - 1}<button type="button" class="ghost small" onclick={() => into(i + 1)}>{t.title}</button>{:else}<span aria-current="location">
              {t.title}
            </span>{/if}
        {/each}
      </nav>
    {/if}
  </div>
  {#if drawn === 'grid'}<Grid {net} {view} label="Inside {trail.at(-1)?.title ?? page.title}" />
  {:else}<NetGraph {net} {view} label="Inside {trail.at(-1)?.title ?? page.title}" />{/if}
{/if}
{#if panel && node && chosen}
  <section class="node-face" aria-label="{title}’s face" data-node-face={chosen.row === undefined ? chosen.node : `${chosen.node}/${chosen.row}`}>
    <header>
      <h3>{title}</h3>
      <button type="button" class="ghost icon" aria-label="Close {title}’s face" onclick={() => (chosen = undefined)}><Icon name="close" /></button>
    </header>
    <div class="groups" class:strips={node.role === 'mixer' && !row}>
      {#each panel.groups as g, i (i)}
        <div class="group" role="group" aria-label={g.label ?? title} style:--c={g.part && parts.includes(g.part) ? groupHex(parts.indexOf(g.part)) : undefined}>
          {#if g.label}<h4>{g.label}</h4>{/if}
          <Face face={{ params: g.params }} label={g.label ?? title} onchange={set} disabled={!online} />
        </div>
      {/each}
    </div>
    {#if panel.says}<p class="soft small">{panel.says}</p>{/if}
    {#if !online && panel.groups.length}<p class="soft small">Plug in {page.title} to set it.</p>{/if}
    {#if online && brings?.face}<div class="own"><brings.face {page} at={chosen} /></div>{/if}
  </section>
{/if}

<style>
  .over {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 1.5rem;
    margin-bottom: 0.5rem;
  }
  nav {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.85rem;
  }
  .node-face {
    margin-top: 0.75rem;
    padding: 0.7rem 1rem 1rem;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--panel);
    min-width: 0;
    overflow-x: auto;
  }
  header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    margin-bottom: 0.7rem;
  }
  h3 {
    margin: 0;
    font-size: 0.95rem;
  }
  .groups {
    display: grid;
    gap: 1rem;
  }
  .groups.strips {
    grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
  }
  .strips .group {
    border-top: 2px solid var(--c, var(--line));
    padding-top: 0.5rem;
  }
  h4 {
    margin: 0 0 0.5rem;
    font-size: 0.8rem;
    font-weight: 500;
    color: var(--soft);
  }
  .own {
    margin-top: 1rem;
  }
  .own:empty {
    display: none;
  }
</style>
