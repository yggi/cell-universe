<script lang="ts">
  // A device's page as cell-universe#232 proposes it: four tiers, Overview, Use, Edit and Manage, in one row, the open
  // tier's sub-pages after its name (decision 134's row), so every sub-page is two taps from the Overview at most. Each
  // tier's sub-pages come from what the driver declares (its roles, its jacks, its tools; `tiers.ts`), the generic
  // driver's as any other's. Edit's jack sub-pages read the setup the app runs on and say so where none is loaded.
  // Dashed: new; dotted: built elsewhere today; solid: as today.
  import { PanelRuntime } from '@yggi/webmidi/panels';
  import { Keys } from '@yggi/webmidi/ui/panels';
  import { channelsOf, driverOf, initialPatch, L6MAX_CONTROLS, rolesOf, ROLE_WORDS, type DevicePage } from '../../src/core';
  import type { Jack } from '../../src/core/devices/jacks';
  import DeviceFace from '../../src/app/drivers/DeviceFace.svelte';
  import Strips from '../../src/app/drivers/livetrak/Strips.svelte';
  import PatchEditor from '../../src/app/drivers/circuit-tracks/PatchEditor.svelte';
  import DeviceIcon from '../../src/app/item/DeviceIcon.svelte';
  import Icon from '../../src/app/Icon.svelte';
  import { ICONS } from '../../src/app/icons';
  import Act from '../../src/ui/Act.svelte';
  import Card from '../../src/ui/Card.svelte';
  import Chip from '../../src/ui/Chip.svelte';
  import Dot from '../../src/ui/Dot.svelte';
  import Section from '../../src/ui/Section.svelte';
  import Segmented from '../../src/ui/Segmented.svelte';
  import Table from '../../src/ui/Table.svelte';
  import Head from './Head.svelte';
  import { subsOf, TIER_ICONS, TIER_LABELS, type MockRoute, type Sub, type Tier, type TierMock } from './tiers';

  let { mock, tier, sub = '', setup = true }: { mock: TierMock; tier: Tier; sub?: string; setup?: boolean } = $props();
  const driver = $derived(driverOf(mock.driver));
  const roles = $derived(rolesOf(driver, []));
  const has = (r: string) => roles.some((x) => x.role === r);
  const subs = $derived(subsOf(mock));
  const open = $derived(tier === 'overview' ? undefined : (subs[tier].find((s) => s.id === sub) ?? subs[tier][0]));
  const loaded = $derived(setup ? mock.setup : undefined);
  const page = $derived({ name: `mock/${mock.id}` } as DevicePage);

  // the face as the remote control lays it, each part a runtime of its own
  const control = $derived(driver?.remoteControl);
  const channels = $derived(control ? channelsOf(control) : {});
  const laid = $derived(control?.face?.(channels));
  const runtimes = $derived(Object.fromEntries(Object.entries(laid?.parts ?? {}).map(([k, p]) => [k, new PanelRuntime(p)])));
  const MIXED = Object.fromEntries(L6MAX_CONTROLS.map((c, i) => [c.id, (i * 37) % 128]));

  const voices = $derived(mock.id === 'ct' ? ['Synth 1', 'Synth 2', 'Drums'] : mock.id === 'gen' ? ['Channel 1'] : []);
  let voice = $state('');

  const jacksOf = (signal: 'midi' | 'audio'): readonly Jack[] =>
    (driver?.jacks ?? []).filter((j) => j.modes.some((m) => m.streams.some((s) => s.signal === signal || (signal === 'midi' && s.signal === 'clock'))));
  const routesAt = (j: string, signal: 'midi' | 'audio') =>
    (loaded?.routes ?? []).filter((r) => r.jack === j && (r.signal === signal || (signal === 'midi' && r.signal === 'clock')));
  const ways = (j: Jack, signal: string) =>
    [...new Set(j.modes.flatMap((m) => m.streams.filter((s) => s.signal === signal || (signal === 'midi' && s.signal === 'clock')).map((s) => s.direction)))].join(' · ');

  /** Where a quick action on the Overview leads: its tier and sub-page. */
  const at = (t: Exclude<Tier, 'overview'>, s: string) => `${TIER_LABELS[t]} › ${subs[t].find((x) => x.id === s)?.label ?? s}`;
  const QUICK: Readonly<Record<string, readonly { label: string; icon: string; t: Exclude<Tier, 'overview'>; s: string }[]>> = {
    // choosing a patch is a program change, Use; changing one is Edit (the owner, 2026-12-12)
    synthesizer: [
      { label: 'Choose a patch', icon: 'list', t: 'control', s: 'patches' },
      { label: 'Edit its patch', icon: 'edit', t: 'edit', s: 'patch-editor' },
      { label: 'Audition', icon: 'play', t: 'control', s: 'audition' },
    ],
    sampler: [
      { label: 'Audition', icon: 'play', t: 'control', s: 'audition' },
      { label: 'Samples', icon: 'list', t: 'edit', s: 'samples' },
    ],
    sequencer: [
      { label: 'Start · stop', icon: 'play', t: 'control', s: 'run' },
      { label: 'Its clock', icon: 'clock', t: 'edit', s: 'midi' },
    ],
    effect: [
      { label: 'Play through it', icon: 'play', t: 'control', s: 'audition' },
      { label: 'What goes in', icon: 'gain', t: 'edit', s: 'audio' },
    ],
    mixer: [
      { label: 'Its mix', icon: 'gain', t: 'control', s: 'remote' },
      { label: 'Its routing', icon: 'plug', t: 'edit', s: 'audio' },
    ],
    interface: [
      { label: 'Record from it', icon: 'record', t: 'control', s: 'record' },
      { label: 'Its audio', icon: 'speaker', t: 'edit', s: 'audio' },
    ],
    recorder: [
      { label: 'Record', icon: 'record', t: 'control', s: 'record' },
      { label: 'Recordings', icon: 'list', t: 'edit', s: 'recordings' },
    ],
    control: [
      { label: 'Its controls', icon: 'link', t: 'edit', s: 'midi' },
      { label: 'MIDI log', icon: 'log', t: 'manage', s: 'log' },
    ],
  };
  // two a role, of those whose sub-page it has (the generic synthesizer has no patches)
  const quickOf = (role: string) =>
    (QUICK[role] ?? [])
      .map((q) => (q.s === 'remote' && !subs.control.some((s) => s.id === 'remote') ? { ...q, s: subs.control.find((s) => s.id === 'mixer')?.id ?? subs.control[0]!.id } : q))
      .filter((q) => subs[q.t].some((s) => s.id === q.s))
      .slice(0, 2);

  const PATCHES = [
    { name: 'wobble', title: 'Wobble Bass', category: 'Bass', in: 1 },
    { name: 'glass', title: 'Glass Pad', category: 'Pad', in: 2 },
    { name: 'acid', title: 'Acid line', category: 'Bass', in: 0 },
    { name: 'bell', title: 'FM bell', category: 'Bell', in: 0 },
    { name: 'sweep', title: 'Saw sweep', category: 'Lead', in: 0 },
  ];
  type Patch = (typeof PATCHES)[number];
  const SAMPLES = [
    { name: 'dusty', title: 'Dusty kit', what: 'pack · 64 samples', on: true, kept: 'sent yesterday' },
    { name: 'factory', title: 'Factory pack', what: 'pack · 64 samples, read', on: false, kept: 'read 2026-12-01' },
    { name: 'kick', title: 'Kick', what: 'recording · slot 1', on: true, kept: 'in Dusty kit' },
    { name: 'snare', title: 'Snare 2', what: 'recording · slot 2', on: true, kept: 'in Dusty kit' },
  ];
  type Sample = (typeof SAMPLES)[number];
  const RECORDINGS = [
    { name: 'take-7', title: 'Rehearsal take 7', tracks: '14 tracks · 6:12', where: 'its microSD, imported', at: 'today 12:30' },
    { name: 'take-6', title: 'Rehearsal take 6', tracks: '14 tracks · 4:48', where: 'its USB audio, here', at: 'today 12:02' },
    { name: 'pod-3', title: 'Podcast 3', tracks: '2 tracks · 41:10', where: 'its USB audio, here', at: '2026-12-10' },
  ];
  type Rec = (typeof RECORDINGS)[number];
  type Row = MockRoute & { key: string; jackLabel: string };
  const routeRows = (signal: 'midi' | 'audio'): Row[] => {
    const own = jacksOf(signal);
    const label = (id: string) => own.find((j) => j.id === id)?.label ?? (id === 'port' ? mock.port : id);
    return (loaded?.routes ?? [])
      .filter((r) => r.signal === signal || (signal === 'midi' && r.signal === 'clock'))
      .map((r, i) => ({ ...r, key: `${i}`, jackLabel: label(r.jack) }));
  };
  const ROUTE_COLUMNS = [
    { id: 'jack', label: 'Its jack', width: '13rem' },
    { id: 'way', label: '', width: '2rem' },
    { id: 'other', label: 'To or from' },
    { id: 'channels', label: 'Channels', width: '10rem' },
    { id: 'cable', label: 'Cable', width: '8rem' },
    { id: 'checked', label: 'Heard', width: '4.5rem', align: 'center' as const },
  ];
