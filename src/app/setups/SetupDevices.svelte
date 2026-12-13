<script lang="ts">
  // A setup's devices as a table (decisions 152 and 156, Devices): each of the setup's, then each online it leaves out,
  // then each other device page; whether it is in it (a toggle with an Undo, its routes, loads and modes going with it,
  // as the matrix's, decision 106), how it stands, online, its page, its roles and the jacks a route takes.
  import { deviceRows, driverOf, ROLE_WORDS, type DeviceRow, type SetupPage } from '../../core';
  import Dot from '../../ui/Dot.svelte';
  import Table from '../../ui/Table.svelte';
  import type { Tone } from '../../ui/tone';
  import { devices } from '../devices.svelte';
  import DeviceIcon from '../item/DeviceIcon.svelte';
  import { hrefOf } from '../route.svelte';
  import { session } from '../session.svelte';
  import { setups } from '../setups.svelte';
  import FromLayer from './FromLayer.svelte';
  import SetupAbsent from './SetupAbsent.svelte';
  import { isKept } from '../host-page';
  import TierCheck from './TierCheck.svelte';
  import { tableState } from './tables.svelte';

  let { page }: { page: SetupPage } = $props();
  const now = $derived(tableState(page));
  const rows = $derived(deviceRows(page, now.graph, devices.pages(), now.online, driverOf));

  const STANDING: Record<DeviceRow['standing'], { tone: Tone; words: string }> = {
    here: { tone: 'on', words: 'in it, here' },
    away: { tone: 'warn', words: 'in it, away' },
    outside: { tone: 'look', words: 'here, left out' },
    idle: { tone: 'off', words: 'neither' },
  };
  const COLUMNS = [
    { id: 'in', label: 'In it', width: '4.5rem', align: 'center' as const },
    { id: 'title', label: 'Device' },
    { id: 'standing', label: 'Stands', width: '9rem' },
    { id: 'online', label: 'Online', width: '5rem', align: 'center' as const },
    { id: 'declared', label: 'Page', width: '5rem', align: 'center' as const },
    { id: 'roles', label: 'Roles', width: '16rem' },
    { id: 'jacks', label: 'Jacks used', width: '6.5rem', align: 'end' as const },
  ];
  function toggle(r: DeviceRow, on: boolean) {
    const names = on ? [...page.devices, r.name] : page.devices.filter((n) => n !== r.name);
    void setups.patchChanged(page, { devices: names });
  }
  const away = $derived(rows.filter((r) => r.standing === 'away'));
</script>

{#snippet cell(r: DeviceRow, c: { id: string })}
  {#if c.id === 'in'}
    <input
      type="checkbox"
      checked={r.inSetup}
      disabled={session.busy || (!r.inSetup && !r.declared) || (r.inSetup && !!setups.from(page, 'devices', r.name))}
      aria-label="{r.title} in {page.title}"
      onchange={(e) => toggle(r, e.currentTarget.checked)}
    />
  {:else if c.id === 'title'}
    <span class="row">
      {#if r.driver}<DeviceIcon driver={r.driver} online={r.online} height={18} />{/if}{#if r.declared}<a href={hrefOf('devices', r.name)}>
          {r.title}
        </a>{:else}{r.title}{/if}<FromLayer {page} of="devices" row={r.name} />
    </span>
  {:else if c.id === 'standing'}<span class="row"><Dot tone={STANDING[r.standing].tone} />{STANDING[r.standing].words}</span>
  {:else if c.id === 'online'}<Dot tone={r.online ? 'on' : 'off'} title={r.online ? 'online' : 'not online'} />
  {:else if c.id === 'declared'}{#if r.declared}<Dot tone="on" title="it has a page" />{:else}<span class="warn" title="The setup names it, and no device page has that name">
        none
      </span>{/if}
  {:else if c.id === 'roles'}<span class="soft">{r.roles.map((x) => ROLE_WORDS[x.role]?.label ?? x.role).join(', ') || '–'}</span>
  {:else}<span class="num">{r.inSetup ? `${r.jacks.used} of ${r.jacks.of}` : '–'}</span>{/if}
{/snippet}

<div class="tab">
  <TierCheck {page} tier="device" says={away.length ? `${away.map((r) => r.title).join(', ')} away` : 'every device of it here'} tone={away.length ? 'look' : 'on'} />
  <Table
    columns={COLUMNS}
    {rows}
    key={(r) => r.name}
    {cell}
    label="{page.title}'s devices"
    empty="No device pages yet: add one on the Devices view."
    group={(r, i) => (i === 0 && r.inSetup ? 'In this setup' : !r.inSetup && (i === 0 || rows[i - 1]!.inSetup) ? 'Not in it' : undefined)}
  />
  <p class="row">
    <a href={hrefOf('devices')}>Add device…</a><span class="soft small">ticking a row takes it in or out, with an Undo; taken out, its routes, loads and modes go with it</span>
  </p>
  {#if isKept(page)}<SetupAbsent {page} />{/if}
</div>

<style>
  .tab {
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
    overflow: auto;
    min-height: 0;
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
