<script lang="ts">
  // A device's instruments of cells (decision 192): what plays now with the knobs it brought, its slots and its firmware's
  // own programs, each chosen in a tap, and an instrument of the library sent to one.
  import { untrack } from 'svelte';
  import { isItem, isPerformancePage, playNumber, type DevicePage, type ItemPage } from '../../../core';
  import { devices } from '../../devices.svelte';
  import { isCellsInstrument } from '../../instrument.svelte';
  import PickList from '../../PickList.svelte';
  import { pageChoice } from '../../pick.svelte';
  import { everyPage } from '../../remotes.svelte';
  import { manifestOf } from './program.svelte';
  import { sendPlay } from './plays';
  import { slots, takesOf } from './slots.svelte';

  let { page }: { page: DevicePage } = $props();
  const takes = $derived(takesOf(page));
  const own = $derived(manifestOf(page)?.engines.find((e) => e.bank === takes?.bank)?.factory ?? []);
  const online = $derived(!!devices.foundFor(page));
  const now = $derived(slots.of(page));
  const held = $derived(now.slots ?? []);
  const playing = $derived(now.playing);
  const instruments = $derived(
    everyPage()
      .filter((p): p is ItemPage => isItem(p as ItemPage) && isCellsInstrument(p as ItemPage))
      .sort((a, b) => a.title.localeCompare(b.title)),
  );
  // its whole plays (decision 206): the one chosen, and whether its clock runs
  const plays = $derived(now.plays ?? []);
  const play = $derived(now.playing && takes ? playNumber(takes, now.playing.program) : undefined);
  const running = $derived(play !== undefined && !!now.playing?.clock?.running);
  const kept = $derived(
    everyPage()
      .filter((p) => isPerformancePage(p))
      .sort((a, b) => a.title.localeCompare(b.title)),
  );
  let whole = $state('');
  let chosen = $state('');
  let to = $state('');
  let refused = $state(false);

  // read as it is opened, and as the device comes back
  $effect(() => {
    if (online) untrack(() => void slots.read(page));
  });
  // a program chosen on the unit, or elsewhere here: what plays asked again while the page is looked at
  $effect(() => {
    if (!online) return;
    const t = setInterval(() => !document.hidden && void slots.refresh(page), 2000);
    return () => clearInterval(t);
  });
  const kb = (n: number) => (n < 1000 ? `${n} B` : `${(n / 1000).toFixed(1)} kB`);
  const send = () => {
    const item = instruments.find((p) => p.name === chosen);
    if (item) void slots.send(page, item, to === '' ? undefined : Number(to)).then((sent) => sent && ((chosen = ''), (to = '')));
  };
</script>

