<script lang="ts">
  // What a device of cells holds (decisions 192 and 217), the "On it" of its Edit › Voices: the instruments in its slots and
  // its firmware's own, each with the channels that play it, played on the first by its name; and its whole plays (decision
  // 206), played by it alone. What is sent to it stands beside it (`ForIt.svelte`), what plays now and its knobs on Play.
  import { Section, Table, type TableColumn } from '@yggi/cell-ui/ui';
  import { untrack } from 'svelte';
  import { isItem, playNumber, slotWords, type DevicePage, type ItemPage } from '../../../core';
  import { recallState } from '../../device/recall';
  import { devices } from '../../devices.svelte';
  import { dialogs } from '../../dialogs.svelte';
  import { isCellsInstrument } from '../../instrument.svelte';
  import { tierHref } from '../../route.svelte';
  import { session } from '../../session.svelte';
  import { kb, playedOn, programsHeld, type HeldProgram } from './held';
  import { slots, takesOf } from './slots.svelte';

  let { page }: { page: DevicePage } = $props();
  const takes = $derived(takesOf(page)!);
  const online = $derived(!!devices.foundFor(page));
  const now = $derived(slots.of(page));
  const playing = $derived(now.playing);
  const idle = $derived(online && !now.busy);
  const held = $derived(programsHeld(page));
  const on = $derived(playedOn(page));
  // its whole plays: the one chosen, and whether its clock runs
  const plays = $derived(now.plays ?? []);
  const play = $derived(playing ? playNumber(takes, playing.program) : undefined);
  const running = $derived(play !== undefined && !!playing?.clock?.running);

  // read as it is opened, and as the device comes back
  $effect(() => {
    if (online)
      untrack(async () => {
        await slots.read(page);
        await recallState(page);
      });
  });
  // a program chosen on the unit, or elsewhere here: what plays asked again while the page is looked at
  $effect(() => {
    if (!online) return;
    const t = setInterval(() => !document.hidden && void slots.refresh(page), 2000);
    return () => clearInterval(t);
  });

  const COLUMNS: readonly TableColumn[] = [
    { id: 'name', label: 'Instrument' },
    { id: 'from', label: 'From', width: '8rem' },
    { id: 'on', label: 'Played on', width: '7.5rem' },
    { id: 'acts', label: 'Change', quiet: true, align: 'end', width: '8.5rem' },
  ];
  const channels = (h: HeldProgram) => {
    const n = on.get(h.program) ?? [];
    return n.length ? `channel${n.length > 1 ? 's' : ''} ${n.join(', ')}` : '';
  };
  async function replace(h: HeldProgram) {
    const names = await dialogs.pick({
      title: `What ${slotWords(takes, h.program)} of ${page.title} holds instead of “${h.name}”`,
      fits: (p) => isItem(p as ItemPage) && isCellsInstrument(p as ItemPage),
      confirm: 'Next',
    });
    const item = names?.[0] ? session.library?.pages.get(names[0]) : undefined;
    if (item) await slots.send(page, item as ItemPage, h.program);
  }
</script>

<div class="held">
  {#if !online}<p class="soft">Plug in {page.title} to see what its slots hold.</p>{/if}
  {#if now.problem}<p class="warn">Not read: {now.problem}.</p>{/if}
  {#if now.busy}<p class="soft" role="status">{now.busy}</p>
  {:else if playing?.state === 'refused'}<p class="warn">It can’t play {playing.name || 'what is chosen'}: {playing.why}.</p>{/if}
  <Section title="Instruments" count={held.length} level={3}>
    {#snippet actions()}<a class="soft" href={tierHref(page, 'control/play/voices')}>What each channel plays</a>{/snippet}
    <div role="region" aria-label="Instruments">
      <Table label="Instruments on it" compact columns={COLUMNS} rows={held} key={(h) => String(h.program)}>
        {#snippet cell(h: HeldProgram, c)}
          {#if c.id === 'name'}
            <button type="button" class="name" class:on={on.has(h.program)} disabled={!idle} onclick={() => void slots.choose(page, h.program)} title="Play it on channel 1">
              {h.name}
            </button>
          {:else if c.id === 'from'}<span class="soft">{h.slot ? `slot ${h.program} · ${kb(h.slot.size)}` : 'its firmware'}</span>
          {:else if c.id === 'on'}{channels(h)}
          {:else if h.slot}
            {@const slot = h.slot}
            <span class="acts">
              <button type="button" class="ghost" disabled={!idle} aria-label="Replace {h.name}" onclick={() => void replace(h)}>Replace…</button>
              <button type="button" class="ghost" disabled={!idle} aria-label="Erase {h.name}" onclick={() => void slots.erase(page, slot)}>Erase</button>
            </span>
          {/if}
        {/snippet}
      </Table>
    </div>
    {#if now.slots && now.room}
      <p class="soft">
        {now.slots.length ? '' : 'Its slots are empty. '}{takes.last - takes.first + 1 - now.slots.length} slots free, room for {kb(now.room.free)}.
      </p>
    {/if}
  </Section>
  {#if takes.wholes}
    <Section title="Whole plays" count={plays.length} level={3}>
      {#snippet actions()}
        {#if play !== undefined}
          <button type="button" class="small" disabled={!idle} onclick={() => void slots.stop(page, true)} title="Its channels on their own instruments again">
            Leave the play
          </button>
        {/if}
      {/snippet}
      <ul role="region" aria-label="Plays">
        {#each plays as s (s.slot)}
          {@const n = playNumber(takes, s.slot)}
          {@const sounds = play === n && running}
          <li class:on={play === n}>
            <button
              type="button"
              class="name"
              class:on={play === n}
              disabled={!idle}
              aria-pressed={sounds}
              title={sounds ? 'Stop it' : 'Play it from the start'}
              onclick={() => void (sounds ? slots.stop(page) : slots.choose(page, s.slot))}
            >
              {sounds ? '■' : '▶'}
              {s.name}
            </button>
            <span class="soft">play {n} · {kb(s.size)}</span>
            <button type="button" class="ghost" disabled={!idle} aria-label="Erase {s.name}" onclick={() => void slots.erase(page, s)}>Erase</button>
          </li>
        {:else}
          {#if now.plays}<li class="soft">None yet: a play sent here is played by {page.title} alone, up to {takes.wholes.parts} instruments of cells at once.</li>{/if}
        {/each}
      </ul>
    </Section>
  {/if}
</div>

<style>
  .held {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    min-width: 0;
  }
  p,
  ul {
    margin: 0;
    padding: 0;
  }
  li {
    display: flex;
    gap: 0.6rem;
    align-items: center;
    padding: 0.2rem 0;
  }
  li > .ghost {
    margin-left: auto;
  }
  .name {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .name.on {
    border-color: var(--accent);
    color: var(--accent);
  }
  .acts {
    display: inline-flex;
    gap: 0.2rem;
    white-space: nowrap;
  }
  .soft {
    color: var(--soft);
    font-size: 0.85rem;
  }
  .warn {
    color: var(--warn);
  }
</style>
