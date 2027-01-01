<script lang="ts">
  // A Circuit Tracks project's patterns and scenes as the device lays them out: a row a track, its eight patterns, and its
  // sixteen scenes, a pattern with notes and a scene in use drawn solid. One chosen at a time; what is done with it is said
  // by who shows it, in `act`.
  import { PROJECT_TRACKS, readPatterns, readScenes, songOf } from '../../../core';
  import type { Snippet } from 'svelte';
  import type { Part } from './project-parts';

  let { ncs, act }: { ncs: Uint8Array; act: Snippet<[Part]> } = $props();

  const all = $derived(readPatterns(ncs));
  const scenes = $derived(readScenes(ncs));
  const song = $derived(songOf(ncs));
  let chosen = $state<Part | null>(null);
  const is = (p: Part) => chosen?.kind === p.kind && chosen.index === p.index && (p.kind === 'scene' || (chosen.kind === 'pattern' && chosen.track === p.track));
  const plays = (track: number, index: number) => {
    if (chosen?.kind !== 'scene' || !scenes[chosen.index]!.used) return false;
    const c = scenes[chosen.index]!.chains[track]!;
    return index >= c.first && index <= c.last;
  };
  const notes = (n: number) => (n ? `${n} note${n === 1 ? '' : 's'}` : 'empty');
</script>

{#if 'problem' in all}
  <p class="soft">Its patterns can’t be read: {all.problem}</p>
{:else}
  <div class="parts">
    <div class="grid" role="group" aria-label="Patterns">
      {#each PROJECT_TRACKS as t, track (t.id)}
        <span class="track">{t.label}</span>
        {#each { length: 8 }, index}
          {@const p = all[track * 8 + index]!}
          {@const part = { kind: 'pattern' as const, track, index }}
          <button
            type="button"
            class:has={p.notes.length}
            class:plays={plays(track, index)}
            aria-pressed={is(part)}
            aria-label="{t.label} pattern {index + 1}, {notes(p.notes.length)}"
            onclick={() => (chosen = is(part) ? null : part)}
          >
            {index + 1}
          </button>
        {/each}
      {/each}
    </div>
    <div class="scenes" role="group" aria-label="Scenes">
      <span class="track">Scenes</span>
      {#each scenes as s (s.index)}
        {@const part = { kind: 'scene' as const, index: s.index }}
        <button
          type="button"
          class:has={s.used}
          aria-pressed={is(part)}
          aria-label="Scene {s.index + 1}, {s.used ? 'used' : 'empty'}"
          onclick={() => (chosen = is(part) ? null : part)}
        >
          {s.index + 1}
        </button>
      {/each}
    </div>
    <div class="act">
      {#if chosen}{@render act(chosen)}{:else}<span class="soft small">
          Choose a pattern or a scene.{song.last > song.first ? ` Its song plays scenes ${song.first + 1} to ${song.last + 1}.` : ''}
        </span>{/if}
    </div>
  </div>
{/if}

<style>
  .parts {
    display: flex;
    flex-direction: column;
    gap: 0.8rem;
  }
  .grid {
    display: grid;
    grid-template-columns: 4.5rem repeat(8, minmax(2rem, 3.2rem));
    gap: 0.3rem;
    align-items: center;
  }
  .scenes {
    display: grid;
    grid-template-columns: 4.5rem repeat(8, minmax(2rem, 3.2rem));
    gap: 0.3rem;
    align-items: center;
  }
  .scenes button:nth-of-type(9) {
    grid-column: 2;
  }
  .track {
    color: var(--soft);
    font-size: 0.8rem;
    white-space: nowrap;
  }
  button {
    padding: 0.3rem 0;
    font-family: var(--mono, monospace);
    font-size: 0.8rem;
    color: var(--faint);
    background: none;
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }
  button.has {
    color: var(--text);
    background: var(--raise);
    border-color: var(--line-strong);
  }
  button.plays {
    border-color: var(--k-static);
  }
  button[aria-pressed='true'] {
    color: var(--accent-ink);
    background: var(--accent);
    border-color: var(--accent);
  }
  .act {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 0.8rem;
    align-items: center;
    min-height: 2.2rem;
  }
  .soft {
    color: var(--soft);
  }
  .small {
    font-size: 0.85rem;
  }
</style>
