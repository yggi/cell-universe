<script lang="ts">
  // A ```status block (decision 174): the annunciator and the gauges as one grid (`StatusGrid`), each lamp once: those
  // its text names after `large` as gauges on top, the rest as lamps. `only` names the lamps shown, none meaning all.
  // Under it, in words, what asks for a look, and the problems with what can be done about each, so what needs
  // attention is in the view for it. Amber pulses until acknowledged; red stays until fixed.
  import StatusGrid from '../../ui/StatusGrid.svelte';
  import { lamps } from '../contrib';
  import type { FenceProps } from '../contrib/types';
  import { seenLamps } from '../lamps.svelte';
  import ProblemList from '../ProblemList.svelte';
  import { session } from '../session.svelte';

  let { text, args, fill = false }: FenceProps = $props();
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
  const items = $derived(shown.map((l) => ({ ...l, seen: seenLamps.seen(l) })));
  // the problems lamp's words are the list below it
  const asking = $derived(shown.filter((l) => (l.state === 'look' || l.state === 'warn') && l.id !== 'problems'));
  const cols = $derived(Math.max(1, Math.min(8, Number(args.cols) || 3)));
</script>

<section class="status" class:fill aria-label="Status">
  <div class="head">
    <h2 class="label">Status</h2>
    {#if seenLamps.waiting(shown)}<button class="ack" onclick={() => seenLamps.acknowledge(shown)}>Acknowledge</button>{/if}
  </div>
  <StatusGrid {items} {large} {cols} />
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
  .problems {
    padding-top: 0.4rem;
    border-top: 1px solid var(--line);
  }
</style>
