<script lang="ts">
  // A device's inside (decision 196): its stage as its driver declares it, drawn by the graph a play is drawn by, from
  // what comes into its jacks to where it is heard; what each part plays and its strips' levels as its state knows them,
  // and a part played outside it by what the setup has between its jacks, that device's node a link. What it holds is read
  // once as this is shown, where its driver says how, as its remote control reads it; nothing is set here.
  import { deviceStageOf, driverOf, isHost, stageGraphOf, type DevicePage } from '../../core';
  import { devices } from '../devices.svelte';
  import { channelsSet } from '../drivers/channels';
  import { pageHref } from '../route.svelte';
  import { session } from '../session.svelte';
  import { setups } from '../setups.svelte';
  import StageGraph from '../stage/graph/StageGraph.svelte';
  import { states } from '../states.svelte';
  import { untrack } from 'svelte';

  let { page }: { page: DevicePage } = $props();

  // (the setup its graph is drawn in: the loaded one where it holds the device, else what is plugged in now)
  const wires = $derived.by(() => {
    void [session.library, devices.found, devices.audio];
    return setups.graph(setups.around(page.name).setup).wires;
  });
  const driver = $derived((void devices.found, driverOf(page.driver)));
  const state = $derived(states.of(page));
  /** A parameter's value as something told it, not as it is assumed. */
  const known = (id: string) => (state.values[id]?.how === 'assumed' ? undefined : state.values[id]?.value);
  const stage = $derived(
    driver && deviceStageOf(driver, { id: page.name, value: known, channels: channelsSet(page), wires, title: (n) => (isHost(n) ? 'This computer' : setups.title(n)) }),
  );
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
  const graph = $derived(stage && stageGraphOf(stage));
  const hrefOf = (name: string) => {
    const p = session.library?.pages.get(name);
    return p ? pageHref(p) : undefined;
  };
</script>

{#if graph}<StageGraph {graph} {hrefOf} least={0.5} onselect={() => {}} />{/if}
