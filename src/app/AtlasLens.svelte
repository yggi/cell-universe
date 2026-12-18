<script lang="ts">
  // Pages of recordings as an atlas (decision 103), the lens beside a table: each measured recording where its length
  // and its tone put it, its features measured as it is first shown and kept; a sound tapped is heard and chosen (its
  // line below), twice opened; a region ticked joins the app's one selection (decision 036) and its actions. Arranged by
  // sound, as an album or on a device's pads, the arrangement kept in this browser under `keep`. Large on its corner's
  // badge, as every picture is (decision 177).
  import { ARRANGEMENTS, arrangementOf, isItem, isWav, type LibraryPage } from '../core';
  import Atlas from '../ui/Atlas.svelte';
  import Expand from '../ui/Expand.svelte';
  import Choice from '../ui/Choice.svelte';
  import { keepText, keptText } from './kept';
  import { sourceOf } from '../web/renditions';
  import { pointsOf, RULES, shadeOf, waveOf } from './atlas.svelte';
  import { play } from './audio';
  import ItemPill from './item/ItemPill.svelte';
  import { pageHref } from './route.svelte';
  import { selection } from './selection.svelte';
  import SelectionBar from './SelectionBar.svelte';
  import { session } from './session.svelte';

  let {
    pages,
    label = 'Recordings by length and tone',
    tickable = true,
    bar = tickable,
    arrange = 'sound',
    keep,
  }: {
    /** In their order: a crate's, a pack's slots (a gap where one is empty). */
    pages: readonly (LibraryPage | undefined)[];
    label?: string;
    /** The arrangement it starts in (`ARRANGEMENTS`' ids). */
    arrange?: string;
    /** Where the arrangement picked is kept in this browser; none, and it is fixed. */
    keep?: string | undefined;
    /** Whether a region can be ticked. */
    tickable?: boolean;
    /** Whether the ticked pages' bar is drawn here, where the place around it draws none. */
    bar?: boolean;
  } = $props();

  let picked = $state('sound');
  $effect.pre(() => {
    picked = (keep && keptText(`arrange.${keep}`)) || arrange;
  });
  function pick(id: string): void {
    picked = id;
    if (keep) keepText(`arrange.${keep}`, id);
  }
  const options = ARRANGEMENTS.map((a) => ({ value: a.id, label: a.label, hint: a.hint }));
  const arrangement = $derived(arrangementOf(picked));
  const drawn = $derived(pointsOf(pages, arrangement));
  const byName = $derived(new Map(pages.flatMap((p) => (p ? [[p.name, p] as const] : []))));
  let chosen = $state<string | undefined>();
  /** Open large, in the app's one sheet (decision 177). */
  let big = $state(false);
  const chosenPage = $derived(chosen ? byName.get(chosen) : undefined);

  async function hear(name: string): Promise<void> {
    chosen = name;
    const p = byName.get(name);
    if (p && isItem(p) && isWav(p) && session.store) play(await sourceOf(session.store, p), 0, { key: p.name, title: p.title, page: p.name });
  }
  function open(name: string): void {
    const p = byName.get(name);
    if (p) location.hash = pageHref(p).slice(1);
  }
  function tick(names: string[], add: boolean): void {
    if (add) selection.add(names);
    else selection.set(names);
  }
</script>

{#snippet atlas()}
  <Atlas
    points={drawn.points}
    label="{label} · {ARRANGEMENTS.find((a) => a.id === picked)?.label ?? ''}"
    shape={drawn.shape}
    rules={RULES}
    {...arrangement.kind === 'sound' ? {} : { words: null }}
    ticked={(k) => selection.has(k)}
    {chosen}
    wave={(k) => waveOf(byName.get(k))}
    shade={(k) => shadeOf(byName.get(k))}
    onchoose={hear}
    onopen={open}
    {...tickable ? { ontick: tick } : {}}
    busy={drawn.measuring ? { done: drawn.points.length, of: drawn.points.length + drawn.measuring, what: 'Measuring' } : undefined}
  />
{/snippet}

<div class="lens">
  {#if bar}<SelectionBar />{/if}
  <div class="stage">
    <Expand bind:open={big} {label} live fill>
      {#snippet peek()}{@render atlas()}{/snippet}
      {#snippet large()}{@render atlas()}{/snippet}
    </Expand>
  </div>
  <p class="foot">
    {#if chosenPage}<span class="chosen"><ItemPill page={chosenPage} facts={3} /></span>{/if}
    <span class="soft">
      {#if drawn.measuring}measuring <span class="num">{drawn.measuring}</span> of <span class="num">{drawn.measuring + drawn.points.length}</span>, each once, then kept in this
        browser ·{/if}
      {#if drawn.undrawn}<span class="num">{drawn.undrawn}</span> without a WAV to measure ·{/if}
      tap to hear, twice to open, Shift-drag to tick, arrows to step
    </span>
    {#if keep}<span class="arrange"><Choice label="Arrange" {options} bind:value={() => picked, pick} place="up" /></span>{/if}
  </p>
</div>

<style>
  .lens {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    margin-top: 0.6rem;
  }
  .stage {
    height: clamp(22rem, 68vh, 56rem);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    overflow: hidden;
  }
  .foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem 0.8rem;
    margin: 0;
    min-height: 2rem;
    font-size: var(--fs-xs);
  }
  .chosen {
    flex: 1 1 18rem;
    min-width: 0;
  }
  .soft {
    color: var(--faint);
  }
  /* at the right, so its menu opens over the atlas */
  .arrange {
    margin-left: auto;
  }
</style>
