<script lang="ts">
  // A setup's settings in the order they are applied (decisions 152 and 156, Settings): each device's load as the page
  // lists it, its slot and its preset chosen here and planned against what the device's state knows (decision 074), moved
  // earlier or later; each part that loads nothing yet after them; then what it needs set by hand on the devices, a
  // checklist (decision 153); then the captures a check kept to verify against, the
  // setup's routing map and each device's profile (decision 111). Load sends them all, asked once, with one Undo.
  import { partOfParameter, presetFor, loadWords, profilePageName, routingPageName, type DeviceParameter, type ItemPage, type Node, type SetupPage } from '../../core';
  import Table from '../../ui/Table.svelte';
  import { keptMap, keptProfile } from '../captures';
  import { notify } from '../notify.svelte';
  import { pageHref } from '../route.svelte';
  import { session } from '../session.svelte';
  import { setups } from '../setups.svelte';
  import HandChecks from './HandChecks.svelte';
  import FromLayer from './FromLayer.svelte';
  import TierCheck from './TierCheck.svelte';
  import { tableState } from './tables.svelte';

  let { page }: { page: SetupPage } = $props();
  const now = $derived(tableState(page));
  const plans = $derived(setups.plans(page));

  interface Row {
    readonly key: string;
    readonly node: Node;
    readonly recaller: DeviceParameter | undefined;
    readonly part: string | undefined;
    readonly label: string;
    /** Its place among the page's loads, where it has one. */
    readonly at: number;
  }
  // a row for each part that recalls a set of its own (the Circuit Tracks' synths), else one for the device
  const parts = $derived(
    now.graph.nodes
      .filter((n) => n.device && n.driver?.parameters?.length)
      .flatMap((n) => {
        const recallers = (n.driver?.parameters ?? []).filter((p) => p.recalls);
        if (recallers.length <= 1) return [{ node: n, recaller: recallers[0], part: undefined as string | undefined, label: n.title }];
        return recallers.map((r) => ({ node: n, recaller: r, part: partOfParameter(r), label: `${n.title} · ${r.name}` }));
      }),
  );
  const rows = $derived.by((): Row[] => {
    const loads = page.loads ?? [];
    const at = (n: Node, part: string | undefined) => loads.findIndex((l) => l.device === n.id && l.part === part);
    const all = parts.map((p) => ({ ...p, key: `${p.node.id}:${p.part ?? ''}`, at: at(p.node, p.part) }));
    return [...all.filter((r) => r.at >= 0).sort((a, b) => a.at - b.at), ...all.filter((r) => r.at < 0)];
  });
  const loaded = $derived(rows.filter((r) => r.at >= 0).length);
  const presetsFor = (n: Node, part: string | undefined) => {
    const ps = (n.driver?.parameters ?? []).filter((p) => part === undefined || partOfParameter(p) === part);
    const wholes = n.driver?.wholePresets;
    const whole = !!wholes && (part === undefined ? wholes.parts.length === 1 : wholes.parts.includes(part));
    return [...(session.library?.pages.values() ?? [])].filter((p): p is ItemPage => 'meta' in p && ((whole && wholes!.fits(p)) || Object.keys(presetFor(p, ps)).length > 0));
  };
  const COLUMNS = [
    { id: 'n', label: '#', width: '2.5rem', align: 'end' as const },
    { id: 'for', label: 'For', width: '13rem' },
    { id: 'slot', label: 'Recalls', width: '11rem' },
    { id: 'preset', label: 'Then sets', width: '13rem' },
    { id: 'says', label: 'What it does' },
    { id: 'move', label: 'Order', width: '1%', quiet: true, align: 'end' as const },
  ];

  // the captures to verify: the setup's routing map, then each of its devices' profiles
  const captures = $derived.by(() => {
    void session.library;
    const map = keptMap(page.name);
    const out = map
      ? [
          {
            key: routingPageName(page.name),
            name: routingPageName(page.name),
            what: `${page.title}'s routing map`,
            says: 'where each device is heard, where each send returns',
            captured: map.captured,
          },
        ]
      : [];
    for (const d of page.devices) {
      const p = keptProfile(d);
      if (p)
        out.push({
          key: profilePageName(d),
          name: profilePageName(d),
          what: `${setups.title(d)}'s profile`,
          says: 'its identity, its channels and what it plays',
          captured: p.captured,
        });
    }
    return out;
  });
  type Capture = (typeof captures)[number];
  const CAPTURE_COLUMNS = [
    { id: 'what', label: 'Capture', width: '18rem' },
    { id: 'says', label: 'What it holds' },
    { id: 'captured', label: 'Kept', width: '9rem' },
  ];

  let loading = $state(false);
  async function loadAll() {
    loading = true;
    try {
      const said = await setups.load(page);
      if (said.startsWith('Not loaded') || said.startsWith('Stopped')) notify(said, 'warn');
    } finally {
      loading = false;
    }
  }
