<script lang="ts">
  // A multitrack's mixer (decision 084): a strip a track, its gain, its pan, mute and solo, and the master's gain; the
  // mix heard as it stands, kept on the page as the bundle's `mix` with an Undo, and bounced into a stereo recording of
  // its own, 32-bit float. Each track sounds through its own recipe, so a track is trimmed or shaped on its own page.
  import { untrack } from 'svelte';
  import { apply, diff } from '../core/changes';
  import { overMix } from '../core/perform/play-place';
  import { setups } from './setups.svelte';
  import { closesDraft, drafts } from './drafts.svelte';
  import { ChangesBar } from '../ui/changes';
  import { Slider } from '@yggi/cell-ui/ui';
  import { dbSaid } from '@yggi/cell-ui/dsp';
  import { mixOf, type BundlePage, type Mix, type MixTrack } from '../core';
  import { stop } from './audio';
  import Icon from './Icon.svelte';
  import { bounceMix, hearMix, setMix } from './multitrack.svelte';
  import { route } from './route.svelte';
  import { session } from './session.svelte';

  let { page }: { page: BundlePage } = $props();
  const get = (name: string | null) => (name ? session.library?.pages.get(name) : undefined);

  // (what the loaded setup's layer says of its mix read over it, decision 201; the page keeps its own)
  const own = $derived(mixOf(page));
  const kept = $derived(overMix(own, setups.layered(), page.name));
  let mix = $state<Mix>({ tracks: [] });
  let title = $state('');
  // the draft follows the page's mix as it changes (kept, undone); the title only another page
  // (its draft is taken up as it opens, decision 211; some of it kept, the rest stays open over it: decision 201)
  let base: Mix | undefined;
  let baseOf = '';
  $effect.pre(() => {
    const was = $state.snapshot(kept) as Mix;
    untrack(() => {
      const opens = baseOf !== page.name;
      const held = opens ? (drafts.taken(page.name, 'its mix', was) ?? drafts.held<Mix>(`${page.name}#its mix`, JSON.stringify(was))) : undefined;
      const mine = base && !opens ? diff('', base, $state.snapshot(mix)) : [];
      mix = structuredClone(held ?? apply(was, mine));
      baseOf = page.name;
    });
    base = was;
  });
  $effect.pre(() => {
    void page.name;
    title = untrack(() => `${page.title} mix`);
  });
  const dirty = $derived(JSON.stringify(mix) !== JSON.stringify(kept));
  // its mix's draft (decision 201): each strip's move a change of its own, kept or reverted one by one
  $effect(() => {
    const at = `${page.name}#its mix`;
    if (!dirty) return void drafts.say(at, undefined);
    const now = $state.snapshot(mix) as Mix;
    const p = page;
    drafts.say(at, {
      page: p.name,
      title: p.title,
      kind: 'its mix',
      kept: true,
      saved: $state.snapshot(kept),
      now,
      label: (c) => `Its mix: ${c.path.join(' ')}`,
      set: (x) => (mix = structuredClone(x) as Mix),
      write: (x) => void setMix(p, apply(own, diff('', kept, x)) as Mix),
    });
  });
  // (closed with its draft open: listed as it was till it opens again)
  closesDraft(() => `${page.name}#its mix`);
  const tracks = $derived(page.slots.tracks ?? []);
  const master = $derived(get(page.slots.master?.[0] ?? null));
  const soloing = $derived(mix.tracks.some((t) => t.solo));

  const setTrack = (i: number, patch: Partial<MixTrack>) => (mix = { ...mix, tracks: mix.tracks.map((t, k) => (k === i ? { ...t, ...patch } : t)) });
  const db = (v: number | undefined) => dbSaid(v ?? 0);
  const pan = (v: number | undefined) => (!v ? 'C' : v < 0 ? `L${Math.round(-v * 100)}` : `R${Math.round(v * 100)}`);

  async function bounce() {
    const t = title.trim() || `${page.title} mix`;
    const m = $state.snapshot(mix) as Mix;
    if (dirty && !(await setMix(page, m))) return;
    await bounceMix(page, m, t);
  }
</script>

