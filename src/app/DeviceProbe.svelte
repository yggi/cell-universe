<script lang="ts">
  // A device probed (decision 101): what the person says it is, how it is excited (its own notes, or a tone or another
  // device's note through it), its channel found or given, how many programs and which CCs swept; then what it was
  // heard to do, kept as its profile, and verified against it later.
  import { DEVICE_KINDS, SWEEPABLE, devicePlanProblem, keyOf, noteName, type DeviceKind, type DevicePage, type DevicePlan } from '../core';
  import { deviceProbe, type Exciter } from './device-probe.svelte';
  import { devices } from './devices.svelte';
  import { probe } from './probe.svelte';
  import { hrefOf, route } from './route.svelte';
  import { session } from './session.svelte';
  import ViewHead from './ViewHead.svelte';

  const page = $derived.by(() => {
    const p = route.page ? session.library?.pages.get(route.page) : undefined;
    return p?.kind === 'device' ? (p as DevicePage) : undefined;
  });
  const list = $derived.by(() => {
    void [devices.found, session.library];
    return devices.pages().filter((p) => devices.foundFor(p)?.output);
  });

  let kind = $state<DeviceKind>('instrument');
  // the kind the person said before, when the device changes
  $effect(() => {
    if (page) kind = deviceProbe.kindOf(page) ?? 'instrument';
  });
  const through = $derived(kind === 'effect' || kind === 'mixer');
  const exciters = $derived.by(() => {
    void [devices.found, devices.audio, session.library];
    return page ? deviceProbe.exciters(page) : [];
  });
  let exciterAt = $state(0);
  const exciter = $derived<Exciter>(through ? (exciters[exciterAt] ?? { kind: 'tone', output: '', label: '' }) : { kind: 'self' });

  let captured = $state(false);
  let find = $state(true);
  let channel = $state(1);
  let programs = $state(16);
  let ccFrom = $state(1);
  let ccTo = $state(119);
  let note = $state('C4');
  const ccs = $derived(SWEEPABLE.filter((c) => c >= ccFrom && c <= ccTo));
  const plan = $derived<DevicePlan>({
    kind,
    channels: find && !through ? Array.from({ length: 16 }, (_, i) => i + 1) : [channel],
    programs,
    ccs,
    excite: through ? 'through' : 'note',
    key: keyOf(note) ?? -1,
  });
  const problem = $derived(devicePlanProblem(plan));
  const steps = $derived(plan.channels.length + plan.programs + plan.ccs.length * 2);
  const kept = $derived.by(() => {
    void [deviceProbe.result, captured];
    return page ? deviceProbe.kept(page) : undefined;
  });
  const inputs = $derived.by(() => {
    void [devices.audio, session.library];
    return probe.inputs();
  });
  const seconds = (n: number) => {
    const s = Math.round(n * 0.85);
    return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
  };
  function run(mode: 'evaluate' | 'verify') {
    if (!page) return;
    captured = false;
    deviceProbe.setKind(page, kind);
    void deviceProbe.run(page, { mode, plan, exciter });
  }
</script>