<section class="slots" aria-label="Instruments">
  {#if !takes}
    <p class="soft">{page.title} takes no instruments of cells.</p>
  {:else}
    {#if !online}<p class="soft small">Plug in {page.title} to see what it holds and send it an instrument.</p>{/if}
    {#if now.problem}<p class="warn small">Not read: {now.problem}.</p>{/if}
    {#if playing}
      <div class="now" aria-label="What plays">
        <h3>{playing.state === 'building' ? 'Building the sound…' : playing.name || 'Nothing plays'}</h3>
        {#if playing.state === 'refused'}<p class="warn small">It can’t be played: {playing.why}.</p>{/if}
        {#if playing.state === 'ready' && !playing.knobs.length}<p class="soft small">It has no knobs of its own.</p>{/if}
        <div class="knobs">
          {#each playing.knobs as k (k.nrpn)}
            <label>
              <span>{k.name}</span>
              <input
                type="range"
                min="0"
                max="1"
                step="0.005"
                value={k.value / 16383}
                disabled={!online || !!now.busy}
                oninput={(e) => (refused = !slots.turn(page, k, e.currentTarget.valueAsNumber))}
              />
            </label>
          {/each}
        </div>
        {#if refused}<p class="warn small">Not sent: a change here is past what Settings → Acting on devices allows without asking.</p>{/if}
      </div>
    {/if}
    <form
      onsubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <span class="as-label small">
        Send
        <PickList
          scope="cells-to-device"
          label="An instrument to send"
          disabled={!online || !!now.busy}
          value={chosen}
          none="an instrument of cells…"
          choices={instruments.map((p) => pageChoice(p))}
          onchoose={(v) => (chosen = v ?? '')}
        />
      </span>
      <label class="small">
        to
        <select aria-label="The slot it goes to" bind:value={to} disabled={!online || !!now.busy}>
          <option value="">its own name’s slot, or an empty one</option>
          {#each held as s (s.slot)}<option value={String(s.slot)}>program {s.slot}, replacing {s.name}</option>{/each}
        </select>
      </label>
      <button class="primary" disabled={!online || !chosen || !!now.busy}>{now.busy || 'Send'}</button>
    </form>
    <ul>
      {#each held as s (s.slot)}
        <li class:on={playing?.program === s.slot}>
          <button type="button" class="name" disabled={!online || !!now.busy} onclick={() => void slots.choose(page, s.slot)} title="Play it">{s.name}</button>
          <span class="soft small">program {s.slot} · {kb(s.size)}</span>
          <button type="button" class="small" disabled={!online || !!now.busy} aria-label="Erase {s.name}" onclick={() => void slots.erase(page, s)}>Erase</button>
        </li>
      {:else}
        {#if now.slots}<li class="soft small">Its slots are empty: an instrument sent here stays on it and plays without this app.</li>{/if}
      {/each}
    </ul>
    {#if now.room}<p class="soft small">{takes.last - takes.first + 1 - held.length} slots free, room for {kb(now.room.free)}.</p>{/if}
    {#if takes.wholes}
      <section class="slots" aria-label="Plays">
        <h3>Whole plays</h3>
        <form
          onsubmit={(e) => {
            e.preventDefault();
            const p = kept.find((x) => x.name === whole);
            if (p) void sendPlay(page, p).then((sent) => sent && (whole = ''));
          }}
        >
          <span class="as-label small">
            Send
            <PickList
              scope="plays-to-device"
              label="A play to send"
              disabled={!online || !!now.busy}
              value={whole}
              none="a play…"
              choices={kept.map((p) => pageChoice(p))}
              onchoose={(v) => (whole = v ?? '')}
            />
          </span>
          <button class="primary" aria-label="Send the play" disabled={!online || !whole || !!now.busy}>{now.busy || 'Send'}</button>
          {#if play !== undefined}
            <button type="button" disabled={!online || !!now.busy} onclick={() => void slots.stop(page, true)} title="Its channels on their own instruments again">
              Leave the play
            </button>
          {/if}
        </form>
        <ul>
          {#each plays as s (s.slot)}
            {@const n = playNumber(takes, s.slot)}
            {@const on = play === n && running}
            <li class:on={play === n}>
              <button
                type="button"
                class="name"
                disabled={!online || !!now.busy}
                aria-pressed={on}
                title={on ? 'Stop it' : 'Play it from the start'}
                onclick={() => void (on ? slots.stop(page) : slots.choose(page, s.slot))}
              >
                {on ? '■' : '▶'}
                {s.name}
              </button>
              <span class="soft small">play {n} · {kb(s.size)}</span>
              <button type="button" class="small" disabled={!online || !!now.busy} aria-label="Erase {s.name}" onclick={() => void slots.erase(page, s)}>Erase</button>
            </li>
          {:else}
            {#if now.plays}<li class="soft small">None yet: a play sent here is played by {page.title} alone, up to {takes.wholes.parts} instruments of cells at once.</li>{/if}
          {/each}
        </ul>
      </section>
    {/if}
    <h3>Built in</h3>
    <ul>
      {#each own as name, i (i)}
        <li class:on={playing?.program === i}>
          <button type="button" class="name" disabled={!online || !!now.busy} onclick={() => void slots.choose(page, i)} title="Play it">{name}</button>
          <span class="soft small">program {i}</span>
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .slots {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }
  h3,
  p {
    margin: 0;
  }
  .now {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }
  .knobs {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
    gap: 0.4rem 1rem;
  }
  .knobs label {
    display: flex;
    flex-direction: column;
  }
  form {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 0.8rem;
    align-items: center;
  }
  form label,
  .as-label {
    display: flex;
    gap: 0.4rem;
    align-items: center;
  }
  ul {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(17rem, 1fr));
    gap: 0.3rem 1rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    gap: 0.6rem;
    align-items: center;
  }
  li .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  li.on .name {
    border-color: var(--accent);
    color: var(--accent);
  }
  li button.small {
    margin-left: auto;
  }
  .small {
    font-size: 0.85rem;
  }
  .warn {
    color: var(--warn);
  }
</style>
