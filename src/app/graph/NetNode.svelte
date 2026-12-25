<script lang="ts">
  // A node of a net (decision 207): what it is and its title, a row a line through it with a port at the ends that have
  // one, and what each of its columns says there. A jack stands dashed, with what is plugged into it. Its title chooses
  // the whole of it, a row that row; its size and its rows' places are core's (`netOf`), so a wire ends where it is drawn.
  import { Handle, Position, type Node, type NodeProps } from '@xyflow/svelte';
  import { NET_COLUMNS, NET_FOLD, NET_HEAD, NET_ROW, noteShown, type NetNode, type NetRow } from '../../core/graph';
  import Cell from './Cell.svelte';
  import { placeOf, type NetView } from './view';

  let { data }: NodeProps<Node<NetNode & { readonly view: NetView } & Record<string, unknown>, 'net'>> = $props();
  const view = $derived(data.view);
  const line = $derived(data.plain ? data.rows[0] : undefined);
  /** The whole of it as a place; none for a jack, nor for several nodes in turn. */
  const whole = $derived(data.jack || data.chain ? undefined : { node: data.id });
  const isChosen = (at: { readonly node: string; readonly row?: string } | undefined) => !!at && at.node === view.chosen?.node && at.row === view.chosen.row;
  const grid = $derived(`minmax(0, 1fr) ${data.columns.map((c) => `${c.wide}px`).join(' ')}`);
  const plugged = $derived(data.jack ? view.plugged?.(data) : undefined);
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

{#snippet ports(r: NetRow)}
  {#if r.in}<Handle type="target" position={Position.Left} id="in {r.id}" isConnectable={false} class={r.in} style="top: {r.y}px" />{/if}
  {#if r.out}<Handle type="source" position={Position.Right} id="out {r.id}" isConnectable={false} class={r.out} style="top: {r.y}px" />{/if}
{/snippet}

<div
  class="node"
  class:jack={data.jack}
  class:chosen={isChosen(whole)}
  style:width="{data.w}px"
  style:height="{data.h}px"
  style:--head="{NET_HEAD}px"
  style:--row="{NET_ROW}px"
  data-node={data.id}
>
  {#each data.rows as r (r.id)}{@render ports(r)}{/each}
  <header>
    {#if data.jack}
      <strong title={data.title}>{data.title}</strong>
      {#if plugged}<small class="plugged">
          {#each plugged as p, i (i)}{#if i}{', '}{/if}{#if p.href}<a class="nodrag" href={p.href}>{p.title}</a>{:else}{p.title}{/if}{:else}<i>nothing plugged in</i>{/each}
        </small>{/if}
    {:else}
      <small class="role">
        {data.role ?? ''}{#if data.chain}&nbsp;· {data.rows.length} in turn{/if}
      </small>
      {#if whole}<button type="button" class="title nodrag" aria-pressed={isChosen(whole)} title="What is set on {data.title}" onclick={() => view.choose(whole)}>
          <strong>{data.title}</strong>{#if under}<span class="under">{under}</span>{/if}
        </button>{:else}<strong>{data.title}</strong>{/if}
      {#if data.opens}<button type="button" class="opens nodrag" aria-label="Open {data.title}" title="What is inside it" onclick={() => view.enter(data.id)}>open</button>{/if}
    {/if}
  </header>
  {#if data.columns.length}
    <div class="columns" style:height="{NET_COLUMNS}px" style:grid-template-columns={grid} aria-hidden="true">
      <span></span>{#each data.columns as c (c.id)}<span title={c.label}>{c.label}</span>{/each}
    </div>
  {/if}
  {#if !data.plain}
    <ul>
      {#each data.rows as r (r.id)}
        {@const at = placeOf(data, r)}
        {@const press = at ? () => view.choose(at) : undefined}
        <li
          class:inner={r.inner}
          class:unheard={!view.heard(r.when)}
          class:idle={!r.in && !r.out}
          class:own={!!r.out && !r.in && data.role === 'mixer'}
          class:end={!r.in && !data.columns.length && !r.note}
          class:chosen={isChosen(at)}
          data-row={r.id}
        >
          <svelte:element
            this={press ? 'button' : 'div'}
            type={press ? 'button' : undefined}
            role={press ? undefined : 'presentation'}
            class="row nodrag"
            style:grid-template-columns={grid}
            aria-pressed={at ? isChosen(at) : undefined}
            onclick={press}
          >
            <span class="name">
              <span>{r.label}</span>{#if noteShown(r, data.columns)}<em>{r.note}</em>{/if}
            </span>
            {#each data.columns as c (c.id)}
              <span class="cell" data-cell={c.id}>
                {#if r.cells[c.id] !== undefined}<Cell value={view.cell(r, c.id)} label={c.label} />
                {:else if at && view.own}{@render view.own(at, c.id)}{/if}
              </span>
            {/each}
          </svelte:element>
        </li>
      {/each}
    </ul>
  {/if}
  {#if data.aliases}<button type="button" class="fold nodrag" style:height="{NET_FOLD}px" onclick={() => view.aliases()}>{data.aliases}</button>{/if}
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
  .node.chosen {
    outline: 2px solid var(--text);
    outline-offset: 2px;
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
    box-sizing: border-box;
    height: var(--row);
    border-top: 1px solid var(--line);
  }
  .row,
  .row[aria-pressed] {
    display: grid;
    align-items: center;
    width: 100%;
    height: 100%;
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