{#snippet lines(r: NonNullable<typeof deviceProbe.result>)}
  <ul class="says">
    {#each r.lines as l, i (i)}<li class={l.verdict}>{l.says}</li>{/each}
  </ul>
{/snippet}

<ViewHead
  title="Device probe"
  about="One device asked who it is, played or played through, its programs switched and its CCs swept, every input listened to: kept as its profile, and verified against it."
>
  {#if page}of <a href={hrefOf('devices', page.name)}>{page.title}</a>{:else}<span class="soft">choose a device</span>{/if}
</ViewHead>

{#if !page}
  {#if list.length}
    <ul class="devices">
      {#each list as p (p.name)}<li><a href={hrefOf('probe', p.name)}>{p.title}</a></li>{/each}
    </ul>
  {:else}
    <p class="soft">No device is plugged in on MIDI: plug one in and add it on <a href={hrefOf('devices')}>Devices</a>.</p>
  {/if}
{:else}
  <form class="plan" onsubmit={(e) => (e.preventDefault(), run('evaluate'))}>
    <label>
      It is
      <select bind:value={kind} disabled={deviceProbe.running} aria-label="What it is">
        {#each DEVICE_KINDS as k (k)}<option value={k}>{k === 'instrument' ? 'an instrument' : `a ${k}`}</option>{/each}
      </select>
    </label>
    {#if through}
      <label>
        Played through by
        <select bind:value={exciterAt} disabled={deviceProbe.running} aria-label="Played through by">
          {#each exciters as x, i (i)}<option value={i}>{x.label}</option>{/each}
        </select>
      </label>
    {:else}
      <label><input type="checkbox" bind:checked={find} disabled={deviceProbe.running} /> Find its channel</label>
    {/if}
    {#if through || !find}
      <label>Channel <input type="number" min="1" max="16" bind:value={channel} disabled={deviceProbe.running} /></label>
    {/if}
    <label>Note <input class="note" bind:value={note} disabled={deviceProbe.running} aria-invalid={keyOf(note) === undefined} /></label>
  </form>
  <form class="plan" onsubmit={(e) => (e.preventDefault(), run('evaluate'))}>
    <label>Programs <input type="number" min="0" max="128" bind:value={programs} disabled={deviceProbe.running} /></label>
    <label>CCs from <input type="number" min="0" max="119" bind:value={ccFrom} disabled={deviceProbe.running} /></label>
    <label>to <input type="number" min="0" max="119" bind:value={ccTo} disabled={deviceProbe.running} aria-label="CCs to" /></label>
    <span class="soft small">{ccs.length} CCs; bank select, data entry, NRPN, RPN and the channel modes never</span>
  </form>
  <div class="plan">
    {#if deviceProbe.running}
      <button type="button" onclick={() => deviceProbe.stop()}>Stop</button>
    {:else}
      <button class="primary" disabled={!!problem || !inputs.length} onclick={() => run('evaluate')}>Probe</button>
      <button
        disabled={!deviceProbe.profile || deviceProbe.of !== page.name || captured}
        onclick={() => {
          captured = deviceProbe.capture(page!);
        }}
      >
        {captured ? 'Captured' : 'Capture'}
      </button>
      <button disabled={!kept || !inputs.length} onclick={() => run('verify')}>Verify</button>
    {/if}
    <span class="soft small">
      {#if problem}{problem}{:else if !inputs.length}no input is plugged in or allowed: allow one in Record{:else}{steps} steps, about {seconds(steps)}; listens on {inputs
          .map((p) => p.title)
          .join(', ')}{/if}
      {#if kept}· captured {new Date(kept.at).toLocaleString()}{/if}
    </span>
  </div>
  {#if deviceProbe.at}<p class="num">{deviceProbe.at.says} · {deviceProbe.at.n} of {deviceProbe.at.of}</p>{/if}
  {#if deviceProbe.error}<p class="warn" role="alert">{deviceProbe.error}</p>{/if}
  {#if deviceProbe.result && deviceProbe.of === page.name}
    <h2 class="label">What it found <span class="verdict {deviceProbe.result.verdict}">{deviceProbe.result.verdict}</span></h2>
    {@render lines(deviceProbe.result)}
    {#if deviceProbe.profile?.ccs?.effective.length}
      <table>
        <thead><tr><th>CC</th><th>Level moved</th><th>Tone moved</th></tr></thead>
        <tbody>
          {#each deviceProbe.profile.ccs.effective as c (c.cc)}
            <tr><td>CC {c.cc}</td><td class="num">{c.peak.toFixed(1)} dB</td><td class="num">{c.bands.toFixed(1)} dB</td></tr>
          {/each}
        </tbody>
      </table>
    {/if}
    <p class="soft small">Played at {noteName(plan.key)}; a profile is kept in this browser until a device's page can hold it.</p>
  {/if}
{/if}

<style>
  .plan {
    display: flex;
    gap: 0.75rem;
    align-items: center;
    flex-wrap: wrap;
    margin: 0.75rem 0;
  }
  .plan label {
    display: flex;
    gap: 0.35rem;
    align-items: center;
  }
  input[type='number'] {
    width: 5rem;
  }
  .note {
    width: 4rem;
  }
  h2 {
    margin: 1.25rem 0 0.5rem;
    display: flex;
    gap: 0.5rem;
    align-items: baseline;
  }
  .says {
    margin: 0;
    padding-left: 1.2rem;
  }
  .verdict {
    font-size: 0.75rem;
    text-transform: uppercase;
  }
  .warn,
  .blocked {
    color: var(--warn);
  }
  .look {
    color: var(--look);
  }
  .clear {
    color: var(--ok);
  }
  table {
    border-collapse: collapse;
    font-size: 0.85rem;
    margin-top: 0.75rem;
  }
  th,
  td {
    text-align: left;
    padding: 0.3rem 0.75rem 0.3rem 0;
    border-bottom: 1px solid var(--line);
  }
  .small {
    font-size: 0.8rem;
  }
</style>
