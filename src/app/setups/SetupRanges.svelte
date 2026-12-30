<script lang="ts">
  // A setup's ranges (decision 168, #234), Settings › Ranges: the values its devices are kept in while the app runs on
  // it, each a parameter's bounds or every parameter two presets both set between their values; each with what its
  // device's state says now and whether that is outside. A range acts by warning (said once until it returns) or by
  // limiting (decision 169): held while this setup's limits are on in this browser, a parameter whose message is a
  // control change alone; the feedback limits its routes put on its mixers are listed first, derived, never kept.
  import {
    driverOf,
    feedbackLimits,
    limitable,
    outside,
    outsideWords,
    presetFor,
    rangesOf,
    rangeWords,
    valueWords,
    type DeviceParameter,
    type ParameterRange,
    type RangeAct,
    type SetupPage,
    type SetupRange,
  } from '../../core';
  import { Dot, Table } from '@yggi/cell-ui/ui';
  import Icon from '../Icon.svelte';
  import { devices } from '../devices.svelte';
  import { session } from '../session.svelte';
  import { setups } from '../setups.svelte';
  import { states } from '../states.svelte';
  import FromLayer from './FromLayer.svelte';
  import { isKept } from '../host-page';
  import { limits } from './ranges.svelte';
  import PickList from '../PickList.svelte';
  import { pageChoice } from '../pick.svelte';

  let { page }: { page: SetupPage } = $props();
  const parametersOf = (device: string): readonly DeviceParameter[] => {
    const d = devices.pages().find((p) => p.name === device);
    return (d && driverOf(d.driver)?.parameters) ?? [];
  };
  const pageOf = (n: string) => session.library?.pages.get(n);
  const own = $derived(page.ranges ?? []);
  const keyOf = (r: SetupRange) => `${r.device}:${r.between ? 'between' : r.parameter}`;
  // the feedback limits its routes put on its mixers (decision 169), unless a range of its own keeps that parameter
  const fromRoutes = $derived(feedbackLimits(setups.graph(setups.folded(page).setup)).filter((d) => !own.some((r) => keyOf(r) === keyOf(d))));
  const isDerived = (r: SetupRange) => fromRoutes.includes(r);
  const given = $derived([...fromRoutes, ...own]);
  const resolved = $derived((void session.library, rangesOf(given, pageOf, parametersOf)));
  const on = $derived(limits.isOn(page.name));
  const holding = $derived(limits.holding()?.name === page.name);
  const paused = $derived(limits.paused === page.name);
  /** Whether each parameter of a range can be held: limiting acts on control changes alone (decision 169). */
  const canHold = (r: SetupRange) => of(r).every((x) => limitable(x.parameter));
  const out = $derived(outside(resolved, (d) => states.of({ name: d })));
  const outKeys = $derived(new Set(out.map((o) => `${o.range.device}:${o.range.parameter.id}`)));
  const of = (r: SetupRange): ParameterRange[] => resolved.filter((x) => x.device === r.device && (r.between ? !!x.between : x.parameter.id === r.parameter));

  const COLUMNS = [
    { id: 'device', label: 'Device', width: '12rem' },
    { id: 'what', label: 'Keeps' },
    { id: 'range', label: 'Range', width: '12rem' },
    { id: 'now', label: 'Now', width: '12rem' },
    { id: 'act', label: 'Acts', width: '9rem' },
    { id: 'acts', label: 'Actions', width: '1%', quiet: true, align: 'end' as const },
  ];

  // a range being added: a device of the setup that has parameters, then a parameter's bounds or two presets
  const candidates = $derived(page.devices.filter((d) => parametersOf(d).length));
  let device = $state('');
  let how = $state<'parameter' | 'between'>('parameter');
  let parameter = $state('');
  let min = $state('');
  let max = $state('');
  let lo = $state('');
  let hi = $state('');
  let act = $state<RangeAct>('warn');
  const params = $derived(device ? parametersOf(device).filter((p) => p.domain.kind === 'range') : []);
  const presets = $derived.by(() => {
    if (!device) return [];
    const ps = parametersOf(device);
    return [...(session.library?.pages.values() ?? [])].filter((p) => 'meta' in p && Object.keys(presetFor(p, ps, device)).length > 0);
  });
  const num = (v: string) => (v.trim() === '' || !Number.isFinite(Number(v)) ? undefined : Number(v));
  const ready = $derived(!!device && (how === 'between' ? !!lo && !!hi && lo !== hi : !!parameter && (num(min) !== undefined || num(max) !== undefined)));

  function add() {
    if (!ready) return;
    const r: SetupRange =
      how === 'between'
        ? { device, between: [lo, hi], act }
        : { device, parameter, ...(num(min) !== undefined ? { min: num(min)! } : {}), ...(num(max) !== undefined ? { max: num(max)! } : {}), act };
    const rest = own.filter((x) => keyOf(x) !== keyOf(r));
    void setups.setRanges(page, [...rest, r], `${setups.title(device)} keeps a range in ${page.title}.`);
    parameter = min = max = lo = hi = '';
  }
  function actAs(r: SetupRange, to: RangeAct) {
    const next = isDerived(r) ? [...own, { ...r, act: to }] : own.map((x) => (keyOf(x) === keyOf(r) ? { ...x, act: to } : x));
    void setups.setRanges(page, next, `${setups.title(r.device)}’s range ${to === 'limit' ? 'limits' : 'warns'} in ${page.title}.`);
  }
  function remove(r: SetupRange) {
    void setups.setRanges(
      page,
      own.filter((x) => keyOf(x) !== keyOf(r)),
      `${setups.title(r.device)} keeps that range no more in ${page.title}.`,
    );
  }
</script>

