<script lang="ts">
  // Pages of recordings as an atlas (decision 101), the lens beside a table: each measured recording where its length
  // and its tone put it, its features measured as it is first shown and kept; a sound tapped is heard and chosen (its
  // line below), twice opened; a region ticked joins the app's one selection (decision 036) and its actions.
  import { isItem, isWav, type LibraryPage } from '../core';
  import Atlas from '../ui/Atlas.svelte';
  import { sourceOf } from '../web/renditions';
  import { pointsOf, RULES, waveOf } from './atlas.svelte';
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
  }: {
    pages: readonly LibraryPage[];
    label?: string;
    /** Whether a region can be ticked. */
    tickable?: boolean;
    /** Whether the ticked pages' bar is drawn here, where the place around it draws none. */
    bar?: boolean;
  } = $props();

  const drawn = $derived(pointsOf(pages));
  const byName = $derived(new Map(pages.map((p) => [p.name, p])));
  let chosen = $state<string | undefined>();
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

<div class="lens">
  {#if bar}<SelectionBar />{/if}
  <div class="stage">
    <Atlas
      points={drawn.points}
      {label}
      rules={RULES}
      ticked={(k) => selection.has(k)}
      {chosen}
      wave={(k) => waveOf(byName.get(k))}
      onchoose={hear}
      onopen={open}
      {...tickable ? { ontick: tick } : {}}
    />
  </div>
  <p class="foot">
    {#if chosenPage}<span class="chosen"><ItemPill page={chosenPage} facts={3} /></span>{/if}
    <span class="soft">
      {#if drawn.measuring}measuring <span class="num">{drawn.measuring}</span> of <span class="num">{drawn.measuring + drawn.points.length}</span> ·{/if}
      {#if drawn.undrawn}<span class="num">{drawn.undrawn}</span> without a WAV to measure ·{/if}
      tap to hear, twice to open, Shift-drag to tick
    </span>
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
</style>
