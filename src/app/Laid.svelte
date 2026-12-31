<script lang="ts">
  // A page's notes drawn (decisions 035 and 089): its prose, and each fenced block a provider declares by its component;
  // in the layout its frontmatter's `layout:` names, each block in the area its `area=` names, the rest after, or, in a
  // layout with no areas, as many beside each other as fit (decision 221). As a screen (`fill`) it fills the view with no
  // scroll of its own, and draws only its areas; on a narrow screen the areas stack in the layout's order.
  // A device's block is given the device its lines name, else the one whose page this is, and one place pressed for all of
  // that device's blocks here (decision 221).
  import { blockSays, fencedParts, linkedPage, tierPageOf, type DevicePage, type LibraryPage } from '../core';
  import { areaIn, FENCE_NAMES, fenceOf, flowOf, layoutOf } from './contrib';
  import { Place } from './device/place.svelte';
  import Prose from './Prose.svelte';
  import { session } from './session.svelte';

  let {
    body,
    page,
    device = undefined,
    layout: named = undefined,
    mine = false,
    fill = false,
  }: {
    body: string;
    page?: LibraryPage | undefined;
    /** The device it is a page of, where the page isn't kept. */
    device?: DevicePage | undefined;
    /** Its layout, where its page's frontmatter doesn't say. */
    layout?: string | undefined;
    mine?: boolean;
    fill?: boolean;
  } = $props();
  const parts = $derived(fencedParts(body, FENCE_NAMES));
  const layout = $derived(layoutOf(named ?? page?.meta.layout));
  const flow = $derived(flowOf(named ?? page?.meta.layout));
  const areas = $derived(new Set(layout?.areas.flatMap((r) => r.split(/\s+/)) ?? []));
  const areaOf = (p: (typeof parts)[number]): string => (layout && 'fence' in p ? areaIn(layout, p.args.area) : '');
  const placed = $derived(layout ? parts.filter((p) => areas.has(areaOf(p))) : []);
  const rest = $derived(parts.filter((p) => !placed.includes(p)));

  const pageOf = (n: string) => session.library?.pages.get(n);
  const own = $derived.by((): DevicePage | undefined => {
    if (device || !page) return device;
    if (page.kind === 'device') return page;
    const at = pageOf(tierPageOf(page, pageOf)?.device ?? '');
    return at?.kind === 'device' ? at : undefined;
  });
  const deviceOf = (says: Readonly<Record<string, string>>): DevicePage | undefined => {
    if (!says.device) return own;
    const at = pageOf(linkedPage(says.device) ?? says.device);
    return at?.kind === 'device' ? at : undefined;
  };
  /** The blocks of each device here, by its name: `graph:inside`, `face:chosen`. */
  const beside = $derived.by(() => {
    const by = new Map<string, Set<string>>();
    for (const p of parts) {
      if (!('fence' in p) || !fenceOf(p.fence)?.device) continue;
      const says = blockSays(p.text);
      const name = deviceOf(says)?.name;
      if (name === undefined) continue;
      const of = says.of ?? (p.fence === 'face' ? 'chosen' : p.fence === 'graph' ? 'inside' : '');
      by.set(name, (by.get(name) ?? new Set()).add(`${p.fence}:${of}`));
    }
    return by;
  });
  const NONE: ReadonlySet<string> = new Set();
  const places = new Map<string, Place>();
  const placeOf = (name: string) => places.get(name) ?? places.set(name, new Place()).get(name)!;
  $effect.pre(() => {
    for (const [name, blocks] of beside) placeOf(name).graphed = blocks.has('graph:inside');
  });
  const alone = $derived(parts.length === 1 && !layout && !flow);
</script>

{#snippet part(p: (typeof parts)[number], inArea: boolean)}
  {#if 'fence' in p}
    {@const f = fenceOf(p.fence)!}
    {#if f.device}
      {@const says = blockSays(p.text)}
      {@const of = deviceOf(says)}
      {#if of}{#key of.name}<f.device page={of} {says} place={placeOf(of.name)} beside={beside.get(of.name) ?? NONE} {alone} />{/key}
      {:else}<p class="soft">
          {says.device ? `${says.device} is no device in the library.` : 'It stands on no device’s page: say which in it, '}{#if !says.device}<code>
              device: [[devices/…]]
            </code>.{/if}
        </p>{/if}
    {:else if f.component}
      <f.component text={p.text} args={p.args} k={p.k} {page} {mine} fill={inArea && fill} />
    {/if}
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
{:else if flow}
  <div class="flow" class:cards={flow.cards} style:--least={flow.least}>
    {#each parts as p, i (i)}
      {@const area = 'fence' in p ? p.args.area : 'bare'}
      <div class="one" class:wide={area === 'wide' || area === 'bare'} class:bare={area === 'bare'}>{@render part(p, false)}</div>
    {/each}
  </div>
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
  .flow {
    display: grid;
    gap: 1rem 1.4rem;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, var(--least)), 1fr));
    align-items: start;
  }
  .flow.cards {
    gap: 1rem;
  }
  .one {
    min-width: 0;
  }
  .one.wide {
    grid-column: 1 / -1;
  }
  .cards .one:not(.bare) {
    border: 1px solid var(--line);
    border-radius: 6px;
    padding: 0.7rem 0.9rem;
  }
  /* a block with nothing to say now takes no room */
  .one:not(:has(> *)) {
    display: none;
  }
  p {
    margin: 0;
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