</script>

{#snippet marked(s: Sub)}
  <span class="sub {s.built}" title="{s.from}: {s.why} · {s.note}">{s.label}</span>
{/snippet}

{#snippet nosetup(what: string)}
  <div class="empty new">
    <p><Dot tone="look" /> No setup loaded: the app runs on what is plugged in, so {what} of it isn’t known.</p>
    <div class="row">
      <button type="button" class="primary"><Icon name="setup" size="0.95em" /> Make a setup of what is plugged in</button>
      <button type="button">Run the app on a setup…</button>
    </div>
    <p class="soft">Its jacks, as its driver declares them, are above; a route is drawn once a setup says where each goes.</p>
  </div>
{/snippet}

{#snippet jacks(signal: 'midi' | 'audio')}
  {@const own = jacksOf(signal)}
  {#if own.length}
    <div class="jacks">
      {#each own as j (j.id)}
        {@const n = routesAt(j.id, signal).length}
        <span class="jack" class:used={n > 0} title="{j.connector} · seen: {j.seen}">
          <span class="jl">{j.label}</span><span class="soft">{ways(j, signal)}</span>{#if n}<Chip>{n}</Chip>{/if}
        </span>
      {/each}
    </div>
  {:else}
    <p class="empty new soft">
      Its driver declares no jacks: {signal === 'midi' ? `it is spoken to on the port ${mock.port}` : 'where its audio goes is unknown'}.
      <button type="button" class="small">Say its jacks…</button>
    </p>
  {/if}
{/snippet}

{#snippet routes(signal: 'midi' | 'audio')}
  <Table
    columns={ROUTE_COLUMNS}
    rows={routeRows(signal)}
    key={(r: Row) => r.key}
    label="Its {signal} routes in {loaded?.title}"
    empty="No {signal} route of it in {loaded?.title}."
  >
    {#snippet cell(r: Row, c)}
      {#if c.id === 'jack'}<span class="jl">{r.jackLabel}</span>{#if r.signal === 'clock'}<Chip>clock</Chip>{/if}
      {:else if c.id === 'way'}<span class="soft">{r.way === 'out' ? '→' : '←'}</span>
      {:else if c.id === 'other'}{r.other} <span class="soft">· {r.otherJack}</span>
      {:else if c.id === 'channels'}<span class="soft num">{r.channels ?? '—'}</span>
      {:else if c.id === 'cable'}<span class="soft">{r.cable}</span>
      {:else}<Dot tone={r.checked ? 'ok' : 'off'} title={r.checked ? 'heard by a check' : 'not checked'} />
      {/if}
    {/snippet}
  </Table>
{/snippet}

<div class="page">
  <Head
    title={mock.title}
    kind="DEV"
    chips={roles.map((r) => ({ label: ROLE_WORDS[r.role].label, title: r.why }))}
    status={{ tone: 'on', text: `on ${mock.port}` }}
    actions={[{ label: 'Read', icon: 'sync', primary: true }]}
  >
    {#snippet face()}<DeviceIcon {driver} online height={36} />{/snippet}
  </Head>

  <nav class="tiers" aria-label="Its tiers">
    {#each ['overview', 'control', 'edit', 'manage'] as const as t (t)}
      <a href="#t-{mock.id}-{t}" class="tier" class:on={t === tier} aria-current={t === tier ? 'page' : undefined}>
        {#if t !== 'overview'}<Icon name={TIER_ICONS[t]} size="0.95em" />{/if}{TIER_LABELS[t]}
        {#if t !== 'overview' && t !== tier}<span class="count">{subs[t].length}</span>{/if}
      </a>
      {#if t === tier && t !== 'overview'}
        <span class="subs">
          {#each subs[t] as s (s.id)}
            <a href="#t-{mock.id}-{t}-{s.id}" class:on={s.id === open?.id}>{@render marked(s)}</a>
          {/each}
        </span>
      {/if}
    {/each}
    <span class="address">{tier === 'overview' ? 'its page' : `~${tier}/${open?.id}`}</span>
  </nav>

  {#if tier === 'overview'}
    <div class="overview">
      <section class="faceside" aria-label="Its face">
        <div class="big"><DeviceIcon {driver} online height={140} /></div>
        <dl>
          <dt class="label">Port</dt>
          <dd>{mock.port}</dd>
          <dt class="label">Firmware</dt>
          <dd>{mock.firmware}</dd>
          <dt class="label">Setup</dt>
          <dd>
            {#if mock.setup}{mock.setup.title} <span class="soft">· {mock.setup.routes.length} routes</span>{:else}<span class="soft">none loaded</span>{/if}
          </dd>
        </dl>
        {#if voices.length}
          <div class="play">
            <Segmented small label="Voice" options={voices.map((v) => ({ value: v, label: v }))} value={voice || voices[0]!} onchange={(v) => (voice = v)} />
            <div class="keys"><Keys low={48} high={72} label={voice || voices[0]!} onstrike={() => undefined} onunstrike={() => undefined} /></div>
          </div>
        {/if}
      </section>
      <div class="side">
        <section class="roles" aria-label="Its roles">
          {#each roles as r (r.role)}
            <Card title={ROLE_WORDS[r.role].label} note={r.why} says={ROLE_WORDS[r.role].says}>
              {#each quickOf(r.role) as q (q.label)}
                <Act label={q.label} glyph={ICONS[q.icon as keyof typeof ICONS]} tag={at(q.t, q.s)} />
              {/each}
            </Card>
          {/each}
        </section>
        <section class="standing new" aria-label="How it stands">
          <div>
            <span class="label">Checks</span>
            {#each mock.checks as c (c.tier)}<span class="check" title={c.says}><Dot tone={c.ok === true ? 'ok' : c.ok === false ? 'warn' : 'off'} />{c.tier}</span>{/each}
            <a href="#t-{mock.id}-edit-general" class="soft">Edit › General</a>
          </div>
          <div>
            <span class="label">Last</span>{mock.history[0]?.what} <span class="soft">· {mock.history[0]?.at}</span>
          </div>
        </section>
      </div>
    </div>
  {:else if open}
    <p class="why soft">
      <span class="sub {open.built}">{open.label}</span>
      {open.from === 'role' ? `for its role ${open.why}` : open.from === 'jack' ? `for ${open.why}` : open.from === 'driver' ? `its driver’s: ${open.why}` : 'on every device'}
      · {open.note}
    </p>

    {#if tier === 'control' && open.id === 'remote' && laid}
      <DeviceFace {page} face={laid} {channels} {runtimes} onsend={() => undefined} />
    {:else if tier === 'control' && open.id === 'mixer'}
      <Strips values={MIXED} />
    {:else if tier === 'control' && open.id === 'audition'}
      <div class="audition elsewhere">
        {#if voices.length}
          <div class="row">
            <span class="label">Voice</span>
            <Segmented small label="Voice" options={voices.map((v) => ({ value: v, label: v }))} value={voice || voices[0]!} onchange={(v) => (voice = v)} />
            <span class="grow"></span>
            <span class="label">Plays</span>
            <select aria-label="What it plays"><option>Its tag’s audition: a bass line</option><option>A chord, held</option></select>
            <button type="button" class="primary"><Icon name="play" size="0.9em" /> Audition</button>
          </div>
          <div class="keys wide"><Keys low={36} high={84} label={voice || voices[0]!} onstrike={() => undefined} onunstrike={() => undefined} /></div>
        {/if}
        {#if has('effect')}
          <div class="through">
            <span class="label">Through it</span>
            <span>a recording or an instrument of cells played into its <b>{driver?.jacks?.find((j) => j.id === 'inputs')?.label ?? 'input'}</b>, heard on its outputs</span>
            <span class="grow"></span>
            <select aria-label="What goes through"><option>Drum loop (recording)</option></select>
            <button type="button"><Icon name="play" size="0.9em" /> Play through it</button>
          </div>
        {/if}
      </div>
    {:else if tier === 'control' && open.id === 'record'}
      <div class="record elsewhere">
        <div class="row">
          <span class="label">From</span>
          <Segmented
            small
            label="From"
            options={[
              { value: 'usb', label: 'Its USB audio, here' },
              { value: 'card', label: 'Its microSD' },
            ]}
            value="usb"
            onchange={() => undefined}
          />
          <span class="grow"></span>
          <button type="button" class="primary rec"><Icon name="record" size="0.9em" /> Record 12 of 14 tracks</button>
        </div>
        <div class="tracks">
          {#each Array.from({ length: 14 }, (_, i) => i) as i (i)}
            <label class="track"><input type="checkbox" checked={i < 10 || i > 11} /><span class="num">{i < 12 ? `${Math.floor(i / 1) + 1}` : i === 12 ? 'L' : 'R'}</span></label>
          {/each}
        </div>
        <p class="soft new-line">
          <span class="sub new">Arm · record on the unit</span> not documented over MIDI: waits for a vendor source (decision 004). Import from its card stays Import’s multitrack.
        </p>
      </div>
    {:else if tier === 'control' && open.id === 'run'}
      <div class="run elsewhere">
        <div class="row">
          <button type="button" class="primary"><Icon name="play" size="0.9em" /> Start</button>
          <button type="button"><Icon name="pause" size="0.9em" /> Stop</button>
          <button type="button"><Icon name="resume" size="0.9em" /> Continue</button>
          <span class="grow"></span>
          <span class="label">Tempo</span><span class="num big-num">120.0</span>
        </div>
        <p class="soft">
          It follows a clock and its run (its driver’s <code>clock</code>): MIDI Start, Stop and Continue as Novation’s Programmer’s Reference documents them, sent only while this
          computer leads its clock in {mock.setup?.title ?? 'the setup'}. Who leads, and the NTS-1 following it, is Edit › MIDI.
        </p>
        <p class="soft">
          <span class="sub new">Its sequence edited, kept and loaded</span>: a project’s patterns aren’t documented over MIDI; left for a vendor source (decision 004).
        </p>
      </div>
    {:else if tier === 'edit' && open.id === 'general'}
      <div class="general">
        <Section title="Checks" count={mock.checks.length}>
          {#each mock.checks as c (c.tier)}
            <p class="line"><Dot tone={c.ok === true ? 'ok' : c.ok === false ? 'warn' : 'off'} /><b>{c.tier}</b><span class="soft">{c.says}</span></p>
          {/each}
          {#snippet actions()}<button type="button" class="small">Run its checks</button>{/snippet}
        </Section>
        <Section title="History" count={mock.history.length}>
          {#each mock.history as h (h.at + h.what)}
            <p class="line"><span class="num soft">{h.at}</span>{h.what}</p>
          {/each}
          {#snippet actions()}<button type="button" class="small">Read now</button>{/snippet}
        </Section>
        <Section title="Presets" count={mock.presets.length}>
          {#each mock.presets as p (p)}
            <p class="line"><Icon name="file" size="0.9em" />{p}<span class="grow"></span><button type="button" class="small">Recall</button></p>
          {:else}
            <p class="soft">None kept: its knobs as they stand can be kept as one (decision 145).</p>
          {/each}
          {#snippet actions()}<button type="button" class="small">Keep as preset</button>{/snippet}
        </Section>
        <Section title="Setups" count={mock.setup ? 2 : 0}>
          {#if mock.setup}
            <p class="line"><Dot tone="live" />{mock.setup.title}<span class="soft">the app runs on it · {mock.setup.routes.length} routes</span></p>
            <p class="line"><Dot tone="off" />Live rig<span class="soft">loads preset “Live set A”</span></p>
          {:else}
            <p class="soft">In no setup.</p>
          {/if}
          {#snippet actions()}<button type="button" class="small">Add to a setup…</button>{/snippet}
        </Section>
      </div>
    {:else if tier === 'edit' && (open.id === 'midi' || open.id === 'audio')}
      {@const signal = open.id}
      <div class="jackpage">
        <Section title="Its {signal === 'midi' ? 'MIDI' : 'audio'} jacks">
          {@render jacks(signal)}
        </Section>
        {#if loaded}
          <Section title="Routes in {loaded.title}" count={routeRows(signal).length}>
            {@render routes(signal)}
            {#snippet actions()}<button type="button" class="small"><Icon name="plug" size="0.9em" /> Route…</button>{/snippet}
          </Section>
          {#if signal === 'midi'}
            <Section title="Controls" count={loaded.controls.length}>
              {#each loaded.controls as c (c.cc)}
                <p class="line"><span class="num">{c.cc}</span><span class="soft">{c.from}</span>→ {c.to}</p>
              {:else}
                <p class="soft">No control of it bound to a knob.</p>
              {/each}
              {#snippet actions()}<button type="button" class="small"><Icon name="link" size="0.9em" /> Learn a knob</button>{/snippet}
            </Section>
            {#if has('sequencer')}
              <Section title="Clock">
                <p class="line"><Dot tone="ok" />This computer leads it; it passes the clock on its MIDI Out to the NTS-1 mkII.</p>
              </Section>
            {/if}
          {/if}
        {:else}
          {@render nosetup(signal === 'midi' ? 'what it sends and takes' : 'where its sound goes')}
        {/if}
      </div>
    {:else if tier === 'control' && open.id === 'patches'}
      <Table
        columns={[
          { id: 'title', label: 'Patch' },
          { id: 'category', label: 'Category', width: '8rem' },
          { id: 'load', label: 'Load into', align: 'end', width: '12rem' },
          { id: 'edit', label: 'Edit', quiet: true, align: 'end', width: '5rem' },
        ]}
        rows={PATCHES}
        key={(p: Patch) => p.name}
        label="Patches for it"
      >
        {#snippet cell(p: Patch, c)}
          {#if c.id === 'title'}<span class="pt">
              {#if p.in}<Dot tone="live" title="Synth {p.in} plays it" />{/if}{p.title}
            </span>
          {:else if c.id === 'category'}<span class="soft">{p.category}</span>
          {:else if c.id === 'load'}<span class="load">
              <button type="button" class="small" class:on={p.in === 1}>Synth 1</button><button type="button" class="small" class:on={p.in === 2}>Synth 2</button>
            </span>
          {:else if p.in}<a class="soft" href="#t-{mock.id}-edit-patch-editor" title="Edit › Patch editor, Synth {p.in}">Edit</a>
          {/if}
        {/snippet}
      </Table>
    {:else if tier === 'edit' && open.id === 'samples'}
      <Table
        columns={[
          { id: 'title', label: 'Sample or pack' },
          { id: 'what', label: 'What', width: '14rem' },
          { id: 'kept', label: 'Kept', width: '10rem' },
        ]}
        rows={SAMPLES}
        key={(s: Sample) => s.name}
        label="Samples for it"
      >
        {#snippet cell(s: Sample, c)}
          {#if c.id === 'title'}<span class="pt">
              {#if s.on}<Dot tone="live" title="on it now" />{/if}{s.title}
            </span>
          {:else if c.id === 'what'}<span class="soft">{s.what}</span>
          {:else}<span class="soft">{s.kept}</span>
          {/if}
        {/snippet}
      </Table>
    {:else if tier === 'edit' && open.id === 'recordings'}
      <Table
        columns={[
          { id: 'title', label: 'Recording' },
          { id: 'tracks', label: 'Tracks', width: '10rem' },
          { id: 'where', label: 'From', width: '13rem' },
          { id: 'at', label: 'When', width: '8rem' },
        ]}
        rows={RECORDINGS}
        key={(r: Rec) => r.name}
        label="Recordings from it"
      >
        {#snippet cell(r: Rec, c)}
          {#if c.id === 'title'}{r.title}{:else if c.id === 'tracks'}<span class="num soft">{r.tracks}</span>{:else if c.id === 'where'}<span class="soft">
              {r.where}
            </span>{:else}<span class="soft">{r.at}</span>{/if}
        {/snippet}
      </Table>
    {:else if tier === 'edit' && open.id === 'patch-editor'}
      <PatchEditor body={initialPatch('Initial')} from={initialPatch('Initial')} live onset={() => undefined} />
    {:else if tier === 'manage' && open.id === 'device'}
      <div class="manage">
        <Section title="Its driver">
          <p class="line">
            <b>{driver?.name ?? mock.driver}</b><code class="soft">{mock.driver}</code>{#if driver?.maker}<span class="soft">{driver.maker}</span>{/if}
          </p>
          {#if mock.driver === 'midi-device'}
            <p class="line">
              <Dot tone="look" />No driver knows it: it is spoken to as any MIDI device.<span class="grow"></span><button type="button" class="small">Choose a driver…</button>
            </p>
          {/if}
          {#each driver?.documents ?? [] as d (d.id)}<p class="line"><Icon name="file" size="0.9em" />{d.title}<span class="soft">{d.kind}</span></p>{/each}
        </Section>
        <Section title="Firmware">
          <p class="line">
            <span class="num">{mock.firmware}</span><span class="grow"></span><button type="button" class="small">Say…</button><button type="button" class="small">Read</button>
          </p>
        </Section>
        <Section title="What it holds">
          <p class="line">
            Read it into a snapshot of what it holds; a write first keeps one (decision 004).<span class="grow"></span><button type="button" class="small">Read</button>
          </p>
        </Section>
        <section class="danger">
          <p class="line">
            <b>Delete this device’s page</b><span class="soft">its history and snapshots listed first; pages made for it stay</span><span class="grow"></span><button
              type="button"
              class="small"
            >
              <Icon name="trash" size="0.9em" /> Delete…
            </button>
          </p>
        </section>
      </div>
    {:else if tier === 'manage' && open.id === 'probe'}
      <div class="manage">
        {#each [['Device', 'it answers, its firmware, its identity'], ['Wire', 'each route heard where the setup says it goes'], ['Interplay', 'its clock followed, a preset loaded as kept']] as [t, what] (t)}
          <p class="line probe"><b>{t}</b><span class="soft">{what}</span><span class="grow"></span><button type="button" class="small">Probe</button></p>
        {/each}
      </div>
    {:else}
      <p class="todo">{open.label}: as today’s, moved here.</p>
    {/if}
  {/if}
</div>

<style>
  .page {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
  }
  .tiers {
    display: flex;
    align-items: center;
    gap: 0.2rem;
    border-bottom: 1px solid var(--line);
    flex-wrap: wrap;
  }
  .tiers a {
    color: var(--soft);
    text-decoration: none;
  }
  .tier {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.45rem 0.7rem;
    border-bottom: 2px solid transparent;
    font-size: 0.88rem;
  }
  .tier.on {
    color: var(--text);
    border-bottom-color: var(--text);
    font-weight: 600;
  }
  .count {
    font: 0.68rem var(--mono);
    color: var(--faint, var(--soft));
  }
  .subs {
    display: inline-flex;
    gap: 0.15rem;
    margin-right: 0.6rem;
    padding-left: 0.3rem;
    border-left: 1px solid var(--line);
  }
  .subs a {
    padding: 0.3rem 0.15rem;
    font-size: 0.84rem;
  }
  .subs a.on {
    color: var(--text);
  }
  .subs a.on .sub {
    background: color-mix(in oklab, var(--text) 10%, transparent);
  }
  .sub {
    display: inline-block;
    padding: 0.1rem 0.45rem;
    border: 1px solid var(--line);
    border-radius: 3px;
  }
  .sub.new {
    border-style: dashed;
    border-color: var(--line-strong);
  }
  .sub.elsewhere {
    border-style: dotted;
    border-color: var(--line-strong);
  }
  .address {
    margin-left: auto;
    font: 0.7rem var(--mono);
    color: var(--soft);
  }
  .why {
    margin: 0;
    font-size: 0.8rem;
    display: flex;
    gap: 0.5rem;
    align-items: baseline;
  }
  .overview {
    display: grid;
    grid-template-columns: minmax(16rem, 22rem) 1fr;
    gap: 1rem;
    align-items: start;
  }
  .faceside {
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
    border: 1px solid var(--line);
    border-radius: 6px;
    padding: 0.9rem;
  }
  .big {
    display: grid;
    place-items: center;
    padding: 0.4rem 0;
  }
  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 0.25rem 0.8rem;
    margin: 0;
    font-size: 0.82rem;
  }
  dd {
    margin: 0;
  }
  .play {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    border-top: 1px solid var(--line);
    padding-top: 0.7rem;
  }
  .keys {
    --wm-keys-height: 4.5rem;
  }
  .keys.wide {
    --wm-keys-height: 6rem;
  }
  .side {
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
  }
  .roles {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
    gap: 0.7rem;
  }
  .standing {
    border: 1px dashed var(--line-strong);
    border-radius: 6px;
    padding: 0.6rem 0.8rem;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    font-size: 0.82rem;
  }
  .standing div {
    display: flex;
    gap: 0.7rem;
    align-items: center;
  }
  .standing a {
    margin-left: auto;
  }
  .check {
    display: inline-flex;
    gap: 0.3rem;
    align-items: center;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    flex-wrap: wrap;
  }
  .grow {
    flex: 1;
  }
  .audition,
  .record,
  .run {
    border: 1px dotted var(--line-strong);
    border-radius: 6px;
    padding: 0.9rem;
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
  }
  .through {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    border-top: 1px solid var(--line);
    padding-top: 0.7rem;
    font-size: 0.85rem;
  }
  .tracks {
    display: grid;
    grid-template-columns: repeat(14, 1fr);
    gap: 0.3rem;
  }
  .track {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.2rem;
    border: 1px solid var(--line);
    border-radius: 4px;
    padding: 0.4rem 0;
    font-size: 0.75rem;
  }
  .big-num {
    font-size: 1.2rem;
  }
  .rec {
    color: var(--warn, #e66);
  }
  .general {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1rem 1.4rem;
  }
  .jackpage,
  .manage {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }
  .line {
    display: flex;
    gap: 0.6rem;
    align-items: center;
    margin: 0.3rem 0;
    font-size: 0.85rem;
  }
  .jacks {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }
  .jack {
    display: inline-flex;
    gap: 0.4rem;
    align-items: center;
    border: 1px solid var(--line);
    border-radius: 4px;
    padding: 0.25rem 0.5rem;
    font-size: 0.8rem;
  }
  .jack.used {
    border-color: var(--line-strong);
  }
  .jl {
    font-weight: 600;
  }
  .empty {
    border: 1px dashed var(--line-strong);
    border-radius: 6px;
    padding: 0.8rem 1rem;
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  p.empty {
    flex-direction: row;
    align-items: center;
    gap: 0.6rem;
  }
  .empty p {
    margin: 0;
    display: flex;
    gap: 0.5rem;
    align-items: center;
  }
  .pt {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
  }
  .load {
    display: inline-flex;
    gap: 0.3rem;
  }
  .load .on {
    border-color: var(--accent);
  }
  .danger {
    border: 1px solid color-mix(in oklab, var(--warn, #e66) 45%, var(--line));
    border-radius: 6px;
    padding: 0.3rem 0.8rem;
  }
  .soft {
    color: var(--soft);
  }
  .todo {
    border: 1px dashed var(--line-strong);
    border-radius: 6px;
    padding: 1.2rem;
    color: var(--soft);
    margin: 0;
  }
  .new-line {
    margin: 0;
    font-size: 0.8rem;
  }
  .run p {
    margin: 0;
    font-size: 0.82rem;
  }
</style>