</script>

{#snippet cell(r: Row, c: { id: string })}
  {@const load = page.loads?.[r.at]}
  {@const plan = r.at >= 0 ? plans[r.at] : undefined}
  {#if c.id === 'n'}<span class="num soft">{r.at >= 0 ? r.at + 1 : ''}</span>
  {:else if c.id === 'for'}{r.label}{#if r.at >= 0}<FromLayer {page} of="loads" row={r.key} />{/if}
  {:else if c.id === 'slot'}
    {#if r.recaller && r.recaller.domain.kind === 'choice'}
      <select
        aria-label="{r.label}'s slot to recall"
        value={load?.slot === undefined ? '' : String(load.slot)}
        onchange={(e) => {
          const v = (e.currentTarget as HTMLSelectElement).value;
          void setups.setLoad(page, r.node.id, r.part, { ...(v === '' ? {} : { slot: Number(v) }), ...(load?.preset ? { preset: load.preset } : {}) });
        }}
      >
        <option value="">No {r.recaller.name.toLowerCase()}</option>
        {#each r.recaller.domain.choices as ch (ch.from)}<option value={String(ch.from)}>{r.recaller.name} {ch.label}</option>{/each}
      </select>
    {:else}<span class="soft">–</span>{/if}
  {:else if c.id === 'preset'}
    <select
      aria-label="{r.label}'s preset"
      value={load?.preset ?? ''}
      onchange={(e) => {
        const v = (e.currentTarget as HTMLSelectElement).value;
        void setups.setLoad(page, r.node.id, r.part, { ...(load?.slot !== undefined ? { slot: load.slot } : {}), ...(v ? { preset: v } : {}) });
      }}
    >
      <option value="">No preset</option>
      {#each presetsFor(r.node, r.part) as p (p.name)}<option value={p.name}>{p.title}</option>{/each}
    </select>
  {:else if c.id === 'says'}<span class="soft" class:warn={!!plan?.problems.length}>{plan ? loadWords(plan, r.label) : 'loads nothing'}</span>
  {:else if r.at >= 0}
    <span class="acts">
      <button class="ghost" aria-label="Load {r.label} earlier" disabled={session.busy || r.at === 0} onclick={() => setups.moveLoad(page, r.at, r.at - 1)}>↑</button>
      <button class="ghost" aria-label="Load {r.label} later" disabled={session.busy || r.at === loaded - 1} onclick={() => setups.moveLoad(page, r.at, r.at + 1)}>↓</button>
    </span>
  {/if}
{/snippet}

{#snippet captureCell(r: Capture, c: { id: string })}
  {#if c.id === 'what'}<a href={pageHref({ kind: session.library?.pages.get(r.name)?.kind ?? 'data', name: r.name })}>{r.what}</a>
  {:else if c.id === 'says'}<span class="soft">{r.says}</span>
  {:else}<span class="num soft">{r.captured.slice(0, 10)}</span>{/if}
{/snippet}

<div class="tab">
  <TierCheck
    {page}
    tier="interplay"
    says={captures.length ? `${captures.length} capture${captures.length === 1 ? '' : 's'} to verify against` : 'nothing captured yet to verify against'}
    tone={captures.length ? 'on' : 'off'}
  />
  <h3 class="label">Loads, in the order they are sent</h3>
  <Table columns={COLUMNS} {rows} key={(r) => r.key} {cell} label="What {page.title}'s devices load, in order" empty="No device of it has parameters to load." />
  {#if plans.length}<p class="row">
      <button type="button" class="primary" disabled={loading || session.busy} onclick={loadAll}>Load {page.title}</button><span class="soft small">
        asked once before anything is sent, one Undo after
      </span>
    </p>{/if}
  <HandChecks {page} />
  <h3 class="label">Captures to verify</h3>
  <Table
    columns={CAPTURE_COLUMNS}
    rows={captures}
    key={(r) => r.key}
    cell={captureCell}
    label="What {page.title}'s checks kept"
    empty="None yet: capture the setup in Checks to verify against it later."
  />
</div>

<style>
  .tab {
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
    overflow: auto;
    min-height: 0;
  }
  h3 {
    margin: 0.4rem 0 0;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    margin: 0;
    flex-wrap: wrap;
  }
  .acts {
    display: inline-flex;
    gap: 0.3rem;
  }
  .small {
    font-size: 0.8rem;
  }
</style>
