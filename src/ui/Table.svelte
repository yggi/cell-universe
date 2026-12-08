<script lang="ts" module>
  export interface TableColumn {
    readonly id: string;
    readonly label: string;
    /** Where its cells stand: numbers and actions at the end. */
    readonly align?: 'start' | 'center' | 'end';
    /** Its width, as CSS takes it (`6rem`, `1%` to hug its content); the rest share what is left. */
    readonly width?: string;
    /** Its heading for a reader alone: a column of marks or of actions. */
    readonly quiet?: boolean;
  }
</script>

<script lang="ts" generics="R">
  // A table of rows (decision 109): a column a field, a row a thing, its cells drawn by the view; one row chosen where
  // the view says what choosing does, by a tap, Enter or Space, the arrows moving along the rows, Home and End to the
  // ends. Wider than its room, it scrolls sideways inside itself alone. Rows are the view's to group: a table each, or
  // `group` naming a row that heads a group of those after it.
  import type { Snippet } from 'svelte';
  import { stepIndex } from './keys';

  let {
    columns,
    rows,
    key,
    cell,
    label,
    selected = $bindable(null),
    onselect,
    empty,
    group,
    compact = false,
  }: {
    columns: readonly TableColumn[];
    rows: readonly R[];
    key: (r: R) => string;
    /** A cell's content. */
    cell: Snippet<[R, TableColumn]>;
    /** What the table is, for a reader. */
    label: string;
    /** The row chosen, by its key; rows are chosen only where `onselect` is given. */
    selected?: string | null;
    onselect?: ((key: string) => void) | undefined;
    /** Said in place of the rows when there are none. */
    empty?: string | undefined;
    /** A row's group heading, where it starts one. */
    group?: ((r: R, i: number) => string | undefined) | undefined;
    compact?: boolean;
  } = $props();

  let body = $state<HTMLTableSectionElement>();
  const keys = $derived(rows.map(key));
  // the row a reader's focus lands on: the chosen one, else the first
  const focusAt = $derived(Math.max(0, keys.indexOf(selected ?? '')));

  function choose(k: string) {
    if (!onselect) return;
    selected = k;
    onselect(k);
  }
  function keydown(e: KeyboardEvent, i: number) {
    if (!onselect) return;
    if (e.key === 'Enter' || e.key === ' ') {
      if (e.target !== e.currentTarget) return;
      e.preventDefault();
      choose(keys[i]!);
      return;
    }
    const to = stepIndex(e.key, i, keys.length, { wrap: false, axis: 'y' });
    if (to === undefined) return;
    e.preventDefault();
    choose(keys[to]!);
    body?.querySelectorAll<HTMLElement>('tr[data-key]')[to]?.focus();
  }
</script>

<div class="cell-ui-table" class:compact>
  <table aria-label={label}>
    <colgroup>
      {#each columns as c (c.id)}<col style:width={c.width} />{/each}
    </colgroup>
    <thead>
      <tr>
        {#each columns as c (c.id)}
          <th scope="col" class={c.align ?? 'start'}>
            {#if c.quiet}<span class="reader">{c.label}</span>{:else}{c.label}{/if}
          </th>
        {/each}
      </tr>
    </thead>
    <tbody bind:this={body}>
      {#each rows as r, i (keys[i])}
        {@const heading = group?.(r, i)}
        {#if heading}
          <tr class="group"><th scope="rowgroup" colspan={columns.length}>{heading}</th></tr>
        {/if}
        <tr
          data-key={keys[i]}
          class:chosen={!!onselect && selected === keys[i]}
          class:pickable={!!onselect}
          aria-selected={onselect ? selected === keys[i] : undefined}
          tabindex={onselect ? (i === focusAt ? 0 : -1) : undefined}
          onclick={(e) => {
            // a control inside the row does its own thing, and chooses the row too
            if (!(e.target as HTMLElement).closest('a')) choose(keys[i]!);
          }}
          onkeydown={(e) => keydown(e, i)}
        >
          {#each columns as c (c.id)}<td class={c.align ?? 'start'}>{@render cell(r, c)}</td>{/each}
        </tr>
      {:else}
        <tr class="none"><td colspan={columns.length}>{empty ?? 'Nothing yet.'}</td></tr>
      {/each}
    </tbody>
  </table>
</div>

<style>
  .cell-ui-table {
    overflow-x: auto;
    max-width: 100%;
    overscroll-behavior-x: contain;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.85rem;
  }
  th,
  td {
    padding: var(--cell-ui-space-3) var(--cell-ui-space-4);
    border-bottom: 1px solid var(--cell-ui-line);
    vertical-align: middle;
  }
  .compact th,
  .compact td {
    padding: var(--cell-ui-space-2) var(--cell-ui-space-3);
  }
  thead th {
    font-size: 0.7rem;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--cell-ui-soft);
    border-bottom-color: var(--cell-ui-line-strong);
    white-space: nowrap;
  }
  .start {
    text-align: start;
  }
  .center {
    text-align: center;
  }
  .end {
    text-align: end;
  }
  .group th {
    padding-top: var(--cell-ui-space-5);
    font-size: 0.7rem;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--cell-ui-soft);
    text-align: start;
  }
  tr.pickable {
    cursor: pointer;
  }
  tr.pickable:hover td {
    background: var(--cell-ui-hover);
  }
  tr.chosen td {
    background: var(--cell-ui-accent-soft);
  }
  tr.chosen td:first-child {
    box-shadow: inset 2px 0 0 var(--cell-ui-accent);
  }
  tr:focus-visible {
    outline: 2px solid var(--cell-ui-accent);
    outline-offset: -2px;
  }
  .none td {
    color: var(--cell-ui-soft);
    font-style: italic;
  }
  .reader {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
