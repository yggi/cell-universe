<script lang="ts">
  import Slider from './widgets/Slider.svelte';
  import NumberField from './widgets/NumberField.svelte';
  import Icon from './Icon.svelte';
  // A recording edited (decision 019): its recipe drafted on the waveform (trim by its handles, fades, gain, reverse,
  // normalise), heard as it will sound, zoomed to the selection, chopped at cuts; then saved as a new recording beside
  // it, bounced to a file of its own at its rate or resampled to another, 32-bit float by default (decision 029), or
  // chopped into several. Overwriting the original's recipe is a choice, asked.
  // The pictures are cell-ui's Waveform and, on the same view, its Spectrograph or Scalogram, the edit drawn over both by
  // cell-ui's edit layers (decision 028); or under the waveform, the spectrum of what plays, or a harmonograph tuned to
  // the selection's pitch and a fifth.
  import type { Geometry } from '@yggi/cell-ui/web';
  import { Harmonograph, Markers, Ramps, Region, Scalogram, Spectrograph, Spectrum, Waveform } from '@yggi/cell-ui/widgets';
  import { onMount } from 'svelte';
  import { DRIVERS, decodeWav, peaksOf, peaksTake, render, takePeaks, type Depth, type ItemPage, type Peaks, type Recipe } from '../core';
  import { keepPeaks } from '../web/peaks';
  import { play, playbackTap, playhead, stop } from './audio';
  import { dialogs } from './dialogs.svelte';
  import { pictures } from './pictures.svelte';
  import { settings } from './settings.svelte';
  import { theme } from './theme.svelte';
  import { bounce, chop, overwriteRecipe, saveEdit } from './edits.svelte';
  import { selectionPitch } from './selection-pitch';
  import { session } from './session.svelte';

  /** The file, once read; until then its kept peaks draw the waveform alone (decision 030). */
  let { page, wav, peaks }: { page: ItemPage; wav: Uint8Array | null; peaks?: Peaks } = $props();

  const decoded = $derived.by(() => {
    if (!wav) return null;
    const d = decodeWav(wav);
    if ('problem' in d || !d.channels.length) return null;
    const n = d.channels[0]!.length;
    // a mono file is its own mix: no copy, as a take's is (a 300 s take opens without one, #15)
    let mono = d.channels[0]!;
    if (d.channels.length > 1) {
      mono = new Float32Array(n);
      for (const c of d.channels) for (let i = 0; i < n; i++) mono[i]! += c[i]! / d.channels.length;
    }
    return { rate: d.rate, frames: n, mono };
  });
  /** The take the views draw, with the kept peaks as its waveform's blocks when they were kept for it (#27). */
  const take = $derived(decoded ? { channels: [decoded.mono], sampleRate: decoded.rate, peaks: [takePeaks(peaks, decoded.frames, decoded.rate)] } : null);
  const frames = $derived(decoded?.frames ?? 1);
  const rate = $derived(decoded?.rate ?? 48000);

  // the draft: the page's recipe until it is changed here
  let draft = $state<Recipe>({});
  let cuts = $state<number[]>([]);
  let chopping = $state(false);
  /** The seconds shown, shared by the waveform and the spectrogram. */
  let view = $state<[number, number]>([0, 1]);
  /** The picture under the waveform: the take's spectrogram or scalogram, the spectrum of what plays, or the harmonograph. */
  let under = $state<'spectrogram' | 'scalogram' | 'spectrum' | 'harmonograph' | 'none'>(settings.get('editor-picture') as 'spectrogram');
  let tap = $state.raw(playbackTap());
  let title = $state('');
  /** A bounce's rate, when it resamples (decision 029): 0 keeps the file's own. */
  let resampleTo = $state(0);
  /** A bounce's depth: 32-bit float by default, as a take is. */
  let depth = $state<Depth>('float32');
  /** Rates a bounce resamples to: the drivers' own first, by name, then the common ones. */
  const kHz = (r: number) => `${r / 1000} kHz`;
  const RATES: readonly (readonly [number, string])[] = [
    ...DRIVERS.flatMap((d) => (d.sampleRate ? [[d.sampleRate, `${kHz(d.sampleRate)} · ${d.name}`] as const] : [])),
    ...[44100, 32000, 22050].map((r) => [r, kHz(r)] as const),
  ];
  // A recording opened with no peaks kept keeps them now, once its file is decoded, for the next time (decision 030).
  $effect(() => {
    if (!decoded || peaks || !page.hash || !session.store) return;
    const { mono, rate: r } = decoded;
    const hash = page.hash;
    const store = session.store;
    const t = setTimeout(() => void keepPeaks(store, hash, peaksOf(mono, r)), 1000);
    return () => clearTimeout(t);
  });

  // The first time the waveform draws for a page, a mark a test times the page's opening by (tools/page/e2e.mjs).
  let drawn = false;
  const waveDrawn = () => {
    if (drawn) return;
    drawn = true;
    performance.mark('cell-universe:waveform', { detail: page.name });
  };
  $effect.pre(() => {
    drawn = false;
    draft = { ...page.recipe };
    cuts = [];
    resampleTo = 0;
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

  function resampling(to: number) {
    // the title follows the rate while it is still the one suggested
    if (title === `${page.title} edit` || (resampleTo && title === `${page.title} at ${kHz(resampleTo)}`)) title = to ? `${page.title} at ${kHz(to)}` : `${page.title} edit`;
    resampleTo = to;
  }

  async function hearDraft() {
    // heard at the rate it will be bounced at, so a resample is heard through its filter
    if (!wav) return;
    const r = render(wav, draft, { rate: resampleTo || rate });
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

{#if !decoded && peaks}
  <!-- the waveform from the kept peaks while the file is read: the editor comes with it -->
  <div class="editor">
    <div class="wave reading">
      <Waveform take={peaksTake(peaks)} look={pictures.look} label="{page.title}'s waveform" onframe={waveDrawn} />
    </div>
    <p class="soft small" role="status">Reading the file…</p>
  </div>
{:else if decoded}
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
        <button class="ghost" aria-pressed={under === 'scalogram'} onclick={() => (under = 'scalogram')}>Scalogram</button>
        <button class="ghost" aria-pressed={under === 'spectrum'} onclick={() => (under = 'spectrum')}>Spectrum</button>
        <button class="ghost" aria-pressed={under === 'harmonograph'} onclick={() => (under = 'harmonograph')}>Harmonograph</button>
        <button class="ghost" aria-pressed={under === 'none'} onclick={() => (under = 'none')}>None</button>
      </div>
      <a class="tune" href="#/settings/editor" title="What a page opens with, and how pictures look" aria-label="The editor's settings"><Icon name="settings" /></a>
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
      <Waveform take={take!} playhead={at} bind:view look={pictures.look} label="{page.title}'s waveform" overlay={edit} onframe={waveDrawn} />
    </div>
    {#if under === 'spectrogram'}
      <div class="graph">
        <Spectrograph take={take!} playhead={at} bind:view look={pictures.look} colour={pictures.byPitch ? 'pitch' : 'ramp'} label="{page.title}'s spectrogram" overlay={edit} />
      </div>
    {:else if under === 'scalogram'}
      <div class="graph">
        <Scalogram take={take!} playhead={at} bind:view look={pictures.look} label="{page.title}'s scalogram" overlay={edit} />
      </div>
    {:else if under === 'spectrum'}
      <div class="graph">
        {#if tap}<Spectrum {tap} look={pictures.tube} label="The spectrum of what plays" />{:else}<p class="blank soft">
            The spectrum of what plays shows once something has played.
          </p>{/if}
      </div>
    {:else if under === 'harmonograph'}
      <div class="figure">
        {#if tap}<Harmonograph {tap} fx={pitch ?? 261.63} ratio={[3, 2]} look={pictures.tube} label="A harmonograph of what plays" />{:else}<p class="blank soft">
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
      <button class="primary" onclick={hearDraft}><Icon name="play" />{dirty ? 'The edit' : 'Play'}</button>
      {#if dirty && wav}<button onclick={() => play(wav)}><Icon name="play" />The original</button>{/if}
      <button onclick={stop} aria-label="Stop"><Icon name="stop" /></button>
    </div>

    <div class="params ruled">
      <div>
        <span class="label">Start ms</span>
        <NumberField label="Start ms" min={0} step={0.1} value={ms(start)} onchange={(v) => set({ start: Math.min(toFrames(String(v)), end - 1) })} />
      </div>
      <div>
        <span class="label">End ms</span>
        <NumberField label="End ms" min={0} step={0.1} value={ms(end)} onchange={(v) => set({ end: Math.min(frames, Math.max(toFrames(String(v)), start + 1)) })} />
      </div>
      <div>
        <span class="label">Fade in ms</span>
        <NumberField label="Fade in ms" min={0} step={0.1} value={ms(draft.fadeIn)} onchange={(v) => set({ fadeIn: toFrames(String(v)) })} />
      </div>
      <div>
        <span class="label">Fade out ms</span>
        <NumberField label="Fade out ms" min={0} step={0.1} value={ms(draft.fadeOut)} onchange={(v) => set({ fadeOut: toFrames(String(v)) })} />
      </div>
      <label class="gain">
        <span class="label">Gain <span class="num">{(draft.gain ?? 0) > 0 ? '+' : ''}{(draft.gain ?? 0).toFixed(1)} dB</span></span>
        <Slider min={-24} max={12} step="0.5" value={draft.gain ?? 0} oninput={(v) => set({ gain: v })} aria-label="Gain" />
      </label>
      <label>
        <span class="label">Resample to</span>
        <select value={resampleTo} onchange={(e) => resampling(Number(e.currentTarget.value))}>
          <option value={0}>Its own, {kHz(rate)}</option>
          {#each RATES.filter(([r]) => r !== rate) as [r, name] (r)}<option value={r}>{name}</option>{/each}
        </select>
      </label>
      <div class="flags">
        <button class="flag" aria-pressed={!!draft.reverse} onclick={() => set({ reverse: !draft.reverse })}>Reverse</button>
        <button class="flag" aria-pressed={!!draft.normalise} onclick={() => set({ normalise: !draft.normalise })}>Normalise</button>
        {#if dirty}<button class="ghost" onclick={() => (draft = { ...page.recipe })}>Reset</button>{/if}
      </div>
    </div>

    {#if dirty || cuts.length || resampleTo}
      <div class="commit">
        <label class="name"><span class="label">New title</span><input bind:value={title} /></label>
        <div class="actions">
          {#if resampleTo}
            <button class="primary" disabled={session.busy || !title.trim()} onclick={() => bounce(page, draft, title.trim(), resampleTo, depth)}>
              Resample to {kHz(resampleTo)}
            </button>
          {:else if cuts.length}
            <button class="primary" disabled={session.busy || !title.trim()} onclick={() => chop(page, draft, cuts, title.trim())}>Chop into {cuts.length + 1}</button>
          {:else}
            <button class="primary" disabled={session.busy || !title.trim()} onclick={() => saveEdit(page, draft, title.trim())}>Save as a new recording</button>
          {/if}
          {#if !resampleTo}<button disabled={session.busy || !title.trim()} onclick={() => bounce(page, draft, title.trim(), undefined, depth)}>Bounce to a new file</button>{/if}
          <label class="depth">
            <span class="label">As</span>
            <select bind:value={depth}>
              <option value="float32">32-bit float</option>
              <option value="pcm24">24-bit</option>
              <option value="pcm16">16-bit</option>
            </select>
          </label>
          {#if dirty && !cuts.length && !resampleTo}<button class="ghost danger" disabled={session.busy} onclick={overwrite}>Overwrite the original…</button>{/if}
        </div>
        <p class="soft small">
          {resampleTo
            ? `A resample writes the edit at ${kHz(resampleTo)} as a file of its own, mono, through the renditions' resampler.`
            : "A new recording keeps this one's file and its own recipe; a bounce writes the edit as a file of its own."}
          {page.title} stays as it is either way.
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
  .params > * {
    padding: 0.55rem 0.7rem;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    min-width: 0;
  }
  .gain {
    grid-column: span 2;
  }
  .gain :global(input) {
    width: 100%;
    margin: auto 0;
  }
  .flags {
    grid-column: span 2;
    flex-direction: row;
    align-items: center;
    align-content: center;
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
  .depth {
    display: flex;
    gap: 0.4rem;
    align-items: center;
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
  .tune {
    display: inline-flex;
    align-items: center;
    color: var(--soft);
  }
</style>
