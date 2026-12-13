<script lang="ts">
  // A setup's checks (decisions 098, 099, 109 and 158): every check the providers declare, by tier, shown in one of three
  // modes, Evaluate (what is going on), Capture (kept as what should be) and Verify (what is, against what was kept),
  // the three as `Steps`, each one's name showing it and its button doing it: Evaluate all, the captures reviewed,
  // Verify all. Each tier a `Fold`, its verdict and its gist on its line, open where it wants a look or holds the row
  // chosen; inside, each check a row with its verdict, what it says first and its one action (in Capture, what it keeps,
  // when and where). A row chosen shows beside the list what it says whole, how far it is, its options and what it found.
  // Of the setup open, or of what is plugged in.
  import { TIERS, worst, type CheckMode, type CheckResult, type CheckTier, type SetupPage } from '../core';
  import { checks } from './checks.svelte';
  import { checksHere, type Check, type CheckScope, type CheckTarget } from './contrib';
  import { clocks } from './clock.svelte';
  import { deviceProbe } from './device-probe.svelte';
  import { devices } from './devices.svelte';
  import { probe } from './probe.svelte';
  import { route } from './route.svelte';
  import { session } from './session.svelte';
  import { setups } from './setups.svelte';
  import Says from './Says.svelte';
  import Verdict from './Verdict.svelte';
  import ViewHead from './ViewHead.svelte';
  import Delta from '../ui/Delta.svelte';
  import Dot from '../ui/Dot.svelte';
  import Fold from '../ui/Fold.svelte';
  import Meter from '../ui/Meter.svelte';
  import Pill from '../ui/Pill.svelte';
  import Section from '../ui/Section.svelte';
  import Split from '../ui/Split.svelte';
  import Steps, { type Step } from '../ui/Steps.svelte';
  import Table, { type TableColumn } from '../ui/Table.svelte';
  import type { Tone } from '../ui/tone';

  // the setup it checks: the page open, if a setup, else what is plugged in now
  const setupPage = $derived.by(() => {
    const p = route.page ? session.library?.pages.get(route.page) : undefined;
    return p?.kind === 'setup' ? (p as SetupPage) : undefined;
  });
  const setupPages = $derived([...(session.library?.pages.values() ?? [])].filter((p): p is SetupPage => p.kind === 'setup'));
  const scope = $derived.by((): CheckScope => {
    void [devices.found, devices.audio, session.library];
    return { setup: setupPage ?? setups.current(), ...(setupPage ? { page: setupPage } : {}) };
  });

  type Row = { readonly id: string; readonly check: Check; readonly target: CheckTarget };
  // every check here, read again as what each reads changes
  const rows = $derived.by((): Row[] => {
    void [devices.found, devices.audio, session.library, deviceProbe.keeps, deviceProbe.results, probe.keeps];
    return checksHere(scope).map(({ check, target }) => ({ id: `${check.id}:${target.key}`, check, target }));
  });
  const mode = $derived(checks.mode);
  // each row's result in the mode shown, read with what it follows
  const results = $derived.by(() => {
    void [probe.result, probe.hearing, deviceProbe.results, setups.checks, clocks.backs, clocks.chosen, mode];
    return new Map(rows.map((r) => [r.id, r.check.result(scope, r.target, mode) ?? null]));
  });
  const captures = $derived.by(() => {
    void [probe.keeps, deviceProbe.keeps, session.library];
    return new Map(rows.map((r) => [r.id, r.check.captured?.(scope, r.target)]));
  });
  const offered = (r: Row, m: CheckMode = mode) => r.check.modes[m];
  const blockedOf = (r: Row, m: CheckMode = mode) => offered(r, m)?.blocked?.(scope, r.target);
  const runningOf = (r: Row) => !!r.check.running?.(scope, r.target);
  const busy = $derived(rows.some(runningOf) || !!checks.readying);

  // the rows a mode lists: in Capture those that keep or have kept, else every one
  const listed = $derived(mode === 'capture' ? rows.filter((r) => offered(r, 'capture') || captures.get(r.id)) : rows);
  const tiers = $derived(TIERS.filter((t) => listed.some((r) => r.check.tier === t.id)));
  const tierRows = (t: CheckTier) => listed.filter((r) => r.check.tier === t);
  const tierVerdict = (t: CheckTier) => {
    const vs = tierRows(t).flatMap((r) => (results.get(r.id) ? [results.get(r.id)!.verdict] : []));
    return vs.length ? worst(vs) : undefined;
  };

  // the row chosen: the person's, else the first
  const chosen = $derived(rows.find((r) => r.id === checks.chosen) ?? rows[0]);
  const chosenResult = $derived(chosen ? results.get(chosen.id) : null);

  // the chosen check's detail stands beside the tiers from this width (two of Split's 22rem and its gap), else under its row
  const SIDE_BY_SIDE = 46 * 16;
  let width = $state(0);

  const MODES: readonly { id: CheckMode; label: string; about: string }[] = [
    { id: 'evaluate', label: 'Evaluate', about: 'See what is going on: each check run on what is plugged in now, nothing kept.' },
    {
      id: 'capture',
      label: 'Capture',
      about: 'Keep what was evaluated as what should be, on pages beside the setup’s and each device’s: what it would change is shown before it is kept, and Undo takes it back.',
    },
    { id: 'verify', label: 'Verify', about: 'Compare what is with what was kept. Verify all runs every check in order and stops at the first that warns.' },
  ];
  const verifiable = $derived(rows.filter((r) => offered(r, 'verify') && !blockedOf(r, 'verify')));
  // the three modes as steps: how many evaluated, how many kept, what Verify all last said
  const evaluated = $derived.by(() => {
    void [probe.result, probe.hearing, deviceProbe.results, setups.checks, clocks.backs, clocks.chosen];
    return evaluable.filter((r) => r.check.result(scope, r.target, 'evaluate'));
  });
  const evaluable = $derived(rows.filter((r) => offered(r, 'evaluate')?.run && !r.target.onDemand));
  const capturable = $derived(rows.filter((r) => offered(r, 'capture')));
  const keptCount = $derived(capturable.filter((r) => captures.get(r.id)).length);
  const said = (m: CheckMode) => (checks.ready?.mode === m ? checks.ready : undefined);
  const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
  const modeSteps = $derived<Step[]>([
    {
      id: 'evaluate',
      label: 'Evaluate',
      act: 'Evaluate all',
      says: said('evaluate')?.says ?? (evaluated.length ? `${evaluated.length} of ${evaluable.length} evaluated` : 'see what is going on, nothing kept'),
      state: !evaluable.length ? 'later' : evaluated.length >= evaluable.length ? 'done' : 'next',
      why: evaluable.length ? `Evaluate ${evaluable.length} in order` : 'Nothing here can be evaluated',
    },
    {
      id: 'capture',
      label: 'Capture',
      act: 'Review',
      says: capturable.length ? `${keptCount} of ${capturable.length} kept` : 'nothing here keeps anything',
      state: !capturable.length || !evaluated.length ? 'later' : keptCount >= capturable.length ? 'done' : 'next',
      why: capturable.length ? 'Evaluate first: a capture keeps what was evaluated' : 'Nothing here can be captured',
    },
    {
      id: 'verify',
      label: 'Verify',
      act: 'Verify all',
      says: said('verify')?.says ?? (verifiable.length ? `${plural(verifiable.length, 'check')} to verify` : 'what is, against what was kept'),
      state: said('verify')?.ok ? 'done' : verifiable.length ? 'next' : 'later',
      why: verifiable.length ? `Verify ${verifiable.length} in order, stopping at the first that warns` : 'Nothing to verify yet: evaluate and capture first',
    },
  ]);
  function doStep(id: string) {
    checks.setMode(id as CheckMode);
    if (id === 'evaluate' || id === 'verify') void checks.runAll(scope, rows, id);
  }

  // a tier open: the person's word, else where it wants a look or holds the row chosen
  let tierOpen = $state<Record<string, boolean>>({});
  const opens = (t: CheckTier) => {
    const said = tierOpen[`${mode}:${t}`];
    if (said !== undefined) return said;
    const v = tierVerdict(t);
    return (v !== undefined && v !== 'clear') || chosen?.check.tier === t;
  };
  const gist = (t: CheckTier) => {
    const rs = tierRows(t);
    if (mode === 'capture') {
      const k = rs.filter((r) => captures.get(r.id)).length;
      return `${k} of ${rs.length} kept`;
    }
    const looks = rs.find((r) => results.get(r.id) && results.get(r.id)!.verdict !== 'clear');
    const ran = rs.filter((r) => results.get(r.id)).length;
    if (looks) return `${looks.check.label}: ${firstLine(looks)}`;
    return ran ? `${ran} of ${rs.length} ${mode === 'verify' ? 'verified' : 'evaluated'}, all clear` : 'not run yet';
  };
  const TONE: Record<CheckResult['verdict'], Tone> = { clear: 'ok', look: 'look', warn: 'warn', blocked: 'warn' };
  const toneOf = (r: Row): Tone => (runningOf(r) ? 'live' : results.get(r.id) ? TONE[results.get(r.id)!.verdict] : 'off');
  const firstLine = (r: Row) => results.get(r.id)?.lines[0]?.says ?? (offered(r) ? (blockedOf(r) ?? 'Not run yet.') : 'Not offered in this mode.');
  const labelOf = (r: Row, m: CheckMode = mode) => {
    const l = offered(r, m)?.label;
    return (typeof l === 'function' ? l(scope, r.target) : l) ?? MODES.find((x) => x.id === m)!.label;
  };
  const when = (at: string | undefined) => {
    if (!at) return '';
    const s = (Date.now() - Date.parse(at)) / 1000;
    return s < 60 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : new Date(at).toLocaleDateString();
  };
  const seconds = (ms: number) => (ms < 60_000 ? `${Math.round(ms / 1000)} s` : `${Math.floor(ms / 60_000)} min ${Math.round((ms % 60_000) / 1000)} s`);

  function run(r: Row, m: CheckMode = mode) {
    checks.chosen = r.id;
    void offered(r, m)?.run?.(scope, r.target);
  }
  function chooseSetup(name: string) {
    route.go('checks', name || null);
  }

  const LIST: readonly TableColumn[] = [
    { id: 'dot', label: 'Verdict', quiet: true, width: '1.5rem' },
    { id: 'check', label: 'Check', width: '30%' },
    { id: 'says', label: 'Says' },
    { id: 'act', label: 'Action', quiet: true, align: 'end', width: '1%' },
  ];
  const KEPT: readonly TableColumn[] = [
    { id: 'check', label: 'Check', width: '30%' },
    { id: 'kept', label: 'Kept' },
    { id: 'act', label: 'Actions', quiet: true, align: 'end', width: '1%' },
  ];
