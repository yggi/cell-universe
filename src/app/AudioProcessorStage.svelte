<script lang="ts">
  // A processor of audio's page on the stage (decision 185, step 7): one audio lane through it, its input a recording or
  // this computer's input, over bars of silence looped; its controls on its card, moved as it plays; what comes in and
  // what it plays out metered. Nothing of it kept in this browser: kept as a play where asked (in place of decision
  // 180's own player, AudioThrough).
  // A Crossover's or a Mixer's page (decision 193) stands on the lane as the group it is, its face its card's: what is
  // changed there is kept on the page once the hand rests, with an Undo.
  import { untrack } from 'svelte';
  import {
    CROSSOVER_FEATURE,
    audioPartsOf,
    isSoundEngine,
    plainPerformance,
    silentScore,
    soundGroupOf,
    soundGroupOfPage,
    soundGroupPage,
    soundGroupValues,
    withAudioParts,
    withKey,
    type ItemPage,
    type Performance,
    type SoundGroup,
  } from '../core';
  import Stage from './stage/Stage.svelte';
  import UseInPlay from './stage/UseInPlay.svelte';
  import { editPage } from './pages.svelte';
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
  const group = $derived(isSoundEngine(page.engine) ? soundGroupOfPage(page.engine, page.meta) : undefined);
  const feature = $derived(group ? CROSSOVER_FEATURE : page.name);
  const seed = $derived(
    withAudioParts({ ...plainPerformance([]), loop: true }, [
      { name: LANE, audio: first ? { recording: first.name } : { input: [1, 2] }, features: [feature], ...(group ? { values: [soundGroupValues(group)] } : {}) },
    ]),
  );

  // a group's parts as the stage has them, kept on its page
  let performance = $state<Performance>();
  const written = (g: SoundGroup) => JSON.stringify(soundGroupPage(g));
  const staged = $derived.by((): SoundGroup | undefined => {
    const lane = group && performance ? audioPartsOf(performance).find((a) => a.name === LANE) : undefined;
    const at = lane?.features.indexOf(CROSSOVER_FEATURE) ?? -1;
    return at < 0 ? undefined : soundGroupOf(lane!.values?.[at]);
  });
  /** How long what is changed rests before it is kept, in ms. */
  const REST_MS = 700;
  let resting: ReturnType<typeof setTimeout> | undefined;
  /** What the page is to hold and doesn't yet, with how it is kept: at once where the page is left. */
  let waiting: { readonly says: string; keep(): void } | undefined;
  $effect(() => {
    const g = staged;
    if (!g) return;
    untrack(() => {
      const says = written(g);
      clearTimeout(resting);
      waiting = undefined;
      if (!group || says === written(group)) return;
      const p = page;
      const keep = () => {
        clearTimeout(resting);
        waiting = undefined;
        void editPage(
          'Saving…',
          p,
          (t) => {
            let text = t;
            for (const [k, v] of Object.entries(soundGroupPage(g))) {
              const next = withKey(text, k, v);
              if ('problem' in next) return next;
              text = next.text;
            }
            return { text };
          },
          `${p.title}: its parts changed.`,
        );
      };
      waiting = { says, keep };
      resting = setTimeout(keep, REST_MS);
    });
  });
  $effect(() => () => waiting?.keep());
  /** Raised where the page came to hold other parts than its stage has (an Undo, another browser's): the stage starts again from them. */
  let again = $state(0);
  $effect(() => {
    const now = group && written(group);
    untrack(() => {
      if (now !== undefined && staged && !waiting && now !== written(staged)) {
        performance = undefined;
        again++;
      }
    });
  });
</script>

<section class="through" aria-label="Play through it">
  {#if group}
    <p class="soft">
      {#if group.by === 'copy'}A Mixer: the sound beside copies of itself, each part through processors of its own, and mixed again by their strips.{:else}A Crossover: the sound
        split into parts, each through processors of its own, and mixed again by their strips.{/if}
      A recording or this computer's input plays through it here. Put in a play it is a group of that play's own, its parts changed there from then on.
    </p>
  {:else}
    <p class="soft">A processor of audio written in cells, over <code>&amp;in</code>: a recording or this computer's input played through it, its controls on its card.</p>
  {/if}
  {#key `${page.name} ${again}`}
    <Stage {file} key="audio-processor:{page.name}" title={page.title} {seed} keys={false} subject={feature} bind:performance />
  {/key}
  <!-- it put into a play that exists, on a part's sound or the master (decision 190 step 5) -->
  <p class="use"><UseInPlay subject={{ kind: 'audio', name: feature }} values={group && soundGroupValues(group)} /></p>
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
