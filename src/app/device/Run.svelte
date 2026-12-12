<script lang="ts">
  // A sequencer's Use › Start · stop (decision 147): the clock's run (decision 080) started from the top, stopped and
  // continued, as the setup's own foot does, while this computer leads the clock it follows; else who leads it and where
  // that is set. Nothing new on the wire: Start, Stop, Continue and Song Position as its driver's clock follows them.
  import { endTitle, type DevicePage } from '../../core';
  import { clocks } from '../clock.svelte';
  import Icon from '../Icon.svelte';
  import { isHostPage } from '../host-page';
  import ClockDeck from '../side/ClockDeck.svelte';
  import { hrefOf, tierHref } from '../route.svelte';
  import { session } from '../session.svelte';
  import { setups } from '../setups.svelte';

  let { page }: { page: DevicePage } = $props();
  const chosen = $derived(clocks.chosen);
  const follows = $derived(!!chosen && chosen.followers.includes(page.name));
  const leads = $derived(follows && clocks.leads());
  const runs = $derived(clocks.runs());
  const plugged = $derived(clocks.plugged().some((p) => p.device === page.name));
  const leader = $derived(chosen ? endTitle(chosen.leader, (n) => session.library?.pages.get(n)?.title, true) : undefined);
</script>

<section class="run" aria-label="Start and stop">
  {#if isHostPage(page)}
    <!-- this computer's own run (decision 150): the clock deck the MIDI tab shows, who leads, its tempo and its followers -->
    <ClockDeck />
  {:else if leads}
    <div class="row">
      <button type="button" class="primary" disabled={runs || !plugged} onclick={() => clocks.begin('top')}><Icon name="play" size="0.9em" /> Start</button>
      <button type="button" disabled={!runs} onclick={() => clocks.halt()}><Icon name="pause" size="0.9em" /> Stop</button>
      <button type="button" disabled={runs || !plugged} onclick={() => clocks.begin('place')}><Icon name="resume" size="0.9em" /> Continue</button>
      <span class="grow"></span>
      <span class="label">Tempo</span><span class="num tempo">{chosen?.tempo ?? clocks.own.bpm}</span>
    </div>
    <p class="soft">
      This computer leads its clock{setups.loadedPage() ? ` in ${setups.loadedPage()!.title}` : ''}: Start, Stop and Continue go to every follower plugged in{plugged
        ? ''
        : `, ${page.title} not among them now`}.
    </p>
  {:else if follows}
    <p>It follows {leader}’s clock: started and stopped there. <a href={hrefOf('setups')}>Make this computer lead it</a></p>
  {:else}
    <p>It follows no clock the app runs on. <a href={tierHref(page, 'edit/midi')}>Its clock</a> · <a href={hrefOf('setups')}>Setups</a></p>
  {/if}
  {#if !isHostPage(page)}<p class="soft small">Its own patterns edited, kept and loaded wait for a vendor source: none documents them over MIDI (decision 004).</p>{/if}
</section>

<style>
  .run {
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
  }
  .row {
    display: flex;
    gap: 0.6rem;
    align-items: center;
    flex-wrap: wrap;
  }
  .row button {
    display: inline-flex;
    gap: 0.35rem;
    align-items: center;
  }
  .grow {
    flex: 1;
  }
  .tempo {
    font-size: 1.2rem;
  }
  p {
    margin: 0;
  }
  .soft {
    color: var(--soft);
  }
  .small {
    font-size: 0.8rem;
  }
</style>
