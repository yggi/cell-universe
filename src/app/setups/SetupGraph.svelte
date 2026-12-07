<script lang="ts">
  import { hrefOf } from '../route.svelte';
  // A setup as a graph (decisions 051 and 053): its devices and the computer as nodes, each with its jacks as anchors, its
  // wires between them, each in the colour of its state and with the signal moving along it while it is verified or being
  // checked. Nodes are placed by column (what only plays, the interfaces, the computer), or where the person kept them on
  // the setup's page; a wire chosen is the person's to check in the list below; on a page, a route is drawn from an
  // output to an input that carries the same.
  import { SvelteFlow, Controls, Panel, type Edge, type Node as FlowNode, type Connection } from '@xyflow/svelte';
  import '@xyflow/svelte/dist/style.css';
  import { untrack } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { COMPUTER, PLAYS, SIGNALS, SIGNAL_NAMES, placesOf, type Anchor, type Node, type Place, type Wire, type WireState } from '../../core';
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
    onconnect?: (from: { node: string; anchor?: Anchor }, to: { node: string; anchor?: Anchor }) => void;
    /** Where the person kept the nodes, on the setup's page. */
    kept?: readonly Place[];
    /** Keeps the nodes where they stand now, or (none) forgets where they were kept; absent, nothing is kept. */
    onkeep?: (places: readonly Place[] | undefined) => void;
    /** The wires that carry the setup's clock, by key (decision 077), and whether it runs now. */
    clocked?: readonly string[];
    ticking?: boolean;
  } = $props();

  const marker = $props.id();
  const still = new MediaQuery('(prefers-reduced-motion: reduce)');
  const nodeTypes = { device: DeviceNode };
  const edgeTypes = { wire: WireEdge };

  const anchor = (node: string, key: string | null | undefined) => graphNodes.find((n) => n.id === (node === PLAYS ? COMPUTER : node))?.anchors.find((a) => a.key === key);
  const routable = (a: Anchor) => (SIGNALS as readonly string[]).includes(a.stream.signal);
  const rows = (n: Node, direction: 'in' | 'out') =>
    n.anchors
      .filter((a) => a.stream.direction === direction)
      .map((a) => ({
        key: a.key,
        label: a.label,
        signal: a.stream.signal,
        title: `${a.jack.label}: ${a.jack.connector}${a.stream.channels ? `, ${a.stream.channels} channel${a.stream.channels === 1 ? '' : 's'}` : ''}${a.jack.modes.length > 1 ? ` (modes: ${a.jack.modes.map((m) => m.label).join(', ')})` : ''}`,
        connectable: !!onconnect && routable(a) && !a.jack.usb,
      }));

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
    // the computer drawn twice: as it plays and sends at the left, as it records and hears at the right
    const drawn = graphNodes.flatMap((n) =>
      n.id === COMPUTER
        ? [
            { n, id: PLAYS },
            { n, id: COMPUTER },
          ]
        : [{ n, id: n.id }],
    );
    nodes = drawn.map(({ n, id }) => ({
      id,
      type: 'device',
      position: was.get(id) ?? at.get(id)!,
      data: {
        title: n.id === COMPUTER ? 'This computer' : n.title,
        sub:
          id === PLAYS
            ? 'plays and sends'
            : n.id === COMPUTER
              ? 'records and hears'
              : n.driver
                ? n.title === n.driver.name
                  ? n.driver.maker
                  : `${n.driver.maker} ${n.driver.name}`
                : n.device
                  ? ''
                  : 'no such device page',
        online: online(n.id),
        href: n.device ? hrefOf('devices', n.id) : undefined,
        ins: id === PLAYS ? [] : rows(n, 'in'),
        outs: n.id === COMPUTER && id !== PLAYS ? [] : rows(n, 'out'),
      },
    }));
  });

  const chosenCable = $derived(wires.find((w) => w.key === selected)?.cable);
  const edges = $derived<Edge[]>(
    wires.map((w, i) => {
      const state = stateOf(w);
      const bundle = w.via === 'usb';
      return {
        id: w.key,
        source: w.from === COMPUTER ? PLAYS : w.from,
        target: w.to,
        sourceHandle: w.out ?? null,
        targetHandle: w.in ?? null,
        type: 'wire',
        ariaLabel: `${SIGNAL_NAMES[w.signal]} from ${title(w.from)} to ${title(w.to)}${bundle ? ' over USB' : ''}, ${state}${clocked.includes(w.key) ? ', carrying the clock' : ''}`,
        data: {
          state,
          signal: w.signal,
          // a USB cable named once, on its first wire; a cable's jacks are its anchors
          label: bundle && wires.findIndex((x) => x.cable === w.cable) === i ? 'USB' : '',
          flowing: state === 'verified' || checking === w.key || (ticking && clocked.includes(w.key)),
          clock: clocked.includes(w.key),
          selected: selected === w.key,
          kin: !!chosenCable && chosenCable === w.cable && selected !== w.key,
          bundle,
          marker,
          still: still.current,
        },
      };
    }),
  );

  /** Only an output to an input of the same signal, one a route may carry, between two nodes. */
  const valid = (c: Connection | Edge) => {
    const a = anchor(c.source, c.sourceHandle);
    const b = anchor(c.target, c.targetHandle);
    return c.source !== c.target && !!a && !!b && a.stream.signal === b.stream.signal && routable(a);
  };
  function connect(c: Connection) {
    if (onconnect && valid(c)) onconnect({ node: c.source, anchor: anchor(c.source, c.sourceHandle) }, { node: c.target, anchor: anchor(c.target, c.targetHandle) });
  }
  // the computer that plays stands by the rest, so only where the rest stand is kept
  const keep = () => onkeep?.(nodes.filter((n) => n.id !== PLAYS).map((n) => ({ node: n.id, x: n.position.x, y: n.position.y })));
  const STATES: WireState[] = ['verified', 'failed', 'unverified', 'absent'];
</script>

<div class="graph" role="figure" aria-label="The setup as a graph: its devices and the wires between them">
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
    onedgeclick={({ edge }) => onselect(selected === edge.id ? null : edge.id)}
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
    fill: var(--ok);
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
