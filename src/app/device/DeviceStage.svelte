<script lang="ts">
  // A device's inside (decisions 196 and 207): its graph drawn as a net, a grid or a rack, as this browser keeps it, from what
  // comes into its jacks to where it is heard, each cell what its state knows, each jack what the setup has plugged in. What it holds is read once as this is
  // shown, where its driver says how, as its remote control reads it. A place chosen opens what is set there under the
  // graph (decision 200), by one rule for every node, sent as it is turned, with what its driver adds; a program is loaded
  // with its warning there (decision 153), every one of them under it; a node with a graph inside it opens in its place.
  // What part a place is of is told as it is pressed, and the part played is shown at its instrument (decision 214).
  import {
    cellOf,
    deviceNet,
    deviceGraph,
    deviceValue,
    driverFor,
    heardNow,
    isHost,
    panelOf,
    partOfRow,
    pluggedIn,
    soundingParts,
    type DevicePage,
    type DeviceStageKnows,
    type NodeAt,
  } from '../../core';
  import { netOf, type Graph } from '../../core/graph';
  import { groupHex } from '@yggi/cell-ui/dsp';
  import { devices } from '../devices.svelte';
  import { DRIVER_PROVIDERS } from '../drivers';
  import { channelsSet } from '../drivers/channels';
  import GraphView from '../graph/GraphView.svelte';
  import { drawn, type Drawn } from '../graph/drawn.svelte';
  import type { NetView, RackView } from '../graph/view';
  import Icon from '../Icon.svelte';
  import { pageHref } from '../route.svelte';
  import { session } from '../session.svelte';
  import { setups } from '../setups.svelte';
  import Face from '../stage/Face.svelte';
  import { states } from '../states.svelte';
  import { steady } from '../steady';
  import { targets as declared } from '../targets.svelte';
  import { programs } from '../programs.svelte';
  import DeviceClock from './DeviceClock.svelte';
  import Programs from './Programs.svelte';
  import { deviceStage } from './node-set.svelte';
  import type { Place } from './place.svelte';
  import { recallState } from './recall';
  import { untrack } from 'svelte';

  let {
    page,
    place,
    show = 'both',
    as = undefined,
    part,
    onpart,
    keep = false,
  }: {
    page: DevicePage;
    /** What is pressed on it, shared by every drawing of it on the page (decision 221). */
    place: Place;
    /** Its graph with the face pressed under it, or one of the two, the other a block of its own. */
    show?: 'both' | 'graph' | 'face';
    /** How it is drawn first, where its page says. */
    as?: Drawn | undefined;
    /** The part played beside it: shown at its instrument as it changes, where the place chosen is of another. */
    part?: string | undefined;
    /** A place of a part pressed. */
    onpart?: ((part: string) => void) | undefined;
    /** The place chosen as it opens stays, till another part is played. */
    keep?: boolean;
  } = $props();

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
  const driver = $derived((void devices.found, driverFor(page)));
  const held = $derived(states.of(page));
  /** A parameter's value as something told it, not as it is assumed. */
  const known = (id: string) => (held.values[id]?.how === 'assumed' ? undefined : held.values[id]?.value);
  const brings = $derived(DRIVER_PROVIDERS.map((p) => p.stageNodes).find((x) => x?.when(page)));
  const more = $derived(brings?.knows?.(page));
  const knows: DeviceStageKnows = $derived({
    id: page.name,
    value: (id: string) => more?.told?.[id] ?? known(id),
    channels: channelsSet(page),
    wires,
    controllers,
    title: (n: string) => (isHost(n) ? 'This computer' : setups.title(n)),
    ...more,
  });
  const whole = $derived(driver && deviceGraph(driver));
  const chosen = $derived(place.at);
  /** The nodes gone into, outermost first: what is inside the last is drawn. */
  const trail = $derived.by(() => {
    const out: { readonly id: string; readonly title: string; readonly graph: Graph }[] = [];
    let g = whole;
    for (const id of place.within) {
      const n = g?.nodes.find((x) => x.id === id);
      if (!n?.graph) break;
      out.push({ id, title: n.title, graph: n.graph });
      g = n.graph;
    }
    return out;
  });
  const graph = $derived(trail.at(-1)?.graph ?? whole);
  /** Whether the parts that play another's instrument are drawn too. */
  let all = $state(false);
  // (what is known is read every second or so: laid and drawn anew only where that says something else)
  const same = steady<ReturnType<typeof netOf> | undefined>();
  const now = $derived(driver && deviceNet(driver, knows));
  const alias = $derived(new Set(Object.keys(now?.alias ?? {})));
  const net = $derived(same(graph && now && netOf(graph, { ...now, all })));
  /** A net, a grid or a rack, this device's own choice. */
  const how = $derived(
    place.as ??
      as ??
      drawn.of(
        page.name,
        whole?.nodes.length ?? 0,
        whole?.nodes.reduce((n, x) => n + x.rows.length, 0),
      ),
  );
  // (a choice kept by this browser, but where the page says how: there it is this visit's)
  const draw = (v: Drawn) => (as ? (place.as = v) : drawn.keep(page.name, v));
  const parts = $derived(whole ? soundingParts(whole) : []);
  const used = $derived(parts.filter((p) => !alias.has(p)));
  const online = $derived((void devices.found, devices.online(page)));
  /** Read by its graph, or by its face where no graph of it is beside. */
  const reads = $derived(show !== 'face' || !place.graphed);
  $effect(() => {
    if (!online || !reads) return;
    const at = page;
    untrack(() => void recallState(at));
  });
  // (by its name: a library read again makes its page anew)
  const name = $derived(page.name);
  $effect(() => {
    const watch = brings?.watch;
    if (!online || !reads || !name || !watch) return;
    return untrack(() => watch(page, () => used));
  });
  const node = $derived(graph?.nodes.find((n) => n.id === chosen?.node));
  const row = $derived(node?.rows.find((r) => r.id === chosen?.row));
  const panel = $derived(driver && whole && chosen && node && panelOf(driver, whole, chosen, knows, alias));
  const title = $derived(row ? `${node!.title} · ${row.label}` : node ? (now?.titles[node.id] ?? node.title) : '');

  /** Counted up as a program isn't loaded after all, so its list says again what is on. */
  let refused = $state(0);
  const set = (id: string, value: number | string | boolean) => {
    const to = driver && deviceValue(driver, id, value, knows);
    if (to) void deviceStage.set(page, to.parameter, to.to).then((ok) => ok || refused++);
  };
  /** The programs set at the place chosen: every one of them, with what loading one loses, under its face. */
  const loads = $derived(programs.of(page).filter((s) => panel?.groups.some((g) => g.params.some((p) => p.name === s.id))));
  /** The part of the device a place is of: its row's, or the one its row is one of. */
  const partAt = (at: NodeAt | undefined): string | undefined => {
    if (!whole || at?.row === undefined) return undefined;
    const r = graph?.nodes.find((n) => n.id === at.node)?.rows.find((x) => x.id === at.row);
    return r && partOfRow(whole, r.of ?? r.id);
  };
  // (as the part played changes or its graph is first known, never as a place is pressed or shut)
  const drawable = $derived(!!whole);
  // svelte-ignore state_referenced_locally
  let kept = keep;
  $effect(() => {
    if (part === undefined || !drawable || show === 'face') return;
    untrack(() => {
      if (!whole || partAt(chosen) === part) return;
      if (kept) return void (kept = false);
      const n = whole.nodes.find((x) => x.role === 'instrument' && x.rows.some((r) => partOfRow(whole, r.id) === part));
      const r = n?.rows.find((x) => partOfRow(whole, x.id) === part);
      if (!n || !r) return;
      place.within = [];
      place.at = { node: n.id, row: r.id };
    });
  });
  const isAt = (a: NodeAt | undefined, b: NodeAt) => a?.node === b.node && a.row === b.row;
  const into = (depth: number) => {
    place.within = place.within.slice(0, depth);
    place.at = undefined;
  };
  // (a rack has every place's face open: each read once, till what is known says something else)
  const opened = $derived.by(() => {
    void [driver, whole, knows, alias, net];
    return new Map<string, ReturnType<typeof panelOf>>();
  });
  const openAt = (at: NodeAt) => {
    const key = `${at.node}/${at.row ?? ''}`;
    let got = opened.get(key);
    if (!got) {
      const folded =
        at.row === undefined && !net?.nodes.some((n) => n.plain && n.id === at.node) ? new Set(graph?.nodes.find((n) => n.id === at.node)?.rows.map((r) => r.id)) : alias;
      got = driver && whole ? panelOf(driver, whole, at, knows, folded) : { groups: [] };
      opened.set(key, got);
    }
    return got;
  };
  const rack: RackView = {
    get id() {
      return [page.driver, ...trail.map((t) => t.id)].join('/');
    },
    colour: (part) => (parts.includes(part) ? groupHex(parts.indexOf(part)) : undefined),
    get face() {
      return placeFace;
    },
    sets: (at) => new Set(openAt(at).groups.flatMap((g) => g.params.map((p) => p.name))),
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
    choose: (at) => {
      place.at = isAt(chosen, at) ? undefined : at;
      const of = partAt(place.at);
      if (of !== undefined) onpart?.(of);
    },
    aliases: () => (all = !all),
    enter: (id) => {
      place.within = [...trail.map((t) => t.id), id];
      place.at = undefined;
    },
    heard: (when) => !driver || heardNow(driver, when, knows),
  };
