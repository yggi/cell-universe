<script lang="ts">
  // A setup's checks (decisions 098, 099 and 109): every check the providers declare, by tier, shown in one of three
  // modes, Evaluate (what is going on), Capture (kept as what should be) and Verify (what is, against what was kept).
  // Evaluate and Verify list the tiers, each check a row with its verdict, what it says first and its one action;
  // Capture is one table of what each check keeps, when and where. A row chosen shows beside the list what it says
  // whole, how far it is, its options and what it found. Verify all runs every verify in order and stops at the first
  // that warns. Of the setup open, or of what is plugged in.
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
  import Bar from '../ui/Bar.svelte';
  import Delta from '../ui/Delta.svelte';
  import Dot from '../ui/Dot.svelte';
  import Meter from '../ui/Meter.svelte';
  import Pill from '../ui/Pill.svelte';
  import Section from '../ui/Section.svelte';
  import Split from '../ui/Split.svelte';
  import Table, { type TableColumn } from '../ui/Table.svelte';
  import TabList from '../ui/TabList.svelte';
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

  const tiers = $derived(TIERS.filter((t) => rows.some((r) => r.check.tier === t.id)));
  const tierRows = (t: CheckTier) => rows.filter((r) => r.check.tier === t);
  const tierVerdict = (t: CheckTier) => {
    const vs = tierRows(t).flatMap((r) => (results.get(r.id) ? [results.get(r.id)!.verdict] : []));
    return vs.length ? worst(vs) : undefined;
  };

  // the row chosen: the person's, else the first
  const chosen = $derived(rows.find((r) => r.id === checks.chosen) ?? rows[0]);
  const chosenResult = $derived(chosen ? results.get(chosen.id) : null);

  const MODES: readonly { id: CheckMode; label: string; about: string }[] = [
    { id: 'evaluate', label: 'Evaluate', about: 'See what is going on: each check run on what is plugged in now, nothing kept.' },
    {
      id: 'capture',
      label: 'Capture',
      about: 'Keep what was evaluated as what should be, on pages beside the setup’s and each device’s: what it would change is shown before it is kept, and Undo takes it back.',
    },
    { id: 'verify', label: 'Verify', about: 'Compare what is with what was kept. Verify all runs every check in order and stops at the first that warns.' },
  ];
  const tabs = $derived(
    MODES.map((m) => ({
      id: m.id,
      label: m.label,
      count: m.id === 'capture' ? [...captures.values()].filter(Boolean).length : rows.filter((r) => offered(r, m.id)).length,
    })),
  );
  const verifiable = $derived(rows.filter((r) => offered(r, 'verify') && !blockedOf(r, 'verify')));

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
  <Bar>
    <TabList {tabs} value={mode} label="What the checks do" onselect={(id) => checks.setMode(id as CheckMode)} flush />
    {#snippet end()}
      {#if checks.readying}
        <span class="readying">
          <Meter value={checks.readying.n / checks.readying.of} progress label="Verify all" text="{checks.readying.n} of {checks.readying.of}: {checks.readying.says}" />
        </span>
        <button onclick={() => checks.stopAll()}>Stop</button>
      {:else if mode === 'verify'}
        <button
          class="primary"
          disabled={busy || !verifiable.length}
          title={verifiable.length ? `Verify ${verifiable.length} in order, stopping at the first that warns` : 'Nothing to verify yet: evaluate and capture first'}
          onclick={() => checks.verifyAll(scope, rows)}
        >
          Verify all
        </button>
      {/if}
    {/snippet}
  </Bar>
</div>
<p class="soft small intro">
  {MODES.find((m) => m.id === mode)!.about}
  {#if checks.ready && mode === 'verify'}<Pill tone={checks.ready.ok ? 'normal' : 'warn'}>{checks.ready.says}</Pill>{/if}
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

<Split shares={[3, 2]} min="22rem" label="The checks, and the one chosen">
  {#snippet start()}
    {#if mode === 'capture'}
      <Table
        columns={KEPT}
        rows={rows.filter((r) => offered(r, 'capture') || captures.get(r.id))}
        key={(r) => r.id}
        label="What each check keeps"
        selected={chosen?.id ?? null}
        onselect={(k) => (checks.chosen = k)}
        group={(r, i) => {
          const all = rows.filter((x) => offered(x, 'capture') || captures.get(x.id));
          return i === 0 || all[i - 1]!.check.tier !== r.check.tier ? TIERS.find((t) => t.id === r.check.tier)!.label : undefined;
        }}
        empty="Nothing here can be captured."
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
      <div class="tiers">
        {#each tiers as t (t.id)}
          {@const v = tierVerdict(t.id)}
          <Section title={t.label} level={2}>
            {#snippet status()}{#if v}<Verdict verdict={v} />{/if}{/snippet}
            <p class="soft small tierline">{t.modes[mode]}</p>
            <Table columns={LIST} rows={tierRows(t.id)} key={(r) => r.id} label="{t.label} checks" selected={chosen?.id ?? null} onselect={(k) => (checks.chosen = k)} compact>
              {#snippet cell(r, c)}
                {#if c.id === 'dot'}<Dot tone={toneOf(r)} title={results.get(r.id)?.verdict ?? (runningOf(r) ? 'running' : 'not run')} />
                {:else if c.id === 'check'}{@render checkCell(r)}
                {:else if c.id === 'says'}<span class="says" class:soft={!results.get(r.id)}>{firstLine(r)}</span>
                {:else if c.id === 'act'}{@render act(r)}{/if}
              {/snippet}
            </Table>
          </Section>
        {/each}
      </div>
    {/if}
  {/snippet}
  {#snippet end()}
    {#if chosen}
      {@const progress = chosen.check.progress?.(scope, chosen.target)}
      {@const error = chosen.check.error?.(scope, chosen.target)}
      {@const kept = captures.get(chosen.id)}
      {@const est = chosen.check.estimateMs?.(scope, chosen.target, mode)}
      {@const Detail = chosen.check.detail}
      {@const pending = chosen.check.pending?.(scope, chosen.target)}
      <aside class="detail" aria-label="The check chosen">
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
    {:else}
      <p class="soft">Nothing to check: plug something in, or open a setup.</p>
    {/if}
  {/snippet}
</Split>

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
    margin: calc(-1 * var(--cell-ui-space-3)) 0 var(--cell-ui-space-3);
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
  .tiers :global(.cell-ui-section + .cell-ui-section) {
    margin-top: var(--cell-ui-space-5);
  }
</style>
