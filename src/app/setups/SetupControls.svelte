<script lang="ts">
  // A setup's controls as a table (decisions 152 and 156, Settings › Controls): each a controller's control change bound to an
  // instrument's knob (decision 129), learned on the instrument's page while the app runs on the setup.
  import { controlTarget, type SetupControl, type SetupPage } from '../../core';
  import Table from '../../ui/Table.svelte';
  import { devices } from '../devices.svelte';
  import { midiLog } from '../midilog.svelte';
  import { setups } from '../setups.svelte';

  let { page }: { page: SetupPage } = $props();
  const rows = $derived(page.controls ?? []);
  const COLUMNS = [
    { id: 'from', label: 'From', width: '14rem' },
    { id: 'cc', label: 'Control', width: '10rem' },
    { id: 'to', label: 'Turns' },
  ];
  // a control by the name its device's page, driver or templates give it (decision 151), else its CC
  const nameOf = (c: SetupControl) => {
    const page = devices.pages().find((p) => p.name === c.from);
    return page ? midiLog.known(page, { kind: 'cc', channel: c.channel, number: c.cc })?.name : undefined;
  };
  const key = (c: SetupControl) => `${c.from}:${c.channel}:${c.cc}:${controlTarget(c)}:${c.knob}`;
</script>

{#snippet cell(c: SetupControl, col: { id: string })}
  {#if col.id === 'from'}{setups.title(c.from)}
  {:else if col.id === 'cc'}{@const named = nameOf(c)}{#if named}{named} <span class="soft num">CC {c.cc} · ch {c.channel}</span>{:else}<span class="num">
        CC {c.cc} · ch {c.channel}
      </span>{/if}
  {:else}{setups.title(c.to)}{c.voice ? ` · ${c.voice}` : ''} <span class="soft">· {c.knob}</span>{/if}
{/snippet}

<div class="tab">
  <Table
    columns={COLUMNS}
    {rows}
    {key}
    {cell}
    label="{page.title}'s controls"
    empty="No controls yet: Learn on an instrument's knob while the app runs on this setup binds one here."
  />
</div>

<style>
  .tab {
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
    overflow: auto;
    min-height: 0;
  }
</style>