</script>

{#snippet own(at: NodeAt, column: string)}
  {#if brings?.glance}<brings.glance {page} {at} {column} />{/if}
{/snippet}

{#snippet groups(all: ReturnType<typeof panelOf>['groups'], of: string)}
  {#each all as g, i (i)}
    <div class="group" role="group" aria-label={g.label ?? of} style:--c={g.part && parts.includes(g.part) ? groupHex(parts.indexOf(g.part)) : undefined}>
      {#if g.label}<h4>{g.label}</h4>{/if}
      <Face face={{ params: g.params }} label={g.label ?? of} onchange={set} disabled={!online} />
    </div>
  {/each}
{/snippet}
{#snippet placeFace(at: NodeAt, of: string)}
  <div class="placed">
    {@render groups(openAt(at).groups, of)}
    {#if online && brings?.face}<brings.face {page} {at} />{/if}
  </div>
{/snippet}

{#if net && show !== 'face'}
  <GraphView {net} {view} {rack} {how} onhow={draw} label="Inside {trail.at(-1)?.title ?? page.title}">
    {#snippet before()}
      {#if driver}<DeviceClock {driver} {knows} running={!!brings?.running?.(page)} disabled={!online} onset={set} />{/if}
    {/snippet}
    {#snippet after()}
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
    {/snippet}
  </GraphView>
{/if}
{#if show !== 'graph' && panel && node && chosen && (how !== 'rack' || place.fixed)}
  <section class="node-face" aria-label="{title}’s face" data-node-face={chosen.row === undefined ? chosen.node : `${chosen.node}/${chosen.row}`}>
    <header>
      <h3>{title}</h3>
      {#if !place.fixed}<button type="button" class="ghost icon" aria-label="Close {title}’s face" onclick={() => (place.at = undefined)}><Icon name="close" /></button>{/if}
    </header>
    <div class="groups" class:strips={node.role === 'mixer' && !row}>
      {#key refused}{@render groups(panel.groups, title)}{/key}
    </div>
    {#if panel.says}<p class="soft small">{panel.says}</p>{/if}
    {#if !online && panel.groups.some((g) => g.params.some((p) => !p.fixed))}<p class="soft small">Plug in {page.title} to set it.</p>{/if}
    {#if loads.length}
      <details class="loads">
        <summary>Every program, and the warning before one</summary>
        <Programs {page} only={loads.map((s) => s.id)} />
      </details>
    {/if}
    {#if online && brings?.face}<div class="own"><brings.face {page} at={chosen} /></div>{/if}
  </section>
{/if}

<style>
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
  .placed {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1rem;
    min-width: 0;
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
  .loads {
    margin-top: 1rem;
    font-size: 0.85rem;
  }
  .loads summary {
    color: var(--soft);
    margin-bottom: 0.6rem;
    cursor: pointer;
  }
  .placed:empty,
  .own:empty {
    display: none;
  }
</style>
