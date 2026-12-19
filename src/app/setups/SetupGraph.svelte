<script lang="ts">
  import { hrefOf } from '../route.svelte';
  // A setup as a graph (decisions 051 and 053, cell-universe#80): its devices and the computer as nodes, each with its
  // jacks as anchors, its wires between them, each in the colour of its state and with the signal moving along it while
  // it is verified or being checked. The computer is drawn once, at the right: its own audio interfaces are its ports
  // and each device's USB cable is one line to it, its streams in the lists below. Nodes are placed by column (what only
  // plays, the interfaces, the computer), or where the person kept them on the setup's page; a wire chosen is the
  // person's to check in the list below; on a page, a route is drawn from an output to an input that carries the same.
  // What flows (cell-universe#282): each USB cable labelled with what it carries; a wire lit while the app sees MIDI or
  // sound pass on it, dim while idle; what passes inside a device drawn in its node; under each device the settings the
  // setup gives it and what its parts hold now, under the computer its patch; the controls bound as dotted wires; the
  // soundcheck run last on the wire it measured; the devices plugged in and left out faint, with an Add.
  import { SvelteFlow, Controls, type Edge, type Node as FlowNode, type Connection } from '@xyflow/svelte';
  import type { Snippet } from 'svelte';
  import '@xyflow/svelte/dist/style.css';
  import { untrack } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import {
    COMPUTER,
    foldSettings,
    insideOf,
    isHost,
    litWires,
    settingLines,
    usbStreams,
    usbWords,
    SIGNALS,
    SIGNAL_NAMES,
    USB_ROW,
    heightOf,
    HEAD,
    ROW,
    routeWires,
    widthOf,
    type Box,
    type WireEnds,
    NODE_WIDE,
    rowVerdict,
    NODE_WIDTH,
    placesOf,
    sidesOf,
    type Anchor,
    type Node,
    type Place,
    type Row,
    type Wire,
    type WireState,
    type ClockRole,
    type SetupPage,
  } from '../../core';
  import { onDestroy } from 'svelte';
  import { handOf, holdsOf, meters, passedOf, performedOn, soundchecked, sounds, watchTraffic } from './flow.svelte';
  import { traffic } from '../traffic.svelte';
  import SettingsNode from './SettingsNode.svelte';
  import { tierHref } from '../route.svelte';
  import { setups } from '../setups.svelte';
  import { LOCAL_DRIVER } from '../../core';
  import { devices } from '../devices.svelte';
  import DeviceNode from './DeviceNode.svelte';
  import Refit from './Refit.svelte';
  import WireEdge from './WireEdge.svelte';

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
  } = $props();
  const stop = watchTraffic();
  onDestroy(stop);

  const marker = $props.id();
  const still = new MediaQuery('(prefers-reduced-motion: reduce)');
  const nodeTypes = { device: DeviceNode, settings: SettingsNode };
  const edgeTypes = { wire: WireEdge };

  const anchor = (node: string, key: string | null | undefined) => graphNodes.find((n) => n.id === node)?.anchors.find((a) => a.key === key);
  const routable = (a: Anchor) => (SIGNALS as readonly string[]).includes(a.stream.signal);
  // each open input's meters, by its device page (cell-universe#282): on the computer's port it is, or its own USB row
  const levels = $derived(meters());
  const rowOf = (n: Node) => (r: Row) => {
    if (!r.anchor) {
      const words = usbWords(
        usbStreams(
          n,
          wires.filter((w) => w.via === 'usb' && (w.from === n.id || w.to === n.id)),
          wires.some((w) => w.via === 'usb' && (w.from === n.id || w.to === n.id) && clocked.includes(w.key)),
        ),
      );
      return {
        key: USB_ROW,
        label: 'USB',
        signal: 'usb',
        title: `its USB cable: what reaches the computer over it, both ways${words ? ` (${words})` : ''}`,
        connectable: false,
        source: true,
        peaks: isHost(n.id) ? undefined : levels.get(n.id),
      };
    }
    const a = r.anchor;
    const port = n.ports?.[a.jack.id];
    return {
      peaks: port && a.stream.direction === 'in' ? levels.get(port.device) : undefined,
      key: a.key,
      label: a.label,
      signal: a.stream.signal,
      title: `${a.jack.label}: ${a.jack.connector}${a.stream.channels ? `, ${a.stream.channels} channel${a.stream.channels === 1 ? '' : 's'}` : ''}${a.jack.modes.length > 1 ? ` (modes: ${a.jack.modes.map((m) => m.label).join(', ')})` : ''}`,
      connectable: !!onconnect && routable(a),
      source: a.stream.direction === 'out',
    };
  };

  // what hangs under a node (cell-universe#282): what its parts hold now, then the settings the setup gives it; under
  // the computer, the patch's crossings, each with its channel (decisions 095 and 106)
  const UNDER_GAP = 10;
  const LINE = 16;
  type Under = { lines: { kind: string; words: string; edited?: boolean }[]; more: number; href?: string; title: string; width?: number };
  const underHeight = (u: Under) => 10 + LINE * (u.lines.length + (u.more ? 1 : 0));
  const channelWords = (c: number | readonly number[]) => (typeof c === 'number' ? (c ? `ch ${c}` : 'as played') : `ch ${c.join('+')}`);
  function settingsOf(n: Node): Under | undefined {
    if (isHost(n.id)) {
      // its chains, a line each, opened whole on its page (decision 184, #350 step 7); crossings no part holds after them
      const inner = page ? setups.inner(page) : undefined;
      const chained = (inner?.rows ?? []).map((r) => ({
        kind: rowVerdict(r) === 'warn' ? 'chain warned' : 'chain',
        words: r.stages
          .filter((x) => x.kind !== 'strip')
          .map((x) => x.words)
          .join(' → '),
      }));
      const main = (inner?.main ?? []).filter((x) => x.kind === 'main');
      const mixed = main.length
        ? [{ kind: main.some((x) => x.verdict === 'warn') ? 'chain warned' : 'chain', words: `mix → ${main.map((x) => x.words).join(' → ')} → outputs` }]
        : [];
      const patch = chained.length ? [] : (page?.patch ?? []).map((r) => ({ kind: 'patch', words: `${title(r.from)} → ${title(r.to)} · ${channelWords(r.channel)}` }));
      const lines = [...chained, ...mixed, ...patch];
      if (!lines.length) return undefined;
      const f = foldSettings(lines);
      return {
        lines: [...f.shown],
        more: f.more,
        href: page ? tierHref(page, 'routes/patch') : hrefOf('devices', n.id),
        title: chained.length ? 'What this computer plays: a chain a line, each whole on its page' : 'Its patch: what this computer passes on, and on which channel',
        width: chained.length ? NODE_WIDE : NODE_WIDTH,
      };
    }
    const holds = holdsOf(n).map((h) => ({ kind: 'holds', words: `now ${h.label} ${h.words}`, edited: h.edited }));
    const given = page ? settingLines(n, page, title, undefined, (id) => graphNodes.some((x) => x.id === id)) : [];
    const f = foldSettings([...holds, ...given]);
    if (!f.shown.length) return undefined;
    return {
      lines: [...f.shown],
      more: f.more,
      ...(page ? { href: tierHref(page, `devices/${n.id}`) } : {}),
      title: `${n.title}: what it holds now and what the setup sets on it`,
      width: insideOf(n).length ? NODE_WIDE : NODE_WIDTH,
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

  // the nodes, placed by column or where they were kept; a node moved keeps its place for as long as the graph is open
  let nodes = $state.raw<FlowNode[]>([]);
  let moved = $state(false);
  // where the nodes are laid out, as columns place them: the graph is fitted again when it changes
  let laid = $state('');
  // the nodes dragged since the places were last kept or forgotten: only they keep where they stand as the setup changes
  const dragged = new Set<string>();
  let keptAt = '';
  $effect(() => {
    const at = placesOf(graphNodes, wires, kept, (id) => {
      const n = graphNodes.find((x) => x.id === id);
      const s = n && settingsOf(n);
      return s ? UNDER_GAP + underHeight(s) : 0;
    });
    // places kept anew (or forgotten) on the page win over where the nodes were dragged
    const now = JSON.stringify(kept);
    const fresh = now !== keptAt;
    keptAt = now;
    if (fresh) {
      moved = false;
      dragged.clear();
    }
    laid = JSON.stringify([...at].map(([id, p]) => [id, p.x, p.y, settingsOf(graphNodes.find((n) => n.id === id)!)?.lines.length ?? 0]));
    const was = new Map(
      untrack(() => nodes)
        .filter((n) => n.type === 'device' && dragged.has(n.id))
        .map((n) => [n.id, n.position]),
    );
    const devicesDrawn: FlowNode[] = graphNodes.map((n) => {
      const { left, right } = sidesOf(n);
      // the computer's USB takes every device's cable: a target, though its streams go both ways
      const leftRows = left.map(rowOf(n)).map((r) => (r.key === USB_ROW ? { ...r, source: false } : r));
      return {
        id: n.id,
        type: 'device',
        // its size known before it is measured, so the graph is fitted to it at once
        width: widthOf(n),
        height: heightOf(n),
        position: was.get(n.id) ?? at.get(n.id)!,
        data: {
          title: n.title,
          sub: isHost(n.id)
            ? n.ports
              ? 'its own audio interfaces as its ports'
              : 'where the app runs'
            : n.driver
              ? n.title === n.driver.name
                ? n.driver.maker
                : `${n.driver.maker} ${n.driver.name}`
              : n.device
                ? ''
                : 'no such device page',
          online: online(n.id),
          // its icon, as its driver says it looks (cell-universe#60), with what is known of it now
          driver: isHost(n.id) ? LOCAL_DRIVER : n.driver,
          page: n.device,
          found: n.device ? devices.foundFor(n.device) : undefined,
          href: n.device || isHost(n.id) ? hrefOf('devices', n.id) : undefined,
          left: leftRows,
          right: right.map(rowOf(n)),
          clock: roles[n.id],
          beat: ticking ? beat : undefined,
          inside: insideOf(n),
          usbKeys: n.anchors.filter((a) => a.jack.usb).map((a) => a.key),
          hand: outside.includes(n.id) ? undefined : handWords(n.id),
          voices: playingOn.get(n.id) ?? [],
          standing: outside.includes(n.id) ? 'outside' : n.device && !isHost(n.id) && !online(n.id) ? 'away' : undefined,
          onadd: onadd && outside.includes(n.id) ? () => onadd(n.id) : undefined,
        },
      };
    });
    // what hangs under each node, moving with it: its settings and what it holds, the computer's patch
    const under = graphNodes.flatMap((n): FlowNode[] => {
      const s = settingsOf(n);
      if (!s) return [];
      return [
        {
          id: `${n.id}::settings`,
          type: 'settings',
          parentId: n.id,
          position: { x: 0, y: heightOf(n) + UNDER_GAP },
          width: s.width ?? NODE_WIDTH,
          height: underHeight(s),
          draggable: false,
          selectable: false,
          data: s,
        },
      ];
    });
    nodes = [...devicesDrawn, ...under];
  });

  // a USB cable is one line, its state the worst of its wires' that are there; any other wire one line of its own
  const RANK: Record<WireState, number> = { failed: 3, unverified: 2, verified: 1, absent: 0 };
  const cableState = (ws: readonly Wire[]): WireState => {
    const states = ws.map(stateOf);
    const there = states.filter((x) => x !== 'absent');
    return there.length ? there.reduce((a, b) => (RANK[b] > RANK[a] ? b : a)) : 'absent';
  };
  const chosenCable = $derived(wires.find((w) => w.key === selected)?.cable);
  // the wires lit now: what the app sees pass (cell-universe#282), fading `LIT_MS` after the last message
  const lit = $derived(litWires(wires, traffic.now, passedOf, (input) => sounds(levels.get(input))));
  // the soundcheck run last, on the wire it measured (decision 097)
  const measured = $derived(soundchecked({ nodes: graphNodes, wires }));
  const plainEdges = $derived.by<Edge[]>(() => {
    const out: Edge[] = [];
    const usb = new Map<string, Wire[]>();
    for (const w of wires) if (w.via === 'usb') usb.set(w.cable, [...(usb.get(w.cable) ?? []), w]);
    for (const [cable, ws] of usb) {
      const device = isHost(ws[0]!.from) ? ws[0]!.to : ws[0]!.from;
      const state = cableState(ws);
      const streams = ws.map((w) => `${SIGNAL_NAMES[w.signal]} ${isHost(w.from) ? 'to' : 'from'} it, ${stateOf(w)}`).join('; ');
      out.push({
        id: cable,
        source: device,
        target: COMPUTER,
        sourceHandle: USB_ROW,
        targetHandle: USB_ROW,
        type: 'wire',
        ariaLabel: `${title(device)}'s USB cable to the computer: ${streams}${ws.some((w) => clocked.includes(w.key)) ? '; carrying the clock' : ''}`,
        data: {
          state,
          signal: ws.some((w) => w.signal === 'audio') ? 'audio' : 'midi',
          label:
            usbWords(
              usbStreams(
                graphNodes.find((n) => n.id === device),
                ws,
                ws.some((w) => clocked.includes(w.key)),
              ),
            ) || 'USB',
          lit: ws.some((w) => lit.has(w.key)),
          flowing: ws.some((w) => lit.has(w.key)) || ws.some((w) => w.key === checking) || (ticking && ws.some((w) => clocked.includes(w.key))),
          clock: ws.some((w) => clocked.includes(w.key)),
          selected: chosenCable === cable,
          kin: false,
          bundle: true,
          marker,
          still: still.current,
        },
      });
    }
    for (const w of wires) {
      if (w.via === 'usb') continue;
      const state = stateOf(w);
      out.push({
        id: w.key,
        source: w.from,
        target: w.to,
        sourceHandle: w.out ?? null,
        targetHandle: w.in ?? null,
        type: 'wire',
        ariaLabel: `${SIGNAL_NAMES[w.signal]} from ${title(w.from)} to ${title(w.to)}, ${proposed.includes(w.key) ? 'found, not in the setup' : state}${clocked.includes(w.key) ? ', carrying the clock' : ''}`,
        data: {
          state,
          signal: w.signal,
          // how its channels meet where it isn't each to its own (cell-universe#204), or what is wrong with them
          label: proposed.includes(w.key)
            ? 'found'
            : [w.channels?.problem ? `⚠ ${w.channels.words}` : (w.channels?.words ?? ''), measured?.wire === w.key ? measured.words : ''].filter(Boolean).join(' · '),
          proposed: proposed.includes(w.key),
          lit: lit.has(w.key),
          flowing: lit.has(w.key) || checking === w.key || (ticking && clocked.includes(w.key)),
          clock: clocked.includes(w.key),
          selected: selected === w.key,
          kin: false,
          bundle: false,
          marker,
          still: still.current,
        },
      });
    }
    // the controls bound (decision 129): a dotted wire from a controller to the instrument whose knobs it turns, labelled
    const bound = new Map<string, string[]>();
    for (const c of page?.controls ?? []) {
      if (!graphNodes.some((n) => n.id === c.from) || !graphNodes.some((n) => n.id === c.to) || c.from === c.to) continue;
      const key = `${c.from}>${c.to}`;
      bound.set(key, [...(bound.get(key) ?? []), `CC ${c.cc}`, `${c.voice ? `${c.voice} ` : ''}${c.knob}`]);
    }
    for (const [key, said] of bound) {
      const [from, to] = key.split('>') as [string, string];
      out.push({
        id: `control:${key}`,
        source: from,
        target: to,
        sourceHandle: null,
        targetHandle: null,
        type: 'wire',
        selectable: false,
        ariaLabel: `${title(from)}'s controls bound to ${title(to)}: ${said.flatMap((x, i) => (i % 2 ? [] : [`${x} turns ${said[i + 1]}`])).join('; ')}`,
        data: {
          state: 'unverified',
          signal: 'control',
          // its CCs on the wire, what each turns in the controller's settings
          label: said.filter((_, i) => i % 2 === 0).join(' · '),
          control: true,
          flowing: false,
          selected: false,
          kin: false,
          bundle: false,
          marker,
          still: still.current,
        },
      });
    }
    return out;
  });
  // each wire's path (cell-universe#282): runs and right angles in lanes between the columns, never behind a node, from
  // where its nodes stand now, so it follows a node dragged
  const top = (i: number) => HEAD + ROW * i + ROW / 2;
  let hovered = $state<string | null>(null);
  const edges = $derived.by<Edge[]>(() => {
    const placed = new Map(nodes.filter((n) => n.type === 'device').map((n) => [n.id, n.position]));
    const boxes: Box[] = [];
    const sides = new Map<string, { left: string[]; right: string[]; w: number }>();
    for (const n of graphNodes) {
      const at = placed.get(n.id);
      if (!at) continue;
      const w = widthOf(n);
      const under = settingsOf(n);
      boxes.push({ id: n.id, x: at.x, y: at.y, w, h: heightOf(n) + (under ? UNDER_GAP + underHeight(under) : 0) });
      const { left, right } = sidesOf(n);
      sides.set(n.id, { left: left.map((r) => r.key), right: right.map((r) => r.key), w });
    }
    const end = (node: string, handle: string | null | undefined, side: 'left' | 'right') => {
      const at = placed.get(node);
      const s = sides.get(node);
      if (!at || !s) return undefined;
      const i = handle ? s[side].indexOf(handle) : -1;
      return { x: at.x + (side === 'right' ? s.w : 0), y: at.y + (i >= 0 ? top(i) : HEAD / 2) };
    };
    const ends: WireEnds[] = [];
    for (const e of plainEdges) {
      const a = end(e.source, e.sourceHandle, 'right');
      const b = end(e.target, e.targetHandle, 'left');
      if (a && b) ends.push({ id: e.id, from: e.source, to: e.target, sx: a.x, sy: a.y, tx: b.x, ty: b.y });
    }
    const paths = routeWires(boxes, ends);
    // a node pointed at: its wires lit as kin, so each can be followed to its other end
    return plainEdges.map((e) => ({ ...e, data: { ...e.data, points: paths.get(e.id), kin: !!hovered && (e.source === hovered || e.target === hovered) } }));
  });
  /** The wire an edge chosen stands for: the wire, or a USB cable's first. */
  const wireOf = (edge: string) => wires.find((w) => w.key === edge) ?? wires.find((w) => w.cable === edge);

  /** Only an output to an input of the same signal, one a route may carry, between two nodes. */
  const valid = (c: Connection | Edge) => {
    const a = anchor(c.source, c.sourceHandle);
    const b = anchor(c.target, c.targetHandle);
    return c.source !== c.target && !!a && !!b && a.stream.direction === 'out' && b.stream.direction === 'in' && a.stream.signal === b.stream.signal && routable(a);
  };
  function connect(c: Connection) {
    const na = graphNodes.find((n) => n.id === c.source);
    const nb = graphNodes.find((n) => n.id === c.target);
    const a = anchor(c.source, c.sourceHandle);
    const b = anchor(c.target, c.targetHandle);
    if (onconnect && valid(c) && na && nb && a && b) onconnect({ node: na, anchor: a }, { node: nb, anchor: b });
  }
  const keep = () => onkeep?.(nodes.filter((n) => n.type === 'device').map((n) => ({ node: n.id, x: n.position.x, y: n.position.y })));
  const STATES: WireState[] = ['verified', 'failed', 'unverified', 'absent'];
</script>

<!-- the clock's run and the places kept above the canvas, never over a node -->
{#if run || (onkeep && (moved || kept.length))}
  <div class="bar">
    {#if run}{@render run()}{/if}
    {#if onkeep && (moved || kept.length)}<span class="places">
        {#if moved}<button class="ghost" onclick={keep}>Keep these places</button>{/if}
        {#if kept.length}<button class="ghost" onclick={() => onkeep(undefined)}>Back to columns</button>{/if}
      </span>{/if}
  </div>
{/if}
<div class="graph" class:tall class:tracing={!!hovered} data-zoomable role="figure" aria-label="The setup as a graph: its devices and the wires between them">
  <svg class="defs" aria-hidden="true" width="0" height="0">
    <defs>
      {#each STATES as s (s)}
        <marker id="{marker}-{s}" class={s} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" />
        </marker>
      {/each}
    </defs>
  </svg>
  <SvelteFlow
    bind:nodes
    {edges}
    {nodeTypes}
    {edgeTypes}
    fitView
    fitViewOptions={{ padding: 56, maxZoom: 1.1 }}
    minZoom={0.3}
    maxZoom={2}
    nodesConnectable={!!onconnect}
    deleteKey={null}
    zoomOnScroll={false}
    preventScrolling={false}
    onconnect={connect}
    isValidConnection={valid}
    onnodedragstop={({ nodes: those }) => {
      for (const n of those) dragged.add(n.id);
      moved = true;
    }}
    onedgeclick={({ edge }) => {
      const w = wireOf(edge.id);
      onselect(!w || selected === w.key ? null : w.key);
    }}
    onpaneclick={() => onselect(null)}
    onnodepointerenter={({ node }) => (hovered = node.type === 'device' ? node.id : (node.parentId ?? null))}
    onnodepointerleave={() => (hovered = null)}
  >
    <Controls showLock={false} position="top-right" />
    <Refit count={nodes.length} {laid} />
  </SvelteFlow>
</div>

<style>
  .graph {
    height: 460px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--bg);
    overflow: hidden;
    --xy-background-color: transparent;
    --xy-node-border-radius: 8px;
    --xy-handle-background-color: var(--line-strong);
    --xy-handle-border-color: var(--panel);
    --xy-connectionline-stroke: var(--accent);
    --xy-connectionline-stroke-width: 2;
    --xy-controls-button-background-color: var(--panel);
    --xy-controls-button-background-color-hover: var(--hover);
    --xy-controls-button-color: var(--text);
    --xy-controls-button-border-color: var(--line);
    --xy-controls-button-color-hover: var(--text);
    --xy-controls-box-shadow: none;
    --xy-attribution-background-color: transparent;
  }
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
  .graph.tall {
    height: clamp(460px, calc(100dvh - 17rem), 1400px);
  }
  .defs {
    position: absolute;
  }
  /* tracing: a node pointed at, or a wire, and every other wire steps back */
  .graph.tracing :global(g.wire:not(.kin)),
  .graph :global(.svelte-flow__edges:has(g.wire:hover) g.wire:not(:hover)) {
    opacity: 0.25;
  }
  .graph :global(g.wire:hover .svelte-flow__edge-path) {
    stroke: var(--accent);
    filter: drop-shadow(0 0 3px var(--accent));
  }
  marker path {
    fill: var(--soft);
  }
  marker.verified path {
    fill: var(--text);
  }
  marker.failed path {
    fill: var(--warn);
  }
  marker.absent path {
    fill: var(--faint);
  }
  .graph :global(.svelte-flow__node-settings) {
    padding: 0;
    border: none;
    background: none;
    cursor: default;
  }
  .graph :global(.svelte-flow__node-device) {
    padding: 0;
    border: none;
    background: none;
  }
  /* the app's buttons are unlayered and would win over the graph's own (its styles are in a layer) */
  .graph :global(.svelte-flow__controls-button) {
    min-height: 0;
    padding: 5px;
    border-radius: 0;
  }
  .graph :global(.svelte-flow__handle) {
    width: 10px;
    height: 10px;
  }
  .graph :global(.svelte-flow__handle.connectingfrom),
  .graph :global(.svelte-flow__handle:hover) {
    background: var(--accent);
  }
</style>
