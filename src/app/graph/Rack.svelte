<script lang="ts" module>
  import type { IconName } from '../icons';

  /** A row of a rack: its head, and whether it is shut to its summary. One with nothing to show is left out of the rows. */
  export interface RackRow {
    readonly id: string;
    readonly label: string;
    readonly icon: IconName;
    readonly shut?: boolean;
    /** Where its head stands, where it reaches past its own line (`grid-row`). */
    readonly headAt?: string;
  }
  export interface RackPart {
    readonly id: string;
    readonly label: string;
    readonly colour: string;
    readonly chosen?: boolean;
    readonly class?: string;
    /** What a page's checks find it by: `data-…` attributes. */
    readonly data?: Readonly<Record<`data-${string}`, string>>;
  }
</script>

<script lang="ts">
  // A rack (decisions 190 and 207): a graph's grid turned on its side, a column a line, its rows as signals go down, the
  // rows' heads at the left. What splits or mixes several columns stands across them, on lines of its own between the
  // rows; narrow, one column at a time. It knows no play and no device: what a cell holds is its place's to say.
  import type { Snippet } from 'svelte';
  import Icon from '../Icon.svelte';

  let {
    label,
    lines,
    rows,
    columns,
    shown,
    bare = false,
    hidden = false,
    class: more = '',
    worked = $bindable(),
    ontoggle,
    onwork,
    nameHead,
    name,
    cell,
    mark,
    across,
  }: {
    label: string;
    /** Every line from the top, by name: `name` for the columns' own, the rows' by their ids, those of what stands across. */
    lines: readonly string[];
    rows: readonly RackRow[];
    columns: readonly RackPart[];
    /** The one column shown, narrow; absent, all side by side. */
    shown?: string | undefined;
    /** Its one column's name left out. */
    bare?: boolean;
    hidden?: boolean;
    class?: string;
    /** The row last worked in, lit on the column chosen. */
    worked?: string | undefined;
    ontoggle: (row: string) => void;
    /** A column worked in. */
    onwork?: (column: string) => void;
    nameHead?: Snippet;
    name: Snippet<[RackPart]>;
    cell: Snippet<[RackPart, string]>;
    /** What a cell is marked with and called, by its row, `name` for the column's own. */
    mark?: (column: RackPart, row: string) => { readonly class?: string; readonly label?: string };
    /** What stands across the columns, given how to say which: from the first to the last, counted from 0. */
    across?: Snippet<[(from: number, to: number) => string]>;
  } = $props();

  const span = (from: number, to: number) => (shown === undefined ? `${from + 2} / ${to + 3}` : '2');

  // (after a click, never on the press: a cell that changes under the pointer would move what it lets go on; a key's
  // focus counts too, a pointer's doesn't)
  let el = $state<HTMLElement>();
  $effect(() => {
    const box = el;
    if (!box) return;
    let pressing = false;
    const work = (e: Event) => {
      const at = (e.target as Element | null)?.closest?.<HTMLElement>('[data-cell-row]');
      if (!at || !box.contains(at)) return;
      worked = at.dataset['cellRow'];
      onwork?.(at.dataset['cellOf']!);
    };
    const press = () => (pressing = true);
    const click = (e: Event) => ((pressing = false), work(e));
    const focus = (e: Event) => {
      if (!pressing) work(e);
    };
    box.addEventListener('pointerdown', press);
    box.addEventListener('click', click);
    box.addEventListener('focusin', focus);
    return () => {
      box.removeEventListener('pointerdown', press);
      box.removeEventListener('click', click);
      box.removeEventListener('focusin', focus);
    };
  });
</script>

<div
  {hidden}
  class={['parts', more, { tabbed: shown !== undefined }]}
  style:--cols={columns.length}
  style:grid-template-rows={lines.map((l) => `[${l}] auto`).join(' ')}
  bind:this={el}
  role="list"
  aria-label={label}
