<script lang="ts">
  // A device probed (decisions 101, 102 and 139): its roles (its driver's, the person's word, the probe's), the one it is
  // probed as, the parts run (who it is, where it is heard, its programs, its CCs: each alone or with the others), how
  // it is excited (its own notes, or a tone or another device's note through it), its channel found or given, how many
  // programs and which CCs swept; then what it was heard to do in each tier, kept as its profile, and verified later.
  import {
    aRole,
    isInstrument,
    profilePageName,
    ROLE_WORDS,
    ROLES,
    SWEEPABLE,
    devicePlanProblem,
    keyOf,
    noteName,
    planPlays,
    probedThrough,
    PROBE_PARTS,
    TIERS,
    type DevicePage,
    type DevicePlan,
    type ProbePart,
    type Role,
  } from '../core';
  import { clocks } from './clock.svelte';
  import { deviceProbe, type Exciter } from './device-probe.svelte';
  import { devices } from './devices.svelte';
  import { probe } from './probe.svelte';
  import { hrefOf, pageHref, route } from './route.svelte';
  import { session } from './session.svelte';
  import ViewHead from './ViewHead.svelte';
  import Says from './Says.svelte';
  import Verdict from './Verdict.svelte';
  import { dbSaid } from '../ui/levels';
  import Delta from '../ui/Delta.svelte';

  /** `embedded`: drawn on its device's Manage › Probe (decision 147), under the device's own head. */
  let { embedded = false }: { embedded?: boolean } = $props();
  const page = $derived.by(() => {
    const p = route.page ? session.library?.pages.get(route.page) : undefined;
    return p?.kind === 'device' ? (p as DevicePage) : undefined;
  });
  const list = $derived.by(() => {
    void [devices.found, session.library];
    return devices.pages().filter((p) => devices.foundFor(p)?.output);
  });

  // its roles, and the person's word on them, kept on its page (decision 102)
  let said = $state<Role[]>([]);
  let probedAs = $state<Role>('synthesizer');
  const held = $derived.by(() => {
    void [said, deviceProbe.results, session.library];
    return page ? deviceProbe.roles(page) : [];
  });
  // the person's word as its page holds it; the role to probe as when the device changes (not when its page is
  // written): an instrument where it is one, else its first
  let shownFor = '';
  $effect(() => {
    if (!page) return;
    said = [...deviceProbe.said(page)];
    if (page.name === shownFor) return;
    shownFor = page.name;
    const r = deviceProbe.roles(page).map((h) => h.role);
    probedAs = r.find(isInstrument) ?? r.find(probedThrough) ?? r[0] ?? 'synthesizer';
  });
  function say(role: Role, on: boolean) {
    if (!page) return;
    said = on ? [...said, role] : said.filter((r) => r !== role);
    void deviceProbe.setSaid(page, said);
  }
  const through = $derived(probedThrough(probedAs));
  const exciters = $derived.by(() => {
    void [devices.found, devices.audio, session.library];
    return page ? deviceProbe.exciters(page) : [];
  });
  let exciterAt = $state(0);
  const exciter = $derived<Exciter>(through ? (exciters[exciterAt] ?? { kind: 'tone', output: '', label: '' }) : { kind: 'self' });

  let captured = $state(false);
  let parts = $state<ProbePart[]>(PROBE_PARTS.map((x) => x.id));
  const on = (part: ProbePart) => parts.includes(part);
  function choose(part: ProbePart, yes: boolean) {
    parts = PROBE_PARTS.map((x) => x.id).filter((x) => (x === part ? yes : parts.includes(x)));
  }
  let find = $state(true);
  let channel = $state(1);
  let programs = $state(16);
  let ccFrom = $state(1);
  let ccTo = $state(119);
  let note = $state('C4');
  const ccs = $derived(SWEEPABLE.filter((c) => c >= ccFrom && c <= ccTo));
  const plan = $derived<DevicePlan>({
    parts,
    as: probedAs,
    channels: find && !through && on('channel') ? Array.from({ length: 16 }, (_, i) => i + 1) : [channel],
    programs,
    ccs,
    excite: through ? 'through' : 'note',
    key: keyOf(note) ?? -1,
  });
  const problem = $derived(devicePlanProblem(plan));
  const plays = $derived(planPlays(plan));
  const steps = $derived(plays + (on('identity') ? 1 : 0));
  const kept = $derived.by(() => {
    void [deviceProbe.results, captured];
    return page ? deviceProbe.kept(page) : undefined;
  });
  // what a capture would change on the profile page beside the device's (decision 111), shown before it is kept
  const pending = $derived.by(() => {
    void [deviceProbe.results, deviceProbe.keeps, session.library, captured];
    return page && !captured ? deviceProbe.pending(page) : undefined;
  });
  const profilePage = $derived(page ? session.library?.pages.get(profilePageName(page.name)) : undefined);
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
    void deviceProbe.run(page, { mode, plan, exciter });
  }
