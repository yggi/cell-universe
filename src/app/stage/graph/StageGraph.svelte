<script lang="ts">
  // The stage as a graph (decision 189): the play the stage's table draws, its stages as nodes and what passes between
  // them as wires, laid out by core (`stageGraphOf`) and never kept; a part's row on the score or the mix chooses it, as
  // its name does on the table. While it plays, a sounding part's wires are lit and its strip's meter moves; a part
  // pointed at (its node, its row, its wire) is followed, its whole path lit and the rest faded.
  import { SvelteFlow, Controls, type Edge, type Node } from '@xyflow/svelte';
  import '@xyflow/svelte/dist/style.css';
  import { dropPlace, graphStages, pathOf, stageEnds, type ChainPlace, type GraphNode as Node_, type StageGraph } from '../../../core';
  import { setContext, untrack, type Snippet } from 'svelte';
  import { GRAPH_LIVE, type GraphLive } from './live';
  import GraphNode from './GraphNode.svelte';
  import GraphWire from './GraphWire.svelte';
  import Icon from '../../Icon.svelte';
  import { listPick, type ListPick } from '../../pick.svelte';
  import { Pick } from '../../../ui/pick';
  import { Fit, GraphBox, routeWires } from '../../../ui/graph';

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
    glance,
    rowGlance,
    onmove,
    onturn,
    canMove,
    canRemove = () => true,
    seamOf,
    busy = new Set(),
    least = 0.75,
  }: {
    graph: StageGraph;
    /** How small it is drawn to fit its box, as a share of its own size: less where its whole shape matters over its words. */
    least?: number | undefined;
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
    /** The face of the node that is open, drawn under the graph at its width (decision 200): a node is as small as it is named. */
    face?: Snippet<[Node_]> | undefined;
    /** A small view of what a node holds, on its card where the graph left room for it (`inside`); nothing is set on it. */
    glance?: Snippet<[Node_]> | undefined;
    /** What the play's own processors hold of one part, on its row. */
    rowGlance?: Snippet<[Node_, string]> | undefined;
    /** A stage dragged to another place in its chain, or onto another part's chain of its kind (decision 189 step 4). */
    onmove?: ((n: Node_, to: ChainPlace) => void) | undefined;
    canMove?: ((n: Node_) => boolean) | undefined;
    /** A row's knob turned: what its stage sets on one part. */
    onturn?: ((n: Node_, part: string, to: number) => void) | undefined;
    /** Whether a stage or a voice may be taken off; any but the page's own where nothing is said. */
    canRemove?: ((n: Node_) => boolean) | undefined;
    /** Where a node meets the setup (decision 189, setups and stages step 4): a device's node its place in the setup, an
     * output's or a device stage's its jacks; a link and its words. */
    seamOf?: ((n: Node_) => { readonly href: string; readonly words: string } | undefined) | undefined;
    /** The devices the app sees MIDI pass to now, by page: the wires into their nodes lit, as a setup's wires are. */
    busy?: ReadonlySet<string>;
  } = $props();
  /** Bumped when a drag lands nowhere, so the nodes are laid where the graph says again. */
  let laid = $state(0);

  /** The part pointed at, followed from its source to its strip. */
  let followed = $state<string | null>(null);
  const follow = (part: string | null | undefined) => (followed = part ?? null);
  const path = $derived(followed ? pathOf(graph, followed) : undefined);

  /** The box's height at most and at least, in pixels; the graph fitted into it, never past its own size nor below `least`
   * of it (a wide play then reaches past the box's sides, dragged into view or zoomed out by its controls). */
  const TALLEST = 720;
  const LOWEST = 180;
  const PAD = 28;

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
  /** A processor or a voice moved to where it was let go, or laid again where the graph says. */
  function drop(id: string, y: number) {
    const n = graphStages(graph).find((x) => x.id === id);
    const to = dropPlace(graph, id, y);
    if (n && to) onmove?.(n, to);
    laid++;
  }
  const mayRemove = (n: Node_) => !!onremove && !n.subject && (!!n.at || n.voice !== undefined) && canRemove(n);
  /** What a node's size and its handles come from: its rows, its steps, and where its wires end. */
  const shapeOf = (n: Node_) =>
    JSON.stringify([
      n.rows?.map((r) => [r.y, r.high]),
      n.steps?.map((s) => [s.id, s.inside]),
      n.inside,
      n.outs,
      n.out,
      graph.wires.flatMap((w) => (w.from === n.id ? [`${w.fromRow}/${w.fromOut}`] : w.to === n.id ? [`>${w.toRow}`] : [])),
    ]);
  let shapes = new Map<string, string>();
  $effect(() => {
    void laid;
    // (a node of the shape it had keeps what it measured: one with none is hidden till it is measured again, a flicker at
    // every hover and a press lost on what stands in it)
    const was = untrack(() => new Map(nodes.map((n) => [n.id, n.measured])));
    const shaped = new Map(graph.nodes.map((n) => [n.id, shapeOf(n)]));
    const kept = (id: string) => (shapes.get(id) === shaped.get(id) ? was.get(id) : undefined);
    nodes = graph.nodes.map((n) => ({
      ...(kept(n.id) ? { measured: kept(n.id)! } : {}),
      id: n.id,
      type: 'stage',
      position: { x: n.x, y: n.y },
      data: {
        ...n,
        href: n.page ? hrefOf(n.page) : undefined,
        chosen,
        onselect,
        onfollow: follow,
        onturn: (part: string, to: number) => onturn?.(n, part, to),
        faded: !!path && !path.nodes.has(n.id),
        sends: graph.wires.some((w) => w.from === n.id && w.fromRow === undefined),
        ...(n.outs ? { leaves: new Set(graph.wires.flatMap((w) => (w.from === n.id && w.fromOut !== undefined ? [w.fromOut] : []))) } : {}),
        removable: !n.steps && mayRemove(n),
        onremove: () => onremove?.(n),
        openable: !n.steps && !!canOpen?.(n),
        open: !n.steps && !!isOpen?.(n),
        onopen: () => onopen?.(n),
        glance,
        rowGlance,
        seam: seamOf?.(n),
        chain: n.steps?.map((s, k) => ({
          step: s,
          href: s.page ? hrefOf(s.page) : undefined,
          removable: mayRemove(s),
          onremove: () => onremove?.(s),
          openable: !!canOpen?.(s),
          open: !!isOpen?.(s),
          onopen: () => onopen?.(s),
          movable: !!onmove && !!canMove?.(s),
          ondrop: (y: number) => drop(s.id, y),
          onadd: k && s.at && offers?.(s.at).length ? () => add(s.at, s.part) : undefined,
        })),
      },
      zIndex: 1,
      draggable: !n.steps && !!onmove && !!canMove?.(n),
      selectable: false,
    }));
    shapes = shaped;
  });
  // (the wires drawn anew only when which are lit or followed changes: a wire drawn anew starts its marks again)
  const litKey = $derived([...sounding].sort().join('\n'));
  const lit = $derived(new Set(litKey ? litKey.split('\n') : []));
  const busyKey = $derived([...busy].sort().join('\n'));
  const busied = $derived(new Set(busyKey ? busyKey.split('\n').map((d) => `device-${d}`) : []));
  let edges = $state.raw<Edge[]>([]);
  // (each wire's corners, worked out from where the graph lays its nodes: a node dragged is laid there again as it lands)
  const routes = $derived.by(() => {
    const { boxes, ends } = stageEnds(graph);
    return routeWires(boxes, ends);
  });
  $effect(() => {
    edges = graph.wires.map((w) => ({
      id: w.id,
      type: 'wire',
      source: w.from,
      target: w.to,
      sourceHandle: w.fromRow !== undefined ? `out-${w.fromRow}` : w.fromOut !== undefined ? `to-${w.fromOut}` : 'out',
      targetHandle: w.toRow !== undefined ? `in-${w.toRow}` : 'in',
      data: {
        ...w,
        // (a wire into a device lit while the app sees MIDI pass to it, whatever its part is doing)
        lit: busied.has(w.to) || (w.part ? lit.has(w.part) : lit.size > 0),
        faded: !!path && !path.wires.has(w.id),
        onfollow: follow,
        offers: w.at && offers ? offers(w.at) : [],
        onadd: () => add(w.at, w.part),
        points: routes.get(w.id),
      },
      selectable: false,
    }));
  });
  // what may go on a wire, picked in the window (decision 191 step 4): kept here, as a wire drawn anew would take it along
  let adding = $state(false);
  let addAt = $state.raw<ChainPlace>();
  let addPick = $state.raw<ListPick>();
  function add(at: ChainPlace | undefined, part: string | undefined) {
    if (!at || !offers) return;
    const kind = at.chain === 'audio' || at.chain === 'main' ? 'audio' : 'events';
    addAt = at;
    addPick = listPick(
      'wire',
      part ? 'This part, here' : 'The main chain, here',
      offers(at).map((o) => ({ value: o.value, title: o.title, kind })),
    );
    adding = true;
  }
  let box = $state(0);
  const zoom = $derived(box ? Math.max(least, Math.min(1, (box - 2 * PAD) / graph.width)) : 1);
  const opened = $derived(face && isOpen ? graphStages(graph).find((n) => isOpen(n)) : undefined);
  // (and room under it for its controls)
  const high = $derived(Math.max(LOWEST, Math.min(TALLEST, graph.height * zoom + 2 * PAD + 36)));
