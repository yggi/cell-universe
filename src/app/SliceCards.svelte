<script lang="ts" module>
  import type { SliceInfo } from '../core';

  /** A slice as a card shows it: the editor's chop (decision 082) or the recorder's rolling buffer (decision 090). */
  export interface SliceCard {
    readonly key: string | number;
    readonly seconds: number;
    readonly name: string;
    /** The name made for it, when the person changed it. */
    readonly made?: string;
    readonly info?: SliceInfo | undefined;
    /** The tags ticked: they go on its page. */
    readonly tags?: ReadonlySet<string>;
    /** Left out: not saved. */
    readonly off?: boolean;
    /** How the rolling buffer holds it (decision 090). */
    readonly standing?: 'held' | 'soon' | 'gone' | 'kept';
    /** A word on where it stands, after its facts. */
    readonly says?: string;
    /** Still sounding: its end not yet found. */
    readonly open?: boolean;
  }
</script>

<script lang="ts">
  // The slices as a row of cards under the pictures (decisions 082, 090 and 092), the sample editor's and the sample
  // recorder's alike: each its number, its name, its length, peak and pitch, and what it does: heard from its number,
  // chosen by a tap, named, tagged and left out in the editor; kept by hand in the recorder while its buffer holds it,
  // where a card soon let go is amber and one gone faint. The card chosen carries the hairline (decision 089) and is
  // kept in view as it changes.
  import Hairline from '../ui/Hairline.svelte';
  import Icon from './Icon.svelte';

  let {
    slices,
    selected,
    label = 'Slices',
    empty,
    onplay,
    onchoose,
    onname,
    ontag,
    onoff,
    onkeep,
  }: {
    slices: readonly SliceCard[];
    /** The card chosen, by its place. */
    selected?: number | undefined;
    label?: string;
    /** Said while there are none. */
    empty?: string;
    onplay: (i: number) => void;
    onchoose?: (i: number) => void;
    onname?: (i: number, name: string) => void;
    ontag?: (i: number, tag: string) => void;
    onoff?: (i: number) => void;
    onkeep?: (i: number) => void;
  } = $props();

  const len = (s: number) => (s >= 1 ? `${s.toFixed(2)} s` : `${Math.round(s * 1000)} ms`);
  const WORD = { held: 'held', soon: 'soon let go', gone: 'let go', kept: 'kept' } as const;
  let strip = $state<HTMLDivElement>();
  // the chosen card kept in view as it changes, by a key, a pad or a tap on the picture
  $effect(() => {
    if (selected === undefined || !strip) return;
    strip.querySelector<HTMLElement>(`[data-slice="${selected}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  });
</script>

<div class="cards" class:tagged={!!ontag} bind:this={strip} role="list" aria-label={label}>
  {#each slices as s, i (s.key)}
    <div class="card {s.standing ?? ''}" class:sel={selected === i} class:off={s.off} class:open={s.open} role="listitem" data-slice={i}>
      <div class="top">
        <button class="play" onclick={() => onplay(i)} aria-label="Hear slice {i + 1}" title="Hear it{i < 9 ? ` (${i + 1})` : ''}" disabled={s.standing === 'gone'}>
          <Icon name="play" /><b>{i + 1}</b>
        </button>
        {#if onname}
          <input
            class="name"
            value={s.name}
            aria-label="Slice {i + 1}'s title"
            onchange={(e) => onname(i, e.currentTarget.value)}
            title={s.made && s.name !== s.made ? `Made: ${s.made}` : 'Named from its sound'}
          />
        {:else}
          <button class="choose" onclick={() => onchoose?.(i)} aria-label="Choose slice {i + 1}" aria-pressed={selected === i} title="{s.name} · {len(s.seconds)}">
            <span class="name-text">{s.name}</span>
          </button>
        {/if}
        {#if onoff}
          <input type="checkbox" checked={!s.off} onchange={() => onoff(i)} aria-label="Keep slice {i + 1}" title={s.off ? 'Left out: not saved' : 'Kept: saved as a page'} />
        {/if}
        {#if onkeep}
          <button
            class="ghost keep"
            onclick={() => onkeep(i)}
            disabled={s.standing === 'gone' || s.standing === 'kept' || s.open}
            aria-label="Keep slice {i + 1}"
            title={s.standing === 'kept' ? 'Kept' : s.standing === 'gone' ? 'Left the buffer' : 'Keep it, with its margins'}
          >
            <Icon name={s.standing === 'kept' ? 'check' : 'import'} />
          </button>
        {/if}
      </div>
      <div class="facts num">
        <span>{len(s.seconds)}{s.open ? '…' : ''}</span>
        {#if s.info && s.info.peakDb > -Infinity}<span>{s.info.peakDb.toFixed(1)} dB</span>{/if}
        {#if s.info?.pitchHz}<span>{s.info.pitchHz.toFixed(0)} Hz</span>{/if}
        {#if s.says ?? s.standing}<span class="says">{s.says ?? WORD[s.standing!]}</span>{/if}
      </div>
      {#if ontag}
        <div class="tags">
          {#if s.info}
            {#each [...s.info.tags].sort((a, b) => Number(!!s.tags?.has(b.tag)) - Number(!!s.tags?.has(a.tag))) as t (t.tag)}
              <button class="tag" aria-pressed={!!s.tags?.has(t.tag)} onclick={() => ontag(i, t.tag)} title="{t.why}{s.tags?.has(t.tag) ? ': tagged' : ': tap to tag it'}">
                {t.tag}
              </button>
            {:else}
              <span class="faint">no tags suggested</span>
            {/each}
          {:else}
            <span class="faint">measuring…</span>
          {/if}
        </div>
      {/if}
      {#if selected === i}<Hairline intensity="bright" />{/if}
    </div>
  {:else}
    {#if empty}<p class="faint none">{empty}</p>{/if}
  {/each}
</div>

<style>
  .cards {
    display: flex;
    gap: 0.4rem;
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scroll-snap-type: x proximity;
    padding-bottom: 2px;
    scrollbar-width: thin;
    min-height: 3.6rem;
    align-items: stretch;
  }
  .card {
    position: relative;
    flex: 0 0 10.5rem;
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    padding: 0.4rem 0.45rem 0.45rem;
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--raise);
    scroll-snap-align: start;
    transition:
      border-color 120ms var(--ease),
      opacity 200ms var(--ease);
  }
  .tagged .card {
    flex: 1 0 13.5rem;
    max-width: 19rem;
  }
  .card.sel {
    border-color: var(--line-strong);
  }
  .card.off,
  .card.gone {
    opacity: 0.55;
  }
  .card.off .name {
    text-decoration: line-through;
  }
  .card.open {
    border-style: dashed;
  }
  .card.soon {
    border-color: var(--look);
  }
  .card.soon .says {
    color: var(--look);
  }
  .card.kept {
    background: var(--accent-soft);
  }
  .top {
    display: flex;
    gap: 0.3rem;
    align-items: center;
  }
  .play {
    flex: none;
    min-height: var(--ctl-s);
    padding: 0 0.45rem;
    gap: 0.3rem;
    font-family: var(--mono);
  }
  .name,
  .choose {
    flex: 1;
    min-width: 0;
    min-height: var(--ctl-s);
    padding: 0 0.4rem;
    font-size: 0.8rem;
  }
  .choose {
    justify-content: flex-start;
    border-color: transparent;
    background: transparent;
  }
  .choose:hover:not(:disabled) {
    border-color: var(--line);
  }
  .name-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .top input[type='checkbox'] {
    flex: none;
  }
  .keep {
    flex: none;
    min-height: var(--ctl-s);
    min-width: var(--ctl-s);
    padding: 0;
  }
  .facts {
    display: flex;
    gap: 0.6rem;
    font-size: 0.72rem;
    color: var(--soft);
    white-space: nowrap;
  }
  .says {
    margin-left: auto;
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
    background: var(--accent-soft);
    border-color: var(--text);
    color: var(--text);
  }
  .faint {
    font-size: 0.7rem;
    color: var(--faint);
  }
  /* on a phone the pictures need the height: the tags are in the Changes tab's list */
  @media (max-width: 640px) {
    .tags {
      display: none;
    }
    .tagged .card {
      flex-basis: 12rem;
    }
  }
  .none {
    margin: auto 0;
    font-size: 0.8rem;
  }
</style>
