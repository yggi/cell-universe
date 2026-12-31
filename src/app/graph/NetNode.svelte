<script lang="ts">
  // A node of a net (decision 207): what it is and its title, a row a line through it with a port at the ends that have
  // one, and what each of its columns says there. A jack stands dashed, with what is plugged into it. Its title chooses
  // the whole of it, a row that row; its size and its rows' places are core's (`netOf`), so a wire ends where it is drawn.
  import { Handle, Position, useSvelteFlow, type Node, type NodeProps } from '@xyflow/svelte';
  import { NET_COLUMNS, NET_FOLD, NET_HEAD, NET_ROW, NET_STRIP, noteShown, type NetNode, type NetRow } from '../../core/graph';
  import type { NodeAt } from '../../core';
  import Icon from '../Icon.svelte';
  import Cell from './Cell.svelte';
  import { placeOf, type NetView, type Told } from './view';

  let { data }: NodeProps<Node<NetNode & { readonly view: NetView } & Record<string, unknown>, 'net'>> = $props();
  const view = $derived(data.view);
  const line = $derived(data.plain ? data.rows[0] : undefined);
  /** The whole of it as a place; none for a jack nothing is known of, nor for several nodes in turn. */
  const told = $derived(view.about?.({ node: data.id }));
  const whole = $derived((data.jack && !told) || data.chain ? undefined : { node: data.id });
  const isChosen = (at: { readonly node: string; readonly row?: string } | undefined) => !!at && at.node === view.chosen?.node && at.row === view.chosen.row;
  const grid = $derived(`minmax(0, 1fr) ${data.columns.map((c) => `${c.wide}px`).join(' ')}`);
  const plugged = $derived(data.jack ? view.plugged?.(data) : undefined);
  const takes = (r: NetRow) => !!view.connect?.port({ node: data.id, row: r.id });
  const flow = useSvelteFlow();
  const movable = (id: string) => !!view.drag?.can(id);
  /** The step dragged, by id, and how far, in pixels of the screen; pressed and moved less than `LEAST`, it is only pressed. */
  let dragged = $state<{ readonly id: string; readonly from: number; readonly by: number }>();
  const LEAST = 4;
  /** Whether the press just let go was a drag: the click it ends in chooses nothing. */
  let moved = $state(false);
  function grab(e: PointerEvent, r: NetRow) {
    moved = false;
    if (r.step && e.button === 0 && movable(r.id) && !(e.target as Element).closest('.off, .between')) dragged = { id: r.id, from: e.clientY, by: 0 };
  }
  function pull(e: PointerEvent, r: NetRow) {
    if (dragged?.id !== r.id) return;
    const by = e.clientY - dragged.from;
    if (!moved && Math.abs(by) < LEAST) return;
    if (!moved) (e.currentTarget as Element).setPointerCapture(e.pointerId);
    moved = true;
    dragged = { ...dragged, by };
  }
  function letGo(r: NetRow) {
    const by = dragged?.by;
    dragged = undefined;
    if (moved && by !== undefined) view.drag?.drop(r.id, data.y + r.y - NET_ROW / 2 + by / flow.getZoom());
  }
  /** What a node of one line says under its title: its cells' words, else its note. */
  const under = $derived.by(() => {
    if (!line || data.jack) return undefined;
    const words = Object.keys(line.cells).flatMap((c) => {
      const x = view.cell(line, c);
      return x?.is === 'words' ? [x.words] : x?.is === 'unread' ? ['not read'] : [];
    });
    return words.join(' · ') || line.note;
  });
</script>

