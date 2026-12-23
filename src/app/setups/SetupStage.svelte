<script lang="ts">
  // A setup's live stage (decision 185, step 8): its live parts as lanes (from this computer's keys or a controller,
  // through processors of events into an instrument), its main chain the stage's Master row (decision 184: up to 3
  // processors of audio on everything this computer plays, run while the app runs on the setup); no transport, since
  // they play as long as the app runs on the setup. A change is kept on the setup's page at once, with an Undo, and heard
  // at once where the app runs on it.
  import { plainPerformance, silentScore, withLiveParts, withMix, liveEntriesOf, type Performance, type SetupPage } from '../../core';
  import { untrack } from 'svelte';
  import Icon from '../Icon.svelte';
  import Stage from '../stage/Stage.svelte';
  import { mainChain } from '../main-chain.svelte';
  import { runSetup } from '../run-setup';
  import { setups } from '../setups.svelte';

  let { page }: { page: SetupPage } = $props();

  const main = $derived(page.mix?.main ?? []);
  const loaded = $derived(setups.loaded === page.name);
  const runs = $derived(loaded && JSON.stringify(mainChain.running) === JSON.stringify(main) && main.length > 0);

  const file = silentScore();
  const seedOf = (p: SetupPage): Performance =>
    withMix(
      withLiveParts(
        plainPerformance([]),
        (p.parts ?? []).filter((x) => x.from !== undefined),
      ),
      { main: p.mix?.main ?? [], ...(p.mix?.mainValues ? { mainValues: p.mix.mainValues } : {}) },
    );
  const seed = $derived(seedOf(page));
  let staged = $state<Performance | undefined>();
  const mainOf = (p: Performance) => ({ main: p.mix?.main ?? [], values: (p.mix?.mainValues ?? []).map((v) => (v && Object.keys(v).length ? v : null)) });
  // (kept once the person changes it: what the page says compared with what the stage holds)
  const said = (p: Performance | undefined) => JSON.stringify(p ? [liveEntriesOf(p), mainOf(p)] : null);
  const partsSaid = (p: Performance) => JSON.stringify(liveEntriesOf(p));
  const mainSaid = (p: Performance) => JSON.stringify(mainOf(p));
  // what the page said last; the page changed from elsewhere (a device taken out of the setup with all that names it, an
  // Undo) is the stage's anew, never written back over by what the stage held before (cell-universe#403)
  let base = untrack(() => said(seed));
  let generation = $state(0);
  // (the stage's own write in flight: the page it comes back as, read through its YAML, is the stage's, never a change from elsewhere)
  let writing = 0;
  $effect(() => {
    const now = said(seed);
    untrack(() => {
      if (writing || now === base) return;
      base = now;
      if (staged && said(staged) !== now) generation++;
    });
  });
  $effect(() => {
    const now = staged;
    if (!now || said(now) === base) return;
    const t = setTimeout(async () => {
      writing++;
      try {
        const was = untrack(() => seed);
        // (its live parts and its main chain written apart, each only where it changed)
        if (partsSaid(now) !== partsSaid(was)) await setups.partsChanged(page, [...(page.parts ?? []).filter((x) => x.from === undefined), ...liveEntriesOf(now)]);
        if (mainSaid(now) !== mainSaid(was))
          await setups.mainChanged(
            untrack(() => page),
            now.mix?.main ?? [],
            now.mix?.mainValues,
          );
      } finally {
        writing--;
        base = untrack(() => said(seed));
      }
    }, 300);
    return () => clearTimeout(t);
  });
</script>

<section class="setup-stage" aria-label="What it plays live">
  <h3 class="label">Live parts and main chain</h3>
  <p class="soft small">Played as long as the app runs on it: this computer’s keys or a controller, through processors, into an instrument.</p>
  {#key `${page.name}#${generation}`}
    <Stage {file} key="setup:{page.name}" title={page.title} {seed} bind:performance={staged} keys={false} transport={false} audioLanes={false} master />
  {/key}
  <p class="soft small" data-main-chain>
    {#if !main.length}
      Everything this computer plays goes straight to its outputs; up to 3 processors of audio can go on all of it, on the Master row.
    {:else if runs}
      <Icon name="play" size="0.9em" /> Everything this computer plays goes through its main chain, about {Math.round(mainChain.latency * 1000)} ms later.
    {:else if loaded}
      Starting its main chain…
    {:else}
      Its main chain runs while the app runs on this setup. <button type="button" class="ghost small" onclick={() => runSetup(page)}>Run the app on it</button>
    {/if}
  </p>
  {#if loaded && mainChain.problem}<p class="warn small">{mainChain.problem}</p>{/if}
</section>

<style>
  .setup-stage {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }
  .soft {
    color: var(--soft);
    margin: 0;
  }
</style>