{#snippet cell(r: SetupRange, c: { id: string })}
  {@const each = of(r)}
  {@const offs = each.filter((x) => outKeys.has(`${x.device}:${x.parameter.id}`))}
  {#if c.id === 'device'}{setups.title(r.device)}{#if isDerived(r)}<span
        class="soft"
        title="A send that comes back into its own mixer through the setup's cables: a feedback loop, held at its lowest"
      >
        {' · from its cables'}
      </span>{:else}<FromLayer {page} of="ranges" row={keyOf(r)} />{/if}
  {:else if c.id === 'what'}
    {#if r.between}between {pageOf(r.between[0])?.title ?? r.between[0]} and {pageOf(r.between[1])?.title ?? r.between[1]}
      <span class="soft">· {each.length} parameter{each.length === 1 ? '' : 's'}</span>
    {:else}{each[0]?.parameter.name ?? r.parameter}{/if}
  {:else if c.id === 'range'}{#if each.length === 1}{rangeWords(each[0]!)}{:else}<span class="soft">each its own</span>{/if}
  {:else if c.id === 'now'}
    {@const known = each.length === 1 ? states.of({ name: r.device }).values[each[0]!.parameter.id] : undefined}
    <span class="row">
      <Dot tone={offs.length ? 'warn' : 'ok'} />
      {#if offs.length}{offs.length === 1 && each.length === 1 ? `${valueWords(each[0]!.parameter, known!.value)}, outside` : `${offs.length} outside`}
      {:else if known}{valueWords(each[0]!.parameter, known.value)}{:else}within, as far as known{/if}
    </span>
  {:else if c.id === 'act'}
    {#if !canHold(r)}<span class="soft" title="Its message is not a control change alone, so it cannot be held">can only warn</span>
    {:else if isKept(page) && !setups.from(page, 'ranges', keyOf(r))}
      <select value={r.act} aria-label="How {setups.title(r.device)}’s range acts" disabled={session.busy} onchange={(e) => actAs(r, e.currentTarget.value as RangeAct)}>
        <option value="warn">warns</option>
        <option value="limit">limits</option>
      </select>
    {:else}{r.act === 'limit' ? 'limits' : 'warns'}{/if}
    {#if r.act === 'limit' && canHold(r)}<span class="soft small">{holding ? '· held' : paused ? '· off for now' : ''}</span>{/if}
  {:else if !isDerived(r) && !setups.from(page, 'ranges', keyOf(r))}
    <button class="ghost mark" title="Keep this range no more" aria-label="Remove" disabled={session.busy} onclick={() => remove(r)}><Icon name="trash" /></button>
  {/if}
{/snippet}

<div class="tab">
  <p class="soft small">
    While the app runs on this setup, a range that warns says a value outside it once, until it returns. One that limits is held while its limits are on: clamped where a control
    passes through this computer, and sent back to its edge where the device's own control moves it past.
  </p>
  <label class="row">
    <input type="checkbox" checked={on} disabled={!isKept(page)} onchange={(e) => limits.setOn(page.name, e.currentTarget.checked)} />
    Hold its limits while the app runs on it <span class="soft small">(in this browser)</span>
    {#if on && paused}<button class="ghost" onclick={() => (limits.paused = undefined)}>Hold them again</button>{/if}
  </label>
  {#if given.length}
    <Table columns={COLUMNS} rows={given} key={keyOf} {cell} label="{page.title}'s ranges" />
  {:else}<p class="soft">No ranges yet: keep a parameter between two values, or each parameter between two presets.</p>{/if}
  {#if out.length}
    <ul class="outside" aria-label="Outside their ranges now">
      {#each out as o (`${o.range.device}:${o.range.parameter.id}`)}<li class="warn">{outsideWords(o, setups.title(o.range.device))}</li>{/each}
    </ul>
  {/if}
  {#if isKept(page)}
    <form class="row add" onsubmit={(e) => (e.preventDefault(), add())}>
      <PickList
        scope="range-device"
        label="The device a range is kept on"
        none="A device…"
        value={device}
        choices={candidates.map((d) => ({ value: d, title: setups.title(d) }))}
        onchoose={(v) => (device = v)}
      />
      <select bind:value={how} aria-label="How the range is given">
        <option value="parameter">one parameter</option>
        <option value="between">between two presets</option>
      </select>
      {#if how === 'parameter'}
        <select bind:value={parameter} aria-label="The parameter kept in range" disabled={!device}>
          <option value="">A parameter…</option>
          {#each params as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
        </select>
        <input class="n" bind:value={min} inputmode="numeric" placeholder="min" aria-label="Its lowest value" />
        <input class="n" bind:value={max} inputmode="numeric" placeholder="max" aria-label="Its highest value" />
      {:else}
        <PickList scope="range-lo" label="One preset" none="A preset…" disabled={!device} value={lo} choices={presets.map((p) => pageChoice(p))} onchoose={(v) => (lo = v)} />
        <PickList
          scope="range-hi"
          label="The other preset"
          none="and another…"
          disabled={!device}
          value={hi}
          choices={presets.map((p) => pageChoice(p))}
          onchoose={(v) => (hi = v)}
        />
      {/if}
      <select bind:value={act} aria-label="How the range acts">
        <option value="warn">warns</option>
        <option value="limit">limits</option>
      </select>
      <button class="primary" disabled={!ready || session.busy}>Keep in range</button>
    </form>
  {/if}
</div>

<style>
  .tab {
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
    overflow: auto;
    min-height: 0;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    margin: 0;
    flex-wrap: wrap;
  }
  .n {
    width: 5rem;
  }
  .outside {
    margin: 0;
    padding-left: 1.1rem;
  }
  .small {
    font-size: 0.8rem;
  }
</style>
