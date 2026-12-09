<script lang="ts">
  // An instrument played from its page (decision 123): what stands in the way, a line each with its verdict and its
  // fixes, and once every line holds, its keys (webmidi's), each note sent where the instrument plays; whatever is
  // held is let go as the keys go away.
  import { Keys } from '@yggi/webmidi/ui/panels';
  import { isReady, type LibraryPage } from '../core';
  import { playableOf } from './contrib/index';
  import Dot from '../ui/Dot.svelte';

  let { page }: { page: LibraryPage } = $props();

  const playable = $derived(playableOf(page));
  const ready = $derived(!!playable && isReady(playable.lines));
  const keys = $derived(ready ? playable?.keys : undefined);
  const TONE = { clear: 'ok', look: 'look', warn: 'warn' } as const;

  /** The notes held now, by where they were sent: each let go where it went. */
  const held = new Map<number, (data: readonly number[]) => void>();
  let fixing = $state('');
  let problem = $state('');

  function strike(note: number, velocity: number) {
    const send = keys?.send;
    if (!send) return;
    held.set(note, send);
    send([0x90, note, Math.max(1, Math.min(127, velocity))]);
  }
  function unstrike(note: number) {
    held.get(note)?.([0x80, note, 0]);
    held.delete(note);
  }
  const letGo = () => [...held.keys()].forEach(unstrike);
  $effect(() => {
    void keys;
    return letGo;
  });

  async function fix(id: string) {
    if (!playable || fixing) return;
    fixing = id;
    problem = '';
    try {
      await playable.fix(id);
    } catch (e) {
      problem = e instanceof Error ? e.message : String(e);
    } finally {
      fixing = '';
    }
  }
</script>

{#if playable}
  <section class="play" aria-label="Play it">
    {#if !ready || playable.lines.length}
      <ul class="lines">
        {#each playable.lines as l, i (i)}
          <li class={l.verdict}>
            <Dot tone={TONE[l.verdict]} title={l.verdict} />
            <span>{l.says}</span>
            {#each l.fixes ?? [] as f (f.id)}
              <button type="button" class={l.verdict === 'clear' ? 'ghost' : ''} disabled={!!fixing} onclick={() => fix(f.id)}>{f.label}</button>
            {/each}
          </li>
        {/each}
      </ul>
    {/if}
    {#if keys}
      <div class="keys">
        <Keys low={keys.low} high={keys.high} label={keys.label} onstrike={strike} onunstrike={unstrike} />
      </div>
    {/if}
    {#if problem}<p class="warn">{problem}</p>{/if}
  </section>
{/if}

<style>
  .play {
    display: flex;
    flex-direction: column;
    gap: var(--cell-ui-space-4);
  }
  .lines {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: var(--cell-ui-space-3);
  }
  .lines li {
    display: flex;
    flex-wrap: wrap;
    gap: var(--cell-ui-space-3);
    align-items: center;
  }
  .lines li.clear {
    color: var(--soft);
  }
  .keys {
    --wm-keys-height: 5rem;
    max-width: 40rem;
  }
  .warn {
    color: var(--warn);
    margin: 0;
  }
</style>
