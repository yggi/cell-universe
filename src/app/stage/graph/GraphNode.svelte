<script lang="ts">
  // A node of the stage's graph (decision 189): a stage as the table's card names it (what it is, its title, a line on
  // it), linked to its page; the score's parts, the play's own events, a device's voices and the mix's strips a row
  // each, with a handle each, a row a part's; a chain of processors one node, its steps top to bottom, in at its first and
  // out at its last (cell-universe#442), the instruments a part plays together one beside the other, in and out as one;
  // each row at its part's band, as core lays it, so a wire runs straight from row to row; the mixer a column a send, a
  // way out each on its right; the page the stage stands on lit and locked, as on the table.
  import { Handle, Position, useSvelteFlow, type Node, type NodeProps } from '@xyflow/svelte';
  import { Knob } from '@yggi/cell-ui/ui';
  import { nodeHigh, nodeWide, stepHigh, type GraphNode } from '../../../core';
  import { getContext, type Snippet } from 'svelte';
  import Icon from '../../Icon.svelte';
  import { GRAPH_LIVE, type GraphLive } from './live';

  /** What a step of a chain does, as a node of its own would. */
  interface StepLive {
    readonly step: GraphNode;
    readonly href?: string | undefined;
    readonly removable: boolean;
    readonly onremove: () => void;
    readonly openable: boolean;
    readonly open: boolean;
    readonly onopen: () => void;
    readonly movable: boolean;
    /** Dropped with its top at a height of the graph's. */
    readonly ondrop: (y: number) => void;
    /** A processor put before it, where one may be. */
    readonly onadd?: (() => void) | undefined;
  }
  type Data = GraphNode & {
    chain?: readonly StepLive[] | undefined;
    href?: string | undefined;
    chosen?: string | undefined;
    onselect?: ((part: string) => void) | undefined;
    /** Whether a wire leaves it from its side (not a row's): its handle drawn. */
    sends?: boolean;
    /** A row's knob turned, in its stage's numbers. */
    onturn?: ((part: string, to: number) => void) | undefined;
    /** Which of the mixer's ways out a wire leaves by. */
    leaves?: ReadonlySet<number>;
    /** A part pointed at, to be followed; null, none. */
    onfollow?: ((part: string | null) => void) | undefined;
    /** Faded while another part is followed. */
    faded?: boolean;
    /** Whether its ✕ takes it off (a stage or a voice, not the page's own). */
    removable?: boolean;
    onremove?: () => void;
    /** Whether it has a face to open under the graph (decision 200), and whether it is open. */
    openable?: boolean;
    open?: boolean;
    onopen?: () => void;
    /** A small view of what it holds, on its card. */
    glance?: Snippet<[GraphNode]> | undefined;
    /** What the play's own processors hold of one part, under its name on its row. */
    rowGlance?: Snippet<[GraphNode, string]> | undefined;
    /** Where it meets the setup: a link and its words. */
    seam?: { readonly href: string; readonly words: string } | undefined;
  };
  let { data }: NodeProps<Node<Data & Record<string, unknown>, 'stage'>> = $props();

  const KIND: Record<GraphNode['kind'], string> = {
    score: 'score',
    arrange: 'splits',
    source: 'input',
    every: 'events',
    events: 'events',
    instrument: 'instrument',
    device: 'device',
    audio: 'audio',
    bus: 'group',
    mix: 'joins',
    main: 'audio',
    output: 'output',
  };
  const ins = $derived(['arrange', 'events', 'instrument', 'audio', 'main', 'output'].includes(data.kind));
  const outs = $derived(!!data.sends);
  const leaves = $derived(data.leaves);
  const rowIn = $derived(['every', 'bus', 'mix', 'device'].includes(data.kind));
  const rowOut = $derived(['score', 'arrange', 'every'].includes(data.kind));
  const live = getContext<GraphLive | undefined>(GRAPH_LIVE);
  /** Where each row starts under the one before it: core's places, less the node's border. */
  const rowTop = (i: number) => data.rows![i]!.y - (i ? data.rows![i - 1]!.y + data.rows![i - 1]!.high : 0);
  const sends = $derived(data.outs?.slice(1) ?? []);
  const amount = (x: number | string) => (typeof x === 'number' ? pct(x) : x || 'nothing told');
  const pct = (x: number) => `${Math.round(x * 100)} %`;
  const flow = useSvelteFlow();
  /** The step dragged, by id, and how far, in pixels of the screen; a press that moves less opens its face. */
  let dragged = $state<{ readonly id: string; readonly from: number; readonly by: number }>();
  const LEAST = 4;
  /** Whether the press just let go was a drag: the click it ends in is no click on the title's link. */
  let moved = false;
  function press(e: PointerEvent, s: StepLive) {
    moved = false;
    if (s.movable && e.button === 0 && !(e.target as Element).closest('button')) dragged = { id: s.step.id, from: e.clientY, by: 0 };
  }
  function drag(e: PointerEvent, s: StepLive) {
    if (dragged?.id !== s.step.id) return;
    const by = e.clientY - dragged.from;
    // (caught only once it is a drag, so a press on the link stays the link's)
    if (!moved && Math.abs(by) < LEAST) return;
    if (!moved) (e.currentTarget as Element).setPointerCapture(e.pointerId);
    moved = true;
    dragged = { ...dragged, by };
  }
  function release(s: StepLive) {
    const by = dragged?.by;
    dragged = undefined;
    if (moved && by !== undefined) s.ondrop(s.step.y + by / flow.getZoom());
  }
  function click(e: MouseEvent, s: StepLive) {
    if (moved) return (e.preventDefault(), void (moved = false));
    if (s.openable && !(e.target as Element).closest('a, button')) s.onopen();
  }
  const width = (x: number) => `${Math.round(Math.max(0, Math.min(1, x)) * 100)}%`;
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="node {data.kind}"
  class:subject={data.subject}
  class:open={data.open}
  class:openable={data.openable}
  class:faded={data.faded}
  onpointerenter={() => data.part && data.onfollow?.(data.part)}
  onpointerleave={() => data.part && data.onfollow?.(null)}
  class:rows={!!data.rows || !!data.chain}
  class:chain={!!data.chain}
  class:beside={data.beside}
  class:warn={data.verdict === 'warn'}
  class:look={data.verdict === 'look'}
  data-verdict={data.verdict}
  style:--c={data.colour ?? 'var(--line-strong)'}
  style:width={data.rows ? `${nodeWide(data)}px` : undefined}
  style:height={data.rows || data.inside ? `${nodeHigh(data)}px` : undefined}
  data-node={data.id}
  data-kind={data.chain ? 'chain' : data.kind}
  data-part={data.part}
