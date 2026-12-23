<script lang="ts">
  // A device's inside (decision 196): its stage as its driver declares it, drawn by the graph a play is drawn by, from
  // what comes into its jacks to where it is heard; what each part plays and its strips' levels as its state knows them,
  // and a part played outside it by what the setup has between its jacks, that device's node a link. What it holds is read
  // once as this is shown, where its driver says how, as its remote control reads it. A node chosen opens its face under
  // the graph (decision 200): the parameters its stage names there, sent as they are turned, and what its driver adds.
  import { deviceFaceOf, deviceStageOf, deviceValue, driverOf, graphStages, isHost, stageGraphOf, type ChainPlace, type DevicePage, type GraphNode } from '../../core';
  import { groupHex } from '@yggi/cell-ui/dsp';
  import { devices } from '../devices.svelte';
  import { DRIVER_PROVIDERS } from '../drivers';
  import { channelsSet } from '../drivers/channels';
  import { pageHref } from '../route.svelte';
  import { session } from '../session.svelte';
  import { setups } from '../setups.svelte';
  import Face from '../stage/Face.svelte';
  import StageGraph from '../stage/graph/StageGraph.svelte';
  import { states } from '../states.svelte';
  import { targets as declared } from '../targets.svelte';
  import { steady } from '../steady';
  import DeviceClock from './DeviceClock.svelte';
  import { deviceStage } from './node-set.svelte';
  import { untrack } from 'svelte';

  let { page }: { page: DevicePage } = $props();

  // (the setup its graph is drawn in: the loaded one where it holds the device, else what is plugged in now)
  const around = $derived.by(() => {
    void [session.library, devices.found, devices.audio];
    return setups.around(page.name);
  });
  const wires = $derived(setups.graph(around.setup).wires);
  /** The controllers its setup's live parts play into it, each on its voice's channel (decision 202). */
  const controllers = $derived(
    (around.page?.parts ?? []).flatMap((x) => {
      const i = x.chain?.instrument;
      if (x.from === undefined || i?.to !== page.name) return [];
      const channel = i.voice ? declared().find((t) => t.id === `${i.to}#${i.voice}`)?.channel : i.channel;
      return [{ from: x.from, ...(channel !== undefined ? { channel } : {}) }];
    }),
  );
  const driver = $derived((void devices.found, driverOf(page.driver)));
  const held = $derived(states.of(page));
  /** A parameter's value as something told it, not as it is assumed. */
  const known = (id: string) => (held.values[id]?.how === 'assumed' ? undefined : held.values[id]?.value);
  const brings = $derived(DRIVER_PROVIDERS.map((p) => p.stageNodes).find((x) => x?.when(page)));
  const knows = $derived({
    id: page.name,
    value: known,
    channels: channelsSet(page),
    wires,
    controllers,
    title: (n: string) => (isHost(n) ? 'This computer' : setups.title(n)),
    ...brings?.knows?.(page),
  });
  // (read every second or so: drawn anew only where it says something else)
  const same = steady<ReturnType<typeof deviceStageOf> | undefined>();
  const stage = $derived(same(driver && deviceStageOf(driver, knows)));
  const parts = $derived(stage?.parts.map((p) => p.id) ?? []);
  const online = $derived((void devices.found, devices.online(page)));
  $effect(() => {
    const control = driver?.remoteControl;
    if (!online || !control?.recall) return;
    const at = page;
    untrack(async () => {
      const got = await devices.recall(at, control, channelsSet(at));
      if (typeof got !== 'string') states.read(at, got.messages);
    });
  });
  // (by its name: a library read again makes its page anew)
  const name = $derived(page.name);
  $effect(() => {
    const watch = brings?.watch;
    if (!online || !name || !watch) return;
    return untrack(() => watch(page, () => parts));
  });
  const graph = $derived(stage && stageGraphOf(stage, (at) => at.chain === 'events' && at.part !== undefined && !!knows.processors?.[at.part]?.inside));
  let open = $state<string>();

  const set = (id: string, value: number | string | boolean) => {
    const to = driver && deviceValue(driver, id, value, knows);
    if (to) deviceStage.set(page, to.parameter, to.to);
  };
  // a part's place for a processor: a "+" on the wire to its instrument chooses one, its ✕ sets it off
  const processorOf = (part: string | undefined) => driver?.stage?.parts.find((p) => p.id === part)?.processor;
  const choicesAt = (at: ChainPlace) => {
    const p = at.chain === 'events' ? processorOf(at.part) : undefined;
    const d = driver?.parameters?.find((x) => x.id === p?.parameter)?.domain;
    if (!p || d?.kind !== 'choice' || stage?.parts.find((x) => x.id === at.part)?.events.length) return [];
    return d.choices.filter((c) => c.from !== p.none).map((c) => ({ value: c.label, title: c.label }));
  };
  const insert = (at: ChainPlace, name: string) => {
    const p = processorOf(at.part);
    if (p) set(p.parameter, name);
  };
  const remove = (n: GraphNode) => {
    const p = processorOf(n.part);
    const q = driver?.parameters?.find((x) => x.id === p?.parameter);
    if (p && q) deviceStage.set(page, q, p.none);
  };
  const hrefOf = (name: string) => {
    const p = session.library?.pages.get(name);
    return p ? pageHref(p) : undefined;
  };
</script>

{#snippet glance(n: GraphNode)}
  {#if brings?.glance}<brings.glance {page} node={n} />{/if}
{/snippet}
{#snippet face(n: GraphNode)}
  {@const f = driver && deviceFaceOf(driver, n, knows, parts)}
  <div class="groups" class:strips={n.kind === 'mix'}>
    {#each f?.groups ?? [] as g, i (i)}
      <div class="group" role="group" aria-label={g.label ?? n.title} style:--c={g.part ? groupHex(parts.indexOf(g.part)) : undefined}>
        {#if g.label}<h4>{g.label}</h4>{/if}
        <Face face={{ params: g.params }} label={g.label ?? n.title} onchange={set} disabled={!online} />
      </div>
    {/each}
  </div>
  {#if f?.says}<p class="soft small">{f.says}</p>{/if}
  {#if !online && f?.groups.length}<p class="soft small">Plug in {page.title} to set it.</p>{/if}
  {#if online && brings?.face}<div class="own"><brings.face {page} node={n} /></div>{/if}
{/snippet}

{#if driver}<DeviceClock {driver} {knows} running={!!brings?.running?.(page)} disabled={!online} onset={set} />{/if}
{#if graph}<StageGraph
    {graph}
    {hrefOf}
    least={0.46}
    chosen={graphStages(graph).find((n) => n.id === open)?.part}
    onselect={() => {}}
    canOpen={() => true}
    isOpen={(n) => n.id === open}
    onopen={(n) => (open = n.id === open ? undefined : n.id)}
    offers={online ? choicesAt : undefined}
    oninsert={insert}
    onremove={online ? remove : undefined}
    canRemove={(n) => n.kind === 'events'}
    {glance}
    {face}
  />{/if}

<style>
  .groups {
    display: grid;
    gap: 1rem;
  }
  .groups.strips {
    grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
  }
  .strips .group {
    border-top: 2px solid var(--c, var(--line));
    padding-top: 0.5rem;
  }
  h4 {
    margin: 0 0 0.5rem;
    font-size: 0.8rem;
    font-weight: 500;
    color: var(--soft);
  }
  .own {
    margin-top: 1rem;
  }
  .own:empty {
    display: none;
  }
</style>
