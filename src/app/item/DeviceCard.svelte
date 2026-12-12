<script lang="ts">
  // A device as a card (decision 081, after 072): whether it is there, what it is, the port it speaks by and its other
  // ones by their labels, a choice of which where several share a name, its audio, its firmware, what it can do, when it
  // was read and what it said. A device found and not yet added is drawn the same, its action the place's (`trail`). The
  // same device in a line is `DevicePill`; both read `device.ts`.
  import type { Snippet } from 'svelte';
  import type { AudioFound, DevicePage, Found } from '../../core';
  import ActionBar from '../ActionBar.svelte';
  import Readout from '../blocks/Readout.svelte';
  import { devices } from '../devices.svelte';
  import { askFirmware } from '../pages.svelte';
  import { hrefOf } from '../route.svelte';
  import { deviceAtAGlance } from './device';
  import DeviceIcon from './DeviceIcon.svelte';
  import Icon from '../Icon.svelte';
  import { toolHrefs, toolLinks } from './device-tools';

  let {
    page,
    found,
    trail,
    head = true,
  }: {
    page?: DevicePage;
    found?: { midi?: Found; audio?: AudioFound };
    trail?: Snippet;
    /** Its own head: none on its page, whose head is the page's. */ head?: boolean;
  } = $props();
  const d = $derived(deviceAtAGlance(page, found));
  const holding = $derived(page ? devices.holdingOf(page) : null);
  // its tools in its head, each a link to its part of the page (decision 146); on its page, its look's parts open them
  const tools = $derived(page && head ? toolLinks(page) : []);
  const opens = $derived(page && !head ? toolHrefs(page) : undefined);
  const problems = $derived(page ? (devices.live[page.name]?.state.problems ?? []) : []);
  const ROLE: Readonly<Record<string, string>> = { speaks: 'speaks', jacks: 'jacks', editor: 'editor', more: 'also', other: 'other' };
</script>

<article class="device" class:on={d.online} aria-label={d.title}>
  {#if head}<header>
      <DeviceIcon driver={d.driver} {page} found={d.midi} online={d.online} reading={d.reading} height={52} />
      <div class="name">
        <h3>
          {#if page}<a href={hrefOf('devices', page.name)}>{d.title}</a>{:else}{d.title}{/if}
        </h3>
        <p class="what">{d.what}</p>
      </div>
      {#if tools.length}<nav class="tools" aria-label="Its tools">
          {#each tools as t (t.id)}<a class="tool" href={t.href} title={t.label} aria-label={t.label}>
              {#if t.icon}<Icon name={t.icon} size="0.95em" />{:else}{t.label.slice(0, 1)}{/if}
            </a>{/each}
        </nav>{/if}
      {#if trail}{@render trail()}{:else if page}<ActionBar subject={{ type: 'page', page }} only={['primary']} keys={false} />{/if}
    </header>{/if}

  <div class="body">
    {#if !head}<DeviceIcon driver={d.driver} {page} found={d.midi} online={d.online} reading={d.reading} height={84} {opens} />{/if}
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
        {#if d.speaks && page}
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
            {#if page}<button class="ghost small" onclick={() => askFirmware(page, d.releases)}>Say…</button>{/if}
          {:else}<span class="mono">{d.firmware}</span> <span class="soft">assumed</span>{/if}
        </dd>{/if}
      {#if d.can.all}<dt>Can</dt>
        <dd title={d.can.list}>
          <span class="num">{d.can.done}</span> of <span class="num">{d.can.all}</span> things its driver lists{#if d.read}<span class="soft"> · {d.read}</span>{/if}
        </dd>{/if}
    </dl>
  </div>
  {#if holding?.facts.length}<Readout facts={holding.facts} small />{/if}
  {#if problems.length}<p class="warn small">{problems.join('; ')}</p>{/if}
</article>

<style>
  .device {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    min-width: 0;
  }
  header {
    display: flex;
    gap: 0.7rem;
    align-items: center;
  }
  .name {
    flex: 1;
    min-width: 0;
  }
  .tools {
    display: flex;
    gap: 0.2rem;
  }
  .tool {
    display: inline-grid;
    place-items: center;
    width: 1.8rem;
    height: 1.8rem;
    border-radius: 0.4rem;
    color: var(--soft);
    text-decoration: none;
  }
  .tool:hover {
    color: var(--text);
    background: color-mix(in srgb, var(--text) 8%, transparent);
  }
  h3 {
    margin: 0;
    font-size: 1.05rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  h3 a {
    color: var(--text);
    text-decoration: none;
  }
  h3 a:hover {
    text-decoration: underline;
  }
  .what {
    margin: 0;
    color: var(--soft);
    font-size: 0.85rem;
  }
  header + .body {
    padding-top: 0.7rem;
    border-top: 1px solid var(--line);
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