<section class="mixer" aria-label="Mixer">
  <div class="strips">
    {#each tracks as name, i (i)}
      {@const p = get(name)}
      {@const t = mix.tracks[i] ?? {}}
      <div class="strip" class:quiet={t.mute || (soloing && !t.solo)}>
        <span class="n num">{i + 1}</span>
        <button class="link name" onclick={() => name && route.go('recordings', name)} disabled={!p} title={p ? `Open ${p.title}` : 'An empty slot'}>
          {p ? (p.title.startsWith(`${page.title} `) ? p.title.slice(page.title.length + 1) : p.title) : 'Empty'}
          {#if p && 'channels' in p && p.channels === 2}<span class="st">ST</span>{/if}
        </button>
        <div class="ms">
          <button class="flag m" aria-pressed={!!t.mute} onclick={() => setTrack(i, { mute: !t.mute })} aria-label="Mute track {i + 1}">M</button>
          <button class="flag s" aria-pressed={!!t.solo} onclick={() => setTrack(i, { solo: !t.solo })} aria-label="Solo track {i + 1}">S</button>
        </div>
        <label class="pan" title="Pan: double-click centres it">
          <Slider
            min={-1}
            max={1}
            step="0.05"
            value={t.pan ?? 0}
            oninput={(v) => setTrack(i, { pan: v })}
            ondblclick={() => setTrack(i, { pan: 0 })}
            aria-label="Track {i + 1} pan"
          />
          <span class="num soft">{pan(t.pan)}</span>
        </label>
        <label class="gain" title="Gain: double-click sets it to 0 dB">
          <Slider
            min={-48}
            max={12}
            step="0.5"
            value={t.gain ?? 0}
            oninput={(v) => setTrack(i, { gain: v })}
            ondblclick={() => setTrack(i, { gain: 0 })}
            aria-label="Track {i + 1} gain"
          />
          <span class="num soft">{db(t.gain)}</span>
        </label>
      </div>
    {:else}
      <p class="soft">No tracks yet: put recordings in its tracks below.</p>
    {/each}
    <div class="strip master">
      <span class="n"><Icon name="speaker" /></span>
      <span class="name"><b>Master</b></span>
      <span></span>
      <span class="soft note">{master ? `the device's own: ${master.title}` : ''}</span>
      <label class="gain" title="The mix's gain: double-click sets it to 0 dB">
        <Slider
          min={-48}
          max={12}
          step="0.5"
          value={mix.gain ?? 0}
          oninput={(v) => (mix = { ...mix, gain: v })}
          ondblclick={() => (mix = { ...mix, gain: 0 })}
          aria-label="Master gain"
        />
        <span class="num soft">{db(mix.gain)}</span>
      </label>
    </div>
  </div>
  <div class="foot cell-ui-row">
    <button class="primary" onclick={() => hearMix(page, mix)} disabled={session.busy || !tracks.length}><Icon name="play" />Mix</button>
    {#if master}<button onclick={() => master && 'attachment' in master && route.go('recordings', master.name)} title="The device's own mix, on its page">Master</button>{/if}
    <button onclick={stop} aria-label="Stop"><Icon name="stop" /></button>
    <span data-grow></span>
    {#if dirty}
      <ChangesBar
        label="Its mix changed"
        changes={drafts.changesOf(`${page.name}#its mix`)}
        summary="Its mix changed, not kept yet."
        changed
        keep={{ kind: 'here', label: 'Keep the mix', onkeep: () => setMix(page, mix), disabled: session.busy }}
        onrevert={() => (mix = structuredClone($state.snapshot(kept)) as Mix)}
      />
    {/if}
    <input class="title" bind:value={title} aria-label="The bounce's title" placeholder="The bounce's title" />
    <button class="new" onclick={bounce} disabled={session.busy || !tracks.length || !title.trim()} title="A stereo recording of the mix, 32-bit float, beside it">Bounce</button>
  </div>
</section>

<style>
  .mixer {
    display: flex;
    flex-direction: column;
    gap: var(--cell-ui-space-4);
    margin-bottom: var(--cell-ui-space-5);
  }
  .strips {
    display: flex;
    flex-direction: column;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    overflow: hidden;
  }
  .strip {
    display: grid;
    grid-template-columns: 1.6rem minmax(6rem, 1.3fr) auto minmax(6rem, 1fr) minmax(8rem, 1.4fr);
    gap: 0.6rem;
    align-items: center;
    padding: 0.35rem 0.6rem;
    border-top: 1px solid var(--line);
    background: var(--panel);
  }
  .strip:first-child {
    border-top: none;
  }
  .strip.quiet {
    opacity: 0.5;
  }
  .strip.master {
    background: var(--raise);
  }
  .n {
    color: var(--soft);
    font-size: 0.75rem;
    text-align: center;
  }
  .name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    text-align: left;
    justify-content: flex-start;
    font-size: 0.85rem;
  }
  .link {
    background: none;
    border: none;
    padding: 0;
    min-height: 0;
    color: var(--text);
  }
  .link:hover:not(:disabled) {
    color: var(--accent);
  }
  .st {
    margin-left: 0.35rem;
    font: 600 0.6rem var(--mono);
    color: var(--k-static);
  }
  .ms {
    display: flex;
    gap: 0.2rem;
  }
  .ms .flag {
    min-height: var(--ctl-s);
    width: var(--ctl-s);
    padding: 0;
    font: 700 0.72rem var(--mono);
  }
  /* mute and solo filled, not outlined: a strip silenced or singled out is read at a glance across the desk */
  .m[aria-pressed='true'] {
    background: var(--warn);
    border-color: var(--warn);
    color: var(--accent-ink);
  }
  .s[aria-pressed='true'] {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--accent-ink);
  }
  .pan,
  .gain {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    min-width: 0;
  }
  .pan :global(input),
  .gain :global(input) {
    flex: 1;
    min-width: 0;
  }
  .pan .num {
    width: 2.2rem;
    font-size: 0.72rem;
  }
  .gain .num {
    width: 4rem;
    text-align: right;
    font-size: 0.72rem;
  }
  .note {
    font-size: 0.75rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .title {
    width: 12rem;
    min-height: var(--ctl);
  }
  .new {
    background: var(--ok);
    border-color: var(--ok);
    color: var(--accent-ink);
    font-weight: 650;
  }
  @media (max-width: 640px) {
    .strip {
      grid-template-columns: 1.4rem minmax(0, 1fr) auto;
      gap: 0.35rem 0.5rem;
    }
    .pan,
    .gain {
      grid-column: 2 / -1;
    }
    .note {
      grid-column: 2 / -1;
    }
    .title {
      flex: 1;
      width: auto;
    }
  }
</style>
