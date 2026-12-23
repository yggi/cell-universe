<script lang="ts">
  // A setup's live stage (decision 185, step 8): its live parts as lanes (from this computer's keys or a controller,
  // through processors of events into an instrument), its main chain the block below; no transport, since they play as
  // long as the app runs on the setup. A change is kept on the setup's page at once, with an Undo, and heard at once
  // where the app runs on it.
  import { plainPerformance, silentScore, withLiveParts, liveEntriesOf, type Performance, type SetupPage } from '../../core';
  import { untrack } from 'svelte';
  import Stage from '../stage/Stage.svelte';
  import { setups } from '../setups.svelte';

  let { page }: { page: SetupPage } = $props();

  const file = silentScore();
  const seedOf = (p: SetupPage): Performance =>
    withLiveParts(
      plainPerformance([]),
      (p.parts ?? []).filter((x) => x.from !== undefined),
    );
  const seed = $derived(seedOf(page));
  let staged = $state<Performance | undefined>();
  // (kept once the person changes it: what the page says compared with what the stage holds)
  const said = (p: Performance | undefined) => JSON.stringify(p ? liveEntriesOf(p) : null);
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
    const t = setTimeout(() => {
      writing++;
      void setups.partsChanged(page, [...(page.parts ?? []).filter((x) => x.from === undefined), ...liveEntriesOf(now)]).finally(() => {
        writing--;
        base = untrack(() => said(seed));
      });
    }, 300);
    return () => clearTimeout(t);
  });
</script>

<section class="setup-stage" aria-label="What it plays live">
  <h3 class="label">Live parts</h3>
  <p class="soft small">Played as long as the app runs on it: this computer’s keys or a controller, through processors, into an instrument.</p>
  {#key `${page.name}#${generation}`}
    <Stage {file} key="setup:{page.name}" title={page.title} {seed} bind:performance={staged} keys={false} transport={false} audioLanes={false} />
  {/key}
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
