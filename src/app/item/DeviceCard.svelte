<script lang="ts">
  // A device's card on its page (decision 081, after 072), under the page's head: its look whose parts open its tools
  // (decision 146), the port it speaks by and its other ones by their labels, a choice of which where several share a
  // name, its audio, its firmware, what it can do, when it was read and what it said. The same device on the devices
  // view is `DeviceFold` (decision 158), in a line `DevicePill`; all read `device.ts`.
  import { driverOf, type DevicePage } from '../../core';
  import Readout from '../blocks/Readout.svelte';
  import { devices } from '../devices.svelte';
  import { askFirmware } from '../pages.svelte';
  import { deviceAtAGlance } from './device';
  import DeviceIcon from './DeviceIcon.svelte';
  import { toolHrefs } from './device-tools';

  let { page }: { page: DevicePage } = $props();
  const d = $derived(deviceAtAGlance(page));
  const holding = $derived(devices.holdingOf(page));
  // what its read said, its templates counted left out: they are Edit › MIDI › Templates', its Control card's link
  const facts = $derived((holding?.facts ?? []).filter(([label]) => label !== driverOf(page.driver)?.templates?.label));
  // its look's parts open its tools (decision 146)
  const opens = $derived(toolHrefs(page));
  const problems = $derived(devices.live[page.name]?.state.problems ?? []);
  const ROLE: Readonly<Record<string, string>> = { speaks: 'speaks', jacks: 'jacks', editor: 'editor', more: 'also', other: 'other' };
</script>

<article class="device" class:on={d.online} aria-label={d.title}>
  <div class="body">
    <DeviceIcon driver={d.driver} {page} found={d.midi} online={d.online} reading={d.reading} height={84} {opens} />
    <dl>
      <dt>Where</dt>
      <dd>
        {#if d.ports.length}
          {#each d.ports as p (p.role + p.label)}
            <span class="chip cell-ui-chip" class:main={p.role === 'speaks'} title="{p.about} · {p.ways}">
              <span class="role">{ROLE[p.role] ?? p.role}</span>
              {p.label}<span class="ways">{p.ways}</span>
            </span>
          {/each}
        {:else}<span class="soft">{d.where}</span>{/if}
        {#if d.speaks}
          <label class="via" title="Which of its ports of one name it is spoken to and heard by, kept in this browser">
            speaks by
            <select value={d.speaks.n} onchange={(e) => devices.speakVia(page, Number((e.currentTarget as HTMLSelectElement).value))}>
              {#each Array.from({ length: d.speaks.of }, (_, i) => i + 1) as n (n)}<option value={n}>#{n}</option>{/each}
            </select>
          </label>
        {/if}
      </dd>
      {#if d.audio}<dt>Audio</dt>
        <dd><span class="chip cell-ui-chip">{d.audio}</span></dd>{/if}
      {#if d.firmware}<dt>Firmware</dt>
        <dd class="firmware" title="What it can do is its hardware and the firmware it runs (decision 077). Its features: {d.firmware}">
          {#if d.runs}<span class="mono">{d.runs.release}</span> <span class="soft">{d.runs.how}</span>{#if d.runs.note}<span class="warn small"> · {d.runs.note}</span>{/if}
            <button class="ghost small" onclick={() => askFirmware(page, d.releases)}>Say…</button>
          {:else}<span class="mono">{d.firmware}</span> <span class="soft">assumed</span>{/if}
        </dd>{/if}
      {#if d.can.all}<dt>Can</dt>
        <dd title={d.can.list}>
          <span class="num">{d.can.done}</span> of <span class="num">{d.can.all}</span> things its driver lists{#if d.read}<span class="soft"> · {d.read}</span>{/if}
        </dd>{/if}
    </dl>
  </div>
  {#if facts.length}<Readout {facts} small />{/if}
  {#if problems.length}<p class="warn small">{problems.join('; ')}</p>{/if}
</article>

<style>
  .device {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    min-width: 0;
  }
  .body {
    display: flex;
    gap: 1.2rem;
    align-items: flex-start;
    flex-wrap: wrap;
  }
  .body > dl {
    flex: 1 1 18rem;
  }
  dl {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    gap: 0.45rem 0.9rem;
    margin: 0;
    font-size: 0.85rem;
    align-items: baseline;
  }
  dt {
    font-family: var(--mono);
    font-size: 0.68rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--faint);
  }
  dd {
    margin: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    align-items: center;
    min-width: 0;
  }
  /* a port: mono, its role and its ways faint beside its name, the one it speaks by in the accent */
  .chip {
    font-family: var(--mono);
    font-size: 0.75rem;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .chip.main {
    border-color: var(--accent);
    color: var(--text);
  }
  .role {
    color: var(--faint);
  }
  .chip.main .role {
    color: var(--accent);
  }
  .ways {
    color: var(--faint);
  }
  .via {
    display: inline-flex;
    gap: 0.35rem;
    align-items: center;
    color: var(--soft);
    font-size: 0.78rem;
  }
  .mono {
    font-family: var(--mono);
    font-size: 0.75rem;
  }
  .soft {
    color: var(--soft);
  }
  .warn {
    color: var(--warn);
  }
  .small {
    font-size: 0.85rem;
    margin: 0;
  }
</style>
