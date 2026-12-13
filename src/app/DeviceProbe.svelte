<script lang="ts">
  // A device probed (decisions 101, 102, 139 and 158), as a plan, its steps and what it found. The plan one line of what
  // will run, opened to change it: the role it is probed as, the parts run (who it is, where it is heard, its programs,
  // its CCs: each alone or with the others), how it is excited (its own notes, or a tone or another device's note through
  // it), its channel found or given, how many programs and which CCs swept. Its steps Probe, Capture and Verify, the next
  // one primary. What it found a line a tier, its verdict and its gist, opened into what it said; its latency a finding
  // kept on a tap; what a capture would change a line opened into the change. Its roles are said in the device's head.
  import {
    aRole,
    isInstrument,
    profilePageName,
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
  import Chip from '../ui/Chip.svelte';
  import Fold from '../ui/Fold.svelte';
  import Pill from '../ui/Pill.svelte';
  import Steps, { type Step } from '../ui/Steps.svelte';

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

  // the role to probe as when the device changes (not when its page is written): an instrument where it is one, else its first
  let probedAs = $state<Role>('synthesizer');
  let shownFor = '';
  $effect(() => {
    if (!page) return;
    if (page.name === shownFor) return;
    shownFor = page.name;
    const r = deviceProbe.roles(page).map((h) => h.role);
    probedAs = r.find(isInstrument) ?? r.find(probedThrough) ?? r[0] ?? 'synthesizer';
  });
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
  let planOpen = $state(true);
  function run(mode: 'evaluate' | 'verify') {
    if (!page) return;
    captured = false;
    planOpen = false;
    void deviceProbe.run(page, { mode, plan, exciter });
  }
  async function capture() {
    if (page) captured = await deviceProbe.capture(page);
  }
  const mine = $derived(!!page && deviceProbe.of === page.name);
  const found = $derived(mine && deviceProbe.results.length > 0);
  const late = $derived(mine ? deviceProbe.profile?.latencyMs : undefined);
  const tierLabel = (t: string) => TIERS.find((x) => x.id === t)?.label ?? t;
  const partsSaid = $derived(
    parts.length === PROBE_PARTS.length
      ? 'all its parts'
      : PROBE_PARTS.filter((x) => on(x.id))
          .map((x) => x.label.toLowerCase())
          .join(', ') || 'no part',
  );
  const summary = $derived(
    [
      `as ${aRole(probedAs)}`,
      partsSaid,
      through ? `played through by ${exciter.kind === 'self' ? 'itself' : exciter.label || 'a tone'}` : on('channel') && find ? 'its channel found' : `channel ${channel}`,
      on('programs') ? `${programs} programs` : '',
      on('ccs') ? (ccs.length ? `CCs ${ccFrom}–${ccTo}` : 'no CCs') : '',
      `at ${note}`,
    ]
      .filter(Boolean)
      .join(' · '),
  );
  const cannot = $derived(problem || (plays > 0 && !inputs.length ? 'no input is plugged in or allowed: allow one in Record' : ''));
  const keepsAsPage = $derived(kept?.where === 'browser' && deviceProbe.of !== page?.name);
  const runSteps = $derived<Step[]>([
    {
      id: 'evaluate',
      label: 'Probe',
      says: found ? `${deviceProbe.results.length} tiers found` : 'play, switch and sweep it, listening',
      state: found ? 'done' : cannot ? 'later' : 'next',
      why: cannot || undefined,
    },
    {
      id: 'capture',
      label: keepsAsPage ? 'Keep as a page' : 'Capture',
      says: captured ? 'captured as its profile' : pending ? `${pending.length} changes to its profile` : kept ? 'its profile kept' : 'keep what it found as its profile',
      state: captured || (kept && !pending?.length && !keepsAsPage) ? 'done' : pending?.length || keepsAsPage ? 'next' : 'later',
      why: pending ? undefined : 'probe it first',
    },
    {
      id: 'verify',
      label: 'Verify',
      says: kept ? `against its profile, captured ${new Date(kept.at).toLocaleString()}` : 'play it again against its profile',
      state: kept && !cannot && (captured || !pending?.length) && !keepsAsPage ? 'next' : 'later',
      why: !kept ? 'capture a profile first' : cannot || undefined,
    },
  ]);
  function step(id: string) {
    if (id === 'capture') void capture();
    else run(id as 'evaluate' | 'verify');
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
  <div class="probe">
    <Fold title="Plan" label="Its plan" bind:open={planOpen}>
      {#snippet facts()}{summary}{/snippet}
      {#snippet status()}<span class="soft small" title={cannot || undefined}>
          {#if cannot}{cannot}{:else}{steps} step{steps === 1 ? '' : 's'} · about {seconds(steps)}{#if plays}
              · hears {inputs.map((p) => p.title).join(', ')}{/if}{/if}
        </span>{/snippet}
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
        {#if on('programs')}<label>Programs <input type="number" min="0" max="128" bind:value={programs} disabled={deviceProbe.running} /></label>{/if}
        {#if on('ccs')}
          <label>CCs from <input type="number" min="0" max="119" bind:value={ccFrom} disabled={deviceProbe.running} /></label>
          <label>to <input type="number" min="0" max="119" bind:value={ccTo} disabled={deviceProbe.running} aria-label="CCs to" /></label>
        {/if}
      </form>
      <div class="parts cell-ui-row" role="group" aria-label="Its parts">
        <span class="label">Parts</span>
        {#each PROBE_PARTS as x (x.id)}
          <Chip pressed={on(x.id)} disabled={deviceProbe.running} title="{tierLabel(x.tier)}: {x.says}" onclick={() => choose(x.id, !on(x.id))}>
            {x.label}<span class="soft"> · {tierLabel(x.tier)}</span>
          </Chip>
        {/each}
      </div>
      {#if on('ccs')}<p class="soft small">{ccs.length} CCs; bank select, data entry, NRPN, RPN and the channel modes are never swept.</p>{/if}
    </Fold>

    <Steps label="Its steps" steps={runSteps} busy={deviceProbe.running} onstep={step}>
      {#snippet end()}
        {#if deviceProbe.running}
          <button type="button" onclick={() => deviceProbe.stop()}>Stop</button>
          {#if deviceProbe.at}<span class="num">{deviceProbe.at.says} · {deviceProbe.at.n} of {deviceProbe.at.of}</span>{/if}
        {:else if kept}
          <span class="soft small">
            Captured {new Date(kept.at).toLocaleString()}, {#if profilePage}on <a href={pageHref(profilePage)}>its profile page</a>{:else}in this browser{/if}.
          </span>
        {:else}
          <span class="soft small">A capture keeps the profile on a page beside {page.title}'s, which a verify compares against.</span>
        {/if}
      {/snippet}
    </Steps>
    {#if deviceProbe.error}<p class="warn" role="alert">{deviceProbe.error}</p>{/if}

    {#if found}
      <section class="found" aria-label="What it found">
        <h2 class="label">What it found <span class="soft small">played at {noteName(plan.key)}</span></h2>
        {#each deviceProbe.results as r (r.tier)}
          {@const gist = r.lines.find((l) => l.verdict && l.verdict !== 'clear') ?? r.lines[0]}
          <Fold title={tierLabel(r.tier)} open={r.verdict !== 'clear'}>
            {#snippet status()}<Verdict verdict={r.verdict} />{/snippet}
            {#snippet facts()}{[gist?.says ?? '', r.lines.length > 1 ? `${r.lines.length - 1} more` : ''].filter(Boolean).join(' · ')}{/snippet}
            <Says lines={r.lines} />
            {#if r.tier === 'interplay' && deviceProbe.profile?.ccs?.effective.length}
              <table>
                <thead><tr><th>CC</th><th>Level moved</th><th>Tone moved</th></tr></thead>
                <tbody>
                  {#each deviceProbe.profile.ccs.effective as c (c.cc)}
                    <tr><td>CC {c.cc}</td><td class="num">{dbSaid(c.peak)}</td><td class="num">{dbSaid(c.bands)}</td></tr>
                  {/each}
                </tbody>
              </table>
            {/if}
          </Fold>
        {/each}
        {#if late !== undefined}
          <!-- the latency measured kept as its own (decision 106): its clock and notes sent this much earlier -->
          <Fold title="Latency">
            {#snippet status()}<Pill>{late} ms</Pill>{/snippet}
            {#snippet facts()}its notes sound {late} ms after they are sent{/snippet}
            {#snippet action()}
              <button
                class="small"
                disabled={clocks.latency(page.name) === late}
                title="Its clock and notes sent this much earlier, so they land with the rest"
                onclick={() => void clocks.setLatency(page!.name, late)}
              >
                {clocks.latency(page.name) === late ? `Its latency is ${late} ms` : `Keep ${late} ms as its latency`}
              </button>
            {/snippet}
          </Fold>
        {/if}
      </section>
    {/if}

    {#if pending}
      <section class="found" aria-label="A capture would change">
        <h2 class="label">A capture would change</h2>
        <Fold title="Its profile page" sub={profilePageName(page.name)}>
          {#snippet facts()}{pending.length ? `${pending.length} value${pending.length === 1 ? '' : 's'}` : 'nothing: the profile kept says the same'}{/snippet}
          {#if pending.length}<Delta rows={pending} label="What a capture changes on {page.title}'s profile page" />{/if}
        </Fold>
      </section>
    {/if}
  </div>
{/if}

<style>
  .probe {
    display: grid;
    gap: var(--cell-ui-space-4);
    margin-top: var(--cell-ui-space-3);
  }
  .plan,
  .parts {
    --lay-gap: var(--cell-ui-space-3) var(--cell-ui-space-5);
  }
  .parts {
    --lay-gap: var(--cell-ui-space-2);
  }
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
  .found {
    display: grid;
    gap: var(--cell-ui-space-2);
  }
  h2 {
    margin: var(--cell-ui-space-2) 0 0;
    display: flex;
    gap: var(--cell-ui-space-3);
    align-items: baseline;
  }
  .warn {
    color: var(--warn);
  }
  table {
    border-collapse: collapse;
    font-size: 0.85rem;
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
  .soft {
    color: var(--soft);
  }
</style>
