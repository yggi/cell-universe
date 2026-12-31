<script lang="ts">
  // A setup as a net (decisions 051, 053 and 207, cell-universe#80): its devices and this computer as nodes, a jack a row,
  // its cables the wires between them, laid and drawn as a device's inside and a play are (`setupGraphOf`, `NetGraph`).
  // What is the setup's is told here: each cable in the state its check left it, and lit while the app sees MIDI or sound
  // pass on it (cell-universe#282); each USB cable one wire, labelled with what it carries; what passes inside a device
  // drawn between its two sides; at each device's foot the settings the setup gives it and what its parts hold now, at
  // the computer's what it plays; the controls bound as dotted wires; the soundcheck run last on the wire it measured;
  // the devices plugged in and left out faint, with an Add. Nodes stand where the net puts them, or where the person kept
  // them; a cable chosen is the person's to check in the list below; on a page, one is drawn from an output to an input.
  import { onDestroy, type Snippet } from 'svelte';
  import { groupHex } from '@yggi/cell-ui/dsp';
  import {
    foldSettings,
    insideOf,
    isHost,
    litWires,
    LOCAL_DRIVER,
    rowVerdict,
    settingLines,
    setupGraphOf,
    SIGNAL_NAMES,
    SIGNALS,
    usbStreams,
    usbWords,
    type Anchor,
    type ClockRole,
    type Node,
    type Place,
    type SetupLine,
    type SetupPage,
    type Wire,
    type WireState,
  } from '../../core';
  import { netOf } from '../../core/graph';
  import { attention } from '../attention/attention.svelte';
  import { devices } from '../devices.svelte';
  import NetGraph from '../graph/NetGraph.svelte';
  import type { NetView, PortAt, WireTold } from '../graph/view';
  import DeviceIcon from '../item/DeviceIcon.svelte';
  import { hrefOf, tierHref } from '../route.svelte';
  import { ccNamed, channelOf } from '../names.svelte';
  import { setups } from '../setups.svelte';
  import { traffic } from '../traffic.svelte';
  import { handOf, holdsOf, meters, passedOf, performedOn, soundchecked, sounds, watchTraffic } from './flow.svelte';
  import SetupInside from './SetupInside.svelte';
  import SetupSettingLines from './SetupSettingLines.svelte';

  let {
    nodes: graphNodes,
    wires,
    stateOf,
    online,
    title,
    checking,
    selected,
    onselect,
    onconnect,
    kept = [],
    onkeep,
    clocked = [],
    ticking = false,
    roles = {},
    beat,
    proposed = [],
    run,
    page,
    outside = [],
    onadd,
    tall = false,
    subject,
  }: {
    nodes: readonly Node[];
    wires: readonly Wire[];
    stateOf: (w: Wire) => WireState;
    online: (node: string) => boolean;
    title: (node: string) => string;
    checking: string | null;
    selected: string | null;
    onselect: (key: string | null) => void;
    /** A route drawn from an output to an input; absent, nothing can be drawn. */
    onconnect?: (from: { node: Node; anchor: Anchor }, to: { node: Node; anchor: Anchor }) => void;
    /** Where the person kept the nodes, on the setup's page. */
    kept?: readonly Place[];
    /** Keeps the nodes where they stand now, or (none) forgets where they were kept; absent, nothing is kept. */
    onkeep?: (places: readonly Place[] | undefined) => void;
    /** The wires that carry the setup's clock, by key (decision 080), and whether it runs now. */
    clocked?: readonly string[];
    ticking?: boolean;
    /** Each node's part in the clock, by id (decision 095): it leads, follows, or is chosen to and nothing reaches it. */
    roles?: Readonly<Record<string, ClockRole>>;
    /** A beat, in ms, while the clock runs at a known tempo: the leader's and followers' badges beat with it. */
    beat?: number | undefined;
    /** The wires an evaluation found and the setup lacks, by key (decision 109): drawn dashed in the accent until added. */
    proposed?: readonly string[];
    /** The clock's run, drawn over the graph's foot (decision 109). */
    run?: Snippet | undefined;
    /** The setup's page, where it has one: its settings, controls and patch drawn under its nodes (cell-universe#282). */
    page?: SetupPage | undefined;
    /** Devices plugged in that the setup leaves out, among `nodes`: drawn faint, each with an Add. */
    outside?: readonly string[];
    onadd?: ((device: string) => void) | undefined;
    /** Drawn as tall as the screen allows, as the setup's Overview does. */
    tall?: boolean;
    /** The device the graph is about, where it is one's own page (decision 214): marked, and lit by what asks for attention about it. */
    subject?: string | undefined;
  } = $props();
  const stop = watchTraffic();
  onDestroy(stop);

  const nodeOf = (id: string) => graphNodes.find((n) => n.id === id);
  // each open input's meters, by its device page (cell-universe#282): on the computer's port it is, or its own USB row
  const levels = $derived(meters());

  // what a node says at its foot (cell-universe#282): what its parts hold now, then the settings the setup gives it; under
  // the computer, the patch's crossings, each with its channel (decisions 095 and 106)
  const LINE = 16;
  type Under = { lines: { kind: string; words: string; edited?: boolean }[]; more: number; href?: string; title: string };
  const footHigh = (u: Under) => 9 + LINE * (u.lines.length + (u.more ? 1 : 0));
  function settingsOf(n: Node): Under | undefined {
    if (isHost(n.id)) {
      // its chains, a line each, opened whole on its page (decision 184, #350 step 7); crossings no part holds after them
      const inner = page ? setups.inner(page) : undefined;
      const chained = (inner?.rows ?? []).map((r) => ({
        kind: rowVerdict(r) === 'warn' ? 'chain warned' : 'chain',
        words: r.features
          .filter((x) => x.kind !== 'strip')
          .map((x) => x.words)
          .join(' → '),
      }));
      const main = (inner?.main ?? []).filter((x) => x.kind === 'main');
      const mixed = main.length
        ? [{ kind: main.some((x) => x.verdict === 'warn') ? 'chain warned' : 'chain', words: `mix → ${main.map((x) => x.words).join(' → ')} → outputs` }]
        : [];
      const patch = chained.length ? [] : (page?.patch ?? []).map((r) => ({ kind: 'patch', words: `${title(r.from)} → ${title(r.to)} · ${channelOf(r.to, r.channel)}` }));
      const lines = [...chained, ...mixed, ...patch];
      if (!lines.length) return undefined;
      const f = foldSettings(lines);
      return {
        lines: [...f.shown],
        more: f.more,
        href: page ? tierHref(page, 'cables/patch') : hrefOf('devices', n.id),
        title: chained.length ? 'What this computer plays: a chain a line, each whole on its page' : 'Its patch: what this computer passes on, and on which channel',
      };
    }
    const holds = holdsOf(n).map((h) => ({ kind: 'holds', words: `now ${h.label} ${h.words}`, edited: h.edited }));
    const given = page ? settingLines(n, page, title, undefined, (id) => graphNodes.some((x) => x.id === id), ccNamed) : [];
    const f = foldSettings([...holds, ...given]);
    if (!f.shown.length) return undefined;
    return {
      lines: [...f.shown],
      more: f.more,
      ...(page ? { href: tierHref(page, `devices/${n.id}`) } : {}),
      title: `${n.title}: what it holds now and what the setup sets on it`,
    };
  }
  // its checks by hand still open (decision 153), a mark on its head
  const hand = $derived(handOf(page, { nodes: graphNodes, wires }));
  const handWords = (id: string) => {
    const open = hand.get(id);
    if (!open?.length) return undefined;
    const differs = open.some((c) => c.verdict === 'differs');
    return {
      count: open.length,
      differs,
      words: `To check by hand: ${open.map((c) => `${c.parameter.name} ${c.needsWords}${c.verdict === 'differs' ? ' (set otherwise)' : ''}`).join('; ')}`,
    };
  };
  // the voices a performance plays on now, by node (decisions 141 and 154)
  const playingOn = $derived(performedOn(graphNodes));

  // a USB cable is one line, its state the worst of its wires' that are there; any other wire one line of its own
  const RANK: Record<WireState, number> = { failed: 3, unverified: 2, verified: 1, absent: 0 };
  const cableState = (ws: readonly Wire[]): WireState => {
    const states = ws.map(stateOf);
    const there = states.filter((x) => x !== 'absent');
    return there.length ? there.reduce((a, b) => (RANK[b] > RANK[a] ? b : a)) : 'absent';
  };
  // the wires lit now: what the app sees pass (cell-universe#282), fading `LIT_MS` after the last message
  const lit = $derived(litWires(wires, traffic.now, passedOf, (input) => sounds(levels.get(input))));
  // the soundcheck run last, on the wire it measured (decision 097)
  const measured = $derived(soundchecked({ nodes: graphNodes, wires }));

  // the setup in the one structure, and its net: where the nodes were let go they stay, all of them, till kept or forgotten
  const said = $derived(setupGraphOf(graphNodes, wires, page?.controls));
  let letGo = $state.raw<Readonly<Record<string, { readonly x: number; readonly y: number }>>>();
  const keptNow = $derived(JSON.stringify(kept));
  $effect(() => {
    void keptNow;
    letGo = undefined;
  });
  /** A row's height, and the room a node's icon and what passes inside it need, in the graph's units. */
  const ROW = 22;
  const MARK = 54;
  const INSIDE = 104;
  const APART = 24;
  /** What each USB cable is labelled with, by its wire here, beside the device it leaves: the columns stand apart for it. */
  const cableWords = $derived(
    new Map(
      said.lines
        .filter((l) => l.usb)
        .map((l) => [
          l.id,
          usbWords(
            usbStreams(
              nodeOf(l.from),
              l.wires,
              l.wires.some((x) => clocked.includes(x.key)),
            ),
          ) || 'USB',
        ]),
    ),
  );
  const net = $derived(
    netOf(said.graph, {
      ranks: said.ranks,
      facing: ROW,
      gap: 28 + 5.5 * Math.max(9, ...[...cableWords.values()].map((w) => w.length), ...wires.map((w) => (w.channels?.words?.length ?? 0) + 6)),
      placed: letGo ?? Object.fromEntries(kept.map((p) => [p.node, { x: p.x, y: p.y }])),
      room: Object.fromEntries(
        graphNodes.map((n) => {
          const s = settingsOf(n);
          return [n.id, { head: MARK, between: insideOf(n).length ? INSIDE : APART, ...(s ? { foot: footHigh(s) } : {}) }];
        }),
      ),
    }),
  );
  const keep = () => onkeep?.(net.nodes.map((n) => ({ node: n.id, x: Math.round(n.x), y: Math.round(n.y) })));

  // a node pointed at: its wires stay, every other steps back, so each can be followed to its other end
  let traced = $state<string>();
  const lineOf = $derived(new Map(said.lines.map((l) => [l.id, l])));
  const COLOURS: Record<WireState, string> = { verified: 'var(--text)', failed: 'var(--warn)', unverified: 'var(--soft)', absent: 'var(--faint)' };
  const DRAWN: Partial<Record<WireState, 'dashed' | 'dotted'>> = { unverified: 'dashed', absent: 'dotted' };
  /** What every wire of the setup says of itself, a cable or a route: its state, whether it is lit, the clock on it. */
  function wireTold(l: SetupLine): WireTold {
    const faded = traced !== undefined && l.from !== traced && l.to !== traced;
    if (l.controls)
      return {
        key: `control:${l.from}>${l.to}`,
        says: `${title(l.from)}'s controls bound to ${title(l.to)}: ${l.controls.map((c) => `${ccNamed(c.from, c) ?? `CC ${c.cc}`} turns ${c.voice ? `${c.voice} ` : ''}${c.knob}`).join('; ')}`,
        // its CCs on the wire, what each turns in the controller's settings
        words: l.controls.map((c) => ccNamed(c.from, c) ?? `CC ${c.cc}`).join(' · '),
        drawn: 'dotted',
        faded,
      };
    const ws = l.wires;
    const w = ws[0]!;
    const state = cableState(ws);
    const clock = ws.some((x) => clocked.includes(x.key));
    const passing = ws.some((x) => lit.has(x.key));
    const found = !l.usb && proposed.includes(w.key);
    const own = {
      key: l.usb ? w.cable : w.key,
      state: found ? 'found' : state,
      lit: passing || ws.some((x) => x.key === checking) || (ticking && clock),
      colour: passing || found ? 'var(--accent)' : COLOURS[state],
      drawn: found ? ('dashed' as const) : DRAWN[state],
      faded,
      chosen: ws.some((x) => x.key === selected),
      choose: () => onselect(ws.some((x) => x.key === selected) ? null : w.key),
    };
    if (l.usb) {
      const streams = ws.map((x) => `${SIGNAL_NAMES[x.signal]} ${isHost(x.from) ? 'to' : 'from'} it, ${stateOf(x)}`).join('; ');
      return {
        ...own,
        says: `${title(l.from)}'s USB cable to the computer: ${streams}${clock ? '; carrying the clock' : ''}`,
        words: cableWords.get(l.id),
        from: 'start',
      };
    }
    return {
      ...own,
      says: `${SIGNAL_NAMES[w.signal]} from ${title(w.from)} to ${title(w.to)}, ${found ? 'found, not in the setup' : state}${clock ? ', carrying the clock' : ''}`,
      // how its channels meet where it isn't each to its own (cell-universe#204), or what is wrong with them
      words: found
        ? 'found'
        : [w.channels?.problem ? `⚠ ${w.channels.words}` : (w.channels?.words ?? ''), measured?.wire === w.key ? measured.words : ''].filter(Boolean).join(' · '),
      arrow: true,
    };
  }

  /** A port a route may leave or enter: a jack's that carries what one may, on either side. */
  const anchorAt = (at: PortAt): { node: Node; anchor: Anchor } | undefined => {
    const node = nodeOf(at.node);
    const anchor = node?.anchors.find((a) => a.key === at.row);
    return node && anchor && (SIGNALS as readonly string[]).includes(anchor.stream.signal) ? { node, anchor } : undefined;
  };
  const subOf = (n: Node) => {
    if (isHost(n.id)) return n.ports ? 'its interfaces its ports' : 'where the app runs';
    if (n.driver) return n.title === n.driver.name ? n.driver.maker : `${n.driver.maker} ${n.driver.name}`;
    return n.device ? '' : 'no such device page';
  };
  const view: NetView = {
    cell: () => undefined,
    heard: () => true,
    chosen: undefined,
    about: ({ node, row }) => {
      const n = row === undefined ? nodeOf(node) : undefined;
      if (!n) return undefined;
      const voice = playingOn.get(n.id)?.[0];
      // (what asks for attention about it: a moment lit, a lasting look or warning in its colour, decision 175)
      const fresh = subject ? attention.freshFor({ subject: n.id }) : undefined;
      const lasting = subject ? attention.lasting(n.id) : undefined;
      return {
        word: n.id === subject ? 'this device' : subOf(n),
        chosen: n.id === subject,
        moment: !!fresh,
        ...(lasting?.tone === 'look' || lasting?.tone === 'warn' ? { verdict: lasting.tone } : {}),
        ...(fresh || lasting ? { says: (fresh ?? lasting)!.says } : {}),
        part: n.id,
        ...(voice ? { colour: groupHex(voice.part) } : {}),
        href: n.device || isHost(n.id) ? hrefOf('devices', n.id) : undefined,
        standing: outside.includes(n.id) ? 'outside' : !online(n.id) ? 'away' : undefined,
      };
    },
    wire: (w) => {
      const l = lineOf.get(w.id);
      return l && wireTold(l);
    },
    follow: (part) => (traced = part),
    place: (at) => (letGo = at),
    get connect(): NetView['connect'] {
      if (!onconnect) return undefined;
      const make = onconnect;
      return {
        port: (at) => !!anchorAt(at),
        // only an output to an input of the same signal, between two nodes
        can: (from, to) => {
          const [a, b] = [anchorAt(from), anchorAt(to)];
          return (
            !!a && !!b && from.node !== to.node && a.anchor.stream.direction === 'out' && b.anchor.stream.direction === 'in' && a.anchor.stream.signal === b.anchor.stream.signal
          );
        },
        make: (from, to) => {
          const [a, b] = [anchorAt(from), anchorAt(to)];
          if (a && b) make(a, b);
        },
      };
    },
    mark,
    edge,
    between,
    foot,
  };
  let screen = $state(900);
