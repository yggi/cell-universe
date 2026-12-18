<script lang="ts" module>
  /** A row or a column of a matrix: its id, its words, a line under them, and how it stands now. */
  export interface MatrixAxis {
    readonly id: string;
    readonly label: string;
    /** Under its label: where it comes from, what it holds. */
    readonly note?: string | undefined;
    /** Its note stands out: a person's word, a guess. */
    readonly noted?: boolean;
    /** Its words for a reader on a hover: what it is. */
    readonly says?: string | undefined;
    /** Something about it asks for attention (decision 175): a moment now, a lasting look, a warning. */
    readonly lit?: 'moment' | 'look' | 'warn' | undefined;
    /** What asks, in words. */
    readonly why?: string | undefined;
  }
</script>

<script lang="ts">
  // A table of two axes (cell-universe decision 177): rows down its side, columns along its head, a cell each where
  // they cross, drawn by the view. A device's uses are one, Use, Edit and Manage down its side and its roles along its
  // head. A head lit is drawn as a status tile is lit (decision 175): a moment's hairline bright, a look amber, a
  // warning red. Wider than its room, it scrolls sideways inside itself, its row heads staying.
  import type { Snippet } from 'svelte';
  import Hairline from './Hairline.svelte';

  let {
    rows,
    columns,
    cell,
    label,
    corner,
    rowHead,
  }: {
    rows: readonly MatrixAxis[];
    columns: readonly MatrixAxis[];
    cell: Snippet<[MatrixAxis, MatrixAxis]>;
    /** What it is, for a reader. */
    label: string;
    /** In the corner above the row heads. */
    corner?: Snippet;
    /** A row's head drawn by the view, in place of its words. */
    rowHead?: Snippet<[MatrixAxis]>;
  } = $props();
</script>

<div class="cell-ui-matrix">
  <table aria-label={label} style:--cols={columns.length}>
    <thead>
      <tr>
        <td class="corner">{@render corner?.()}</td>
        {#each columns as c (c.id)}
          <th scope="col" class={c.lit ?? ''} title={c.why ?? c.says}>
            <span class="name">{c.label}</span>
            {#if c.note}<span class="note" class:noted={c.noted}>{c.note}</span>{/if}
            {#if c.lit === 'moment'}<Hairline intensity="bright" />{/if}
          </th>
        {/each}
      </tr>
    </thead>
    <tbody>
      {#each rows as r (r.id)}
        <tr>
          <th scope="row" class={r.lit ?? ''} title={r.why ?? r.says}>
            {#if rowHead}{@render rowHead(r)}{:else}<span class="name">{r.label}</span>{#if r.note}<span class="note">{r.note}</span>{/if}{/if}
          </th>
          {#each columns as c (c.id)}
            <td>{@render cell(r, c)}</td>
          {/each}
        </tr>
      {/each}
    </tbody>
  </table>
</div>

<style>
  .cell-ui-matrix {
    min-width: 0;
    overflow-x: auto;
    border: 1px solid var(--cell-ui-line);
    border-radius: var(--cell-ui-radius);
  }
  table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
    min-width: calc(4.5rem + var(--cols, 3) * 7rem);
  }
  th,
  td {
    padding: 0.45rem 0.5rem;
    border-bottom: 1px solid var(--cell-ui-line);
    vertical-align: top;
    text-align: left;
  }
  tbody tr:last-child > * {
    border-bottom: 0;
  }
  td + td,
  th + td,
  th + th,
  td + th {
    border-left: 1px solid var(--cell-ui-line);
  }
  thead th {
    position: relative;
    vertical-align: bottom;
    background: var(--cell-ui-raise);
  }
  .corner {
    width: 4.5rem;
    background: var(--cell-ui-raise);
  }
  tbody th {
    position: sticky;
    left: 0;
    z-index: 1;
    background: var(--cell-ui-panel);
  }
  .name {
    display: block;
    overflow: hidden;
    font: 600 0.82rem var(--cell-ui-sans);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .note {
    display: block;
    overflow: hidden;
    font: 0.66rem var(--cell-ui-mono);
    color: var(--cell-ui-soft);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .note.noted {
    color: var(--cell-ui-look);
  }
  th.moment {
    box-shadow: inset 0 -2px 0 var(--cell-ui-text);
  }
  th.look {
    box-shadow: inset 0 -2px 0 var(--cell-ui-look);
  }
  th.warn {
    box-shadow: inset 0 -2px 0 var(--cell-ui-danger);
  }
</style>
