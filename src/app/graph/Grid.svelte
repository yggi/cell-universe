<script lang="ts">
  // A graph as a grid (decision 207): the net's nodes a column each, a line across for what follows from one another,
  // read by `gridOf` from the same net and asked of the same view, so a place shows and chooses what it does there. A
  // wire that doesn't go to the next place on its line is named at its ends. At its own size, scrolled where it is wide,
  // the names of its lines staying.
  import { gridOf, type GridCell, type GridColumn, type GridEnd, type Net } from '../../core/graph';
  import Cell from './Cell.svelte';
  import { placeOf, type NetView } from './view';

  let { net, view, label }: { net: Net; view: NetView; label: string } = $props();
  const grid = $derived(gridOf(net));
  const jacks = $derived(new Map(net.nodes.filter((n) => n.jack).map((n) => [n.id, n])));

  type Row = GridCell['rows'][number];
  const bare = (r: Row) => !r.label && !r.ends.length && !r.row.note;
  /** Whether a row has values: one with none has the column's whole width for its words. */
  const valued = (r: Row, c: GridColumn) => c.nodes[0]!.columns.length > 0 && Object.keys(r.row.cells).length > 0;
  /** Whether a column needs a place for words before its values: a name, a note or where a wire goes, beside some. */
  const leads = (c: GridColumn, i: number) => grid.lines.some((l) => l.cells[i]?.rows.some((r) => !bare(r) && valued(r, c)));
  /** The tracks a column takes: its words, then one a value. */
  const columns = $derived(
    grid.columns.map((c, i) => {
      const values = c.nodes[0]!.columns;
      const lead = leads(c, i) || !values.length;
      return { ...c, values, lead, span: values.length + (lead ? 1 : 0) };
    }),
  );
  const tracks = $derived(
    [
      'max-content',
      ...columns.flatMap((c) => [...(c.lead ? ['minmax(min-content, max-content)'] : []), ...c.values.map((v) => `minmax(${v.wide}px, max-content)`)]),
      'minmax(0, 1fr)',
    ].join(' '),
  );
  const told = (node: string, row?: string) => view.about?.({ node, ...(row === undefined ? {} : { row }) });
  const isChosen = (at: { readonly node: string; readonly row?: string } | undefined) => !!at && at.node === view.chosen?.node && at.row === view.chosen.row;
  const plugged = (e: GridEnd) => {
    const jack = jacks.get(e.node);
    return (jack && view.plugged?.(jack)) || [];
  };
  /** Nodes of one line each in one column: each named where it stands, the column by what they are. */
  const named = (c: GridColumn) => c.nodes.length > 1 && c.nodes.every((n) => n.plain);
  const several = (c: GridColumn) => c.nodes.length > 1;
</script>

