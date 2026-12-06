<script lang="ts">
  // A recording edited (decision 019): its recipe drafted on the waveform (trim by its handles, fades, gain, reverse,
  // normalise), heard as it will sound, zoomed to the selection, chopped at cuts; then saved as a new recording beside
  // it, bounced to a file of its own, or chopped into several. Overwriting the original's recipe is a choice, asked.
  // The pictures are cell-ui's Waveform and Spectrograph on one view, the edit drawn over both by cell-ui's edit layers
  // (decision 028); under them, the spectrum of what plays, or a harmonograph tuned to the selection's pitch and a fifth.
  import type { Geometry } from '@yggi/cell-ui/web';
  import { Harmonograph, Markers, Ramps, Region, Spectrograph, Spectrum, Waveform } from '@yggi/cell-ui/widgets';
  import { onMount } from 'svelte';
  import { decodeWav, render, type ItemPage, type Recipe } from '../core';
  import { play, playbackTap, playhead, stop } from './audio';
  import { dialogs } from './dialogs.svelte';
  import { theme } from './theme.svelte';
  import { bounce, chop, overwriteRecipe, saveEdit } from './edits.svelte';
  import { selectionPitch } from './selection-pitch';
  import { session } from './session.svelte';

  let { page, wav }: { page: ItemPage; wav: Uint8Array } = $props();

  const decoded = $derived.by(() => {
    const d = decodeWav(wav);
    if ('problem' in d || !d.channels.length) return null;
    const n = d.channels[0]!.length;
    const mono = new Float32Array(n);
    for (const c of d.channels) for (let i = 0; i < n; i++) mono[i]! += c[i]! / d.channels.length;
    return { rate: d.rate, frames: n, mono, take: { channels: [mono], sampleRate: d.rate } };
  });
  const frames = $derived(decoded?.frames ?? 1);
  const rate = $derived(decoded?.rate ?? 48000);

  // the draft: the page's recipe until it is changed here
  let draft = $state<Recipe>({});
  let cuts = $state<number[]>([]);
  let chopping = $state(false);
  /** The seconds shown, shared by the waveform and the spectrogram. */
  let view = $state<[number, number]>([0, 1]);
  /** The picture under the waveform: the take's spectrogram, the spectrum of what plays, or the harmonograph. */
  let under = $state<'spectrogram' | 'spectrum' | 'harmonograph' | 'none'>('spectrogram');
  let tap = $state.raw(playbackTap());
  let title = $state('');
  $effect.pre(() => {
    draft = { ...page.recipe };
    cuts = [];
    view = [0, (decoded?.frames ?? 1) / (decoded?.rate ?? 48000)];
    title = `${page.title} edit`;
  });
  const start = $derived(draft.start ?? 0);
  const end = $derived(Math.min(draft.end ?? frames, frames));
  const same = (a: Recipe, b: Recipe) =>
    JSON.stringify(
      Object.entries(a)
        .filter(([, v]) => v !== undefined && v !== 0 && v !== false)
        .sort(),
    ) ===
    JSON.stringify(
      Object.entries(b)
        .filter(([, v]) => v !== undefined && v !== 0 && v !== false)
        .sort(),
    );
  const dirty = $derived(!same(draft, page.recipe));
  // The selection's pitch, for the harmonograph's fork across; worked out only while the harmonograph shows.
  const pitch = $derived(under === 'harmonograph' && decoded ? selectionPitch(decoded.mono, rate, start, end) : undefined);
  const set = (patch: Partial<Recipe>) => (draft = { ...draft, ...patch });

  // the edit in seconds, as the layer over the pictures takes it; kept in frames
  const sec = (f: number) => f / rate;
  const frameOf = (s: number) => Math.round(s * rate);

  // the playhead while something plays: where in this recording it is
  let at = $state<number | undefined>(undefined);
  onMount(() => {
    let raf = 0;
    const tick = () => {
      at = playhead();
      tap ??= playbackTap();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  });

  // numbers shown in ms, kept in frames
  const ms = (f: number | undefined) => Math.round(((f ?? 0) / rate) * 10000) / 10;
  const toFrames = (v: string) => Math.max(0, Math.round((Number(v) / 1000) * rate));
  const length = $derived(((end - start) / rate).toFixed(3));

  async function hearDraft() {
    const r = render(wav, draft, { rate });
    if ('problem' in r) session.problems = [r.problem];
    else await play(r.wav, draft.reverse ? Number.NaN : sec(start)); // reversed, it has no place in the recording's time
  }
  const zoomToSelection = () => {
    const pad = Math.round((end - start) * 0.05);
    view = [sec(Math.max(0, start - pad)), sec(Math.min(frames, end + pad))];
  };
  const fit = () => (view = [0, sec(frames)]);
  async function overwrite() {
    const yes = await dialogs.ask({
      title: `Overwrite ${page.title}'s own recipe?`,
      body: 'Its file is not touched, but every bundle and crate that holds it will play the new edit. Saving it as a new page beside it keeps both.',
      confirm: 'Overwrite',
      danger: true,
    });
    if (yes) overwriteRecipe(page, draft);
  }
</script>

{#if decoded}
  <div class="editor">
    <div class="tools">
      <div class="seg" role="group" aria-label="Zoom">
        <button class="ghost" onclick={fit} disabled={view[0] === 0 && view[1] === sec(frames)}>Fit</button>
        <button class="ghost" onclick={zoomToSelection}>Zoom to selection</button>
      </div>
      <div class="seg" role="group" aria-label="Mode">
        <button class="ghost" aria-pressed={!chopping} onclick={() => (chopping = false)}>Trim</button>
        <button class="ghost" aria-pressed={chopping} onclick={() => (chopping = true)}>Chop{cuts.length ? ` · ${cuts.length}` : ''}</button>
      </div>
      {#if cuts.length}<button class="ghost" onclick={() => (cuts = [])}>Clear cuts</button>{/if}
      <div class="seg" role="group" aria-label="Under the waveform">
        <button class="ghost" aria-pressed={under === 'spectrogram'} onclick={() => (under = 'spectrogram')}>Spectrogram</button>
        <button class="ghost" aria-pressed={under === 'spectrum'} onclick={() => (under = 'spectrum')}>Spectrum</button>
        <button class="ghost" aria-pressed={under === 'harmonograph'} onclick={() => (under = 'harmonograph')}>Harmonograph</button>
        <button class="ghost" aria-pressed={under === 'none'} onclick={() => (under = 'none')}>None</button>
      </div>
      <span class="spacer"></span>
      <span class="num soft">{length} s of {(frames / rate).toFixed(3)} s</span>
    </div>

    {#snippet edit(g: Geometry)}
      <Ramps {g} from={sec(start)} to={sec(end)} rampIn={sec(draft.fadeIn ?? 0)} rampOut={sec(draft.fadeOut ?? 0)} />
      <Region
        {g}
        from={sec(start)}
        to={sec(end)}
        bounds={[0, sec(frames)]}
        label="Selection"
        format={(s) => `${(s * 1000).toFixed(1)} ms`}
        onchange={(a, b) => {
          const from = Math.min(frameOf(a), frames - 1);
          set({ start: from, end: Math.max(frameOf(b), from + 1) });
        }}
      />
      <Markers
        {g}
        at={cuts.map(sec)}
        bounds={[sec(start), sec(end)]}
        placing={chopping}
        label="Cut"
        format={(s) => `${(s * 1000).toFixed(1)} ms`}
        onchange={(c) => (cuts = c.map(frameOf))}
      />
    {/snippet}
    <div class="wave">
      <Waveform take={decoded.take} playhead={at} bind:view look={theme.look} label="{page.title}'s waveform" overlay={edit} />
    </div>
    {#if under === 'spectrogram'}
      <div class="graph">
        <Spectrograph take={decoded.take} playhead={at} bind:view look={theme.look} label="{page.title}'s spectrogram" overlay={edit} />
      </div>
    {:else if under === 'spectrum'}
      <div class="graph">
        {#if tap}<Spectrum {tap} look={theme.tube} label="The spectrum of what plays" />{:else}<p class="blank soft">
            The spectrum of what plays shows once something has played.
          </p>{/if}
      </div>
    {:else if under === 'harmonograph'}
      <div class="figure">
        {#if tap}<Harmonograph {tap} fx={pitch ?? 261.63} ratio={[3, 2]} look={theme.tube} label="A harmonograph of what plays" />{:else}<p class="blank soft">
            The harmonograph shows once something has played.
          </p>{/if}
        <p class="soft">
          {pitch
            ? `Its forks tuned to the selection's pitch, ${pitch.toFixed(1)} Hz, and a fifth above: play the edit.`
            : 'No clear pitch in the selection: its forks are on C4 and G4.'}
        </p>
      </div>
    {/if}

    <div class="transport">
      <button class="primary" onclick={hearDraft}>▶ {dirty ? 'The edit' : 'Play'}</button>
      {#if dirty}<button onclick={() => play(wav)}>▶ The original</button>{/if}
      <button onclick={stop} aria-label="Stop">■</button>
    </div>

    <div class="params">
      <label>
        <span class="label">Start ms</span><input
          type="number"
          min="0"
          step="0.1"
          value={ms(start)}
          onchange={(e) => set({ start: Math.min(toFrames(e.currentTarget.value), end - 1) })}
        />
      </label>
      <label>
        <span class="label">End ms</span><input
          type="number"
          min="0"
          step="0.1"
          value={ms(end)}
          onchange={(e) => set({ end: Math.min(frames, Math.max(toFrames(e.currentTarget.value), start + 1)) })}
        />
      </label>
      <label>
        <span class="label">Fade in ms</span><input type="number" min="0" step="0.1" value={ms(draft.fadeIn)} onchange={(e) => set({ fadeIn: toFrames(e.currentTarget.value) })} />
      </label>
      <label>
        <span class="label">Fade out ms</span><input
          type="number"
          min="0"
          step="0.1"
          value={ms(draft.fadeOut)}
          onchange={(e) => set({ fadeOut: toFrames(e.currentTarget.value) })}
        />
      </label>
      <label class="gain">
        <span class="label">Gain <span class="num">{(draft.gain ?? 0) > 0 ? '+' : ''}{(draft.gain ?? 0).toFixed(1)} dB</span></span>
        <input type="range" min="-24" max="12" step="0.5" value={draft.gain ?? 0} oninput={(e) => set({ gain: Number(e.currentTarget.value) })} />
      </label>
      <div class="flags">
        <button class="flag" aria-pressed={!!draft.reverse} onclick={() => set({ reverse: !draft.reverse })}>Reverse</button>
        <button class="flag" aria-pressed={!!draft.normalise} onclick={() => set({ normalise: !draft.normalise })}>Normalise</button>
        {#if dirty}<button class="ghost" onclick={() => (draft = { ...page.recipe })}>Reset</button>{/if}
      </div>
    </div>

    {#if dirty || cuts.length}
      <div class="commit">
        <label class="name"><span class="label">New title</span><input bind:value={title} /></label>
        <div class="actions">
          {#if cuts.length}
            <button class="primary" disabled={session.busy || !title.trim()} onclick={() => chop(page, draft, cuts, title.trim())}>Chop into {cuts.length + 1}</button>
          {:else}
            <button class="primary" disabled={session.busy || !title.trim()} onclick={() => saveEdit(page, draft, title.trim())}>Save as a new recording</button>
          {/if}
          <button disabled={session.busy || !title.trim()} onclick={() => bounce(page, draft, title.trim())}>Bounce to a new file</button>
          {#if dirty && !cuts.length}<button class="ghost danger" disabled={session.busy} onclick={overwrite}>Overwrite the original…</button>{/if}
        </div>
        <p class="soft small">
          A new recording keeps this one's file and its own recipe; a bounce writes the edit as a file of its own. {page.title} stays as it is either way.
        </p>
      </div>
    {/if}
  </div>
{/if}

<style>
  .editor {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  .tools,
  .transport,
  .actions,
  .flags {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    align-items: center;
  }
  .seg {
    display: flex;
    border: 1px solid var(--line-strong);
  }
  .seg button {
    border-radius: 0;
    min-height: 30px;
    font-size: 0.8rem;
  }
  .seg button[aria-pressed='true'] {
    background: var(--raise);
    box-shadow: inset 0 -2px 0 var(--accent);
  }
  .spacer {
    flex: 1;
  }
  .wave {
    height: 200px;
    border: 1px solid var(--line);
  }
  .graph {
    height: 160px;
    border: 1px solid var(--line);
    margin-top: -0.5rem;
  }
  .figure {
    display: grid;
    gap: 0.4rem;
    width: min(100%, 360px);
  }
  .figure > :global(:first-child) {
    aspect-ratio: 1;
    border: 1px solid var(--line);
  }
  .graph .blank {
    margin: 0;
    padding: 1rem;
  }
  .params {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(8.5rem, 1fr));
    gap: 1px;
    background: var(--line);
    border: 1px solid var(--line);
  }
  .params > * {
    background: var(--panel);
    padding: 0.55rem 0.7rem;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    min-width: 0;
  }
  .params input[type='number'] {
    font-family: var(--mono);
    width: 100%;
    min-height: 32px;
  }
  .gain {
    grid-column: span 2;
  }
  .gain input {
    accent-color: var(--accent);
    min-height: 32px;
  }
  .flags {
    flex-direction: row;
    align-items: center;
  }
  .flag {
    min-height: 32px;
  }
  .flag[aria-pressed='true'] {
    background: var(--accent);
    color: var(--accent-ink);
    border-color: var(--accent);
  }
  .commit {
    border: 1px solid var(--accent);
    background: var(--accent-soft);
    padding: 0.8rem 0.9rem;
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }
  .name {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    max-width: 24rem;
  }
  .danger {
    color: var(--warn);
  }
  .small {
    font-size: 0.8rem;
    margin: 0;
  }
  @media (pointer: coarse) {
    .seg button,
    .flag,
    .params input {
      min-height: 44px;
    }
  }
</style>
