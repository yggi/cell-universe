<script lang="ts">
  // A setup's main chain (decision 184, #350 step 6): up to 3 processors of audio written in cells, in order, on everything
  // this computer plays before its outputs; run while the app runs on this setup. Its changes go to the setup's page.
  import type { SetupPage } from '../../core';
  import Icon from '../Icon.svelte';
  import { isAudioCellsProcessor } from '../auditions.svelte';
  import { MAIN_MOST, mainChain } from '../main-chain.svelte';
  import { everyPage } from '../remotes.svelte';
  import { session } from '../session.svelte';
  import { setups } from '../setups.svelte';
  import { runSetup } from '../run-setup';
  import { PickButton } from '../../ui/pick';
  import { listPick, pageChoice } from '../pick.svelte';

  let { page }: { page: SetupPage } = $props();

  const main = $derived(page.mix?.main ?? []);
  const processors = $derived.by(() => {
    void session.library;
    return everyPage()
      .filter((p) => isAudioCellsProcessor(p))
      .sort((a, b) => a.title.localeCompare(b.title));
  });
  // a processor added, picked in the window (decision 191 step 4)
  const processorPick = $derived(
    listPick(
      'main',
      'The main chain',
      processors.map((p) => pageChoice(p, 'audio')),
    ),
  );
  const titleOf = (n: string) => session.library?.pages.get(n)?.title ?? n;
  const loaded = $derived(setups.loaded === page.name);
  const runs = $derived(loaded && JSON.stringify(mainChain.running) === JSON.stringify(main) && main.length > 0);
  const earlier = (i: number) => main.map((n, j) => (j === i - 1 ? main[i]! : j === i ? main[i - 1]! : n));
  const change = (next: readonly string[]) => void setups.mainChanged(page, next);
</script>

<h3 class="label">Main chain</h3>
<div class="main" role="list" aria-label="The main chain">
  {#each main as name, i (i)}
    <span class="stage" role="listitem">
      <span>{titleOf(name)}</span>
      {#if i > 0}<button type="button" class="ghost small" aria-label="Move {titleOf(name)} earlier" onclick={() => change(earlier(i))}> ← </button>{/if}
      <button type="button" class="ghost small" aria-label="Take {titleOf(name)} out of the main chain" onclick={() => change(main.filter((_, j) => j !== i))}>×</button>
    </span>
    <span class="soft" aria-hidden="true">→</span>
  {/each}
  {#if main.length < MAIN_MOST && processors.length}
    <PickButton
      chosen="+ processor"
      label="Add a processor of audio to the main chain"
      class="ghost small"
      scope={processorPick.scope}
      search={processorPick.search}
      onpick={(r) => change([...main, processorPick.valueOf(r)])}
    />
  {/if}
  <span class="soft small">outputs</span>
</div>
<p class="soft small">
  {#if !main.length}
    Everything this computer plays goes straight to its outputs. {processors.length
      ? `Up to ${MAIN_MOST} processors of audio can go on all of it.`
      : 'A processor of audio written in cells, over a live input, can go on all of it.'}
  {:else if runs}
    <Icon name="play" size="0.9em" /> Everything this computer plays goes through it, about {Math.round(mainChain.latency * 1000)} ms later.
  {:else if loaded}
    Starting…
  {:else}
    Runs while the app runs on this setup. <button type="button" class="ghost small" onclick={() => runSetup(page)}>Run the app on it</button>
  {/if}
</p>
{#if loaded && mainChain.problem}<p class="warn small">{mainChain.problem}</p>{/if}

<style>
  .main {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem 0.5rem;
    align-items: center;
    margin-bottom: 0.3rem;
  }
  .stage {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    padding: 0.15rem 0.45rem;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--raise);
  }
</style>
