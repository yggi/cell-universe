<script lang="ts">
  // The computer's stage in a setup (decision 189, setups and stages step 3): what it plays, drawn as the stage's graph
  // draws a play: each live part from its source through its event processors, its instrument or layers (a device's
  // voices gathered on its node), its audio processors and its strip, then the main chain into the outputs. A stage
  // leads to its page and is marked by its readiness: warned where its page is gone or its device away. It opens from
  // the computer's node, as a device's jacks do (decision 177), and replaces the rows the computer's inner graph drew.
  import { isHost, stageGraphOf, type SetupPage } from '../../core';
  import { devices } from '../devices.svelte';
  import { pageHref } from '../route.svelte';
  import { session } from '../session.svelte';
  import { setups } from '../setups.svelte';
  import StageGraph from '../stage/graph/StageGraph.svelte';

  let { page, heading = true }: { page?: SetupPage | undefined; heading?: boolean } = $props();

  const stage = $derived.by(() => {
    void [session.library, devices.found, devices.audio, setups.loaded];
    return setups.stage(page);
  });
  const graph = $derived(stageGraphOf(stage.input));
  const hrefOf = (name: string) => {
    if (isHost(name)) return undefined;
    const p = session.library?.pages.get(name);
    return p ? pageHref(p) : undefined;
  };
</script>

<section class="computer-stage" aria-label="This computer’s stage" data-computer-stage>
  {#if heading}<h3 class="label">What this computer plays</h3>{/if}
  {#if stage.input.parts.length}
    <StageGraph {graph} {hrefOf} onselect={() => {}} />
  {:else}
    <p class="soft small" data-computer-main>
      No live part goes through this computer in this setup{#if stage.input.main.length}; its main chain: {stage.input.main.map((m) => m.title).join(' → ')}{/if}.
    </p>
  {/if}
  {#if stage.lines.length}
    <ul class="said" aria-label="What stands in the way">
      {#each stage.lines as l (l.says)}<li class={l.verdict}>{l.says}.</li>{/each}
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
