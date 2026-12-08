<script lang="ts">
  // A take of this session in the Record view (#31, decision 031): already a recording page, so its title renames it,
  // and it plays, opens in the sample editor to be trimmed and chopped there (a direct take's slices its marks,
  // decision 100), opens as its page, or is dropped with the toast's Undo. Its waveform is drawn from peaks, never from
  // its file (decision 030); only the newest take, or the one playing, draws it whole, the rest a small outline in their
  // head, so a session of takes stays a list one can read.
  import Icon from './Icon.svelte';
  import { Waveform } from '@yggi/cell-ui/widgets';
  import { peaksTake, type Peaks } from '../core';
  import { keptPeaks } from '../web/peaks';
  import { playhead } from './audio';
  import { recorder as r, type SessionTake } from './record.svelte';
  import { route, viewOf } from './route.svelte';
  import { session } from './session.svelte';
  import { pictures } from './pictures.svelte';
  import Waveicon from './Waveicon.svelte';

  let { take: t, fresh = false }: { take: SessionTake; fresh?: boolean } = $props();

  const page = $derived(r.pageOf(t));
  let loaded = $state.raw<Peaks | undefined>(undefined);
  const peaks = $derived(t.peaks ?? loaded);
  $effect(() => {
    const hash = page?.hash;
    if (!t.peaks && !loaded && hash && session.store) void keptPeaks(session.store, hash).then((p) => (loaded = p));
  });

  const rate = $derived(peaks?.rate ?? page?.rate ?? 48000);
  const frames = $derived(peaks?.frames ?? page?.frames ?? 0);
  const seconds = $derived(frames / rate);

  let title = $state('');
  $effect(() => {
    title = page?.title ?? '';
  });
  async function rename() {
    const next = title.trim();
    if (!page || !next || next === page.title) return void (title = page?.title ?? '');
    if (!(await r.rename(t, next))) title = page.title;
  }

  let view = $state<[number, number] | undefined>(undefined);

  // the playhead while this take plays
  let at = $state<number | undefined>(undefined);
  $effect(() => {
    if (r.playing !== t.page) return void (at = undefined);
    let raf = 0;
    const tick = () => {
      at = playhead();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  });

  const time = $derived(new Date(t.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
  const WHY = { release: 'released', length: 'at its length', disarm: 'stopped', recovered: 'recovered', hand: 'kept by hand' } as const;
  const playing = $derived(r.playing === t.page);
</script>

<article class="take" class:fresh class:gone={!page} aria-label={page?.title ?? t.page}>
  <div class="head">
    {#if page && !(fresh || playing)}<span class="icon"><Waveicon {page} width={96} height={24} /></span>{/if}
    <input
      class="title"
      bind:value={title}
      onblur={rename}
      onkeydown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()}
      disabled={!page}
      aria-label="The take's title"
    />
    <span class="meta">
      {seconds.toFixed(2)} s · {time} · {WHY[t.why]}{#if t.direct}<span class="tag">direct</span>{/if}
    </span>
    <div class="ops">
      <button class="play" aria-pressed={playing} disabled={!page} onclick={() => (playing ? r.stop() : r.play(t))}>
        {#if playing}<Icon name="stop" />Stop{:else}<Icon name="play" />Play{/if}
      </button>
      <button class="ghost" disabled={!page} onclick={() => r.editTake(t)} title="Trim, chop and shape it in the sample editor">
        <Icon name="edit" />Edit{t.cuts?.length ? ` · ${t.cuts.length + 1} slices` : ''}
      </button>
      <button class="ghost" disabled={!page} onclick={() => page && ((r.sheet = false), route.go(viewOf(page.kind), page.name))}>Open</button>
      <button class="ghost drop" onclick={() => r.drop(t)}>Drop</button>
    </div>
  </div>
  {#if fresh || playing}<div class="wave">
      {#if peaks}
        <Waveform take={peaksTake(peaks, 4096)} playhead={at} bind:view look={pictures.look} label="{title}'s waveform" />
      {:else if page}
        <p class="soft">The waveform comes once the take's peaks are read.</p>
      {:else}
        <p class="soft">Its page is no longer in the library.</p>
      {/if}
    </div>{/if}
</article>

<style>
  .take {
    border-top: 1px solid var(--line);
    padding: 0.6rem 0 0.75rem;
  }
  .take.fresh .title {
    border-color: var(--accent);
  }
  .take.gone {
    opacity: 0.6;
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 0.75rem;
    align-items: center;
  }
  .icon {
    display: flex;
    flex: none;
  }
  .title {
    flex: 1 1 14rem;
    min-width: 0;
    font-weight: 600;
  }
  .meta {
    color: var(--soft);
    font-size: 0.85em;
    font-variant-numeric: tabular-nums;
  }
  .tag {
    margin-left: 0.4rem;
    padding: 0 0.35rem;
    border: 1px solid var(--line);
    border-radius: 999px;
  }
  .ops {
    display: flex;
    gap: 0.35rem;
    margin-left: auto;
  }
  .play {
    min-width: 5.5rem;
  }
  .play[aria-pressed='true'] {
    background: var(--accent);
    color: var(--accent-ink);
    border-color: var(--accent);
  }
  .drop:hover {
    color: var(--warn);
  }
  .wave {
    height: 5.5rem;
    margin-top: 0.4rem;
  }
  .wave p {
    margin: 0;
    padding-top: 2rem;
    text-align: center;
  }
  .soft {
    color: var(--soft);
    font-size: 0.9em;
  }
  @media (max-width: 640px) {
    .ops {
      margin-left: 0;
      flex: 1 1 100%;
    }
    .ops button {
      flex: 1;
    }
  }
</style>
