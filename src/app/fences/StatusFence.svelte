<script lang="ts">
  // A ```status block (decision 174): the annunciator and the gauges as one grid (`StatusGrid`), each lamp once, a tile
  // with its icon, its way to go, its quick action and ⋯; in sections by decision 139's tiers (Use: what things are
  // doing; Edit: how they are set up; Manage: what they are) and the library's heads after them. Those its text names
  // after `large` draw their reading large; `only` names the lamps shown, none meaning all.
  // Under it, in words, what asks for a look, and the problems with what can be done about each, so what needs
  // attention is in the view for it. Amber pulses until acknowledged; red stays until fixed. What just happened
  // (decision 175) lights its tile for a moment and is said in one line under the head, a line always there so nothing
  // moves; every moment is in the context's History.
  import { StatusGrid } from '@yggi/cell-ui/ui';
  import { lamps } from '../contrib';
  import { lampFace, type FenceProps } from '../contrib/types';
  import { seenLamps } from '../lamps.svelte';
  import ProblemList from '../ProblemList.svelte';
  import { session } from '../session.svelte';
  import Icon from '../Icon.svelte';
  import { isIcon } from '../icons';
  import { attention } from '../attention/attention.svelte';
  import { fresh } from '../attention/moments';
  import { journalWhen } from '../journal/journal.svelte';
  import { clocks } from '../clock.svelte';

  // the clocks devices send are heard while the home is open, so their starts and stops are moments
  $effect(() => clocks.watch());

  const GROUPS = [
    { id: 'use', title: 'Use' },
    { id: 'edit', title: 'Edit' },
    { id: 'manage', title: 'Manage' },
    { id: 'library', title: 'Library' },
  ];

  let { text, fill = false }: FenceProps = $props();
  /** The ids a line of the block's text names after its word: `large clock wires`. */
  const named = (word: string) =>
    text.split('\n').flatMap((l) =>
      l.trim().split(/[\s,]+/)[0] === word
        ? l
            .trim()
            .split(/[\s,]+/)
            .slice(1)
        : [],
    );
  const large = $derived(named('large'));
  const only = $derived(named('only'));
  const shown = $derived.by(() => {
    const all = lamps(true);
    return only.length ? only.flatMap((id) => all.filter((l) => l.id === id)) : all;
  });
  const items = $derived(shown.map((l) => ({ ...l, ...lampFace(l.state), seen: seenLamps.seen(l), moment: attention.freshFor({ lamp: l.id })?.says })));
  const latest = $derived(attention.moments[0]);
  // the problems lamp's words are the list below it
  const asking = $derived(shown.filter((l) => (l.state === 'look' || l.state === 'warn') && l.id !== 'problems'));
</script>

<section class="status" class:fill aria-label="Status">
  <div class="head">
    <h2 class="label">Status</h2>
    {#if seenLamps.waiting(shown)}<button class="ack" onclick={() => seenLamps.acknowledge(shown)}>Acknowledge</button>{/if}
  </div>
  <p class="moment" class:fresh={!!latest && fresh(latest, attention.clock)} aria-live="polite">
    {#if latest}<time class="num">{journalWhen(latest.at)}</time>{latest.says}{:else}<span class="soft">Nothing has happened yet.</span>{/if}
  </p>
  <StatusGrid {items} {large} groups={GROUPS}>
    {#snippet glyph(name: string)}{#if isIcon(name)}<Icon {name} size="1em" />{/if}{/snippet}
  </StatusGrid>
  {#if asking.length}
    <ul class="asking">
      {#each asking as l (l.id)}<li><span class="sq {l.state}"></span>{l.says}</li>{/each}
    </ul>
  {/if}
  {#if session.shownProblems.length}
    <div class="problems">
      <div class="head">
        <h3 class="label">Problems</h3>
        <button class="ack" onclick={() => session.ignoreProblems()}>Ignore all</button>
      </div>
      <ProblemList limit={4} />
    </div>
  {/if}
</section>

<style>
  .status {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    min-height: 0;
    padding: 0.6rem;
    border: 1px solid var(--line-strong);
    background: var(--panel);
  }
  .fill {
    height: 100%;
    overflow: auto;
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 24px;
  }
  h2,
  h3 {
    margin: 0;
  }
  .ack {
    min-height: 24px;
    padding: 0 0.5rem;
    font-size: 0.72rem;
  }
  .asking {
    list-style: none;
    margin: 0;
    padding: 0.4rem 0 0;
    border-top: 1px solid var(--line);
    font-size: 0.78rem;
  }
  .asking li {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
    padding: 0.1rem 0;
  }
  .sq {
    flex: none;
    width: 8px;
    height: 8px;
  }
  .sq.look {
    background: var(--look);
  }
  .sq.warn {
    background: var(--warn);
  }
  .moment {
    display: flex;
    gap: 0.5rem;
    height: 1.3rem;
    margin: -0.2rem 0 0;
    overflow: hidden;
    color: var(--soft);
    font-size: 0.78rem;
    line-height: 1.3rem;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .moment.fresh {
    color: var(--text);
  }
  .moment time {
    flex: none;
    font-size: 0.7rem;
  }
  .problems {
    padding-top: 0.4rem;
    border-top: 1px solid var(--line);
  }
</style>
