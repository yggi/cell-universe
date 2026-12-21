<script lang="ts">
  // What a setup says must be absent (decision 168), under its devices: a device that must not be plugged in, a route
  // that must not be heard; each here and in the way, or away as it should be; a base's said so. Added from the devices
  // and ends the library knows, taken off with an Undo, a base's left to the base.
  import { absenceKey, COMPUTER, isHost, SIGNAL_NAMES, SIGNALS, type SetupAbsence, type SetupPage, type Signal } from '../../core';
  import { Dot, Table } from '@yggi/cell-ui/ui';
  import Icon from '../Icon.svelte';
  import { devices } from '../devices.svelte';
  import { session } from '../session.svelte';
  import { setups } from '../setups.svelte';
  import FromLayer from './FromLayer.svelte';
  import PickList from '../PickList.svelte';
  import { pageChoice } from '../pick.svelte';

  let { page }: { page: SetupPage } = $props();
  const absent = $derived(page.absent ?? []);
  const against = $derived.by(() => {
    void [devices.found, devices.audio, setups.checks];
    return new Set(setups.match(page).against.map(absenceKey));
  });
  const words = (a: SetupAbsence) =>
    'device' in a ? setups.title(a.device) : `${setups.title(a.route.from)} → ${setups.title(a.route.to)}, ${SIGNAL_NAMES[a.route.signal] ?? a.route.signal}`;
  const COLUMNS = [
    { id: 'state', label: 'Now', width: '11rem' },
    { id: 'what', label: 'Must be absent' },
    { id: 'acts', label: 'Actions', width: '1%', quiet: true, align: 'end' as const },
  ];
  // the devices it could say must be away: known, and not among its own
  const others = $derived(devices.pages().filter((d) => !isHost(d.name) && !page.devices.includes(d.name) && !absent.some((a) => 'device' in a && a.device === d.name)));
  const ends = $derived([COMPUTER, ...devices.pages().map((d) => d.name)]);
  const endChoices = $derived(ends.map((e) => ({ value: e, title: setups.title(e) })));
  let device = $state('');
  let from = $state('');
  let to = $state('');
  let signal = $state<Signal>('audio');

  function add(a: SetupAbsence) {
    void setups.setAbsent(page, [...absent, a], `${words(a)} must be absent in ${page.title}.`);
  }
  function remove(a: SetupAbsence) {
    void setups.setAbsent(
      page,
      absent.filter((x) => absenceKey(x) !== absenceKey(a)),
      `${words(a)} may be there in ${page.title} again.`,
    );
  }
</script>

{#snippet cell(a: SetupAbsence, c: { id: string })}
  {@const there = against.has(absenceKey(a))}
  {#if c.id === 'state'}<span class="row">
      <Dot tone={there ? 'warn' : 'ok'} />{there ? ('device' in a ? 'plugged in, in the way' : 'heard, in the way') : 'device' in a ? 'away, as it should be' : 'not heard'}
    </span>
  {:else if c.id === 'what'}{words(a)}<FromLayer {page} of="absent" row={absenceKey(a)} />
  {:else if !setups.from(page, 'absent', absenceKey(a))}
    <button class="ghost mark" title="It may be there again" aria-label="Remove" disabled={session.busy} onclick={() => remove(a)}><Icon name="trash" /></button>
  {/if}
{/snippet}

<section class="absent" aria-label="What must be absent">
  <h3 class="label">Must be absent</h3>
  {#if absent.length}
    <Table columns={COLUMNS} rows={absent} key={absenceKey} {cell} label="What {page.title} says must be absent" />
  {:else}<p class="soft small">Nothing yet: a device that must not be plugged in, or a route that must not be heard, stands against this setup when it is there.</p>{/if}
  <form class="row" onsubmit={(e) => (e.preventDefault(), device && add({ device }), (device = ''))}>
    <PickList
      scope="absent"
      label="A device that must not be plugged in"
      none="A device…"
      value={device}
      choices={others.map((d) => pageChoice(d))}
      onchoose={(v) => (device = v)}
    />
    <button disabled={!device || session.busy}>Must be away</button>
  </form>
  <form class="row" onsubmit={(e) => (e.preventDefault(), from && to && add({ route: { from, to, signal } }))}>
    <select bind:value={signal} aria-label="What the route must not carry">
      {#each SIGNALS as s (s)}<option value={s}>{SIGNAL_NAMES[s]}</option>{/each}
    </select>
    <PickList scope="from" label="Route that must not be heard, from" none="from…" value={from} choices={endChoices} onchoose={(v) => (from = v)} />
    <PickList scope="to" label="Route that must not be heard, to" none="to…" value={to} choices={endChoices} onchoose={(v) => (to = v)} />
    <button disabled={!from || !to || session.busy}>Must not be heard</button>
  </form>
</section>

<style>
  .absent {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    margin: 0;
    flex-wrap: wrap;
  }
  .small {
    font-size: 0.8rem;
  }
</style>