{#snippet name(r: NetRow, own: Told | undefined)}
  <span class="name">
    {#if own?.colour}<i class="dot"></i>{/if}<span>{r.label}</span>{#if own?.verdict}<em class="said">
        {own.verdict === 'warn' ? '⚠' : '?'}
      </em>{:else if noteShown(r, data.columns)}<em>{r.note}</em>{/if}
  </span>
{/snippet}
{#snippet cells(r: NetRow, at: NodeAt | undefined)}
  {#each data.columns as c (c.id)}
    {@const value = r.cells[c.id] === undefined ? undefined : view.cell(r, c.id)}
    {@const loud = at && c.is === 'level' && value ? view.meter?.(at) : undefined}
    <span class="cell" class:hand={value?.is === 'own'} data-cell={c.id}>
      {#if at && view.own && (value?.is === 'own' || r.cells[c.id] === undefined)}{@render view.own(at, c.id)}
      {:else if r.cells[c.id] !== undefined}<Cell {value} label={c.label} />{/if}
      {#if loud !== undefined}<span class="meter" data-meter={r.id}><i style:width="{Math.round(Math.max(0, Math.min(1, loud)) * 100)}%"></i></span>{/if}
    </span>
  {/each}
{/snippet}
<!-- what takes a place off, or says why it stays -->
{#snippet off(t: Told | undefined, title: string)}
  {#if t?.fixed}<span class="fixed" title={t.fixed.words}>{t.fixed.word}</span>
  {:else if t?.remove}<button type="button" class="off nodrag" aria-label="Take {title} off" title="Take it off" onclick={t.remove}><Icon name="close" size="0.9em" /></button>{/if}
{/snippet}
{#snippet ports(r: NetRow, i: number)}
  <!-- (between two in turn nothing is drawn, so neither is where one would end) -->
  {@const turn = data.chain && r.step}
  {#if r.in}<Handle type="target" position={Position.Left} id="in {r.id}" isConnectable={takes(r)} class={turn && i ? 'within' : r.in} style="top: {r.y}px" />{/if}
  {#if r.out}<Handle
      type="source"
      position={Position.Right}
      id="out {r.id}"
      isConnectable={takes(r)}
      class={turn && data.rows[i + 1]?.step ? 'within' : r.out}
      style="top: {r.y}px"
    />{/if}
{/snippet}

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="node"
  class:jack={data.jack}
  class:chosen={isChosen(whole)}
  class:mine={told?.chosen}
  class:moment={told?.moment}
  class:faded={told?.faded}
  class:dragging={!!view.place || (data.plain && movable(data.id))}
  class:away={told?.standing}
  class:outside={told?.standing === 'outside'}
  class:facing={data.line}
  style:width="{data.w}px"
  style:height="{data.h}px"
  style:--head="{NET_HEAD}px"
  style:--row="{data.line ?? NET_ROW}px"
  style:--strip="{NET_STRIP}px"
  class:warn={told?.verdict === 'warn'}
  class:look={told?.verdict === 'look'}
  style:--part={told?.colour}
  data-node={data.id}
  data-role={data.role}
  data-part={told?.part}
  data-verdict={told?.verdict}
  onpointerenter={() => told?.part !== undefined && view.follow?.(told.part)}
  onpointerleave={() => told?.part !== undefined && view.follow?.(undefined)}
>
  {#if view.between && data.line}<div class="amid">{@render view.between(data)}</div>{/if}
  {#each data.rows as r, i (r.id)}{@render ports(r, i)}{/each}
  {@render view.edge?.(data.id)}
  <header class:marked={view.mark}>
    {#if view.mark}<span class="mark">{@render view.mark(data.id)}</span>{/if}
    {#if data.jack}
      {#if whole && view.choose}<button type="button" class="title nodrag" aria-pressed={isChosen(whole)} title="What is set on {data.title}" onclick={() => view.choose?.(whole)}>
          <strong>{data.title}</strong>
        </button>{:else}<strong title={data.title}>{data.title}</strong>{/if}
      {#if plugged}<small class="plugged">
          {#each plugged as p, i (i)}{#if i}{', '}{/if}{#if p.href}<a class="nodrag" href={p.href}>{p.title}</a>{:else}{p.title}{/if}{:else}<i>nothing plugged in</i>{/each}
        </small>{/if}
    {:else}
      <small class="role">
        {told?.word ?? data.role ?? ''}{#if data.chain}&nbsp;· {data.rows.filter((r) => r.step).length} in turn{/if}
      </small>
      {#snippet words()}
        {#if told?.verdict}<span class="under said" title={told.says}>{told.verdict === 'warn' ? '⚠' : '?'} {told.says}</span>{:else if under}<span class="under">
            {under}
          </span>{/if}
      {/snippet}
      {#if whole && view.choose}<button
          type="button"
          class="title"
          class:nodrag={!movable(data.id)}
          aria-pressed={isChosen(whole)}
          title="What is set on {data.title}"
          onclick={() => view.choose?.(whole)}
        >
          <strong>{data.title}</strong>{@render words()}
        </button>{:else}<span class="title still">
          {#if told?.href}<a class="nodrag" href={told.href}><strong>{data.title}</strong></a>{:else}<strong>{data.title}</strong>{/if}
          {@render words()}
        </span>{/if}
      {@render off(told, data.title)}
      {#if told?.seam}<a class="opens nodrag" href={told.seam.href} title={told.seam.words} data-seam>{told.seam.word}</a>{/if}
      {#if data.opens && view.enter}<button type="button" class="opens nodrag" aria-label="Open {data.title}" title="What is inside it" onclick={() => view.enter?.(data.id)}>
          open
        </button>{/if}
    {/if}
  </header>
  {#if data.strip && view.strip}<div class="strip">{@render view.strip({ node: data.id })}</div>{/if}
  {#if data.columns.length}
    <div class="columns" style:height="{NET_COLUMNS}px" style:grid-template-columns={grid} aria-hidden="true">
      <span></span>{#each data.columns as c (c.id)}<span title={c.label}>{c.label}</span>{/each}
    </div>
  {/if}
  {#if !data.plain}
    <ul>
      {#each data.rows as r (r.id)}
        {@const at = placeOf(data, r)}
        {@const press = at && view.choose ? () => view.choose?.(at) : undefined}
        {@const own = at && view.about?.(at)}
        {@const href = press || (at?.node === data.id && !at.row) ? undefined : own?.href}
        <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
        <li
          class:inner={r.inner}
          class:unheard={!view.heard(r.when)}
          class:idle={!r.in && !r.out && !r.within && !r.step}
          class:own={!!r.out && !r.in && data.role === 'mixer'}
          class:end={!r.in && !data.columns.length && !r.note}
          class:chosen={isChosen(at)}
          class:mine={own?.chosen}
          class:warn={own?.verdict === 'warn'}
          class:look={own?.verdict === 'look'}
          style:--part={own?.colour}
          title={own?.says}
          class:step={r.step}
          class:out={r.side === 'out'}
          style:top={r.side ? `${r.y - r.h / 2 - 1}px` : undefined}
          class:movable={r.step && movable(r.id)}
          class:nopan={r.step && movable(r.id)}
          class:nodrag={r.step && movable(r.id)}
          class:dragged={dragged?.id === r.id && moved}
          style:height="{r.h}px"
          style:translate={dragged?.id === r.id ? `0 ${dragged.by / flow.getZoom()}px` : undefined}
          onpointerdown={(e) => grab(e, r)}
          onpointermove={(e) => pull(e, r)}
          onpointerup={() => letGo(r)}
          onpointercancel={() => (dragged = undefined)}
          onpointerenter={() => own?.part !== undefined && view.follow?.(own.part)}
          onpointerleave={() => own?.part !== undefined && view.follow?.(undefined)}
          data-row={r.id}
          data-step={r.step ? '' : undefined}
          data-part={own?.part}
          data-verdict={own?.verdict}
        >
          {#if own?.before}<button type="button" class="between nodrag" aria-label="Put a processor before {r.label}" title="Put a processor here" onclick={own.before}>
              +
            </button>{/if}
          {#if press && data.columns.some((c) => r.cells[c.id] !== undefined && view.cell(r, c.id)?.is === 'own')}
            <!-- (a control stands in no button: the name's reaches over the row, the control over that) -->
            <div class="row nodrag" style:grid-template-columns={grid}>
              <button type="button" class="cover" aria-pressed={isChosen(at)} onclick={press}>{@render name(r, own)}</button>
              {@render cells(r, at)}
            </div>
          {:else}
            <svelte:element
              this={press ? 'button' : href ? 'a' : 'div'}
              {href}
              type={press ? 'button' : undefined}
              role={press || href ? undefined : 'presentation'}
              class="row"
              class:nodrag={!view.place}
              style:grid-template-columns={grid}
              aria-pressed={press && at ? isChosen(at) : undefined}
              onclick={press && (() => (moved ? (moved = false) : press()))}
            >
              {@render name(r, own)}
              {@render cells(r, at)}
            </svelte:element>
          {/if}
          {@render off(own, r.label)}
          {#if r.strip && at && view.strip}<div class="strip">{@render view.strip(at)}</div>{/if}
        </li>
      {/each}
    </ul>
  {/if}
  {#if data.aliases}<button type="button" class="fold nodrag" style:height="{NET_FOLD}px" onclick={() => view.aliases?.()}>{data.aliases}</button>{/if}
  {#if data.foot && view.foot}<div class="foot" style:height="{data.foot}px">{@render view.foot(data.id)}</div>{/if}
</div>

<style>
  .node {
    box-sizing: border-box;
    background: var(--panel);
    border: 1px solid var(--line-strong);
    border-radius: 8px;
    font: 13px var(--sans);
    color: var(--text);
  }
  .node.jack {
    border-style: dashed;
    background: var(--bg);
  }
  .node.mine {
    border-color: var(--text);
  }
  .node.moment {
    border-color: var(--text);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--text) 22%, transparent);
  }
  .node.chosen {
    outline: 2px solid var(--text);
    outline-offset: 2px;
  }
  .node.away {
    border-style: dashed;
    color: var(--soft);
    opacity: 0.75;
  }
  .node.outside {
    border-style: dotted;
    opacity: 0.6;
  }
  .amid {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .facing > header {
    border-bottom: 1px solid var(--line);
  }
  .facing li {
    position: absolute;
    left: 0;
    border-top: none;
  }
  .facing li.out {
    left: auto;
    right: 0;
  }
  /* (a port stands over its row's edge, to be drawn from) */
  .facing > :global(.svelte-flow__handle) {
    z-index: 1;
  }
  .facing .name {
    font-size: 12px;
    color: var(--soft);
  }
  .facing > .foot {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    box-sizing: border-box;
    border-top: 1px dashed var(--line-strong);
  }
  header.marked {
    display: grid;
    grid-template: 'mark role' 'mark title' / auto minmax(0, 1fr);
    column-gap: 10px;
  }
  .mark {
    grid-area: mark;
    align-self: center;
  }
  header {
    position: relative;
    box-sizing: border-box;
    height: calc(var(--head) - 1px);
    padding: 6px 12px 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
    line-height: 1.25;
  }
  strong,
  .plugged {
    display: block;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  small {
    font: 10px var(--mono);
    color: var(--soft);
  }
  .role {
    font-size: 9px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    color: var(--faint);
  }
  .plugged {
    font: 10px var(--mono);
  }
  .plugged i {
    font-style: normal;
    color: var(--faint);
  }
  .plugged a {
    color: inherit;
  }
  button,
  button[aria-pressed] {
    all: unset;
    box-sizing: border-box;
    cursor: pointer;
  }
  button:focus-visible {
    outline: 1px solid var(--text);
    outline-offset: -1px;
  }
  .title[aria-pressed] {
    display: flex;
    align-items: baseline;
    gap: 8px;
    min-width: 0;
  }
  .node.faded {
    opacity: 0.25;
  }
  .node.dragging {
    cursor: grab;
  }
  li.movable .row {
    cursor: grab;
  }
  li.dragged {
    z-index: 2;
    background: var(--raise);
  }
  .cover::before {
    content: '';
    position: absolute;
    inset: 0;
  }
  .cell.hand {
    position: relative;
    z-index: 1;
  }
  .strip {
    height: var(--strip);
    padding: 0 12px 6px;
    display: grid;
    align-items: center;
    pointer-events: none;
  }
  .meter {
    display: block;
    height: 2px;
    margin-top: 3px;
    border-radius: 1px;
    overflow: hidden;
    background: var(--hover);
  }
  .meter i {
    display: block;
    height: 100%;
    background: var(--ok);
  }
  .fixed,
  .off {
    position: absolute;
    top: 6px;
    right: 8px;
  }
  li > :is(.fixed, .off) {
    top: 5px;
  }
  .fixed {
    padding: 1px 5px;
    border: 1px solid var(--line-strong);
    border-radius: 4px;
    font: 9px var(--mono);
    color: var(--soft);
    background: var(--panel);
  }
  .off,
  .between {
    display: grid;
    place-items: center;
    width: 18px;
    height: 18px;
    border-radius: 4px;
    color: var(--soft);
    background: var(--panel);
  }
  .off:hover {
    color: var(--text);
    background: var(--hover);
  }
  /* (over the row's note, so only where it is wanted; always where nothing hovers) */
  @media (hover: hover) {
    li:not(:hover, .chosen) > .off:not(:focus-visible) {
      opacity: 0;
    }
  }
  .between {
    position: absolute;
    z-index: 1;
    top: -7px;
    left: calc(50% - 7px);
    width: 14px;
    height: 14px;
    border: 1px solid var(--line-strong);
    border-radius: 50%;
    font: 600 10px/1 var(--sans);
    opacity: 0.7;
  }
  .between:is(:hover, :focus-visible) {
    opacity: 1;
    color: var(--text);
    border-color: var(--text);
  }
  .title.still {
    display: flex;
    align-items: baseline;
    gap: 8px;
    min-width: 0;
  }
  .title.still::before {
    content: none;
  }
  .still strong {
    max-width: none;
  }
  a {
    color: inherit;
    text-decoration: none;
  }
  a:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .node[style*='--part'] {
    border-top-color: var(--part);
  }
  .node:is(.warn, .look),
  li:is(.warn, .look) {
    --said: var(--look);
  }
  .node.warn,
  li.warn {
    --said: var(--warn);
  }
  .node:is(.warn, .look) {
    border-color: var(--said);
  }
  .under.said,
  em.said {
    overflow: hidden;
    text-overflow: ellipsis;
    color: var(--said);
  }
  /* (in the row's margin, so no name or note is narrower for it) */
  .dot {
    position: absolute;
    left: 4px;
    top: calc(var(--row) / 2 - 3px);
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: var(--part);
  }
  /* (the whole head is its title's to press) */
  .title::before {
    content: '';
    position: absolute;
    inset: 0;
  }
  .title strong {
    flex: none;
    max-width: 100%;
  }
  .under {
    font: 10px var(--mono);
    color: var(--soft);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .opens {
    position: absolute;
    top: 6px;
    right: 10px;
    padding: 1px 6px;
    border: 1px solid var(--line-strong);
    border-radius: 4px;
    font: 10px var(--mono);
    color: var(--soft);
  }
  .opens:hover {
    color: var(--text);
    border-color: var(--text);
  }
  .columns,
  .row {
    display: grid;
    align-items: center;
    padding: 0 12px;
  }
  .columns {
    font-size: 9.5px;
    color: var(--faint);
  }
  .columns span {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    padding-right: 6px;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    position: relative;
    box-sizing: border-box;
    height: var(--row);
    border-top: 1px solid var(--line);
  }
  .row,
  .row[aria-pressed] {
    display: grid;
    align-items: center;
    width: 100%;
    height: calc(var(--row) - 1px);
    padding: 0 12px;
  }
  button.row:hover,
  .fold:hover {
    background: var(--hover);
  }
  li.own {
    background: var(--raise);
  }
  li.chosen {
    outline: 2px solid var(--text);
    outline-offset: -2px;
  }
  li.mine {
    background: color-mix(in srgb, var(--part, var(--text)) 14%, transparent);
  }
  .name {
    display: flex;
    align-items: baseline;
    gap: 8px;
    min-width: 0;
    white-space: nowrap;
  }
  .name span {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  em {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    text-align: right;
    padding-right: 8px;
    font: 10px var(--mono);
    color: var(--soft);
  }
  li:is(.idle, .unheard) .name {
    color: var(--faint);
  }
  li.inner .name {
    padding-left: 14px;
    color: var(--soft);
  }
  li.end .name {
    justify-content: flex-end;
  }
  .cell {
    min-width: 0;
    padding-right: 8px;
  }
  .fold {
    width: 100%;
    padding: 0 12px;
    border-top: 1px solid var(--line);
    font: 10px/1 var(--mono);
    color: var(--faint);
  }
  .node :global(.svelte-flow__handle) {
    --c: var(--text);
    width: 7px;
    height: 7px;
    min-width: 0;
    min-height: 0;
    background: var(--bg);
    border: 1.5px solid var(--c);
  }
  .node :global(.svelte-flow__handle.within) {
    opacity: 0;
  }
  .node :global(.svelte-flow__handle:is(.notes, .channel)) {
    --c: var(--k-static);
  }
  .node :global(.svelte-flow__handle:is(.clock, .transport)) {
    --c: var(--look);
  }
  .node :global(.svelte-flow__handle:is(.midi, .controls, .data, .network)) {
    --c: var(--k-transform);
  }
</style>
