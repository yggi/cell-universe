<script lang="ts">
  // One device's share of a setup (decision 156): the routes that touch it and what it loads, in the order they are
  // applied, then the controls bound from it. Drawn folded under its row of the Overview's Grid and on its own sub-page
  // (Devices › the device) alike, so the row's details are what its page shows (rule 7).
  import { loadWords, ofDevice, routeRows, ROUTE_KIND_WORDS, settingRows, type RouteRow, type RouteState, type SettingRow, type SetupPage } from '../../core';
  import { Dot, Table, type Tone } from '@yggi/cell-ui/ui';
  import { tierHref } from '../route.svelte';
  import { ccNamed, channelOf } from '../names.svelte';
  import { setups } from '../setups.svelte';
  import { tableState } from './tables.svelte';

  let { page, device, compact = false }: { page: SetupPage; device: string; compact?: boolean } = $props();
  const now = $derived(tableState(page));
  const mine = $derived(
    ofDevice(
      device,
      routeRows(now.shown, now.wireState, now.foundKeys),
      settingRows(setups.plans(page), [], (p) => loadWords(p, setups.title(p.device))),
    ),
  );
  const controls = $derived((page.controls ?? []).filter((c) => c.from === device));
  const TONE: Record<RouteState, Tone> = { heard: 'ok', declared: 'on', failed: 'warn', missing: 'warn', found: 'look' };
  const ROUTES = [
    { id: 'state', label: 'State', width: '7rem' },
    { id: 'kind', label: 'Kind', width: '7rem' },
    { id: 'from', label: 'From' },
    { id: 'to', label: 'To' },
    { id: 'carries', label: 'Carries', width: '12rem' },
  ];
  const SETTINGS = [
    { id: 'n', label: '#', width: '2.5rem', align: 'end' as const },
    { id: 'part', label: 'Part', width: '9rem' },
    { id: 'says', label: 'What it does' },
  ];
  const order = (s: SettingRow) => (s.plan ? setups.plans(page).indexOf(s.plan) + 1 : '');
</script>

{#snippet routeCell(r: RouteRow, c: { id: string })}
  {#if c.id === 'state'}<span class="state" data-wire={r.key} data-state={r.state}><Dot tone={TONE[r.state]} />{r.state}</span>
  {:else if c.id === 'kind'}{ROUTE_KIND_WORDS[r.kind]}{#if r.splitter}<span class="soft" title="One cable with {r.splitter.plugs} plugs"> splitter</span>{/if}
  {:else if c.id === 'from'}{setups.title(r.from)}{#if r.out && r.kind !== 'usb'}<span class="soft"> · {r.out}</span>{/if}
  {:else if c.id === 'to'}{setups.title(r.to)}{#if r.in && r.kind !== 'usb'}<span class="soft"> · {r.in}</span>{/if}
  {:else}<span class="soft">{r.carries ?? r.channels ?? ''}</span>{/if}
{/snippet}
{#snippet settingCell(s: SettingRow, c: { id: string })}
  {#if c.id === 'n'}<span class="num">{order(s)}</span>
  {:else if c.id === 'part'}{s.part ?? 'the device'}
  {:else}<span class:warn={s.problems.length > 0}>{s.says}</span>{/if}
{/snippet}

<div class="details" class:compact>
  <h3 class="label">Cables</h3>
  {#if mine.routes.length}
    <Table columns={ROUTES} rows={mine.routes} key={(r) => r.key} cell={routeCell} label="Its cables in {page.title}" compact />
  {:else}<p class="soft">No cable of {page.title} touches it. <a href={tierHref(page, 'cables')}>Cables</a></p>{/if}
  <h3 class="label">Settings, in the order they are applied</h3>
  {#if mine.settings.length}
    <Table columns={SETTINGS} rows={mine.settings} key={(s) => s.key} cell={settingCell} label="Its settings in {page.title}" compact />
  {:else}<p class="soft">It loads nothing for {page.title}. <a href={tierHref(page, 'settings')}>Settings</a></p>{/if}
  {#if !compact}
    <h3 class="label">Controls</h3>
    {#if controls.length}
      <ul class="controls">
        {#each controls as c (`${c.channel}:${c.cc}`)}<li>
            {ccNamed(c.from, c) ?? `CC ${c.cc}`} on {channelOf(c.from, c.channel)} turns {setups.title(c.to)}{c.voice ? ` · ${c.voice}` : ''}’s {c.knob}
          </li>{/each}
      </ul>
    {:else}<p class="soft">None bound from it. <a href={tierHref(page, 'settings/controls')}>Controls</a></p>{/if}
  {/if}
</div>

<style>
  .details {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }
  h3 {
    margin: 0.5rem 0 0;
  }
  .details.compact h3 {
    margin-top: 0.3rem;
  }
  p {
    margin: 0;
  }
  .state {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
  }
  .warn {
    color: var(--warn);
  }
  .controls {
    margin: 0;
    padding-left: 1.1rem;
  }
</style>