{#snippet ends(list: readonly GridEnd[])}
  {#each list as e (`${e.side} ${e.node} ${e.row}`)}
    <span class="end {e.kind}" class:unheard={!view.heard(e.when)} data-end="{e.side}:{e.node}/{e.row}">
      <span class="way" role="img" aria-label={e.side === 'in' ? 'from' : 'to'}>{e.side === 'in' ? '←' : '→'}</span>
      {e.label}{#each plugged(e) as p, i (i)}<span class="plugged">{i ? ', ' : ' '}{p.title}</span>{/each}
    </span>
  {/each}
{/snippet}

<!-- svelte-ignore a11y_no_noninteractive_tabindex (a region that scrolls is reached by key) -->
<div class="box" role="region" aria-label={label} tabindex="0" data-stage-grid>
  <div class="grid" role="table" aria-label={label} style:grid-template-columns={tracks}>
    <div class="line head" role="row">
      <span class="name" role="columnheader"><span class="sr">Line</span></span>
      {#each columns as c (c.id)}
        <div class="node" role="columnheader" style:grid-column="span {c.span}" data-column={c.id}>
          <div class="titles">
            {#if named(c)}<div class="title"><small class="role">{told(c.nodes[0]!.id)?.word ?? c.nodes[0]!.role ?? ''}</small><strong>{c.nodes.length} side by side</strong></div>
            {:else}
              {#each c.nodes as n (n.id)}
                <div class="title" data-title={n.id}>
                  <small class="role">
                    {told(n.id)?.word ?? n.role ?? ''}{#if n.chain}&nbsp;· {n.rows.filter((r) => r.step).length} in turn{/if}
                  </small>
                  {#if n.chain || !view.choose}
                    {@const href = n.chain ? undefined : told(n.id)?.href}
                    {#if href}<a {href}><strong>{n.title}</strong></a>{:else}<strong>
                        <!-- (its steps on no line of their own where it has a row a part: named here) -->
                        {n.rows.some((r) => !r.step)
                          ? n.rows
                              .filter((r) => r.step)
                              .map((r) => r.label)
                              .join(' → ')
                          : n.title}
                      </strong>{/if}
                  {:else}
                    <button type="button" aria-pressed={isChosen({ node: n.id })} title="What is set on {n.title}" onclick={() => view.choose?.({ node: n.id })}>
                      <strong>{n.title}</strong>
                    </button>
                  {/if}
                  {#if n.opens && view.enter}<button type="button" class="more" aria-label="Open {n.title}" title="What is inside it" onclick={() => view.enter?.(n.id)}>
                      open
                    </button>{/if}
                  {#if n.aliases}<button type="button" class="more" onclick={() => view.aliases?.()}>{n.aliases}</button>{/if}
                </div>
              {/each}
            {/if}
          </div>
          {#if c.values.length}
            <div class="values" aria-hidden="true">
              {#if c.lead}<span></span>{/if}{#each c.values as v (v.id)}<span>{v.label}</span>{/each}
            </div>
          {/if}
        </div>
      {/each}
    </div>
    {#each grid.lines as l (l.id)}
      <div class="line" role="row" data-line={l.label}>
        <span class="name" role="rowheader">{l.label}</span>
        {#each columns as c, i (c.id)}
          {@const cell = l.cells[i]}
          <div class="place" class:empty={!cell} role="cell" style:grid-column="span {c.span}" data-node={cell?.node.id}>
            {#each cell?.rows ?? [] as r (r.row.id)}
              {@const at = placeOf(cell!.node, r.row)}
              {@const press = view.choose && at}
              {@const own = at && view.about?.(at)}
              <svelte:element
                this={press ? 'button' : 'div'}
                type={press ? 'button' : undefined}
                role={press ? undefined : 'presentation'}
                class="row"
                class:unheard={!view.heard(r.row.when)}
                class:chosen={isChosen(at)}
                class:warn={own?.verdict === 'warn'}
                class:look={own?.verdict === 'look'}
                title={own?.says}
                aria-pressed={press ? isChosen(press) : undefined}
                aria-label={press ? `${several(c) || r.label ? '' : `${l.label}, `}${cell!.node.title}${r.label ? ` ${r.label}` : ''}` : undefined}
                onclick={press ? () => view.choose?.(press) : undefined}
                data-row={r.row.id}
                data-verdict={own?.verdict}
              >
                {#if c.lead || !valued(r, c)}
                  <span class="lead" class:whole={!valued(r, c)}>
                    {#if r.label}{#if own?.href && !press}<a href={own.href}>{r.label}</a>{:else}<span>{r.label}</span>{/if}{/if}
                    {#if r.row.note}<em>{r.row.note}</em>{/if}
                    {#if r.ends.length}<span class="ends">{@render ends(r.ends)}</span>{/if}
                    {#if bare(r) && !valued(r, c)}<span class="through" title="It goes through">•</span>{/if}
                  </span>
                {/if}
                {#each valued(r, c) ? c.values : [] as v (v.id)}
                  <span class="cell" data-cell={v.id}>
                    {#if r.row.cells[v.id] !== undefined}<Cell value={view.cell(r.row, v.id)} label={v.label} />
                    {:else if at && view.own}{@render view.own(at, v.id)}{/if}
                  </span>
                {/each}
              </svelte:element>
            {/each}
          </div>
        {/each}
      </div>
    {/each}
  </div>
</div>

<style>
  .box {
    overflow-x: auto;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--bg);
  }
  .grid {
    display: grid;
    width: max-content;
    min-width: 100%;
    justify-content: start;
    font: 13px var(--sans);
  }
  .line,
  .node,
  .values,
  .place,
  .row {
    display: grid;
    grid-template-columns: subgrid;
  }
  .line {
    grid-column: 1 / -1;
    border-top: 1px solid var(--line);
  }
  .head {
    border-top: 0;
    background: var(--panel);
  }
  .name {
    position: sticky;
    left: 0;
    z-index: 1;
    display: flex;
    align-items: center;
    padding: 0 12px;
    background: var(--panel);
    border-right: 1px solid var(--line);
    font-weight: 600;
    white-space: nowrap;
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  .node,
  .place {
    align-content: center;
    border-left: 1px solid var(--line);
  }
  .node {
    align-content: space-between;
    padding: 6px 0 4px;
  }
  .name + .node,
  .name + .place {
    border-left: 0;
  }
  .place.empty {
    background: var(--panel);
    opacity: 0.5;
  }
  .titles {
    grid-column: 1 / -1;
    display: flex;
    gap: 12px;
    padding: 0 10px;
    /* (a title never widens the values under it past what they need) */
    min-width: 0;
  }
  .title {
    display: grid;
    justify-items: start;
    align-content: start;
    gap: 2px;
    white-space: nowrap;
  }
  .role {
    font: 9px var(--mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--faint);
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
  .title button[aria-pressed='true'] {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .title .more {
    padding: 1px 6px;
    border: 1px solid var(--line-strong);
    border-radius: 4px;
    font: 10px var(--mono);
    color: var(--soft);
  }
  a {
    color: inherit;
    text-decoration: none;
  }
  a:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .row.warn {
    color: var(--warn);
  }
  .row.look {
    color: var(--look);
  }
  .title .more:hover {
    color: var(--text);
    border-color: var(--text);
  }
  .values {
    grid-column: 1 / -1;
    margin-top: 6px;
    font-size: 10.5px;
    color: var(--faint);
  }
  .values span,
  .cell,
  .lead {
    padding: 0 10px;
    white-space: nowrap;
  }
  .row,
  .row[aria-pressed] {
    display: grid;
    grid-template-columns: subgrid;
    grid-column: 1 / -1;
    align-items: center;
    min-height: 32px;
  }
  button.row:hover {
    background: var(--hover);
  }
  .row.chosen {
    outline: 2px solid var(--text);
    outline-offset: -2px;
  }
  .lead {
    display: flex;
    align-items: baseline;
    gap: 10px;
  }
  .lead.whole {
    grid-column: 1 / -1;
  }
  .ends {
    display: grid;
    gap: 3px;
    padding: 6px 0;
  }
  em,
  .end {
    font: 11px var(--mono);
    color: var(--soft);
  }
  .through {
    color: var(--faint);
  }
  .plugged {
    color: var(--faint);
  }
  .way {
    color: var(--c, var(--text));
  }
  .end:is(.notes, .channel) {
    --c: var(--k-static);
  }
  .end:is(.clock, .transport) {
    --c: var(--look);
  }
  .end:is(.midi, .controls, .data, .network) {
    --c: var(--k-transform);
  }
  .end.unheard,
  .row.unheard,
  .row.unheard[aria-pressed] {
    opacity: 0.45;
  }
  .row.unheard .end.unheard {
    opacity: 1;
  }
</style>
