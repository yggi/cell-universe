<script lang="ts">
  // What the library has for a device of cells (decision 219), beside what it holds: its instruments of cells, each with
  // where it is on the device or whether it fits, weighed as it would be sent, and its plays; one loaded goes to the slot
  // of its own name, else an empty one, asked first (decision 192).
  import { Section, Segmented, Table, type TableColumn } from '@yggi/cell-ui/ui';
  import { untrack } from 'svelte';
  import { isItem, isPerformancePage, pieceName, type DevicePage, type ItemPage, type LibraryPage } from '../../../core';
  import Rest from '../../blocks/ForIt.svelte';
  import { devices } from '../../devices.svelte';
  import { isCellsInstrument } from '../../instrument.svelte';
  import { everyPage } from '../../remotes.svelte';
  import { pageHref } from '../../route.svelte';
  import { fits } from './fits.svelte';
  import { kb } from './held';
  import { sendPlay } from './plays';
  import { slots, takesOf } from './slots.svelte';

  let { page }: { page: DevicePage } = $props();
  const takes = $derived(takesOf(page)!);
  const online = $derived(!!devices.foundFor(page));
  const now = $derived(slots.of(page));

  let kind = $state<'instruments' | 'plays'>('instruments');
  let find = $state('');
  let every = $state(false);
  /** How many are listed, and weighed, before the rest are asked for. */
  const FIRST = 12;
  const instrument = (p: LibraryPage) => isItem(p as ItemPage) && isCellsInstrument(p as ItemPage);
  const loadable = (p: LibraryPage) => instrument(p) || (!!takes.wholes && isPerformancePage(p));
  const all = $derived(
    everyPage()
      .filter((p) => (kind === 'plays' ? isPerformancePage(p) : instrument(p)))
      .sort((a, b) => a.title.localeCompare(b.title)),
  );
  const words = $derived(find.toLowerCase().split(/\s+/).filter(Boolean));
  const found = $derived(all.filter((p) => words.every((w) => `${p.title} ${p.tags.join(' ')}`.toLowerCase().includes(w))));
  const listed = $derived(every ? found : found.slice(0, FIRST));
  $effect(() => {
    if (kind !== 'instruments') return;
    const items = listed as ItemPage[];
    untrack(() => fits.weigh(items));
  });

  const COLUMNS = $derived<readonly TableColumn[]>([
    { id: 'name', label: kind === 'plays' ? 'Play' : 'Instrument' },
    { id: 'fits', label: 'Fits' },
    { id: 'load', label: 'Load', quiet: true, align: 'end', width: '5rem' },
  ]);
  /** The slot that holds one of its name. */
  const there = (p: LibraryPage) => (kind === 'plays' ? now.plays : now.slots)?.find((s) => s.name === pieceName(p.title));
  const fit = (p: LibraryPage) => (kind === 'plays' ? undefined : fits.of(p as ItemPage, takes));
  const load = (p: LibraryPage) => void (kind === 'plays' ? sendPlay(page, p) : slots.send(page, p as ItemPage));
</script>

<section class="for" aria-label="To load">
  <Section title="In the library" count={all.length} level={3}>
    <div class="in">
      <div class="bar">
        {#if takes.wholes}
          <Segmented
            small
            label="What to load"
            value={kind}
            onchange={(v) => ((kind = v as typeof kind), (every = false))}
            options={[
              { value: 'instruments', label: 'Instruments' },
              { value: 'plays', label: 'Plays' },
            ]}
          />
        {/if}
        <input type="search" aria-label="Find one to load" placeholder={kind === 'plays' ? 'Find a play…' : 'Find an instrument of cells…'} bind:value={find} />
      </div>
      <Table
        label={kind === 'plays' ? 'Plays to load' : 'Instruments to load'}
        compact
        columns={COLUMNS}
        rows={listed}
        key={(p) => p.name}
        empty={all.length ? 'None of that name.' : kind === 'plays' ? 'The library has no play yet.' : 'The library has no instrument of cells yet: the seed brings some.'}
      >
        {#snippet cell(p: LibraryPage, c)}
          {@const f = fit(p)}
          {#if c.id === 'name'}<a href={pageHref(p)}>{p.title}</a>
          {:else if c.id === 'fits'}
            {@const at = there(p)}
            <span class="soft">
              {#if at}on it, slot {at.slot}
              {:else if !f}{kind === 'plays' ? 'said as it is loaded' : '…'}
              {:else if 'problem' in f}no: {f.problem}
              {:else if now.room && f.size > now.room.largest}no: {kb(f.size)}, and a slot holds {kb(now.room.largest)}
              {:else}{kb(f.size)}{/if}
            </span>
          {:else}<button type="button" class="small" aria-label="Load {p.title}" disabled={!online || !!now.busy || (!!f && 'problem' in f)} onclick={() => load(p)}>
              Load
            </button>{/if}
        {/snippet}
      </Table>
      {#if found.length > listed.length}<button type="button" class="ghost small more" onclick={() => (every = true)}>{found.length - listed.length} more</button>{/if}
      <p class="soft">Loaded to the slot of its own name, or an empty one. What a slot held is kept in the library first.</p>
    </div>
  </Section>
  <Rest {page} but={loadable} title="Also for it" />
</section>

<style>
  .for,
  .in {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    min-width: 0;
  }
  .bar {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
    align-items: center;
  }
  .bar input {
    flex: 1;
    min-width: 10rem;
  }
  .more {
    align-self: start;
  }
  p {
    margin: 0;
  }
  .soft {
    color: var(--soft);
    font-size: 0.85rem;
  }
</style>
