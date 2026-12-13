<script lang="ts">
  // A list's filters in one bar (cell-universe decision 165): a search, then a row of chips for each facet, each with
  // how many items pressing it would show, a value at 0 faded but still pressable once picked; what is shown of how
  // many, and Clear where anything is picked. The caller counts with `facets.ts` and keeps what is picked.
  import Chip from './Chip.svelte';
  import { toggled, type FacetShown, type Picked } from './facets';

  let {
    facets,
    picked = $bindable({}),
    query = $bindable(''),
    shown,
    total,
    label = 'Filter',
    noun = 'items',
    name = (_facet: string, value: string) => value,
  }: {
    facets: readonly FacetShown[];
    picked?: Picked;
    query?: string;
    /** How many the filters let through, and of how many. */
    shown: number;
    total: number;
    label?: string;
    noun?: string;
    /** A value's word on its chip, where its value is not it. */
    name?: (facet: string, value: string) => string;
  } = $props();

  const any = $derived(query.trim() !== '' || Object.values(picked).some((v) => v.length > 0));
</script>

<div class="cell-ui-facets" role="search" aria-label={label}>
  <div class="top">
    <input type="search" placeholder="Search {total} {noun}" aria-label="Search {noun}" bind:value={query} />
    <span class="n">{any ? `${shown} of ${total}` : `${total}`}</span>
    {#if any}<button type="button" class="ghost small" onclick={() => ((picked = {}), (query = ''))}>Clear</button>{/if}
  </div>
  {#each facets as f (f.id)}
    {#if f.values.length > 1 || f.values.some((v) => v.picked)}
      <div class="facet" role="group" aria-label={f.label}>
        <span class="label">{f.label}</span>
        <span class="chips">
          {#each f.values as v (v.value)}
            <span class="chip" class:none={v.count === 0 && !v.picked}>
              <Chip pressed={v.picked} count={v.count} onclick={() => (picked = toggled(picked, f.id, v.value))}>{name(f.id, v.value)}</Chip>
            </span>
          {/each}
        </span>
      </div>
    {/if}
  {/each}
</div>

<style>
  .cell-ui-facets {
    display: flex;
    flex-direction: column;
    gap: var(--cell-ui-space-2);
  }
  .top {
    display: flex;
    align-items: center;
    gap: var(--cell-ui-space-2);
  }
  .top input {
    flex: 1 1 12rem;
    max-width: 24rem;
  }
  .n {
    color: var(--cell-ui-faint);
    font: 0.75rem var(--cell-ui-mono);
    font-variant-numeric: tabular-nums;
  }
  .facet {
    display: flex;
    align-items: baseline;
    gap: var(--cell-ui-space-2);
  }
  .label {
    flex: 0 0 4.5rem;
    color: var(--cell-ui-soft);
    font-size: 0.78rem;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--cell-ui-space-1);
    min-width: 0;
  }
  .none {
    opacity: 0.45;
  }
</style>
