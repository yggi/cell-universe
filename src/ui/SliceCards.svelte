<script lang="ts" module>
  /** What was measured of a slice: its peak, its pitch, the tags its sound suggests and why. */
  export interface SliceFacts {
    readonly peakDb: number;
    readonly pitchHz?: number | undefined;
    readonly tags: readonly { readonly tag: string; readonly why: string }[];
  }

  /** A slice as a card shows it: an editor's chop or a recorder's rolling buffer. */
  export interface SliceCard {
    readonly key: string | number;
    readonly seconds: number;
    readonly name: string;
    /** The name made for it, when the person changed it. */
    readonly made?: string;
    /** Said in the name's field while it is empty. */
    readonly placeholder?: string;
    readonly info?: SliceFacts | undefined;
    /** The tags ticked: they go on its page. */
    readonly tags?: ReadonlySet<string>;
    /** Left out: not saved. */
    readonly off?: boolean;
    /** How a rolling buffer holds it: `limbo` gone from it but held while chosen. */
    readonly standing?: 'held' | 'soon' | 'gone' | 'kept' | 'limbo';
    /** A recorder's word on it: kept, or dropped as its buffer lets it go. */
    readonly keep?: boolean;
    /** A word on where it stands, after its facts. */
    readonly says?: string;
    /** Still sounding: its end not yet found. */
    readonly open?: boolean;
  }
</script>