</script>

<svelte:window bind:innerHeight={screen} />

<!-- its icon, as its driver says it looks (cell-universe#60), with what is known of it now -->
{#snippet mark(id: string)}
  {@const n = nodeOf(id)}
  {#if n}<DeviceIcon
      driver={isHost(n.id) ? LOCAL_DRIVER : n.driver}
      page={n.device}
      found={n.device ? devices.foundFor(n.device) : undefined}
      online={online(n.id)}
      height={30}
    />{/if}
{/snippet}
<!-- on its edge: its part in the clock, beating while that runs, its checks by hand still open, what plays on it now -->
{#snippet edge(id: string)}
  {@const clock = roles[id]}
  {@const open = outside.includes(id) ? undefined : handWords(id)}
  {@const voices = playingOn.get(id) ?? []}
  <span class="badges">
    {#if open}<span class="hand" class:differs={open.differs} title={open.words}>✋ {open.count}</span>{/if}
    {#if onadd && outside.includes(id)}<button class="add nodrag" type="button" title="Add it to the setup" onclick={() => onadd(id)}>Add</button>{/if}
    {#if clock}<span
        class="role {clock.role}"
        class:ticking={ticking && !!beat && clock.role !== 'waits'}
        style={ticking && beat ? `animation-duration: ${beat}ms` : undefined}
        title="Its part in the setup's clock"
      >
        {clock.words}
      </span>{/if}
  </span>
  {#if voices.length}
    <span class="voices" aria-label="Playing on it now">
      {#each voices as v, i (i)}<span class="voice" style:--part={groupHex(v.part)} title={v.words}>{v.words}</span>{/each}
    </span>
  {/if}
{/snippet}
{#snippet between(n: (typeof net.nodes)[number])}
  {@const of = nodeOf(n.id)}
  {#if of}<SetupInside node={of} drawn={n} {levels} />{/if}
{/snippet}
{#snippet foot(id: string)}
  {@const of = nodeOf(id)}
  {@const s = of && settingsOf(of)}
  {#if s}<SetupSettingLines {...s} />{/if}
{/snippet}

<!-- the clock's run and the places kept above the canvas, never over a node -->
{#if run || (onkeep && (letGo || kept.length))}
  <div class="bar">
    {#if run}{@render run()}{/if}
    {#if onkeep && (letGo || kept.length)}<span class="places">
        {#if letGo}<button class="ghost" onclick={keep}>Keep these places</button>{/if}
        {#if kept.length}<button class="ghost" onclick={() => onkeep(undefined)}>Back to columns</button>{/if}
      </span>{/if}
  </div>
{/if}
<div class="setup-net">
  <NetGraph {net} {view} label="The setup as a graph: its devices and the wires between them" tallest={tall ? Math.max(460, Math.min(1400, screen - 272)) : 460} />
</div>

<style>
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 1rem;
    margin-bottom: 0.4rem;
  }
  .places {
    margin-left: auto;
    display: flex;
    gap: 0.4rem;
  }
  .badges {
    position: absolute;
    z-index: 1;
    top: -0.65rem;
    left: 0.5rem;
    right: 0.5rem;
    display: flex;
    gap: 0.35rem;
    pointer-events: none;
  }
  .badges > * {
    font: var(--fs-xs) var(--mono);
    padding: 0 0.35rem;
    border-radius: var(--radius);
    border: 1px solid var(--line);
    background: var(--panel);
    color: var(--soft);
    white-space: nowrap;
    pointer-events: auto;
  }
  .hand.differs,
  .role.waits {
    color: var(--warn);
    border-color: var(--warn);
  }
  .add {
    min-height: 0;
    cursor: pointer;
    color: var(--text);
  }
  .role {
    margin-left: auto;
  }
  .role.leads,
  .role.follows {
    color: var(--accent);
    border-color: var(--accent);
  }
  .role.ticking {
    animation: beat 500ms ease-out infinite;
  }
  @media (prefers-reduced-motion: reduce) {
    .role.ticking {
      animation: none;
    }
  }
  @keyframes beat {
    from {
      background: var(--accent-soft);
    }
    to {
      background: var(--panel);
    }
  }
  .voices {
    position: absolute;
    z-index: 1;
    bottom: -0.7rem;
    left: 0.5rem;
    right: 0.5rem;
    display: flex;
    gap: 0.25rem;
    overflow: hidden;
    pointer-events: none;
  }
  .voice {
    font: var(--fs-xs) var(--mono);
    padding: 0 0.35rem;
    border-radius: var(--radius);
    background: color-mix(in srgb, var(--part) 22%, var(--panel));
    border: 1px solid var(--part);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 10rem;
  }
</style>
