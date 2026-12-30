<script lang="ts">
  // A graph as a rack (decision 207): its grid on its side, a column a strip of its mixer, or a line where it has none,
  // each place with its face open. What a node has besides its columns' rows, its effects, its clock, what comes into it,
  // stands across the columns that go through it, under its row. A row shut says its values in words, as the grid does.
  import { MediaQuery } from 'svelte/reactivity';
  import { TabList } from '@yggi/cell-ui/ui';
  import { rackOf, stripsOf, type GridCell, type Net, type NetNode, type NetRow } from '../../core/graph';
  import type { IconName } from '../icons';
  import { keepText, keptText } from '../kept';
  import Cell from './Cell.svelte';
  import Ends from './Ends.svelte';
  import Rack, { type RackPart, type RackRow } from './Rack.svelte';
  import { placeOf, type NetView, type RackView } from './view';

  let { net, view, rack: faces, label }: { net: Net; view: NetView; rack: RackView; label: string } = $props();
  const rack = $derived(rackOf(net, stripsOf(net)));
  const narrow = new MediaQuery('max-width: 640px');

  const ICONS: Partial<Record<NonNullable<NetNode['role']>, IconName>> = {
    router: 'arrange',
    sequencer: 'score',
    controller: 'keyboard',
    processor: 'processor',
    instrument: 'instrument',
    effect: 'wave',
    mixer: 'gain',
  };
  const KEPT = $derived(`rack.shut.${faces.id}`);
  let shut = $derived<ReadonlySet<string>>(new Set((keptText(KEPT) ?? '').split(',').filter((x) => x)));
  function toggle(row: string) {
    const id = rack.rows[Number(row.slice(4))]!.id;
    const next = new Set(shut);
    if (!next.delete(id)) next.add(id);
    shut = next;
    keepText(KEPT, [...next].join(','));
  }

  /** Whether a place is only gone through: nothing set there, said there or wired elsewhere. */
  const isThrough = (n: NetNode, r: GridCell['rows'][number]) => {
    const at = placeOf(n, r.row);
    return !r.row.note && !r.ends.length && !Object.keys(r.row.cells).length && !(at && faces.sets(at).size);
  };
  const nodesAt = (i: number) => rack.rows[i]!.nodes;
  const rows = $derived(
    rack.rows.flatMap((r, i): RackRow[] => {
      if (!rack.columns.some((c) => c.cells[i])) return [];
      const n = r.nodes[0]!;
      const role = n.role ?? '';
      return [{ id: `row-${i}`, label: r.nodes.length === 1 && !n.chain ? n.title : role, icon: ICONS[n.role ?? 'processor'] ?? 'device', shut: shut.has(r.id) }];
    }),
  );
  const columns = $derived(rack.columns.map((c): RackPart => ({ id: c.id, label: c.label, colour: faces.colour(c.id) ?? 'var(--soft)', data: { 'data-column': c.label } })));

  /** What stands across, by the row under which: each node with something on no column, beside another where they share none. */
  const bands = $derived(
    rack.rows.flatMap(({ nodes }, i) => {
      const lines: { from: number; to: number }[][] = [];
      return nodes.flatMap((n) => {
        // (a row that says nothing but its name is left out)
        const rest = (rack.rest.get(n.id) ?? []).filter((r) => !isThrough(n, r));
        // (a node of one line, or a chain, on a column is there whole)
        if ((n.plain || n.chain) && !rest.length) return [];
        const own = n.plain || n.chain ? [] : [{ node: n.id }];
        if (!rest.length && !own.some((at) => faces.sets(at).size)) return [];
        const { from, to } = rack.frames.get(n.id) ?? { from: 0, to: rack.columns.length - 1 };
        let line = lines.findIndex((l) => l.every((x) => x.to < from || x.from > to));
        if (line < 0) line = lines.push([]) - 1;
        lines[line]!.push({ from, to });
        return [{ node: n, rest, own, from, to, at: `over-${i}-${line}` }];
      });
    }),
  );
  const lines = $derived(['name', ...rack.rows.flatMap((_, i) => [`row-${i}`, ...new Set(bands.flatMap((b) => (b.at.startsWith(`over-${i}-`) ? [b.at] : [])))])]);

  let tabbed = $state<string>();
  const shown = $derived(narrow.current ? (rack.columns.find((c) => c.id === tabbed) ?? rack.columns[0])?.id : undefined);
  const shownAt = $derived(rack.columns.findIndex((c) => c.id === shown));
  const several = (i: number) => nodesAt(i).length > 1;
</script>