</script>

<GraphBox class="stage-graph" style="height: {high}px" bind:width={box} label="The stage as a graph" data-stage-graph>
  <SvelteFlow
    bind:nodes
    bind:edges
    {nodeTypes}
    {edgeTypes}
    minZoom={0.3}
    maxZoom={1.5}
    nodesConnectable={false}
    zoomOnDoubleClick={false}
    onnodedragstop={({ nodes: moved }) => {
      const m = moved[0];
      // (laid again where the graph puts it: at once where it lands nowhere, else as the play changes)
      if (m) drop(m.id, m.position.y);
    }}
    elementsSelectable={false}
    onnodeclick={({ node, event }) => {
      // (a link, a row and a button on it do their own)
      const n = graph.nodes.find((x) => x.id === node.id);
      // (a chain's steps open their own)
      if (n && !n.steps && canOpen?.(n) && !(event.target as Element).closest('a, button')) onopen?.(n);
    }}
    deleteKey={null}
    zoomOnScroll={false}
    preventScrolling={false}
  >
    <Controls showLock={false} position="bottom-left" orientation="horizontal" />
    <Fit {box} width={graph.width} pad={PAD} {least} />
  </SvelteFlow>
</GraphBox>
{#if adding && addPick}
  <Pick bind:open={adding} scope={addPick.scope} search={addPick.search} label="Put a processor here" onpick={(r) => addAt && addPick && oninsert?.(addAt, addPick.valueOf(r))} />
{/if}
{#if opened && face}
  <section class="node-face" aria-label="{opened.title}’s face" data-node-face={opened.id} style:--c={opened.colour ?? 'var(--line-strong)'}>
    <header>
      <h3>{opened.title}</h3>
      {#if opened.sub}<span class="sub">{opened.sub}</span>{/if}
      <button type="button" class="ghost icon" aria-label="Close {opened.title}’s face" onclick={() => onopen?.(opened)}><Icon name="close" /></button>
    </header>
    {@render face(opened)}
  </section>
{/if}

<style>
  :global(.graph-box.stage-graph .svelte-flow__node-stage) {
    width: auto;
  }
  .node-face {
    margin-top: 0.75rem;
    padding: 0.7rem 1rem 1rem;
    border: 1px solid var(--line);
    border-left: 3px solid var(--c);
    border-radius: 8px;
    background: var(--panel);
    min-width: 0;
    overflow-x: auto;
  }
  header {
    display: flex;
    align-items: baseline;
    gap: 0.6rem;
    margin-bottom: 0.7rem;
  }
  h3 {
    margin: 0;
    font-size: 0.95rem;
  }
  .sub {
    flex: 1;
    font: 11px var(--mono);
    color: var(--soft);
  }
  header button {
    margin-left: auto;
  }
</style>
