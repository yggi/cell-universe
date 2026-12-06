<script lang="ts">
  // A setup as a graph (decision 049): its devices and the computer as nodes, its wires between them, each in the colour
  // of its state and with the signal moving along it while it is verified or being checked. Nodes are placed by column
  // (what only plays, the interfaces, the computer) and may be moved for the session; a wire chosen is the person's
  // to check in the list below; on a page, a route is drawn from one node's right to another's left.
  import { SvelteFlow, Controls, type Edge, type Node as FlowNode, type Connection } from '@xyflow/svelte';
  import '@xyflow/svelte/dist/style.css';
  import { untrack } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { COMPUTER, lanesOf, placesOf, type Node, type Wire, type WireState } from '../../core';
  import DeviceNode from './DeviceNode.svelte';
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
  }: {
    nodes: readonly Node[];
    wires: readonly Wire[];
    stateOf: (w: Wire) => WireState;
    online: (node: string) => boolean;
    title: (node: string) => string;
    checking: string | null;
    selected: string | null;
    onselect: (key: string | null) => void;
    /** A route drawn from one node to another; absent, nothing can be drawn. */
    onconnect?: (from: string, to: string) => void;
  } = $props();

  const marker = $props.id();
  const still = new MediaQuery('(prefers-reduced-motion: reduce)');
  const nodeTypes = { device: DeviceNode };
  const edgeTypes = { wire: WireEdge };

  // the nodes, placed by column; a node moved keeps its place for as long as the graph is open
  let nodes = $state.raw<FlowNode[]>([]);
  $effect(() => {
    const at = placesOf(graphNodes, wires);
    const moved = new Map(untrack(() => nodes).map((n) => [n.id, n.position]));
    nodes = graphNodes.map((n) => ({
      id: n.id,
      type: 'device',
      position: moved.get(n.id) ?? at.get(n.id)!,
      data: {
        title: n.id === COMPUTER ? 'This computer' : n.title,
        sub:
          n.id === COMPUTER
            ? 'where the app runs'
            : n.driver
              ? n.title === n.driver.name
                ? n.driver.maker
                : `${n.driver.maker} ${n.driver.name}`
              : n.device
                ? ''
                : 'no such device page',
        online: online(n.id),
        href: n.device ? `#/devices/${n.id}` : undefined,
      },
    }));
  });

  const lanes = $derived(lanesOf(wires));
  const edges = $derived<Edge[]>(
    wires.map((w) => {
      const state = stateOf(w);
      const jacks = w.route && (w.route.out || w.route.in) ? ` ${w.route.out ?? ''} → ${w.route.in ?? ''}`.replace(/\s+/g, ' ') : '';
      return {
        id: w.key,
        source: w.from,
        target: w.to,
        type: 'wire',
        ariaLabel: `${w.signal === 'midi' ? 'MIDI' : 'Audio'} from ${title(w.from)} to ${title(w.to)}, ${state}`,
        data: {
          state,
          signal: w.signal,
          lane: lanes.get(w.key) ?? 0,
          label: (w.signal === 'midi' ? 'MIDI' : 'audio') + jacks,
          flowing: state === 'verified' || checking === w.key,
          selected: selected === w.key,
          marker,
          still: still.current,
        },
      };
    }),
  );

  function connect(c: Connection) {
    if (onconnect && c.source !== c.target) onconnect(c.source, c.target);
  }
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
    onedgeclick={({ edge }) => onselect(selected === edge.id ? null : edge.id)}
    onpaneclick={() => onselect(null)}
  >
    <Controls showLock={false} position="top-right" />
  </SvelteFlow>
</div>

<style>
  .graph {
    height: 360px;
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
