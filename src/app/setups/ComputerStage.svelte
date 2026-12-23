<script lang="ts">
  // The computer's stage in a setup (decision 189, setups and stages step 3; on the setup the app runs on, every stage
  // playing now, decision 201): what it plays, drawn as the stage's graph
  // draws a play: each live part from its source through its event processors, its instrument or layers (a device's
  // voices gathered on its node), its audio processors and its strip, then the main chain into the outputs. A stage
  // leads to its page and is marked by its readiness: warned where its page is gone or its device away. It opens from
  // the computer's node, as a device's jacks do (decision 177), and replaces the rows the computer's inner graph drew.
  import { isHost, NOW, stageGraphOf, stageNowOf, type SetupPage } from '../../core';
  import { stagesNow } from '../stage-now.svelte';
  import { devices } from '../devices.svelte';
  import { output } from '../output.svelte';
  import { hrefOf as urlOf, pageHref, tierHref } from '../route.svelte';
  import { session } from '../session.svelte';
  import { setups } from '../setups.svelte';
  import StageGraph from '../stage/graph/StageGraph.svelte';
  import { busyOf, seamOf } from '../stage/graph/seams.svelte';
  import { traffic } from '../traffic.svelte';

  let { page, heading = true }: { page?: SetupPage | undefined; heading?: boolean } = $props();

  const stage = $derived.by(() => {
    void [session.library, devices.found, devices.audio, setups.loaded];
    return setups.stage(page);
  });
  // (the setup the app runs on: what plays now joins it, its tree beside the live parts', decision 201)
  const current = $derived(!page || page.name === NOW || page.name === setups.loaded);
  const playing = $derived(current ? stagesNow.playing : undefined);
  // (heard on the output chosen in this browser, by its name)
  const now = $derived(stageNowOf(current && output.label ? { ...stage.input, output: output.label } : stage.input, playing));
  const graph = $derived(stageGraphOf(now.input));
  // the wires into a device lit while the app sees MIDI pass to it, as the setup's are
  $effect(() => traffic.watch());
  const busy = $derived(busyOf(graph.nodes.filter((n) => n.kind === 'device' && n.page).map((n) => n.page!)));
  const hrefOf = (name: string) => {
    if (isHost(name)) return undefined;
    const p = session.library?.pages.get(name);
    return p ? pageHref(p) : undefined;
  };
</script>

<section class="computer-stage" aria-label="This computer’s stage" data-computer-stage>
  {#if heading}<h3 class="label">What this computer plays</h3>{/if}
  {#if playing}<p class="soft small" data-stage-now={playing.key}>Playing now: {playing.title}, beside {stage.input.parts.length ? 'its live parts' : 'nothing live'}.</p>{/if}
  {#if now.input.parts.length}
    <StageGraph {graph} {hrefOf} onselect={() => {}} {seamOf} {busy} />
  {:else}
    <p class="soft small" data-computer-main>
      No live part goes through this computer in this setup{#if stage.input.main.length}; its main chain: {stage.input.main.map((m) => m.title).join(' → ')}{/if}.{#if !heading}
        <a href={page ? tierHref(page, 'routes/patch') : urlOf('setups', NOW, 'routes/patch')}>Add one on its Patch</a>.{/if}
    </p>
  {/if}
  {#if now.lines.length}
    <ul class="said" aria-label="What stands in the way">
      {#each now.lines as l (l.says)}<li class={l.verdict}>{l.says}.</li>{/each}
    </ul>
  {/if}
</section>

<style>
  .computer-stage {
    margin-bottom: 0.5rem;
  }
  .said {
    list-style: none;
    margin: 0.4rem 0 0;
    padding: 0;
    font-size: 0.85rem;
  }
  .said .warn {
    color: var(--warn);
  }
  .said .look {
    color: var(--look);
  }
</style>