{#snippet values(n: NetNode, r: NetRow, all: boolean)}
  {@const at = placeOf(n, r)}
  {@const set = at && !all ? faces.sets(at) : undefined}
  {#each n.columns.filter((c) => r.cells[c.id] !== undefined && !set?.has(r.cells[c.id]!)) as c (c.id)}
    <span class="value" data-cell={c.id}><span class="word">{c.label}</span><Cell value={view.cell(r, c.id)} label={c.label} /></span>
  {/each}
  {#if at && all && view.own}{#each n.columns.filter((c) => r.cells[c.id] === undefined) as c (c.id)}{@render view.own(at, c.id)}{/each}{/if}
{/snippet}

{#snippet place(n: NetNode, r: GridCell['rows'][number], title: string | undefined, folded: boolean)}
  {@const at = placeOf(n, r.row)}
  <div class="place" class:unheard={!view.heard(r.row.when)} data-row={r.row.id}>
    {#if title}<h5>{title}</h5>{/if}
    {#if r.row.note}<em>{r.row.note}</em>{/if}
    {@render values(n, r.row, folded)}
    {#if at && !folded}{@render faces.face(at, title ?? n.title)}{/if}
    {#if !title && isThrough(n, r)}<span class="through" title="It goes through">•</span>{/if}
    {#if r.ends.length}<Ends list={r.ends} {net} {view} />{/if}
  </div>
{/snippet}

{#snippet nameHead()}{/snippet}
{#snippet name(c: RackPart)}<span class="swatch"></span><strong>{c.label}</strong>{/snippet}
{#snippet cell(c: RackPart, row: string)}
  {@const i = Number(row.slice(4))}
  {@const x = rack.columns.find((y) => y.id === c.id)?.cells[i]}
  {#if x}
    <div class="places" data-node={x.node.id}>
      {#if several(i) && !x.node.plain}<h5>{x.node.title}</h5>{/if}
      {#each x.rows as r (r.row.id)}{@render place(x.node, r, r.label, shut.has(rack.rows[i]!.id))}{/each}
    </div>
  {/if}
{/snippet}
{#snippet across(span: (from: number, to: number) => string)}
  {#each bands as b (b.node.id)}
    <div
      class="band"
      class:away={shown !== undefined && (shownAt < b.from || shownAt > b.to)}
      role="group"
      aria-label={b.node.title}
      style:grid-row={b.at}
      style:grid-column={span(b.from, b.to)}
      data-node={b.node.id}
    >
      <h4>{b.node.title}</h4>
      <div class="across">
        {#each b.own as at (at.node)}{#if faces.sets(at).size}<div class="place">{@render faces.face(at, b.node.title)}</div>{/if}{/each}
        {#each b.rest as r (r.row.id)}{@render place(b.node, r, b.node.plain ? undefined : r.label, false)}{/each}
      </div>
    </div>
  {/each}
{/snippet}

<div class="rack" data-stage-rack>
  {#if shown !== undefined && rack.columns.length > 1}
    <TabList tabs={rack.columns.map(({ id, label: l }) => ({ id, label: l }))} value={shown} label="Columns" onchange={(id: string) => (tabbed = id)} />
  {/if}
  <Rack {label} {lines} {rows} {columns} {shown} ontoggle={toggle} {nameHead} {name} {cell} {across} />
</div>

<style>
  .rack {
    display: grid;
    gap: 0.5rem;
  }
  .swatch {
    width: 0.7rem;
    height: 0.7rem;
    margin-right: 0.3rem;
    border-radius: 2px;
    background: var(--part);
  }
  .places,
  .place {
    display: grid;
    align-content: start;
    gap: 0.35rem;
    min-width: 0;
    width: 100%;
  }
  .place.unheard {
    opacity: 0.45;
  }
  .band {
    margin: 0.4rem 0;
    padding: 0.5rem 0.7rem;
    border: 1px solid var(--line-strong);
    border-radius: var(--radius);
    background: var(--panel);
    min-width: 0;
  }
  .band.away {
    display: none;
  }
  .across {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem 1.5rem;
    align-items: flex-start;
  }
  .across > .place {
    width: auto;
    max-width: 100%;
  }
  h4,
  h5 {
    margin: 0;
    font-size: 0.8rem;
    font-weight: 600;
  }
  h4 {
    margin-bottom: 0.35rem;
  }
  h5 {
    font-weight: 500;
    color: var(--soft);
  }
  .value {
    display: grid;
    grid-template-columns: max-content minmax(2rem, 6rem);
    align-items: center;
    gap: 0.5rem;
    font-size: 0.75rem;
  }
  .through,
  .word {
    color: var(--faint);
  }
  em {
    font: 11px var(--mono);
    color: var(--soft);
  }
</style>
