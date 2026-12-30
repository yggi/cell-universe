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
    tallest,
  }: {
    net: Net;
    view: NetView;
    label: string;
    /** How small it is drawn to fit its box, as a share of its own size. */
    least?: number;
    /** How high its box may be, in pixels, where it is to be seen whole in that too; none, only its width is fitted. */
    tallest?: number | undefined;
  } = $props();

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
        draggable: untrack(() => !!view.place || (!!n.plain && !n.jack && !!view.drag?.can(n.id))),
        selectable: false,
        zIndex: 1,
      };
    });
  });
  /** Where nodes being moved are now, by id, until they are let go. */
  let moved = $state.raw<ReadonlyMap<string, { readonly x: number; readonly y: number }>>(new Map());
  const routed = (n: Net) => {
    const { boxes, ends } = netEnds(n);
    return routeWires(boxes, ends);
  };
  const resting = $derived(routed(net));
  // (one moved freely takes its wires along)
  const routes = $derived(moved.size ? routed({ ...net, nodes: net.nodes.map((n) => ({ ...n, ...moved.get(n.id) })) }) : resting);
  /** How far wires that go round the nodes reach past what is left clear around them, at each side. */
  const past = $derived.by(() => {
    const at = [...resting.values()].flat();
    const over = (xs: number[]) => Math.max(0, ...xs) - PAD + 6;
    const [left, right] = [over(at.map((p) => -p.x)), over(at.map((p) => p.x - net.width))];
    const [top, bottom] = [over(at.map((p) => -p.y)), over(at.map((p) => p.y - net.height))];
    return { left: Math.max(0, left), right: Math.max(0, right), top: Math.max(0, top), bottom: Math.max(0, bottom) };
  });
  const width = $derived(net.width + past.left + past.right);
  const height = $derived(net.height + past.top + past.bottom);
  $effect(() => {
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
  const portOf = (node: string, handle: string | null | undefined) => ({ node, row: handle?.replace(/^(in|out) /, '') ?? '' });
  let box = $state(0);
  const zoom = $derived(box ? Math.max(least, Math.min(1, (box - 2 * PAD) / width, ...(tallest === undefined ? [] : [(tallest - 2 * PAD - CONTROLS) / height]))) : 1);
  const high = $derived(Math.max(LOWEST, Math.min(tallest ?? TALLEST, height * zoom + 2 * PAD + CONTROLS)));
</script>

<GraphBox class="net-graph" style="height: {high}px" bind:width={box} {label} data-stage-graph>
  <SvelteFlow
    bind:nodes
    bind:edges
    {nodeTypes}
    {edgeTypes}
    minZoom={0.3}
    maxZoom={1.5}
    nodesConnectable={!!view.connect}
    isValidConnection={(c) => !!view.connect?.can(portOf(c.source, c.sourceHandle), portOf(c.target, c.targetHandle))}
    onconnect={(c) => view.connect?.make(portOf(c.source, c.sourceHandle), portOf(c.target, c.targetHandle))}
    onedgeclick={({ edge }) => {
      const w = net.wires.find((x) => x.id === edge.id);
      if (w) view.wire?.(w)?.choose?.();
    }}
    onnodedrag={({ nodes: those }) => view.place && (moved = new Map(those.map((n) => [n.id, n.position])))}
    nodeDragThreshold={4}
    onnodedragstop={({ nodes: those }) => {
      if (view.place) view.place(Object.fromEntries([...net.nodes.map((n) => [n.id, { x: n.x, y: n.y }]), ...those.map((n) => [n.id, n.position])]));
      else for (const m of those) view.drag?.drop(m.id, m.position.y);
      moved = new Map();
      laid++;
    }}
    elementsSelectable={false}
    zoomOnDoubleClick={false}
    deleteKey={null}
    zoomOnScroll={false}
    preventScrolling={false}
  >
    <Controls showLock={false} position="bottom-left" orientation="horizontal" />
    <Fit {box} {width} from={{ x: past.left, y: past.top }} pad={PAD} {least} most={zoom} />
  </SvelteFlow>
</GraphBox>
