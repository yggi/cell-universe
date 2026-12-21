<script lang="ts">
  // A processor of audio's page on the stage (decision 185, step 7): one audio lane through it, its input a recording or
  // this computer's input, over bars of silence looped; its controls on its card, moved as it plays; what comes in and
  // what it plays out metered. Nothing of it kept in this browser: kept as a play where asked (in place of decision
  // 180's own player, AudioThrough).
  import { plainPerformance, silentScore, withAudioParts, type ItemPage } from '../core';
  import Stage from './stage/Stage.svelte';
  import UseInPlay from './stage/UseInPlay.svelte';
  import { everyPage } from './remotes.svelte';
  import { measurable } from './suggest.svelte';
  import { lengthOf } from './kinds';

  let { page }: { page: ItemPage } = $props();

  /** The lane's name on its page. */
  const LANE = 'Through';
  /** A recording to start with: the shortest a second or more, by title; this computer's input where none is. */
  const first = $derived(
    everyPage()
      .filter((x): x is ItemPage => measurable(x) && (lengthOf(x) ?? 0) >= 1)
      .sort((a, b) => a.title.localeCompare(b.title))[0],
  );
  const file = silentScore();
  const seed = $derived(
    withAudioParts({ ...plainPerformance([]), loop: true }, [{ name: LANE, audio: first ? { recording: first.name } : { input: [1, 2] }, stages: [page.name] }]),
  );
</script>

<section class="through" aria-label="Play through it">
  <p class="soft">A processor of audio written in cells, over <code>&amp;in</code>: a recording or this computer's input played through it, its controls on its card.</p>
  {#key page.name}
    <Stage {file} key="audio-processor:{page.name}" title={page.title} {seed} keys={false} subject={page.name} />
  {/key}
  <!-- it put into a play that exists, on a part's sound or the master (decision 190 step 5) -->
  <p class="use"><UseInPlay subject={{ kind: 'audio', name: page.name }} /></p>
</section>

<style>
  .use {
    margin: 0;
  }
  .through {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }
  .soft {
    color: var(--soft);
    margin: 0;
  }
</style>
