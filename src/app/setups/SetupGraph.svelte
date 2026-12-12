<script lang="ts">
  import { hrefOf } from '../route.svelte';
  // A setup as a graph (decisions 051 and 053, cell-universe#80): its devices and the computer as nodes, each with its
  // jacks as anchors, its wires between them, each in the colour of its state and with the signal moving along it while
  // it is verified or being checked. The computer is drawn once, at the right: its own audio interfaces are its ports
  // and each device's USB cable is one line to it, its streams in the lists below. Nodes are placed by column (what only
  // plays, the interfaces, the computer), or where the person kept them on the setup's page; a wire chosen is the
  // person's to check in the list below; on a page, a route is drawn from an output to an input that carries the same.
  import { SvelteFlow, Controls, Panel, type Edge, type Node as FlowNode, type Connection } from '@xyflow/svelte';
  import type { Snippet } from 'svelte';
  import '@xyflow/svelte/dist/style.css';
  import { untrack } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import {
    COMPUTER,
    isHost,
    SIGNALS,
    SIGNAL_NAMES,
    USB_ROW,
    placesOf,
    sidesOf,
    type Anchor,
    type Node,
    type Place,
    type Row,
    type Wire,
    type WireState,
    type ClockRole,
  } from '../../core';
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
  } = $props();

  const marker = $props.id();
  const still = new MediaQuery('(prefers-reduced-motion: reduce)');
  const nodeTypes = { device: DeviceNode };
  const edgeTypes = { wire: WireEdge };

  const anchor = (node: string, key: string | null | undefined) => graphNodes.find((n) => n.id === node)?.anchors.find((a) => a.key === key);
  const routable = (a: Anchor) => (SIGNALS as readonly string[]).includes(a.stream.signal);
  const rowOf = (r: Row) => {
    if (!r.anchor) return { key: USB_ROW, label: 'USB', signal: 'usb', title: 'its USB cable: what reaches the computer over it, both ways', connectable: false, source: true };
    const a = r.anchor;
    return {
      key: a.key,
      label: a.label,
      signal: a.stream.signal,
      title: `${a.jack.label}: ${a.jack.connector}${a.stream.channels ? `, ${a.stream.channels} channel${a.stream.channels === 1 ? '' : 's'}` : ''}${a.jack.modes.length > 1 ? ` (modes: ${a.jack.modes.map((m) => m.label).join(', ')})` : ''}`,
      connectable: !!onconnect && routable(a),
      source: a.stream.direction === 'out',
    };
  };

  // the nodes, placed by column or where they were kept; a node moved keeps its place for as long as the graph is open
  let nodes = $state.raw<FlowNode[]>([]);
  let moved = $state(false);
  let keptAt = '';
  $effect(() => {
    const at = placesOf(graphNodes, wires, kept);
    // places kept anew (or forgotten) on the page win over where the nodes were dragged
    const now = JSON.stringify(kept);
    const fresh = now !== keptAt;
    keptAt = now;
    if (fresh) moved = false;
    const was = new Map(fresh ? [] : untrack(() => nodes).map((n) => [n.id, n.position]));
    nodes = graphNodes.map((n) => {
      const { left, right } = sidesOf(n);
      // the computer's USB takes every device's cable: a target, though its streams go both ways
      const leftRows = left.map(rowOf).map((r) => (r.key === USB_ROW ? { ...r, source: false } : r));
      return {
        id: n.id,
        type: 'device',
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
          right: right.map(rowOf),
          clock: roles[n.id],
          beat: ticking ? beat : undefined,
        },
      };
    });
  });

  // a USB cable is one line, its state the worst of its wires' that are there; any other wire one line of its own
  const RANK: Record<WireState, number> = { failed: 3, unverified: 2, verified: 1, absent: 0 };
  const cableState = (ws: readonly Wire[]): WireState => {
    const states = ws.map(stateOf);
    const there = states.filter((x) => x !== 'absent');
    return there.length ? there.reduce((a, b) => (RANK[b] > RANK[a] ? b : a)) : 'absent';
  };
  const chosenCable = $derived(wires.find((w) => w.key === selected)?.cable);
  const edges = $derived.by<Edge[]>(() => {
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
          label: 'USB',
          flowing:
            (state === 'verified' && ws.every((w) => stateOf(w) !== 'unverified')) || ws.some((w) => w.key === checking) || (ticking && ws.some((w) => clocked.includes(w.key))),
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
          label: proposed.includes(w.key) ? 'found' : w.channels?.problem ? `⚠ ${w.channels.words}` : (w.channels?.words ?? ''),
          proposed: proposed.includes(w.key),
          flowing: state === 'verified' || checking === w.key || (ticking && clocked.includes(w.key)),
          clock: clocked.includes(w.key),
          selected: selected === w.key,
          kin: false,
          bundle: false,
          marker,
          still: still.current,
        },
      });
    }
    return out;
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
  const keep = () => onkeep?.(nodes.map((n) => ({ node: n.id, x: n.position.x, y: n.position.y })));
  const STATES: WireState[] = ['verified', 'failed', 'unverified', 'absent'];
</script>

<div class="graph" data-zoomable role="figure" aria-label="The setup as a graph: its devices and the wires between them">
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
    fitViewOptions={{ padding: 0.2, maxZoom: 1.1 }}
    minZoom={0.3}
    maxZoom={2}
    nodesConnectable={!!onconnect}
    deleteKey={null}
    zoomOnScroll={false}
    preventScrolling={false}
    onconnect={connect}
    isValidConnection={valid}
    onnodedragstop={() => (moved = true)}
    onedgeclick={({ edge }) => {
      const w = wireOf(edge.id);
      onselect(!w || selected === w.key ? null : w.key);
    }}
    onpaneclick={() => onselect(null)}
  >
    <Controls showLock={false} position="top-right" />
    <Refit count={graphNodes.length} />
    {#if onkeep && (moved || kept.length)}
      <Panel position="top-left" class="places">
        {#if moved}<button class="ghost" onclick={keep}>Keep these places</button>{/if}
        {#if kept.length}<button class="ghost" onclick={() => onkeep(undefined)}>Back to columns</button>{/if}
      </Panel>
    {/if}
    {#if run}<Panel position="bottom-left" class="run">{@render run()}</Panel>{/if}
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
  .defs {
    position: absolute;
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
