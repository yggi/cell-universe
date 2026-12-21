<script lang="ts">
  // The stage as a graph (decision 189): the play the stage's table draws, its stages as nodes and what passes between
  // them as wires, laid out by core (`stageGraphOf`) and never kept; a part's row on the score or the mix chooses it, as
  // its name does on the table. While it plays, a sounding part's wires are lit and its strip's meter moves; a part
  // pointed at (its node, its row, its wire) is followed, its whole path lit and the rest faded.
  import { SvelteFlow, Controls, type Edge, type Node } from '@xyflow/svelte';
  import '@xyflow/svelte/dist/style.css';
  import { dropPlace, pathOf, type ChainPlace, type GraphNode as Node_, type StageGraph } from '../../../core';
  import { setContext, type Snippet } from 'svelte';
  import { GRAPH_LIVE, type GraphLive } from './live';
  import GraphNode from './GraphNode.svelte';
  import GraphWire from './GraphWire.svelte';
  import Fit from './Fit.svelte';

  let {
    graph,
    chosen,
    hrefOf,
    onselect,
    sounding = new Set(),
    levels = {},
    offers,
    oninsert,
    onremove,
    onopen,
    isOpen,
    canOpen,
    face,
    onmove,
    canMove,
  }: {
    graph: StageGraph;
    /** The part chosen, by id: its rows lit. */
    chosen?: string | undefined;
    /** A page's address, where it has one. */
    hrefOf: (page: string) => string | undefined;
    onselect: (part: string) => void;
    /** The parts heard as it plays now, by id: their wires lit. */
    sounding?: ReadonlySet<string>;
    /** Each part's level as it plays, a share of its meter, by id. */
    levels?: Readonly<Record<string, number>>;
    /** What a "+" on a wire offers at its place; none, no "+" (decision 189 step 3). */
    offers?: ((at: ChainPlace) => readonly { readonly value: string; readonly title: string }[]) | undefined;
    oninsert?: ((at: ChainPlace, name: string) => void) | undefined;
    /** A stage or a voice taken off by its ✕. */
    onremove?: ((n: Node_) => void) | undefined;
    /** A stage's face opened or shut. */
    onopen?: ((n: Node_) => void) | undefined;
    isOpen?: ((n: Node_) => boolean) | undefined;
    canOpen?: ((n: Node_) => boolean) | undefined;
    /** A stage's face, drawn in its node while open. */
    face?: Snippet<[Node_]> | undefined;
    /** A stage dragged to another place in its chain, or onto another part's chain of its kind (decision 189 step 4). */
    onmove?: ((n: Node_, to: ChainPlace) => void) | undefined;
    canMove?: ((n: Node_) => boolean) | undefined;
  } = $props();
  /** Bumped when a drag lands nowhere, so the nodes are laid where the graph says again. */
  let laid = $state(0);

  /** The part pointed at, followed from its source to its strip. */
  let followed = $state<string | null>(null);
  const follow = (part: string | null | undefined) => (followed = part ?? null);
  const path = $derived(followed ? pathOf(graph, followed) : undefined);

  /** The box's height at most and at least, in pixels; the graph fitted into it, never past its own size nor below LEAST
   * of it (a wide play then reaches past the box's sides, dragged into view or zoomed out by its controls). */
  const TALLEST = 720;
  const LOWEST = 180;
  const PAD = 28;
  const LEAST = 0.75;

  // (the meters reach the nodes by context: the nodes drawn anew ten times a second would draw the wires anew, and a
  // wire drawn anew starts its marks again)
  const live: GraphLive = $state({ levels: {} });
  setContext(GRAPH_LIVE, live);
  $effect(() => {
    live.levels = levels;
  });
  const nodeTypes = { stage: GraphNode };
  const edgeTypes = { wire: GraphWire };
  let nodes = $state.raw<Node[]>([]);
  $effect(() => {
    void laid;
    nodes = graph.nodes.map((n) => ({
      id: n.id,
      type: 'stage',
      position: { x: n.x, y: n.y },
      data: {
        ...n,
        href: n.page ? hrefOf(n.page) : undefined,
        chosen,
        onselect,
        onfollow: follow,
        faded: !!path && !path.nodes.has(n.id),
        sends: graph.wires.some((w) => w.from === n.id && w.fromRow === undefined),
        removable: !!onremove && !n.subject && (!!n.at || n.voice !== undefined),
        onremove: () => onremove?.(n),
        openable: !!canOpen?.(n),
        open: !!isOpen?.(n),
        onopen: () => onopen?.(n),
        face,
      },
      zIndex: isOpen?.(n) ? 10 : 1,
      draggable: !!onmove && !!canMove?.(n),
      selectable: false,
    }));
  });
  // (the wires drawn anew only when which are lit or followed changes: a wire drawn anew starts its marks again)
  const litKey = $derived([...sounding].sort().join('\n'));
  const lit = $derived(new Set(litKey ? litKey.split('\n') : []));
  let edges = $state.raw<Edge[]>([]);
  $effect(() => {
    edges = graph.wires.map((w) => ({
      id: w.id,
      type: 'wire',
      source: w.from,
      target: w.to,
      sourceHandle: w.fromRow !== undefined ? `out-${w.fromRow}` : 'out',
      targetHandle: w.toRow !== undefined ? `in-${w.toRow}` : 'in',
      data: {
        ...w,
        lit: w.part ? lit.has(w.part) : lit.size > 0,
        faded: !!path && !path.wires.has(w.id),
        onfollow: follow,
        offers: w.at && offers ? offers(w.at) : [],
        oninsert: (name: string) => w.at && oninsert?.(w.at, name),
      },
      selectable: false,
    }));
  });
  let box = $state(0);
  const zoom = $derived(box ? Math.max(LEAST, Math.min(1, (box - 2 * PAD) / graph.width)) : 1);
  // (and room under it for its controls)
  const high = $derived(Math.max(LOWEST, Math.min(TALLEST, graph.height * zoom + 2 * PAD + 36)));
