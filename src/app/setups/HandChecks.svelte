<script lang="ts">
  // What a setup needs set by hand on its devices (decision 153, on Use › Settings): each menu setting along its clock's
  // path, behind the jack modes it uses and in its loads' presets, what it needs and how it stands now: held (read so),
  // said, differs, or unchecked while only the factory's value is assumed. Checked here one by one: "It is" says the
  // value it needs, or another said; kept in the device's state as said, and in its history, for a problem looked into later.
  import { handChecks, knownWords, neededValue, valueWords, type DevicePage, type HandCheck, type SetupPage } from '../../core';
  import Table from '../../ui/Table.svelte';
  import Dot from '../../ui/Dot.svelte';
  import type { Tone } from '../../ui/tone';
  import SayValue from '../device/SayValue.svelte';
  import { pageHref, tierHref } from '../route.svelte';
  import { setups } from '../setups.svelte';
  import { states } from '../states.svelte';
  import { tableState } from './tables.svelte';

  let { page }: { page: SetupPage } = $props();
  const now = $derived(tableState(page));
  const lines = $derived(handChecks(now.graph, page.clock, (d) => states.of({ name: d }), setups.plans(page)));
  const left = $derived(lines.filter((l) => l.verdict === 'unchecked' || l.verdict === 'differs').length);
  const TONE: Record<HandCheck['verdict'], Tone> = { held: 'ok', said: 'on', differs: 'warn', unchecked: 'look' };
  const WORDS: Record<HandCheck['verdict'], string> = { held: 'read so', said: 'said so', differs: 'set otherwise', unchecked: 'to check' };
  const COLUMNS = [
    { id: 'mark', label: 'How it stands', width: '1%', quiet: true },
    { id: 'what', label: 'Setting', width: '15rem' },
    { id: 'needs', label: 'Needs', width: '9rem' },
    { id: 'why', label: 'Why' },
    { id: 'known', label: 'Known', width: '13rem' },
    { id: 'check', label: 'Check', width: '13rem', align: 'end' as const },
  ];
  const deviceOf = (l: HandCheck): DevicePage | undefined => now.graph.nodes.find((n) => n.id === l.device)?.device;
</script>

{#snippet cell(l: HandCheck, c: { id: string })}
  {@const device = deviceOf(l)}
  {#if c.id === 'mark'}<Dot tone={TONE[l.verdict]} title={WORDS[l.verdict]} />
  {:else if c.id === 'what'}
    {#if device}<a href={pageHref(device)}>{l.title}</a>{:else}{l.title}{/if} · {l.parameter.name}
    <span class="soft small where">{l.where}</span>
  {:else if c.id === 'needs'}{l.needsWords}
  {:else if c.id === 'why'}<span class="soft">{l.why.join('; ')}</span>
  {:else if c.id === 'known'}
    {#if l.known}{valueWords(l.parameter, l.known.value)} <span class="soft small">{knownWords(l.known)}</span>{:else}<span class="soft">not known</span>{/if}
  {:else if device}
    <span class="acts">
      {#if l.verdict !== 'held' && l.verdict !== 'said'}
        <button type="button" onclick={() => states.know(device, { [l.parameter.id]: neededValue(l) }, 'said')}>It is</button>
      {/if}
      <SayValue page={device} parameter={l.parameter} label="What {l.title}'s {l.parameter.name} is set to" />
    </span>
  {/if}
{/snippet}

{#if lines.length}
  <h3 class="label">Set by hand on the devices</h3>
  <p class="soft small">
    {left ? `${left} of ${lines.length} to check on the devices themselves` : lines.length === 1 ? 'Checked' : `All ${lines.length} checked`}: nothing here sends or hears them.
    What you say is kept in each device's state, and its history keeps it for later. Each device's own are on its
    {#if lines[0] && deviceOf(lines[0])}<a href={tierHref(deviceOf(lines[0])!, 'edit/menus')}>Edit › Settings</a>{:else}Edit › Settings{/if}.
  </p>
  <Table columns={COLUMNS} rows={lines} key={(l) => `${l.device}:${l.parameter.id}`} {cell} label="What {page.title} needs set by hand" />
{/if}

<style>
  h3 {
    margin: 0.4rem 0 0;
  }
  p {
    margin: 0;
  }
  .small {
    font-size: 0.8rem;
  }
  .where {
    display: block;
  }
  .acts {
    display: inline-flex;
    gap: 0.35rem;
    align-items: center;
  }
</style>
