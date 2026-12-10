<script lang="ts">
  // A page's notes drawn (decisions 035 and 089): its prose, and each fenced block a provider declares by its component;
  // in the layout its frontmatter's `layout:` names, each block in the area its `area=` names, the rest after. As a
  // screen (`fill`) it fills the view with no scroll of its own, and draws only its areas; on a narrow screen the areas
  // stack in the layout's order.
  import { fencedParts, type LibraryPage } from '../core';
  import { areaIn, FENCE_NAMES, fenceOf, layoutOf } from './contrib';
  import Prose from './Prose.svelte';

  let { body, page, mine = false, fill = false }: { body: string; page?: LibraryPage | undefined; mine?: boolean; fill?: boolean } = $props();
  const parts = $derived(fencedParts(body, FENCE_NAMES));
  const layout = $derived(layoutOf(page?.meta.layout));
  const areas = $derived(new Set(layout?.areas.flatMap((r) => r.split(/\s+/)) ?? []));
  const areaOf = (p: (typeof parts)[number]): string => (layout && 'fence' in p ? areaIn(layout, p.args.area) : '');
  const placed = $derived(layout ? parts.filter((p) => areas.has(areaOf(p))) : []);
  const rest = $derived(parts.filter((p) => !placed.includes(p)));
</script>

{#snippet part(p: (typeof parts)[number], inArea: boolean)}
  {#if 'fence' in p}
    {@const f = fenceOf(p.fence)!}
    <f.component text={p.text} args={p.args} k={p.k} {page} {mine} fill={inArea && fill} />
  {:else}
    <Prose text={p.prose} />
  {/if}
{/snippet}

{#if layout}
  <div
    class="laid"
    class:fill
    style:--areas={layout.areas.map((r) => `'${r}'`).join(' ')}
    style:--columns={layout.columns}
    style:--rows={layout.rows}
    style:--stack={layout.stack.map((a) => `'${a}'`).join(' ')}
  >
    {#each placed as p, i (i)}
      <div class="area" style:grid-area={areaOf(p) || undefined}>{@render part(p, true)}</div>
    {/each}
  </div>
  {#if !fill}{#each rest as p, i (i)}{@render part(p, false)}{/each}{/if}
{:else}
  {#each parts as p, i (i)}{@render part(p, false)}{/each}
{/if}

<style>
  .laid {
    display: grid;
    grid-template-areas: var(--areas);
    grid-template-columns: var(--columns);
    grid-template-rows: var(--rows);
    gap: 10px;
    min-height: 0;
  }
  .laid:not(.fill) {
    min-height: 36rem;
  }
  .laid.fill {
    height: 100%;
  }
  .area {
    min-width: 0;
    min-height: 0;
  }
  @media (max-width: 760px) {
    .laid,
    .laid.fill {
      grid-template-areas: var(--stack);
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: none;
      height: auto;
    }
  }
</style>