</script>

<div class="stage-graph" style:height="{high}px" bind:clientWidth={box} role="figure" aria-label="The stage as a graph" data-stage-graph>
  <SvelteFlow
    bind:nodes
    bind:edges
    {nodeTypes}
    {edgeTypes}
    minZoom={0.3}
    maxZoom={1.5}
    nodesConnectable={false}
    onnodedragstop={({ nodes: moved }) => {
      const m = moved[0];
      const n = m && graph.nodes.find((x) => x.id === m.id);
      const to = m && dropPlace(graph, m.id, m.position.x, m.position.y);
      if (n && to) onmove?.(n, to);
      // (laid again where the graph puts it: at once where it lands nowhere, else as the play changes)
      laid++;
    }}
    elementsSelectable={false}
    deleteKey={null}
    zoomOnScroll={false}
    preventScrolling={false}
  >
    <Controls showLock={false} position="bottom-left" orientation="horizontal" />
    <Fit {box} width={graph.width} pad={PAD} least={LEAST} />
  </SvelteFlow>
</div>

<style>
  .stage-graph {
    border: 1px solid var(--line);
    border-radius: var(--radius);
    overflow: hidden;
    --xy-background-color: transparent;
    --xy-attribution-background-color: transparent;
    --xy-controls-button-background-color: var(--panel);
    --xy-controls-button-background-color-hover: var(--hover);
    --xy-controls-button-color: var(--text);
    --xy-controls-button-border-color: var(--line);
    --xy-controls-button-color-hover: var(--text);
    --xy-controls-box-shadow: none;
  }
  /* the app's buttons are unlayered and would win over the graph's own */
  .stage-graph :global(.svelte-flow__controls-button) {
    min-height: 0;
    padding: 5px;
    border-radius: 0;
  }
  .stage-graph :global(.svelte-flow__node-stage) {
    padding: 0;
    border: 0;
    background: none;
    width: auto;
  }
</style>