</script>

<ViewHead
  title="Checks"
  about="A setup checked tier by tier: its connections, its routing, its clock, its devices and its sound; each evaluated, captured as what should be, and verified against it."
>
  <label class="of">
    <span class="soft">of</span>
    <select value={setupPage?.name ?? ''} aria-label="The setup checked" onchange={(e) => chooseSetup((e.currentTarget as HTMLSelectElement).value)}>
      <option value="">what is plugged in now</option>
      {#each setupPages as p (p.name)}<option value={p.name}>{p.title}</option>{/each}
    </select>
  </label>
</ViewHead>

<div class="modes">
  <Steps
    label="What the checks do"
    steps={modeSteps}
    {busy}
    current={mode}
    onshow={(id) => checks.setMode(id as CheckMode)}
    onstep={doStep}
    end={checks.readying ? running : undefined}
  />
</div>
{#snippet running()}
  {#if checks.readying}
    <span class="readying">
      <Meter
        value={checks.readying.n / checks.readying.of}
        progress
        label={checks.readying.mode === 'verify' ? 'Verify all' : 'Evaluate all'}
        text="{checks.readying.n} of {checks.readying.of}: {checks.readying.says}"
      />
    </span>
    <button onclick={() => checks.stopAll()}>Stop</button>
  {/if}
{/snippet}
<p class="soft small intro">
  {MODES.find((m) => m.id === mode)!.about}
  {#if said(mode)}<Pill tone={said(mode)!.ok ? 'normal' : 'warn'}>{said(mode)!.says}</Pill>{/if}
</p>

{#snippet act(r: Row, m: CheckMode = mode)}
  {@const o = offered(r, m)}
  {#if o?.run}
    {@const why = blockedOf(r, m)}
    <button
      class="small-btn"
      class:primary={r === chosen}
      disabled={busy || !!why}
      title={why ?? `${labelOf(r, m)}: ${r.target.label}`}
      onclick={(e) => (e.stopPropagation(), run(r, m))}
    >
      {labelOf(r, m)}
    </button>
  {/if}
{/snippet}

{#snippet checkCell(r: Row)}
  <span class="name">{r.check.label}</span>
  {#if r.target.href && r.target.key !== 'setup'}
    <span class="soft target">
      {#if r.target.href}<a href={r.target.href}>{r.target.label}</a>{:else}{r.target.label}{/if}
    </span>
  {/if}
{/snippet}

{#snippet tiersList(inline: boolean)}
  <div class="tiers">
    {#each tiers as t (t.id)}
      {@const v = mode === 'capture' ? undefined : tierVerdict(t.id)}
      {@const n = tierRows(t.id).length}
      <Fold title={t.label} sub={n === 1 ? '1 check' : `${n} checks`} bind:open={() => opens(t.id), (o) => (tierOpen = { ...tierOpen, [`${mode}:${t.id}`]: o })}>
        {#snippet status()}{#if v}<Verdict verdict={v} />{/if}{/snippet}
        {#snippet facts()}{gist(t.id)}{/snippet}
        <p class="soft small tierline">{t.modes[mode]}</p>
        {#if mode === 'capture'}
          <Table
            columns={KEPT}
            rows={tierRows(t.id)}
            key={(r) => r.id}
            label="What each {t.label} check keeps"
            selected={chosen?.id ?? null}
            onselect={(k) => (checks.chosen = k)}
            compact
          >
            {#snippet cell(r, c)}
              {@const k = captures.get(r.id)}
              {#if c.id === 'check'}{@render checkCell(r)}
              {:else if c.id === 'kept'}
                {#if k}
                  <span class="kept-says">{k.says}</span>
                  <span class="soft where">
                    {k.at ? `${when(k.at)}, ` : ''}in {#if k.href}<a href={k.href}>{k.where}</a>{:else}{k.where}{/if}
                  </span>
                {:else}<span class="soft">nothing kept yet</span>{/if}
              {:else if c.id === 'act'}
                <span class="acts">
                  {#if !k || !blockedOf(r, 'capture')}{@render act(r, 'capture')}{/if}
                  {#if k?.local && r.check.forget}<button
                      class="ghost small-btn"
                      disabled={busy}
                      title="Forget what it kept in this browser"
                      onclick={(e) => (e.stopPropagation(), r.check.forget!(scope, r.target))}
                    >
                      Forget
                    </button>{/if}
                </span>
              {/if}
            {/snippet}
          </Table>
        {:else}
          <Table columns={LIST} rows={tierRows(t.id)} key={(r) => r.id} label="{t.label} checks" selected={chosen?.id ?? null} onselect={(k) => (checks.chosen = k)} compact>
            {#snippet cell(r, c)}
              {#if c.id === 'dot'}<Dot tone={toneOf(r)} title={results.get(r.id)?.verdict ?? (runningOf(r) ? 'running' : 'not run')} />
              {:else if c.id === 'check'}{@render checkCell(r)}
              {:else if c.id === 'says'}<span class="says" class:soft={!results.get(r.id)}>{firstLine(r)}</span>
              {:else if c.id === 'act'}{@render act(r)}{/if}
            {/snippet}
          </Table>
        {/if}
        {#if inline && chosen?.check.tier === t.id && tierRows(t.id).includes(chosen)}{@render chosenDetail(true)}{/if}
      </Fold>
    {:else}
      <p class="soft">{mode === 'capture' ? 'Nothing here can be captured.' : 'Nothing to check: plug something in, or open a setup.'}</p>
    {/each}
    {#if inline && chosen && !listed.includes(chosen)}{@render chosenDetail(true)}{/if}
  </div>
{/snippet}
{#snippet chosenDetail(inline: boolean)}
  {#if chosen}
    {@const progress = chosen.check.progress?.(scope, chosen.target)}
    {@const error = chosen.check.error?.(scope, chosen.target)}
    {@const kept = captures.get(chosen.id)}
    {@const est = chosen.check.estimateMs?.(scope, chosen.target, mode)}
    {@const Detail = chosen.check.detail}
    {@const pending = chosen.check.pending?.(scope, chosen.target)}
    <aside class="detail" class:inline aria-label="The check chosen">
      <Section
        title={chosen.target.key === 'setup' || chosen.target.label === chosen.check.label ? chosen.check.label : `${chosen.check.label} · ${chosen.target.label}`}
        level={2}
      >
        {#snippet status()}{#if chosenResult}<Verdict verdict={chosenResult.verdict} />{/if}{/snippet}
        {#snippet actions()}
          {#if runningOf(chosen) && chosen.check.stop}<button onclick={() => chosen.check.stop!()}>Stop</button>
          {:else}{@render act(chosen)}{/if}
        {/snippet}
        {#if chosen.check.about}<p class="small">{chosen.check.about}</p>{/if}
        {#if est && offered(chosen)?.run}<p class="soft small">About {seconds(est)}.</p>{/if}
        {#if offered(chosen) && blockedOf(chosen) && !runningOf(chosen)}<p class="small look">{blockedOf(chosen)}</p>{/if}
        {#if progress}<Meter value={progress.n / progress.of} progress label="How far along" text="{progress.says} · {progress.n} of {progress.of}" />{/if}
        {#if error}<p class="warn small" role="alert">{error}</p>{/if}
        {#if chosenResult}<Says lines={chosenResult.lines} />{/if}
        {#if kept}
          <p class="small kept">
            <span class="cell-ui-caps">Kept</span>
            {kept.says}{kept.at ? `, ${when(kept.at)}` : ''}, in {#if kept.href}<a href={kept.href}>{kept.where}</a>{:else}{kept.where}{/if}.
          </p>
        {/if}
        {#if mode === 'capture' && pending?.length}
          <div class="pending">
            <span class="cell-ui-caps">A capture would change</span>
            <Delta rows={pending} label="What a capture changes" />
          </div>
        {/if}
        {#if Detail}<Detail {scope} target={chosen.target} {mode} />{/if}
      </Section>
    </aside>
  {:else if !inline}
    <p class="soft">Nothing to check: plug something in, or open a setup.</p>
  {/if}
{/snippet}

<!-- beside the tiers where there is room for both; else under its row, inside its tier (a tablet with the side pane open) -->
<div class="checks" bind:clientWidth={width}>
  {#if width && width < SIDE_BY_SIDE}
    {@render tiersList(true)}
  {:else}
    <Split shares={[3, 2]} min="22rem" label="The checks, and the one chosen">
      {#snippet start()}{@render tiersList(false)}{/snippet}
      {#snippet end()}{@render chosenDetail(false)}{/snippet}
    </Split>
  {/if}
</div>

<style>
  .of {
    display: inline-flex;
    gap: var(--cell-ui-space-3);
    align-items: center;
  }
  .modes {
    margin: var(--cell-ui-space-4) 0 var(--cell-ui-space-2);
  }
  .readying {
    flex: 1;
    min-width: 14rem;
  }
  .intro {
    display: flex;
    flex-wrap: wrap;
    gap: var(--cell-ui-space-3);
    align-items: center;
    margin: 0 0 var(--cell-ui-space-5);
  }
  .small {
    font-size: 0.8rem;
  }
  .tierline {
    margin: 0;
  }
  .name {
    font-weight: 500;
  }
  .target {
    display: block;
    font-size: 0.78rem;
  }
  .says {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .pending {
    display: flex;
    flex-direction: column;
    gap: var(--cell-ui-space-2);
    margin: var(--cell-ui-space-3) 0;
  }
  .where {
    display: block;
    font-size: 0.78rem;
  }
  .acts {
    display: inline-flex;
    gap: var(--cell-ui-space-2);
    white-space: nowrap;
  }
  .small-btn {
    min-height: 1.6rem;
    padding: 0 0.55rem;
    font-size: 0.78rem;
    white-space: nowrap;
  }
  .detail.inline {
    position: static;
  }
  .detail {
    position: sticky;
    top: var(--cell-ui-space-4);
    padding: var(--cell-ui-space-4) var(--cell-ui-space-5);
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--panel);
  }
  .kept {
    display: flex;
    flex-wrap: wrap;
    gap: var(--cell-ui-space-3);
    align-items: baseline;
  }
  .warn {
    color: var(--warn);
  }
  .look {
    color: var(--look);
  }
  .tiers {
    display: grid;
    gap: var(--cell-ui-space-3);
    min-width: 0;
  }
</style>
