<script lang="ts">
  // A setup's ranges (decision 168, #234), Settings › Ranges: the values its devices are kept in while the app runs on
  // it, each a parameter's bounds or every parameter two presets both set between their values; each with what its
  // device's state says now and whether that is outside. A value outside is said once until it returns (`ranges.svelte.ts`);
  // sending it back (limiting) waits on its own decision (decision 004), so a range here only warns.
  import {
    driverOf,
    outside,
    outsideWords,
    presetFor,
    rangesOf,
    rangeWords,
    valueWords,
    type DeviceParameter,
    type ParameterRange,
    type SetupPage,
    type SetupRange,
  } from '../../core';
  import Dot from '../../ui/Dot.svelte';
  import Table from '../../ui/Table.svelte';
  import Icon from '../Icon.svelte';
  import { devices } from '../devices.svelte';
  import { session } from '../session.svelte';
  import { setups } from '../setups.svelte';
  import { states } from '../states.svelte';
  import FromLayer from './FromLayer.svelte';
  import { isKept } from '../host-page';

  let { page }: { page: SetupPage } = $props();
  const parametersOf = (device: string): readonly DeviceParameter[] => {
    const d = devices.pages().find((p) => p.name === device);
    return (d && driverOf(d.driver)?.parameters) ?? [];
  };
  const pageOf = (n: string) => session.library?.pages.get(n);
  const given = $derived(page.ranges ?? []);
  const keyOf = (r: SetupRange) => `${r.device}:${r.between ? 'between' : r.parameter}`;
  const resolved = $derived((void session.library, rangesOf(given, pageOf, parametersOf)));
  const out = $derived(outside(resolved, (d) => states.of({ name: d })));
  const outKeys = $derived(new Set(out.map((o) => `${o.range.device}:${o.range.parameter.id}`)));
  const of = (r: SetupRange): ParameterRange[] => resolved.filter((x) => x.device === r.device && (r.between ? !!x.between : x.parameter.id === r.parameter));

  const COLUMNS = [
    { id: 'device', label: 'Device', width: '12rem' },
    { id: 'what', label: 'Keeps' },
    { id: 'range', label: 'Range', width: '12rem' },
    { id: 'now', label: 'Now', width: '12rem' },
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
  const params = $derived(device ? parametersOf(device).filter((p) => p.domain.kind === 'range') : []);
  const presets = $derived.by(() => {
    if (!device) return [];
    const ps = parametersOf(device);
    return [...(session.library?.pages.values() ?? [])].filter((p) => 'meta' in p && Object.keys(presetFor(p, ps)).length > 0);
  });
  const num = (v: string) => (v.trim() === '' || !Number.isFinite(Number(v)) ? undefined : Number(v));
  const ready = $derived(!!device && (how === 'between' ? !!lo && !!hi && lo !== hi : !!parameter && (num(min) !== undefined || num(max) !== undefined)));

  function add() {
    if (!ready) return;
    const r: SetupRange =
      how === 'between'
        ? { device, between: [lo, hi], act: 'warn' }
        : { device, parameter, ...(num(min) !== undefined ? { min: num(min)! } : {}), ...(num(max) !== undefined ? { max: num(max)! } : {}), act: 'warn' };
    const rest = given.filter((x) => keyOf(x) !== keyOf(r));
    void setups.setRanges(page, [...rest, r], `${setups.title(device)} keeps a range in ${page.title}.`);
    parameter = min = max = lo = hi = '';
  }
  function remove(r: SetupRange) {
    void setups.setRanges(
      page,
      given.filter((x) => keyOf(x) !== keyOf(r)),
      `${setups.title(r.device)} keeps that range no more in ${page.title}.`,
    );
  }
</script>

{#snippet cell(r: SetupRange, c: { id: string })}
  {@const each = of(r)}
  {@const offs = each.filter((x) => outKeys.has(`${x.device}:${x.parameter.id}`))}
  {#if c.id === 'device'}{setups.title(r.device)}<FromLayer {page} of="ranges" row={keyOf(r)} />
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
  {:else if !setups.from(page, 'ranges', keyOf(r))}
    <button class="ghost mark" title="Keep this range no more" aria-label="Remove" disabled={session.busy} onclick={() => remove(r)}><Icon name="trash" /></button>
  {/if}
{/snippet}

<div class="tab">
  <p class="soft small">
    While the app runs on this setup, a value outside its range is said once, with its range, until it returns. Sending it back into range waits on its own decision.
  </p>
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
      <select bind:value={device} aria-label="The device a range is kept on">
        <option value="">A device…</option>
        {#each candidates as d (d)}<option value={d}>{setups.title(d)}</option>{/each}
      </select>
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
        <select bind:value={lo} aria-label="One preset" disabled={!device}>
          <option value="">A preset…</option>
          {#each presets as p (p.name)}<option value={p.name}>{p.title}</option>{/each}
        </select>
        <select bind:value={hi} aria-label="The other preset" disabled={!device}>
          <option value="">and another…</option>
          {#each presets as p (p.name)}<option value={p.name}>{p.title}</option>{/each}
        </select>
      {/if}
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
