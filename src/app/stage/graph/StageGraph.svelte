<script lang="ts">
  // The stage as a graph (decision 189): the play the stage's table draws, its stages as nodes and what passes between
  // them as wires, laid out by core (`stageGraphOf`) and never kept; a part's row on the score or the mix chooses it, as
  // its name does on the table.
  import { SvelteFlow, Controls, type Edge, type Node } from '@xyflow/svelte';
  import '@xyflow/svelte/dist/style.css';
  import type { StageGraph } from '../../../core';
  import GraphNode from './GraphNode.svelte';
  import GraphWire from './GraphWire.svelte';
  import Fit from './Fit.svelte';

  let {
    graph,
    chosen,
    hrefOf,
    onselect,
  }: {
    graph: StageGraph;
    /** The part chosen, by id: its rows lit. */
    chosen?: string | undefined;
    /** A page's address, where it has one. */
    hrefOf: (page: string) => string | undefined;
    onselect: (part: string) => void;
  } = $props();

  /** The box's height at most and at least, in pixels; the graph fitted into it, never past its own size nor below LEAST
   * of it (a wide play then reaches past the box's sides, dragged into view or zoomed out by its controls). */
  const TALLEST = 720;
  const LOWEST = 180;
  const PAD = 28;
  const LEAST = 0.75;

  const nodeTypes = { stage: GraphNode };
  const edgeTypes = { wire: GraphWire };
  let nodes = $state.raw<Node[]>([]);
  $effect(() => {
    nodes = graph.nodes.map((n) => ({
      id: n.id,
      type: 'stage',
      position: { x: n.x, y: n.y },
      data: { ...n, href: n.page ? hrefOf(n.page) : undefined, chosen, onselect, sends: graph.wires.some((w) => w.from === n.id && w.fromRow === undefined) },
      draggable: false,
      selectable: false,
    }));
  });
  const edges = $derived<Edge[]>(
    graph.wires.map((w) => ({
      id: w.id,
      type: 'wire',
      source: w.from,
      target: w.to,
      sourceHandle: w.fromRow !== undefined ? `out-${w.fromRow}` : 'out',
      targetHandle: w.toRow !== undefined ? `in-${w.toRow}` : 'in',
      data: { ...w },
      selectable: false,
    })),
  );
  let box = $state(0);
  const zoom = $derived(box ? Math.max(LEAST, Math.min(1, (box - 2 * PAD) / graph.width)) : 1);
  // (and room under it for its controls)
  const high = $derived(Math.max(LOWEST, Math.min(TALLEST, graph.height * zoom + 2 * PAD + 36)));
</script>

<div class="stage-graph" style:height="{high}px" bind:clientWidth={box} role="figure" aria-label="The stage as a graph" data-stage-graph>
  <SvelteFlow
    bind:nodes
    {edges}
    {nodeTypes}
    {edgeTypes}
    minZoom={0.3}
    maxZoom={1.5}
    nodesConnectable={false}
    nodesDraggable={false}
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
