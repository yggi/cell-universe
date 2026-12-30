<script lang="ts">
  // A graph as a net (decision 207): the nodes and wires core lays (`netOf`), drawn by the graph kit; it knows no device,
  // no value and no setup, all asked of its view. A place pressed is chosen, what is set there shown by whoever draws it.
  import { SvelteFlow, Controls, type Edge, type Node } from '@xyflow/svelte';
  import '@xyflow/svelte/dist/style.css';
  import { untrack } from 'svelte';
  import { netEnds, type Net } from '../../core/graph';
  import { Fit, GraphBox, routeWires } from '../../ui/graph';
  import NetNode from './NetNode.svelte';
  import NetWire from './NetWire.svelte';
  import type { NetView } from './view';

  let {
    net,
    view,
    label,
    least = 0.42,
  }: { net: Net; view: NetView; label: string; /** How small it is drawn to fit its box, as a share of its own size. */ least?: number } = $props();

  /** The box's height at most and at least, in pixels, and what is left clear around the graph; under it, room for its controls. */
  const TALLEST = 720;
  const LOWEST = 180;
  const PAD = 28;
  const CONTROLS = 36;

  const nodeTypes = { net: NetNode };
  const edgeTypes = { net: NetWire };
  /** Counted up as one dragged is let go, so all are laid where the net says again. */
  let laid = $state(0);
  let nodes = $state.raw<Node[]>([]);
  let edges = $state.raw<Edge[]>([]);
  $effect(() => {
    void laid;
    // (a node of the size and ports it had keeps what it measured: one with none is hidden till it is measured again)
    const was = untrack(() => new Map(nodes.map((n) => [n.id, n])));
    const shape = (n: { w?: unknown; h?: unknown; rows?: unknown }) => JSON.stringify([n.w, n.h, n.rows]);
    nodes = net.nodes.map((n) => {
      const before = was.get(n.id);
      const measured = before?.measured && shape(before.data) === shape(n) ? { measured: before.measured } : {};
      return {
        ...measured,
        id: n.id,
        type: 'net',
        position: { x: n.x, y: n.y },
        data: { ...n, view },
        draggable: untrack(() => !!n.plain && !n.jack && !!view.drag?.can(n.id)),
        selectable: false,
        zIndex: 1,
      };
    });
  });
  $effect(() => {
    const { boxes, ends } = netEnds(net);
    const routes = routeWires(boxes, ends);
    edges = net.wires.map((w) => ({
      id: w.id,
      type: 'net',
      source: w.from,
      target: w.to,
      sourceHandle: `out ${w.fromRow}`,
      targetHandle: `in ${w.toRow}`,
      data: { ...w, view, points: routes.get(w.id) },
      selectable: false,
    }));
  });
  let box = $state(0);
  const zoom = $derived(box ? Math.max(least, Math.min(1, (box - 2 * PAD) / net.width)) : 1);
  const high = $derived(Math.max(LOWEST, Math.min(TALLEST, net.height * zoom + 2 * PAD + CONTROLS)));
</script>

<GraphBox class="net-graph" style="height: {high}px" bind:width={box} {label} data-stage-graph>
  <SvelteFlow
    bind:nodes
    bind:edges
    {nodeTypes}
    {edgeTypes}
    minZoom={0.3}
    maxZoom={1.5}
    nodesConnectable={false}
    nodeDragThreshold={4}
    onnodedragstop={({ nodes: moved }) => {
      for (const m of moved) view.drag?.drop(m.id, m.position.y);
      laid++;
    }}
    elementsSelectable={false}
    zoomOnDoubleClick={false}
    deleteKey={null}
    zoomOnScroll={false}
    preventScrolling={false}
  >
    <Controls showLock={false} position="bottom-left" orientation="horizontal" />
    <Fit {box} width={net.width} pad={PAD} {least} />
  </SvelteFlow>
</GraphBox>