>
  {#if ins && (!data.chain || data.beside)}<Handle type="target" position={Position.Left} id="in" isConnectable={false} />{/if}
  <div class="head">
    <span class="kind">
      {KIND[data.kind]}{#if data.chain}&nbsp;· {data.chain.length} {data.beside ? 'together' : 'in turn'}{/if}
    </span>
    {#if data.verdict && !data.chain}<span class="said" title={data.says}>{data.verdict === 'warn' ? '⚠' : '?'} {data.says}</span>{/if}
    {#if data.subject}<span class="here" title="The page this stage stands on: kept on it till it is saved as a play">this page</span>{/if}
    {#if data.openable}<button
        type="button"
        class="ghost icon nodrag"
        aria-label="{data.title}’s controls"
        aria-pressed={!!data.open}
        title="What it is set to, under the graph"
        onclick={() => data.onopen?.()}
      >
        <Icon name="settings" size="0.95em" />
      </button>{/if}
    {#if data.removable}<button type="button" class="ghost icon nodrag" aria-label="Take {data.title} off" title="Take it off" onclick={() => data.onremove?.()}>
        <Icon name="close" size="0.95em" />
      </button>{/if}
  </div>
  {#if data.chain}
    <ol>
      {#each data.chain as s, k (s.step.id)}
        {@const n = s.step}
        <!-- (a keyboard opens its face by its button) -->
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
        <li
          class="step nodrag nopan"
          class:openable={s.openable}
          class:open={s.open}
          class:subject={n.subject}
          class:warn={n.verdict === 'warn'}
          class:look={n.verdict === 'look'}
          class:dragged={dragged?.id === n.id && dragged.by !== 0}
          style:translate={dragged?.id === n.id ? `0 ${dragged.by / flow.getZoom()}px` : undefined}
          style:height="{stepHigh(n)}px"
          class:holding={n.inside}
          data-node={n.id}
          data-kind={n.kind}
          data-part={n.part}
          data-verdict={n.verdict}
          onpointerdown={(e) => press(e, s)}
          onpointermove={(e) => drag(e, s)}
          onpointerup={() => release(s)}
          onpointercancel={() => (dragged = undefined)}
          onclick={(e) => click(e, s)}
        >
          {#if ins && !data.beside && k === 0}<Handle type="target" position={Position.Left} id="in" isConnectable={false} />{/if}
          {#if k && !data.beside}<i class="then" aria-hidden="true"></i>{/if}
          {#if k && s.onadd}<button type="button" class="ghost between" aria-label="Put a processor before {n.title}" title="Put a processor here" onclick={() => s.onadd?.()}>
              +
            </button>{/if}
          <div class="words">
            <div class="title">
              {#if s.href}<a href={s.href} draggable="false">{n.title}</a>{:else}{n.title}{/if}
            </div>
            {#if n.verdict}<div class="said" title={n.says}>{n.verdict === 'warn' ? '⚠' : '?'} {n.says}</div>
            {:else if n.sub}<div class="sub">{n.sub}</div>{/if}
          </div>
          {#if n.inside && data.glance}<div class="inside">{@render data.glance(n)}</div>{/if}
          {#if n.subject}<span class="here" title="The page this stage stands on: kept on it till it is saved as a play">this page</span>{/if}
          {#if s.openable}<button
              type="button"
              class="ghost icon"
              aria-label="{n.title}’s controls"
              aria-pressed={s.open}
              title="What it is set to, under the graph"
              onclick={s.onopen}
            >
              <Icon name="settings" size="0.95em" />
            </button>{/if}
          {#if s.removable}<button type="button" class="ghost icon" aria-label="Take {n.title} off" title="Take it off" onclick={s.onremove}>
              <Icon name="close" size="0.95em" />
            </button>{/if}
          {#if outs && !data.beside && k === data.chain.length - 1}<Handle type="source" position={Position.Right} id="out" isConnectable={false} />{/if}
        </li>
      {/each}
    </ol>
  {:else}
    <div class="title">
      {#if data.href}<a href={data.href} class="nodrag">{data.title}</a>{:else}{data.title}{/if}
    </div>
  {/if}
  {#if data.sub}<div class="sub">{data.sub}</div>{/if}
  {#if data.seam}<a class="seam nodrag" href={data.seam.href} data-seam>{data.seam.words} ↗</a>{/if}
  {#if data.glance && data.inside && !data.chain}<div class="inside">{@render data.glance(data)}</div>{/if}
  {#if sends.length}<div class="heads" aria-hidden="true">
      {#each sends as s, k (k)}<span title="How much of each part goes to {s.title}">{s.title}</span>{/each}
    </div>{/if}
  {#if data.rows}
    <ul>
      {#each data.rows as r, i (i)}
        <li
          class:dim={r.dim}
          class:chosen={data.chosen === r.part}
          style:--rc={r.colour}
          style:height="{r.high}px"
          style:margin-top="{rowTop(i)}px"
          data-row={r.part}
          onpointerenter={() => data.onfollow?.(r.part)}
          onpointerleave={() => data.onfollow?.(null)}
        >
          {#if rowIn}<Handle type="target" position={Position.Left} id="in-{i}" isConnectable={false} />{/if}
          <button type="button" class="row nodrag" title="Choose {r.label}" onclick={() => data.onselect?.(r.part)}>
            <i class="sw"></i>
            <span class="rl">{r.label}</span>
            {#if r.verdict}<span class="said" title={r.says}>{r.verdict === 'warn' ? '⚠' : '?'}</span>{/if}
            {#if r.level !== undefined && !r.dim}
              <span class="fader" title="Its level: {pct(r.level)}"><i style:width={width(r.level)}></i></span>
              {#if !r.plain}
                <span class="ms" class:on={r.mute} title={r.mute ? 'Muted' : undefined}>M</span>
                <span class="ms" class:on={r.solo} title={r.solo ? 'Soloed' : undefined}>S</span>
              {/if}
              {#if !r.plain && (data.kind === 'mix' || data.kind === 'bus')}<span class="vu" data-meter={r.part}><i style:width={width(live?.levels[r.part] ?? 0)}></i></span>{/if}
            {:else if r.note}
              <span class="note">{r.note}</span>
            {/if}
            {#each r.sends ?? [] as x, k (k)}<span class="send" data-send={sends[k]?.title} title="To {sends[k]?.title}: {amount(x)}">
                {#if typeof x === 'number'}<span class="fader"><i style:width={width(x)}></i></span>{:else}–{/if}
              </span>{/each}
          </button>
          {#if data.kind === 'every' && data.rowGlance && !r.dim}<div class="under">{@render data.rowGlance(data, r.part)}</div>{/if}
          {#if r.knob && !r.dim}
            {@const k = r.knob}
            <!-- (a drag on it turns it, never the graph) -->
            <span class="turn nodrag nopan">
              <span class="note">{k.words}</span>
              <Knob
                value={(k.value - k.lo) / (k.hi - k.lo)}
                centre={0.5}
                stops={k.hi - k.lo + 1}
                rest={(k.rest - k.lo) / (k.hi - k.lo)}
                label="{k.of} on {r.label}"
                readout={k.words}
                tint={r.colour}
                onmove={(x) => data.onturn?.(r.part, Math.round(k.lo + x * (k.hi - k.lo)))}
              />
            </span>
          {/if}
          {#if rowOut}<Handle type="source" position={Position.Right} id="out-{i}" isConnectable={false} />{/if}
        </li>
      {/each}
    </ul>
  {/if}
  {#if data.outs}
    {#each data.outs as o, k (k)}{#if leaves?.has(k)}<Handle type="source" position={Position.Right} id="to-{k}" isConnectable={false} style="top: {o.y}px" />{/if}{/each}
  {:else if outs && (!data.chain || data.beside)}<Handle
      type="source"
      position={Position.Right}
      id="out"
      isConnectable={false}
      style={data.out === undefined ? '' : `top: ${data.out}px`}
    />{/if}
</div>

<style>
  .node {
    width: 184px;
    box-sizing: border-box;
    min-height: 62px;
    background: var(--panel);
    border: 1px solid var(--line-strong);
    border-left: 3px solid var(--c);
    border-radius: 8px;
    padding: 7px 10px 8px;
    font: 12px var(--sans);
    color: var(--text);
    box-shadow: 0 4px 14px rgb(0 0 0 / 30%);
  }
  .node.rows {
    width: 200px;
    padding-bottom: 0;
  }
  .heads {
    position: absolute;
    top: 42px;
    right: 6px;
    display: flex;
    font: 9px var(--mono);
    color: var(--soft);
  }
  .heads span,
  .send {
    flex: none;
    box-sizing: border-box;
    width: 40px;
    padding: 0 3px;
    overflow: hidden;
    text-align: center;
    white-space: nowrap;
  }
  .send {
    display: flex;
    justify-content: center;
    margin-right: -6px;
    color: var(--faint);
  }
  .send .fader {
    width: 28px;
  }
  .node.score,
  .node.arrange,
  .node.every,
  .node.mix,
  .node.main,
  .node.output {
    border-left-width: 1px;
  }
  .node.openable {
    cursor: pointer;
  }
  .node.open {
    outline: 2px solid var(--text);
    outline-offset: 2px;
  }
  /* (a chain's head and each step as high as core lays them: GRAPH_CHAIN_HEAD, GRAPH_STEP, GRAPH_INSIDE) */
  .chain > .head {
    height: 14px;
  }
  /* side by side: a line down their left joins them, one way in and one out */
  .beside li.step + li.step {
    border-top-style: dashed;
  }
  ol {
    list-style: none;
    margin: 4px -10px 0;
    padding: 0;
  }
  li.step {
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 0 8px 0 10px;
    background: var(--panel);
    touch-action: none;
  }
  ol li.step:last-child {
    border-radius: 0 0 7px 7px;
  }
  .chain:has(ul) ol li.step:last-child {
    border-radius: 0;
  }
  li.step.openable {
    cursor: pointer;
  }
  li.step.open {
    outline: 2px solid var(--text);
    outline-offset: -2px;
  }
  li.step.subject {
    background: color-mix(in srgb, var(--c) 10%, var(--panel));
  }
  li.step.warn {
    background: color-mix(in srgb, var(--warn) 8%, var(--panel));
  }
  li.step.look .said {
    color: var(--look);
  }
  li.step.dragged {
    z-index: 2;
    box-shadow: 0 4px 14px rgb(0 0 0 / 50%);
  }
  /* what a processor holds, in the strip core leaves at its foot (GRAPH_INSIDE) */
  .inside {
    position: absolute;
    inset: 60px 10px auto;
    height: 30px;
    display: grid;
    align-items: center;
  }
  li.step.holding {
    padding-bottom: 36px;
  }
  li.step .inside {
    inset: auto 10px 5px;
  }
  .under {
    position: absolute;
    inset: calc(50% + 9px) 12px auto 24px;
    pointer-events: none;
  }
  .words {
    flex: 1;
    min-width: 0;
  }
  /* one after another: an arrow down across the line between two steps */
  .then {
    position: absolute;
    left: 14px;
    top: -4px;
    border: 4px solid transparent;
    border-top: 6px solid var(--c);
    border-bottom: 0;
  }
  .step :global(button.icon) {
    min-height: 0;
    padding: 1px;
    color: var(--faint);
  }
  .step :global(button.icon:hover),
  .step :global(button.icon[aria-pressed='true']) {
    color: var(--text);
  }
  .step .here {
    font: 9px var(--mono);
  }
  button.between {
    position: absolute;
    z-index: 3;
    top: -9px;
    left: 50%;
    width: 18px;
    height: 18px;
    min-height: 0;
    padding: 0;
    line-height: 1;
    border-radius: 9px;
    background: var(--panel);
    border: 1px solid var(--line-strong);
    opacity: 0;
  }
  .chain:hover button.between,
  button.between:focus-visible {
    opacity: 1;
  }
  @media (hover: none) {
    button.between {
      opacity: 1;
    }
  }
  .head :global(button.icon) {
    min-height: 0;
    padding: 1px;
    color: var(--faint);
  }
  .head :global(button.icon:hover),
  .head :global(button.icon[aria-pressed='true']) {
    color: var(--text);
  }
  /* what readiness says of it, as the setup's computer and the table say it */
  .node.warn {
    border-color: var(--warn);
    background: color-mix(in srgb, var(--warn) 8%, var(--panel));
  }
  .node.look {
    border-color: var(--look);
  }
  .said {
    font: 9px var(--mono);
    color: var(--warn);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
  }
  .node.look .said {
    color: var(--look);
  }
  .seam {
    display: block;
    margin-top: 2px;
    font: 10px var(--mono);
    color: var(--soft);
  }
  .seam:hover {
    color: var(--text);
  }
  .node.faded {
    opacity: 0.25;
  }
  .node.subject {
    border-color: var(--text);
    background: color-mix(in srgb, var(--c) 10%, var(--panel));
  }
  .head {
    display: flex;
    gap: 6px;
    align-items: center;
    font: 9px var(--mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--faint);
  }
  .head .kind {
    flex: 1;
  }
  .here {
    color: var(--text);
  }
  .title {
    font-weight: 600;
    margin-top: 2px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .title a {
    color: inherit;
    text-decoration: none;
  }
  .title a:hover {
    text-decoration: underline;
  }
  .sub {
    font: 10px var(--mono);
    color: var(--soft);
    margin-top: 2px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  ul {
    list-style: none;
    /* (each row where core lays it, from the node's top) */
    position: absolute;
    inset: -1px 0 auto;
    margin: 0;
    padding: 0;
    pointer-events: none;
  }
  li {
    position: relative;
    box-sizing: border-box;
    pointer-events: auto;
    border-top: 1px solid var(--line);
  }
  li.chosen {
    background: var(--hover);
  }
  .row {
    all: unset;
    box-sizing: border-box;
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 0 10px;
    font: 11px var(--sans);
    cursor: pointer;
  }
  .row:focus-visible {
    outline: 1px solid var(--text);
    outline-offset: -2px;
  }
  li.dim .row {
    color: var(--faint);
  }
  .sw {
    width: 8px;
    height: 8px;
    border-radius: 2px;
    background: var(--rc);
    flex: none;
  }
  .rl {
    flex: 1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .note {
    font: 10px var(--mono);
    color: var(--faint);
  }
  .turn {
    --cell-ui-unit: 30px;
    position: absolute;
    right: 12px;
    top: 50%;
    translate: 0 -50%;
    display: flex;
    align-items: center;
    gap: 6px;
  }
  /* (a place a number: too many to tick) */
  .turn :global(.tick:not(.centre)) {
    display: none;
  }
  .fader {
    width: 36px;
    height: 4px;
    background: var(--hover);
    border-radius: 2px;
    overflow: hidden;
  }
  .fader i {
    display: block;
    height: 100%;
    background: var(--soft);
  }
  .vu {
    width: 22px;
    height: 4px;
    background: var(--hover);
    border-radius: 2px;
    overflow: hidden;
  }
  .vu i {
    display: block;
    height: 100%;
    background: var(--ok);
    transition: width 100ms linear;
  }
  .ms {
    font: 9px var(--mono);
    color: var(--faint);
    border: 1px solid var(--line);
    border-radius: 3px;
    padding: 0 3px;
  }
  .ms.on {
    background: var(--look);
    color: var(--bg);
    border-color: var(--look);
  }
  .node :global(.svelte-flow__handle) {
    width: 7px;
    height: 7px;
    min-width: 0;
    min-height: 0;
    background: var(--bg);
    border: 1.5px solid var(--line-strong);
  }
  li :global(.svelte-flow__handle-left) {
    left: -4px;
  }
  li :global(.svelte-flow__handle-right) {
    right: -4px;
  }
</style>