</script>

{#if !embedded}<ViewHead
    title="Device probe"
    about="One device asked who it is, played or played through, its programs switched and its CCs swept, every input listened to: kept as its profile, and verified against it."
  >
    {#if page}of <a href={hrefOf('devices', page.name)}>{page.title}</a>{:else}<span class="soft">choose a device</span>{/if}
  </ViewHead>{/if}

{#if !page}
  {#if list.length}
    <ul class="devices">
      {#each list as p (p.name)}<li><a href={hrefOf('probe', p.name)}>{p.title}</a></li>{/each}
    </ul>
  {:else}
    <p class="soft">No device is plugged in on MIDI: plug one in and add it on <a href={hrefOf('devices')}>Devices</a>.</p>
  {/if}
{:else}
  <div class="roles cell-ui-row" role="group" aria-label="Its roles">
    <span class="label">Its roles</span>
    {#each ROLES as r (r)}
      {@const h = held.find((x) => x.role === r)}
      <label class="role" class:held={!!h} title={h ? `${ROLE_WORDS[r].says}: ${h.why}` : ROLE_WORDS[r].says}>
        <input type="checkbox" checked={!!h} disabled={deviceProbe.running || (!!h && h.from !== 'said')} onchange={(e) => say(r, e.currentTarget.checked)} />
        {ROLE_WORDS[r].label}{#if h && h.from !== 'said'}<span class="soft small"> · {h.from === 'driver' ? h.why : 'probed'}</span>{/if}
      </label>
    {/each}
  </div>
  <div class="parts cell-ui-row" role="group" aria-label="Its parts">
    <span class="label">Parts</span>
    {#each PROBE_PARTS as x (x.id)}
      <label class="role" title="{TIERS.find((t) => t.id === x.tier)!.label}: {x.says}">
        <input type="checkbox" checked={on(x.id)} disabled={deviceProbe.running} onchange={(e) => choose(x.id, e.currentTarget.checked)} />
        {x.label}<span class="soft small"> · {TIERS.find((t) => t.id === x.tier)!.label}</span>
      </label>
    {/each}
  </div>
  <form class="plan cell-ui-row" onsubmit={(e) => (e.preventDefault(), run('evaluate'))}>
    <label>
      Probe as
      <select bind:value={probedAs} disabled={deviceProbe.running} aria-label="Probe as">
        {#each ROLES as r (r)}<option value={r}>{aRole(r)}{probedThrough(r) ? ', played through' : ''}</option>{/each}
      </select>
    </label>
    {#if through}
      <label>
        Played through by
        <select bind:value={exciterAt} disabled={deviceProbe.running} aria-label="Played through by">
          {#each exciters as x, i (i)}<option value={i}>{x.label}</option>{/each}
        </select>
      </label>
    {:else if on('channel')}
      <label><input type="checkbox" bind:checked={find} disabled={deviceProbe.running} /> Find its channel</label>
    {/if}
    {#if through || !find || !on('channel')}
      <label>Channel <input type="number" min="1" max="16" bind:value={channel} disabled={deviceProbe.running} /></label>
    {/if}
    <label>Note <input class="note" bind:value={note} disabled={deviceProbe.running} aria-invalid={keyOf(note) === undefined} /></label>
  </form>
  {#if on('programs') || on('ccs')}
    <form class="plan cell-ui-row" onsubmit={(e) => (e.preventDefault(), run('evaluate'))}>
      {#if on('programs')}<label>Programs <input type="number" min="0" max="128" bind:value={programs} disabled={deviceProbe.running} /></label>{/if}
      {#if on('ccs')}
        <label>CCs from <input type="number" min="0" max="119" bind:value={ccFrom} disabled={deviceProbe.running} /></label>
        <label>to <input type="number" min="0" max="119" bind:value={ccTo} disabled={deviceProbe.running} aria-label="CCs to" /></label>
        <span class="soft small">{ccs.length} CCs; bank select, data entry, NRPN, RPN and the channel modes never</span>
      {/if}
    </form>
  {/if}
  <div class="plan cell-ui-row">
    {#if deviceProbe.running}
      <button type="button" onclick={() => deviceProbe.stop()}>Stop</button>
    {:else}
      <button class="primary" disabled={!!problem || (plays > 0 && !inputs.length)} onclick={() => run('evaluate')}>Probe</button>
      <button
        disabled={!pending || captured}
        title={kept?.where === 'browser' && deviceProbe.of !== page.name ? 'Keep what this browser kept as a page beside it' : undefined}
        onclick={async () => {
          captured = await deviceProbe.capture(page!);
        }}
      >
        {captured ? 'Captured' : kept?.where === 'browser' && deviceProbe.of !== page.name ? 'Keep as a page' : 'Capture'}
      </button>
      <button disabled={!kept || (plays > 0 && !inputs.length)} onclick={() => run('verify')}>Verify</button>
      {@const late = deviceProbe.of === page.name ? deviceProbe.profile?.latencyMs : undefined}
      {#if late !== undefined}
        <!-- the latency measured kept as its own (decision 106): its clock and notes sent this much earlier -->
        <button
          disabled={clocks.latency(page.name) === late}
          title="Its clock and notes sent this much earlier, so they land with the rest"
          onclick={() => void clocks.setLatency(page!.name, late)}
        >
          {clocks.latency(page.name) === late ? `Its latency is ${late} ms` : `Keep ${late} ms as its latency`}
        </button>
      {/if}
    {/if}
    <span class="soft small">
      {#if problem}{problem}{:else if plays && !inputs.length}no input is plugged in or allowed: allow one in Record{:else}{steps} step{steps === 1 ? '' : 's'}, about {seconds(
          steps,
        )}{#if plays}; listens on {inputs.map((p) => p.title).join(', ')}{/if}{/if}
      {#if kept}· captured {new Date(kept.at).toLocaleString()}, {#if profilePage}on <a href={pageHref(profilePage)}>its profile page</a>{:else}in this browser{/if}{/if}
    </span>
  </div>
  {#if deviceProbe.at}<p class="num">{deviceProbe.at.says} · {deviceProbe.at.n} of {deviceProbe.at.of}</p>{/if}
  {#if deviceProbe.error}<p class="warn" role="alert">{deviceProbe.error}</p>{/if}
  {#if deviceProbe.results.length && deviceProbe.of === page.name}
    <h2 class="label">What it found</h2>
    {#each deviceProbe.results as r (r.tier)}
      <h3 class="label">{TIERS.find((t) => t.id === r.tier)!.label} <Verdict verdict={r.verdict} /></h3>
      <Says lines={r.lines} />
    {/each}
    {#if deviceProbe.profile?.ccs?.effective.length}
      <table>
        <thead><tr><th>CC</th><th>Level moved</th><th>Tone moved</th></tr></thead>
        <tbody>
          {#each deviceProbe.profile.ccs.effective as c (c.cc)}
            <tr><td>CC {c.cc}</td><td class="num">{dbSaid(c.peak)}</td><td class="num">{dbSaid(c.bands)}</td></tr>
          {/each}
        </tbody>
      </table>
    {/if}
    <p class="soft small">Played at {noteName(plan.key)}; a capture keeps the profile on a page beside {page.title}'s, which a verify compares against.</p>
  {/if}
  {#if pending}
    <h2 class="label">A capture would change</h2>
    {#if pending.length}<Delta rows={pending} label="What a capture changes on {page.title}'s profile page" />
    {:else}<p class="soft small">Nothing: the profile kept says the same.</p>{/if}
  {/if}
{/if}

<style>
  .plan,
  .parts,
  .roles {
    --lay-gap: var(--cell-ui-space-4);
    margin: 0.75rem 0;
  }
  .roles,
  .parts {
    --lay-gap: var(--cell-ui-space-2) var(--cell-ui-space-5);
  }
  .role,
  .plan label {
    display: flex;
    gap: var(--cell-ui-space-3);
    align-items: center;
  }
  input[type='number'] {
    width: 5rem;
  }
  .note {
    width: 4rem;
  }
  h3 {
    margin: 0.75rem 0 0.25rem;
    display: flex;
    gap: var(--cell-ui-space-3);
    align-items: center;
  }
  h2 {
    margin: 1.25rem 0 0.5rem;
    display: flex;
    gap: var(--cell-ui-space-3);
    align-items: center;
  }
  .warn {
    color: var(--warn);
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
