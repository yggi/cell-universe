<script lang="ts">
  // The slices a chop makes, as a legend under the pictures (decision 082): each its number, its name (made from what
  // it sounds like, changed here), its length and peak, the tags its sound suggests (ticked ones go on its page) and
  // whether it is kept; tapped to hear it, selected as on the picture.
  import type { SliceInfo } from '../../core';
  import Icon from '../Icon.svelte';

  export interface LegendSlice {
    readonly seconds: number;
    readonly name: string;
    /** The name made for it, when the person changed it. */
    readonly made: string;
    readonly info?: SliceInfo;
    readonly tags: ReadonlySet<string>;
    readonly off: boolean;
  }

  let {
    slices,
    selected,
    onplay,
    onname,
    ontag,
    onoff,
  }: {
    slices: readonly LegendSlice[];
    selected?: number;
    onplay: (i: number) => void;
    onname: (i: number, name: string) => void;
    ontag: (i: number, tag: string) => void;
    onoff: (i: number) => void;
  } = $props();

  const len = (s: number) => (s >= 1 ? `${s.toFixed(2)} s` : `${Math.round(s * 1000)} ms`);
  let strip = $state<HTMLDivElement>();
  // the selected slice kept in view as it changes, by a key, a pad or a tap on the picture
  $effect(() => {
    if (selected === undefined || !strip) return;
    strip.querySelector<HTMLElement>(`[data-slice="${selected}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  });
</script>

<div class="legend" bind:this={strip} role="list" aria-label="Slices">
  {#each slices as s, i (i)}
    <div class="card" class:sel={selected === i} class:off={s.off} role="listitem" data-slice={i}>
      <div class="top">
        <button class="play" onclick={() => onplay(i)} aria-label="Hear slice {i + 1}" title="Hear it ({i < 9 ? i + 1 : ''})">
          <Icon name="play" /><b>{i + 1}</b>
        </button>
        <input
          class="name"
          value={s.name}
          aria-label="Slice {i + 1}'s title"
          onchange={(e) => onname(i, e.currentTarget.value)}
          title={s.name !== s.made ? `Made: ${s.made}` : 'Named from its sound'}
        />
        <input type="checkbox" checked={!s.off} onchange={() => onoff(i)} aria-label="Keep slice {i + 1}" title={s.off ? 'Left out: not saved' : 'Kept: saved as a page'} />
      </div>
      <div class="facts num">
        <span>{len(s.seconds)}</span>
        {#if s.info && s.info.peakDb > -Infinity}<span>{s.info.peakDb.toFixed(1)} dB</span>{/if}
        {#if s.info?.pitchHz}<span>{s.info.pitchHz.toFixed(0)} Hz</span>{/if}
      </div>
      <div class="tags">
        {#if s.info}
          {#each [...s.info.tags].sort((a, b) => Number(s.tags.has(b.tag)) - Number(s.tags.has(a.tag))) as t (t.tag)}
            <button class="tag" aria-pressed={s.tags.has(t.tag)} onclick={() => ontag(i, t.tag)} title="{t.why}{s.tags.has(t.tag) ? ': tagged' : ': tap to tag it'}">
              {t.tag}
            </button>
          {:else}
            <span class="faint">no tags suggested</span>
          {/each}
        {:else}
          <span class="faint">measuring…</span>
        {/if}
      </div>
    </div>
  {/each}
</div>

<style>
  .legend {
    display: flex;
    gap: 0.4rem;
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scroll-snap-type: x proximity;
    padding-bottom: 2px;
    scrollbar-width: thin;
  }
  .card {
    flex: 1 0 13.5rem;
    max-width: 19rem;
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    padding: 0.4rem 0.45rem 0.45rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--raise);
    scroll-snap-align: start;
    transition: border-color 120ms var(--ease);
  }
  .card.sel {
    border-color: var(--k-static);
    box-shadow: inset 0 2px 0 var(--k-static);
  }
  .card.off {
    opacity: 0.55;
  }
  .card.off .name {
    text-decoration: line-through;
  }
  .top {
    display: flex;
    gap: 0.3rem;
    align-items: center;
  }
  .play {
    min-height: var(--ctl-s);
    padding: 0 0.45rem;
    gap: 0.3rem;
    font-family: var(--mono);
  }
  .play b {
    color: var(--k-static);
  }
  .name {
    flex: 1;
    min-width: 0;
    min-height: var(--ctl-s);
    padding: 0 0.4rem;
    font-size: 0.8rem;
  }
  .top input[type='checkbox'] {
    flex: none;
  }
  .facts {
    display: flex;
    gap: 0.6rem;
    font-size: 0.72rem;
    color: var(--soft);
  }
  .tags {
    display: flex;
    flex-wrap: nowrap;
    gap: 0.25rem;
    overflow-x: auto;
    scrollbar-width: none;
    min-height: 1.35rem;
    mask-image: linear-gradient(to right, #000 calc(100% - 1.5rem), transparent);
    align-items: center;
  }
  .tag {
    flex: none;
    min-height: 1.3rem;
    padding: 0 0.4rem;
    border-radius: 999px;
    font-size: 0.7rem;
    font-weight: 550;
    border-color: var(--line);
    background: transparent;
    color: var(--soft);
  }
  .tag[aria-pressed='true'] {
    background: color-mix(in srgb, var(--k-static) 18%, transparent);
    border-color: var(--k-static);
    color: var(--k-static);
  }
  .faint {
    font-size: 0.7rem;
    color: var(--faint);
  }
</style>
