<script lang="ts">
  // A device's Manage › Settings (decisions 153 and 215): what only its own menus set, which nothing here sends, each where
  // it is set on the device, as it leaves the factory, as known now and how, and as its history last kept it; a read tells the ones its driver can ask for (decision 227), and the person
  // says what each is set to, kept in its state as said (nothing is sent). A setup's Use › Settings checks the ones it needs.
  import { holdsOf, knownWords, valueWords, type DevicePage, type DeviceParameter } from '../../core';
  import { Table, Dot } from '@yggi/cell-ui/ui';
  import { devices } from '../devices.svelte';
  import { parametersOf, states } from '../states.svelte';
  import SayValue from './SayValue.svelte';

  let { page }: { page: DevicePage } = $props();
  const rows = $derived(parametersOf(page).filter((p) => p.address.kind === 'menu'));
  const known = $derived(states.of(page));
  const last = $derived.by(() => {
    const s = devices.lastSnapshot(page);
    return s ? { at: s.taken, values: holdsOf(s).parameters } : undefined;
  });
  const COLUMNS = [
    { id: 'name', label: 'Setting', width: '14rem' },
    { id: 'where', label: 'Set on the device at' },
    { id: 'known', label: 'Known', width: '14rem' },
    { id: 'kept', label: 'Last kept', width: '10rem' },
    { id: 'say', label: 'It is set to', width: '10rem', align: 'end' as const },
  ];
</script>

{#snippet cell(p: DeviceParameter, c: { id: string })}
  {@const k = known.values[p.id]}
  {#if c.id === 'name'}<span title={p.seen}>{p.name}</span>
  {:else if c.id === 'where'}<span class="soft">{p.address.kind === 'menu' ? p.address.where : ''}</span>
  {:else if c.id === 'known'}
    {#if k}<Dot tone={k.how === 'said' ? 'on' : 'ok'} /> {valueWords(p, k.value)} <span class="soft small">{knownWords(k)}</span>
    {:else if p.initial !== undefined}<Dot tone="look" /> {valueWords(p, p.initial)} <span class="soft small">{knownWords({ how: 'assumed' })}</span>
    {:else}<span class="soft">not known</span>{/if}
  {:else if c.id === 'kept'}
    {#if last && last.values[p.id] !== undefined}{valueWords(p, last.values[p.id]!)} <span class="soft small">{last.at.slice(0, 10)}</span>{:else}<span class="soft">–</span>{/if}
  {:else}<SayValue {page} parameter={p} />{/if}
{/snippet}

<section class="settings" aria-label="Its settings">
  <p class="soft">Set only on {page.title} itself: nothing here sends them. What a read of it tells stands as known; say the rest, and setups check against it.</p>
  <Table columns={COLUMNS} {rows} key={(p) => p.id} {cell} label="{page.title}'s settings set on the device" empty="Its driver names no setting of its menus." />
</section>

<style>
  .settings {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }
  p {
    margin: 0;
  }
  .small {
    font-size: 0.8rem;
  }
</style>