>
  <div class="heads">
    {#if !bare}<span class="name-head" style:grid-row="name">{@render nameHead?.()}</span>{/if}
    {#each rows as r (r.id)}
      <button
        type="button"
        class="ghost col-head"
        style:grid-row={r.headAt ?? r.id}
        aria-expanded={!r.shut}
        aria-label="{r.label}: {r.shut ? 'open the row' : 'shut the row to its summary'}"
        onclick={() => ontoggle(r.id)}
      >
        <Icon name={r.icon} size="1em" />{r.label}<span class="fold" aria-hidden="true">{r.shut ? '▸' : '▾'}</span>
      </button>
    {/each}
  </div>
  {@render across?.(span)}
  {#each columns as c, i (c.id)}
    <div class={['part', c.class, { chosen: c.chosen, away: shown !== undefined && shown !== c.id }]} role="listitem" style:--part={c.colour} {...c.data}>
      {#if !bare}<span class={['head', mark?.(c, 'name').class]} style:grid-row="name" style:grid-column={span(i, i)}>{@render name(c)}</span>{/if}
      {#each rows as r (r.id)}
        {@const m = mark?.(c, r.id)}
        <span
          class={['col', r.id, m?.class, { folded: r.shut, worked: worked === r.id }]}
          style:grid-row={r.id}
          style:grid-column={span(i, i)}
          role={m?.label ? 'group' : undefined}
          aria-label={m?.label}
          data-cell-row={r.id}
          data-cell-of={c.id}
        >
          {@render cell(c, r.id)}
        </span>
      {/each}
    </div>
  {/each}
</div>

<style>
  .parts {
    display: grid;
    grid-template-columns: 6.5rem repeat(var(--cols, 1), minmax(9.5rem, 1fr));
    column-gap: 0.35rem;
    overflow-x: auto;
  }
  /* (its own display would show it hidden) */
  .parts[hidden] {
    display: none;
  }
  .parts.tabbed {
    grid-template-columns: 5.2rem minmax(0, 1fr);
  }
  .heads,
  .part {
    display: contents;
  }
  .heads {
    font-size: 0.7rem;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--soft);
  }
  .heads > * {
    grid-column: 1;
    align-self: stretch;
    display: flex;
    align-items: flex-start;
    gap: 0.3rem;
    padding: 0.4rem 0.2rem;
    border-top: 1px solid var(--line);
  }
  .heads > .name-head {
    flex-direction: column;
    border-top: 0;
  }
  .heads > .col-head {
    justify-content: flex-start;
    text-align: left;
    border: 0;
    background: none;
    font: inherit;
    letter-spacing: inherit;
    text-transform: inherit;
    color: inherit;
    cursor: pointer;
  }
  .fold {
    margin-left: 0.2rem;
  }
  /* a column: its cells one strip down the rows, its spine in its colour */
  .part > * {
    display: flex;
    align-items: center;
    align-self: stretch;
    align-content: flex-start;
    min-width: 0;
    padding: 0.35rem 0.5rem;
    border-top: 1px solid var(--line);
    border-left: 3px solid color-mix(in srgb, var(--part) 35%, transparent);
    background: var(--raise);
    transition: background 0.12s;
  }
  .part > .head {
    gap: 0.2rem;
  }
  .part > .col {
    flex-wrap: wrap;
    gap: 0.3rem;
  }
  .part > :first-child {
    border-top: 0;
    border-radius: var(--radius) var(--radius) 0 0;
  }
  .part > :last-child {
    border-radius: 0 0 var(--radius) var(--radius);
  }
  .part.chosen > * {
    border-left-color: var(--part);
    background: color-mix(in srgb, var(--part) 9%, var(--raise));
  }
  .part.away > * {
    display: none;
  }
  /* the cell worked in, lit on the column chosen */
  .part.chosen > .worked {
    border-radius: var(--radius);
    background: color-mix(in srgb, var(--part) 7%, transparent);
    box-shadow: 0 0 0 1px color-mix(in srgb, var(--part) 35%, transparent);
  }
</style>
