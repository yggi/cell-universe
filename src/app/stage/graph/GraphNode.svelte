<script lang="ts">
  // A node of the stage's graph (decision 189): a stage as the table's card names it (what it is, its title, a line on
  // it), linked to its page; the score's parts, the play's own events, a device's voices and the mix's strips a row
  // each, with a handle each, a row a part's; the page the stage stands on lit and locked, as on the table.
  import { Handle, Position, type Node, type NodeProps } from '@xyflow/svelte';
  import type { GraphNode } from '../../../core';
  import { getContext, type Snippet } from 'svelte';
  import Icon from '../../Icon.svelte';
  import { GRAPH_LIVE, type GraphLive } from './live';

  type Data = GraphNode & {
    href?: string | undefined;
    chosen?: string | undefined;
    onselect?: ((part: string) => void) | undefined;
    /** Whether a wire leaves it from its side (not a row's): its handle drawn. */
    sends?: boolean;
    /** A part pointed at, to be followed; null, none. */
    onfollow?: ((part: string | null) => void) | undefined;
    /** Faded while another part is followed. */
    faded?: boolean;
    /** Whether its ✕ takes it off (a stage or a voice, not the page's own). */
    removable?: boolean;
    onremove?: () => void;
    /** Whether it has a face to open, whether it is open, and the face drawn while it is. */
    openable?: boolean;
    open?: boolean;
    onopen?: () => void;
    face?: Snippet<[GraphNode]> | undefined;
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
  const rowIn = $derived(['every', 'bus', 'mix', 'device'].includes(data.kind));
  const rowOut = $derived(['score', 'arrange', 'every'].includes(data.kind));
  const live = getContext<GraphLive | undefined>(GRAPH_LIVE);
  const pct = (x: number) => `${Math.round(x * 100)} %`;
  const width = (x: number) => `${Math.round(Math.max(0, Math.min(1, x)) * 100)}%`;
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="node {data.kind}"
  class:subject={data.subject}
  class:faded={data.faded}
  onpointerenter={() => data.part && data.onfollow?.(data.part)}
  onpointerleave={() => data.part && data.onfollow?.(null)}
  class:rows={!!data.rows}
  class:warn={data.verdict === 'warn'}
  class:look={data.verdict === 'look'}
  data-verdict={data.verdict}
  style:--c={data.colour ?? 'var(--line-strong)'}
  data-node={data.id}
  data-kind={data.kind}
  data-part={data.part}
>
  {#if ins}<Handle type="target" position={Position.Left} id="in" isConnectable={false} />{/if}
  <div class="head">
    <span class="kind">{KIND[data.kind]}</span>
    {#if data.verdict}<span class="said" title={data.says}>{data.verdict === 'warn' ? '⚠' : '?'} {data.says}</span>{/if}
    {#if data.subject}<span class="here" title="The page this stage stands on: kept on it till it is saved as a play">this page</span>{/if}
    {#if data.openable}<button
        type="button"
        class="ghost icon nodrag"
        aria-label="{data.title}’s controls"
        aria-pressed={!!data.open}
        title="Its controls here: kept on this play, moved as it plays"
        onclick={() => data.onopen?.()}
      >
        <Icon name="settings" size="0.95em" />
      </button>{/if}
    {#if data.removable}<button type="button" class="ghost icon nodrag" aria-label="Take {data.title} off" title="Take it off the play" onclick={() => data.onremove?.()}>
        <Icon name="close" size="0.95em" />
      </button>{/if}
  </div>
  <div class="title">
    {#if data.href}<a href={data.href} class="nodrag">{data.title}</a>{:else}{data.title}{/if}
  </div>
  {#if data.sub}<div class="sub">{data.sub}</div>{/if}
  {#if data.seam}<a class="seam nodrag" href={data.seam.href} data-seam>{data.seam.words} ↗</a>{/if}
  {#if data.open && data.face && !data.rows}<div class="face nodrag nowheel">{@render data.face(data)}</div>{/if}
  {#if data.rows}
    <ul>
      {#each data.rows as r, i (i)}
        <li
          class:dim={r.dim}
          class:chosen={data.chosen === r.part}
          style:--rc={r.colour}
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
          </button>
          {#if rowOut}<Handle type="source" position={Position.Right} id="out-{i}" isConnectable={false} />{/if}
        </li>
      {/each}
    </ul>
  {/if}
  <!-- (under its rows, which its wires come into where they are laid) -->
  {#if data.open && data.face && data.rows}<div class="face under nodrag nowheel">{@render data.face(data)}</div>{/if}
  {#if outs}<Handle type="source" position={Position.Right} id="out" isConnectable={false} />{/if}
</div>

<style>
  .node {
    width: 184px;
    box-sizing: border-box;
    min-height: 58px;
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
  .node.bus,
  .node.mix {
    width: 220px;
  }
  .node.score,
  .node.arrange,
  .node.every,
  .node.mix,
  .node.main,
  .node.output {
    border-left-width: 1px;
  }
  .node:has(.face) {
    width: max-content;
    min-width: 184px;
    max-width: 420px;
  }
  /* (the mixer's strips wrap in its own width: it stands last, at the graph's edge) */
  .node.bus:has(.face),
  .node.mix:has(.face) {
    width: 220px;
  }
  .face {
    margin-top: 6px;
  }
  .face.under {
    margin: 0 -10px;
    padding: 8px 10px;
    border-top: 1px solid var(--line);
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
    margin: 6px -10px 0;
    padding: 0;
  }
  li {
    position: relative;
    height: 30px;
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
