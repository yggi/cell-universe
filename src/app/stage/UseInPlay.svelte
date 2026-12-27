<script lang="ts">
  // "Use in play" (decision 190 step 5): an instrument's or a processor's page put into a play that exists, in a slot of
  // it the subject fits (a part's voice, a part's or every part's events, a part's sound or the master), as the page
  // auditions it; the play kept so and opened with its full stage. Building beyond an audition is a play's own page.
  import { isItem, isPerformancePage, performanceOf, scorePartsOf, type ItemPage, type LibraryPage } from '../../core';
  import { addInSlot, putInSlot, slotsFor, type PlaySlot, type PlaySubject } from '../../core/perform/use-in-play';
  import { midiOf } from '../auditions.svelte';
  import { openPerformance, updatePerformance } from '../perform.svelte';
  import { everyPage, pageNamed } from '../remotes.svelte';
  import { session } from '../session.svelte';
  import Icon from '../Icon.svelte';
  import { PickButton } from '../../ui/pick';
  import { listPick, pageChoice } from '../pick.svelte';

  import type { FeatureValues } from '../../core/format/play';

  /** `values`: what a processor is set to there (a group, its parts; decision 193). */
  let { subject, values }: { subject: PlaySubject; values?: FeatureValues | undefined } = $props();

  /** The plays there are, by title: each a performance kept of a score. */
  const plays = $derived(
    (void session.library,
    everyPage()
      .filter((p) => isPerformancePage(p))
      .sort((a, b) => a.title.localeCompare(b.title))),
  );
  // the play, picked in the window (decision 191 step 4)
  const playPick = $derived(
    listPick(
      'play',
      'A play to use it in',
      plays.map((p) => pageChoice(p)),
    ),
  );
  let play = $state<LibraryPage>();
  let slots = $state.raw<readonly PlaySlot[]>([]);
  let slot = $state('');
  let problem = $state('');
  const scoreOf = (p: LibraryPage): ItemPage | undefined => {
    const name = p.source && 'page' in p.source ? p.source.page : undefined;
    const s = name ? pageNamed(name) : undefined;
    return s && isItem(s) ? s : undefined;
  };
  // (a play chosen: its slots read from its score's parts and its performance as kept)
  async function choose(name: string) {
    problem = '';
    play = plays.find((p) => p.name === name);
    slots = [];
    slot = '';
    const p = play;
    const score = p && scoreOf(p);
    if (!p || !score) return void (p && (problem = `${p.title} plays a score the library lacks.`));
    try {
      const file = await midiOf(score);
      if (play !== p) return;
      slots = slotsFor(subject, performanceOf(p.meta), scorePartsOf(file));
      slot = slots[0]?.id ?? '';
      if (!slots.length) problem = `${p.title} has no place it fits that doesn’t hold it already.`;
    } catch (e) {
      problem = e instanceof Error ? e.message : String(e);
    }
  }
  async function put() {
    const p = play;
    const score = p && scoreOf(p);
    if (!p || !score || !slot) return;
    const was = performanceOf(p.meta);
    await updatePerformance(p, score.name, values && subject.kind === 'audio' ? addInSlot(was, slot, subject.name, values) : putInSlot(was, slot, subject));
    openPerformance(p.name);
  }
</script>

<span class="use" role="group" aria-label="Use in play">
  <PickButton
    chosen={playPick.titleOf(play?.name, plays.length ? 'Use in play…' : 'Use in play: no play yet')}
    label="Use in play"
    class="ghost"
    disabled={!plays.length}
    scope={playPick.scope}
    search={playPick.search}
    onpick={(r) => void choose(playPick.valueOf(r))}
  />
  {#if play && slots.length}
    <select class="ghost" aria-label="Where in {play.title}" bind:value={slot}>
      {#each slots as s (s.id)}<option value={s.id}>{s.label}</option>{/each}
    </select>
    <button type="button" disabled={!!session.busy} onclick={() => void put()}><Icon name="import" size="0.9em" />Put it there and open the play</button>
  {/if}
  {#if problem}<span class="warn small">{problem}</span>{/if}
</span>

<style>
  .use {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
  }
  .warn {
    color: var(--warn);
  }
  .small {
    font-size: 0.85em;
  }
</style>