<script lang="ts">
  // The slices as a row of cards under the pictures (cell-universe decisions 082, 090, 092 and 093, staged for
  // cell-ui's ui layer, decision 061), an editor's and a recorder's alike: each its number, its name, its length, peak
  // and pitch, and what it does: heard from its number, chosen by a tap, named and tagged, left out in an editor, kept by
  // hand in a recorder while its buffer holds it, where a card soon let go is amber and one gone faint. The card chosen
  // carries the hairline and is kept in view as it changes; with `follow`, the newest is kept in view as cards come.
  // Given where each slice lies across the picture above (`spans`), the cards fill the row's width and each leans under
  // its slice, its edge halfway between its slice and the next and no card narrower than its least (decision 118): a
  // chop in halves keeps each card under its half; short of room they keep their least and the row scrolls. A `body`
  // fills each card below its head, scrolled on its own: an editor's changes, what it offers and its keeping.
  import type { Snippet } from 'svelte';
  import { dbSaid } from './levels';
  import Glyph from './Glyph.svelte';
  import Hairline from './Hairline.svelte';

  let {
    slices,
    selected,
    label = 'Slices',
    empty,
    follow = false,
    onplay,
    onchoose,
    onname,
    ontag,
    onoff,
    onkeep,
    ontoggle,
    spans,
    least = 240,
    playing,
    onstop,
    body,
    names,
  }: {
    slices: readonly SliceCard[];
    /** The card chosen, by its place. */
    selected?: number | undefined;
    label?: string;
    /** Said while there are none. */
    empty?: string;
    /** The newest card kept in view as cards come, unless one is chosen. */
    follow?: boolean;
    onplay: (i: number) => void;
    onchoose?: (i: number) => void;
    onname?: (i: number, name: string) => void;
    ontag?: (i: number, tag: string) => void;
    onoff?: (i: number) => void;
    onkeep?: (i: number) => void;
    /** A recorder's keep or drop, one toggle a card. */
    ontoggle?: (i: number) => void;
    /** Where each slice lies across the picture above, 0 to 1 of its width: the cards fill the row, each under its slice. */
    spans?: readonly (readonly [number, number])[] | undefined;
    /** The least a card is wide, px, while the cards fill the row. */
    least?: number;
    /** The card whose slice plays: its play button stops it. */
    playing?: number | undefined;
    onstop?: () => void;
    /** What each card holds below its head, by its place. */
    body?: Snippet<[number]>;
    /** Names offered in a card's name field as it is typed in. */
    names?: readonly string[] | undefined;
  } = $props();
  const uid = $props.id();

  const len = (s: number) => (s >= 1 ? `${s.toFixed(2)} s` : `${Math.round(s * 1000)} ms`);
  const WORD = { held: 'held', soon: 'soon let go', gone: 'let go', kept: 'kept', limbo: 'in limbo' } as const;
  let strip = $state<HTMLDivElement>();
  let width = $state(0);
  /** Each card's width, px, while the cards fill the row under their slices; none when they do not fit or no spans are given. */
  const widths = $derived.by(() => {
    const n = slices.length;
    if (!spans || spans.length !== n || !width || !n) return undefined;
    const gap = 6;
    const room = width - gap * (n - 1);
    if (n * least > room) return undefined;
    const clamp = (v: number) => Math.min(1, Math.max(0, v));
    // each edge halfway between a slice's end and the next one's start
    const edges = [0, ...spans.slice(1).map(([a], i) => clamp((spans[i]![1] + a) / 2)), 1];
    const wanted = spans.map((_, i) => Math.max(0, edges[i + 1]! - edges[i]!) * room);
    // the least given to any that would be narrower, the rest shared as wanted
    const fixed = new Set<number>();
    let out = wanted;
    for (let again = true; again;) {
      again = false;
      const free = room - fixed.size * least;
      const sum = wanted.reduce((t, w, i) => (fixed.has(i) ? t : t + w), 0);
      const left = n - fixed.size;
      out = wanted.map((w, i) => (fixed.has(i) ? least : sum > 0 ? (w / sum) * free : free / left));
      for (const [i, w] of out.entries())
        if (!fixed.has(i) && w < least) {
          fixed.add(i);
          again = true;
        }
    }
    return out;
  });
  // the chosen card kept in view as it changes, by a key, a pad or a tap on the picture
  $effect(() => {
    if (selected === undefined || !strip) return;
    strip.querySelector<HTMLElement>(`[data-slice="${selected}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  });
  // and the newest, while none is chosen and the person has not scrolled back
  $effect(() => {
    const n = slices.length;
    if (!follow || selected !== undefined || !strip || !n) return;
    const s = strip;
    if (s.scrollWidth - s.clientWidth - s.scrollLeft < 240) s.scrollTo({ left: s.scrollWidth, behavior: 'smooth' });
  });
</script>

{#if names?.length}
  <datalist id="{uid}-names">
    {#each names as n (n)}<option value={n}></option>{/each}
  </datalist>
{/if}
<div class="cards" class:tagged={!!ontag} class:bodied={!!body} class:fitted={!!widths} bind:this={strip} bind:clientWidth={width} role="list" aria-label={label}>
  {#each slices as s, i (s.key)}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions (a tap anywhere on a card chooses it; its own buttons do by key) -->
    <div
      class="card {s.standing ?? ''}"
      class:drop={s.keep === false}
      class:sel={selected === i}
      class:off={s.off}
      class:open={s.open}
      role="listitem"
      data-slice={i}
      style:flex-basis={widths ? `${widths[i]}px` : undefined}
      onclick={() => onchoose?.(i)}
    >
      <div class="top">
        {#if playing === i && onstop}
          <button class="play on" onclick={(e) => (e.stopPropagation(), onstop())} aria-label="Stop slice {i + 1}" title="Stop it">
            <Glyph shape="stop" /><b>{i + 1}</b>
          </button>
        {:else}
          <button class="play" onclick={() => onplay(i)} aria-label="Hear slice {i + 1}" title="Hear it{i < 9 ? ` (${i + 1})` : ''}" disabled={s.standing === 'gone'}>
            <Glyph shape="play" /><b>{i + 1}</b>
          </button>
        {/if}
        {#if onname}
          <input
            class="name"
            value={s.name}
            placeholder={s.placeholder}
            aria-label="Slice {i + 1}'s title"
            list={names?.length ? `${uid}-names` : undefined}
            onfocus={() => onchoose?.(i)}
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
        {#if ontoggle}
          <button
            class="toggle"
            class:keeping={s.keep}
            aria-pressed={!!s.keep}
            onclick={(e) => (e.stopPropagation(), ontoggle(i))}
            disabled={s.standing === 'gone'}
            aria-label="Slice {i + 1}: {s.keep ? 'kept, press to drop it' : 'dropped as the buffer lets it go, press to keep it'}"
            title={s.keep
              ? s.standing === 'kept'
                ? 'Kept: press to drop it (asks first)'
                : 'Kept once it ends: press to drop it'
              : s.standing === 'gone'
                ? 'Left the buffer'
                : 'Dropped as the buffer lets it go: press to keep it'}
          >
            {s.keep ? 'Keep' : 'Drop'}
          </button>
        {/if}
        {#if onkeep}
          <button
            class="ghost keep"
            onclick={() => onkeep(i)}
            disabled={s.standing === 'gone' || s.standing === 'kept' || s.open}
            aria-label="Keep slice {i + 1}"
            title={s.standing === 'kept' ? 'Kept' : s.standing === 'gone' ? 'Left the buffer' : 'Keep it, with its margins'}
          >
            <Glyph shape={s.standing === 'kept' ? 'check' : 'keep'} />
          </button>
        {/if}
      </div>
      {#snippet facts()}
        <span>{len(s.seconds)}{s.open ? '…' : ''}</span>
        {#if s.info && s.info.peakDb > -Infinity}<span>{dbSaid(s.info.peakDb)}</span>{/if}
        {#if s.info?.pitchHz}<span>{s.info.pitchHz.toFixed(0)} Hz</span>{/if}
        {#if s.says ?? s.standing}<span class="says">{s.says ?? WORD[s.standing!]}</span>{/if}
      {/snippet}
      {#if onname && onchoose}
        <button class="facts num as-choose" onclick={() => onchoose(i)} aria-label="Choose slice {i + 1}" aria-pressed={selected === i}>{@render facts()}</button>
      {:else}
        <div class="facts num">{@render facts()}</div>
      {/if}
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
      {#if body}<div class="inside">{@render body(i)}</div>{/if}
      {#if selected === i}<Hairline intensity="bright" />{/if}
    </div>
  {:else}
    {#if empty}<p class="faint none">{empty}</p>{/if}
  {/each}
</div>

<style>
  .cards {
    display: flex;
    gap: 6px;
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
    border: 1px solid var(--cell-ui-line);
    border-radius: var(--cell-ui-radius);
    background: var(--cell-ui-raise);
    scroll-snap-align: start;
    transition:
      border-color 120ms var(--cell-ui-ease),
      opacity 200ms var(--cell-ui-ease);
  }
  .tagged .card {
    flex: 1 0 13.5rem;
    max-width: 19rem;
  }
  /* a card with a body: as tall as the row, its body scrolled on its own */
  .bodied {
    height: 100%;
  }
  .bodied .card {
    flex: 0 0 18rem;
    max-width: none;
    min-height: 0;
  }
  /* filling the row under their slices: each its width, eased as marks move */
  .fitted {
    overflow-x: hidden;
  }
  .fitted .card {
    flex-grow: 0;
    flex-shrink: 0;
    max-width: none;
    transition:
      flex-basis 180ms var(--cell-ui-ease),
      border-color 120ms var(--cell-ui-ease),
      opacity 200ms var(--cell-ui-ease);
  }
  .inside {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    scrollbar-width: thin;
    margin: 0 -0.45rem -0.45rem;
    padding: 0.1rem 0.45rem 0.45rem;
  }
  .card.sel {
    border-color: var(--cell-ui-line-strong);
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
    border-color: var(--cell-ui-look);
  }
  .card.soon .says {
    color: var(--cell-ui-look);
  }
  .card.kept {
    background: var(--cell-ui-accent-soft);
  }
  /* a slice to be dropped: thin and dashed, amber as the buffer is about to let it go; in limbo red */
  .card.drop {
    border-style: dashed;
  }
  .card.drop.soon {
    background: repeating-linear-gradient(-45deg, color-mix(in srgb, var(--cell-ui-look) 14%, transparent) 0 6px, transparent 6px 12px);
  }
  .card.limbo {
    border: 1px dashed var(--cell-ui-danger);
  }
  .card.limbo .says {
    color: var(--cell-ui-danger);
  }
  .toggle {
    flex: none;
    min-height: var(--cell-ui-ctl-s);
    padding: 0 0.45rem;
    font-size: 0.72rem;
    font-weight: 650;
    border-style: dashed;
    color: var(--cell-ui-soft);
  }
  .toggle.keeping {
    border-style: solid;
    border-color: var(--cell-ui-text);
    background: var(--cell-ui-accent-soft);
    color: var(--cell-ui-text);
  }
  .top {
    display: flex;
    gap: 0.3rem;
    align-items: center;
  }
  .play.on {
    border-color: var(--cell-ui-text);
  }
  .play {
    flex: none;
    min-height: var(--cell-ui-ctl-s);
    padding: 0 0.45rem;
    gap: 0.3rem;
    font-family: var(--cell-ui-mono);
  }
  .name,
  .choose {
    flex: 1;
    min-width: 0;
    min-height: var(--cell-ui-ctl-s);
    padding: 0 0.4rem;
    font-size: 0.8rem;
  }
  .choose {
    justify-content: flex-start;
    border-color: transparent;
    background: transparent;
  }
  .choose:hover:not(:disabled) {
    border-color: var(--cell-ui-line);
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
    min-height: var(--cell-ui-ctl-s);
    min-width: var(--cell-ui-ctl-s);
    padding: 0;
  }
  .facts {
    display: flex;
    gap: 0.6rem;
    font-size: 0.72rem;
    color: var(--cell-ui-soft);
    white-space: nowrap;
  }
  .says {
    margin-left: auto;
  }
  .as-choose,
  .as-choose[aria-pressed='true'] {
    min-height: 0;
    padding: 0 0.1rem;
    border: 0;
    background: transparent;
    font-weight: 400;
    justify-content: flex-start;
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
    border-color: var(--cell-ui-line);
    background: transparent;
    color: var(--cell-ui-soft);
  }
  .tag[aria-pressed='true'] {
    background: var(--cell-ui-accent-soft);
    border-color: var(--cell-ui-text);
    color: var(--cell-ui-text);
  }
  .faint {
    font-size: 0.7rem;
    color: var(--cell-ui-faint);
  }
  /* on a phone a card is narrower; its tags stay, one row swiped along, so a slice is tagged there too */
  @media (max-width: 640px) {
    .tagged .card {
      flex-basis: 12rem;
    }
  }
  .none {
    margin: auto 0;
    font-size: 0.8rem;
  }
</style>
