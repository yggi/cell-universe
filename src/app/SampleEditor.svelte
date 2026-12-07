<script lang="ts" module>
  /** The harmonograph's size, levelling and resonance as last set, kept for the next page this session. */
  const figure = { gain: 2, level: true, resonance: 52 };
</script>

<script lang="ts">
  import Expand from '../ui/Expand.svelte';
  import Slider from '../ui/Slider.svelte';
  import NumberField from '../ui/NumberField.svelte';
  import Icon from './Icon.svelte';
  // A recording edited (decision 019): its recipe drafted on the waveform (trim by its handles or a finger's grips,
  // fades, gain, reverse, normalise, an effect rendered by cells), heard as it will sound, zoomed by wheel or two
  // fingers, chopped at cuts. Then kept (decision 075): as a recipe or a bounce, one switch; New beside it, titled, or
  // Overwrite it: its recipe (amber), or its file (red, asked once more unless the person said not to), Undo either way.
  // A bounce is at its rate or resampled, 32-bit float by default (decision 029).
  // The pictures are cell-ui's Waveform and, on the same view, its Spectrograph or Scalogram, the edit drawn over both by
  // cell-ui's edit layers (decision 028); small on the page and the whole editor in a sheet on a tap (decision 077); or under the waveform, the spectrum of what plays, or a harmonograph tuned to
  // the selection's pitch and a fifth.
  import { qOf } from '@yggi/cell-ui/dsp';
  import type { Geometry } from '@yggi/cell-ui/web';
  import { Harmonograph, Markers, Ramps, Region, Scalogram, Spectrograph, Spectrum, Waveform } from '@yggi/cell-ui/widgets';
  import { onMount } from 'svelte';
  import { BITS, DRIVERS, EFFECTS, effectClamped, monoOf, decodeWav, peaksOf, peaksTake, recipeKey, takePeaks, type Depth, type ItemPage, type Peaks, type Recipe } from '../core';
  import { renderedThrough } from '../web/effect';
  import { keepPeaks } from '../web/peaks';
  import { play, playbackTap, playhead, stop } from './audio';
  import { dialogs } from './dialogs.svelte';
  import { pictures } from './pictures.svelte';
  import { settings } from './settings.svelte';
  import { declaredSettings } from './contrib';
  import { bounce, chop, chopBounced, overwriteFile, overwriteRecipe, saveEdit } from './edits.svelte';
  import { pinch } from './pinch';
  import TrimGrips from './TrimGrips.svelte';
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
    return { rate: d.rate, frames: n, mono: monoOf(d.channels) };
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
  /** How an edit is kept: as a recipe over the same file, or bounced into a file (decision 075). */
  let keep = $state<'recipe' | 'bounce'>('recipe');
  /** The effect being rendered to be heard. */
  let rendering = $state(false);
  /** Whether the whole editor is open in its sheet; on the page it is a small picture and its play. */
  let open = $state(false);
  /** The harmonograph's figure: its size, whether it is levelled with a soft knee, and how sharply its forks ring. */
  let figureGain = $state(figure.gain);
  let figureLevel = $state(figure.level);
  let resonance = $state(figure.resonance);
  $effect(() => {
    figure.gain = figureGain;
    figure.level = figureLevel;
    figure.resonance = resonance;
  });
  // another page: its editor starts small
  $effect.pre(() => {
    void page.name;
    open = false;
  });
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
    keep = 'recipe';
    view = [0, (decoded?.frames ?? 1) / (decoded?.rate ?? 48000)];
    title = `${page.title} edit`;
  });
  const start = $derived(draft.start ?? 0);
  const end = $derived(Math.min(draft.end ?? frames, frames));
  /** A recipe as it changes the sound: no edit that does nothing, its effect in order. */
  const plain = (r: Recipe): Recipe => {
    const e = effectClamped(r.effect);
    const kept = Object.fromEntries(Object.entries(r).filter(([k, v]) => k !== 'effect' && v !== undefined && v !== 0 && v !== false));
    return { ...kept, ...(e ? { effect: e } : {}) };
  };
  const same = (a: Recipe, b: Recipe) => recipeKey(plain(a)) === recipeKey(plain(b));
  const dirty = $derived(!same(draft, page.recipe));
  // The selection's pitch, for the harmonograph's fork across; worked out only while the harmonograph shows.
  const pitch = $derived(under === 'harmonograph' && decoded ? selectionPitch(decoded.mono, rate, start, end) : undefined);
  const set = (patch: Partial<Recipe>) => (draft = { ...draft, ...patch });
  /** One parameter of the effect set, or taken off (`undefined`); the effect gone with its last. */
  function setEffect(key: string, value: number | undefined) {
    const { [key]: _, ...rest } = draft.effect ?? {};
    const e = effectClamped(value === undefined ? rest : { ...rest, [key]: value });
    const { effect: _e, ...others } = draft;
    draft = e ? { ...others, effect: e } : others;
  }
  // a frequency's slider moves by octaves: its place 0–1000 along the log of the range
  const logOf = (p: (typeof EFFECTS)[number], v: number) => Math.round((Math.log(v / p.min) / Math.log(p.max / p.min)) * 1000);
  const ofLog = (p: (typeof EFFECTS)[number], x: number) => Math.round(p.min * (p.max / p.min) ** (x / 1000));
  const shown = (p: (typeof EFFECTS)[number], v: number) =>
    p.unit === 'Hz' ? (v >= 1000 ? `${(v / 1000).toFixed(1)} kHz` : `${v} Hz`) : `${+v.toFixed(2)}${p.unit ? ` ${p.unit}` : ''}`;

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
  /** What the draft does, in a few words, for the page's small editor. */
  const doing = $derived(
    [
      start > 0 || end < frames ? 'trimmed' : '',
      draft.fadeIn || draft.fadeOut ? 'faded' : '',
      draft.gain ? `${draft.gain > 0 ? '+' : ''}${draft.gain.toFixed(1)} dB` : '',
      draft.reverse ? 'reversed' : '',
      draft.normalise ? 'normalised' : '',
      ...EFFECTS.filter((p) => draft.effect?.[p.key] !== undefined).map((p) => p.label.toLowerCase()),
      cuts.length ? `${cuts.length + 1} slices` : '',
    ].filter(Boolean),
  );

  function resampling(to: number) {
    // the title follows the rate while it is still the one suggested
    if (title === `${page.title} edit` || (resampleTo && title === `${page.title} at ${kHz(resampleTo)}`)) title = to ? `${page.title} at ${kHz(to)}` : `${page.title} edit`;
    resampleTo = to;
  }

  async function hearDraft() {
    // heard at the rate it will be bounced at, so a resample is heard through its filter; an effect rendered by cells first
    if (!wav || rendering) return;
    rendering = !!draft.effect;
    try {
      const r = await renderedThrough(wav, draft, { rate: (keep === 'bounce' && resampleTo) || rate });
      if ('problem' in r) session.problems = [r.problem];
      else await play(r.wav, draft.reverse ? Number.NaN : sec(start)); // reversed, it has no place in the recording's time
    } catch (e) {
      session.problems = [e instanceof Error ? e.message : String(e)];
    } finally {
      rendering = false;
    }
  }
  const zoomToSelection = () => {
    const pad = Math.round((end - start) * 0.05);
    view = [sec(Math.max(0, start - pad)), sec(Math.min(frames, end + pad))];
  };
  const fit = () => (view = [0, sec(frames)]);
  const pinching = $derived({ view: () => view, set: (v: [number, number]) => (view = v), duration: () => sec(frames), narrowest: () => 64 / rate });
  /** What New makes: the edit chopped at its cuts, saved as a recipe beside it, or bounced into a file beside it. */
  function makeNew() {
    const t = title.trim();
    open = false; // its toast and its Undo on the page
    if (cuts.length && keep === 'recipe') chop(page, draft, cuts, t);
    else if (cuts.length) chopBounced(page, draft, cuts, t, resampleTo || undefined, depth);
    else if (keep === 'recipe') saveEdit(page, draft, t);
    else bounce(page, draft, t, resampleTo || undefined, depth);
  }
  /** Whether Overwrite would change anything: a recipe that differs, or a file the edit, the rate or the depth makes anew. */
  const overwrites = $derived(!cuts.length && (keep === 'recipe' ? dirty : dirty || !!resampleTo || BITS[depth] !== page.bits || (page.channels ?? 1) !== 1));
  async function overwrite() {
    if (keep === 'recipe') {
      open = false;
      return overwriteRecipe(page, draft);
    }
    if (settings.get('editor-overwrite-warning') !== false) {
      const a = await dialogs.askOptOut({
        title: `Overwrite ${page.title}'s file?`,
        body: `Its sound is replaced by the edit, ${resampleTo ? `at ${kHz(resampleTo)}, ` : ''}${depth === 'float32' ? '32-bit float' : depth === 'pcm24' ? '24-bit' : '16-bit'}, and its recipe goes. Every bundle and crate that holds it plays the new file. Undo brings the old one back; a page that only shares the file keeps it.`,
        confirm: 'Overwrite the file',
        danger: true,
        optOut: 'Don’t ask again',
      });
      if (!a.yes) return;
      const s = declaredSettings().find((d) => d.key === 'editor-overwrite-warning');
      if (a.optedOut && s) await settings.set(s, false);
    }
    open = false;
    overwriteFile(page, draft, resampleTo || undefined, depth);
  }
</script>

{#if !decoded && peaks}
  <!-- the waveform from the kept peaks while the file is read: the editor comes with it -->
  <div class="editor">
    <div class="peek-wave reading">
      <Waveform take={peaksTake(peaks)} look={pictures.look} label="{page.title}'s waveform" onframe={waveDrawn} />
    </div>
    <p class="soft small" role="status">Reading the file…</p>
  </div>
{:else if decoded}
  {#snippet edit(g: Geometry, grips = false)}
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
    {#if grips}
      <TrimGrips
        {g}
        from={sec(start)}
        to={sec(end)}
        bounds={[0, sec(frames)]}
        onchange={(a, b) => {
          const from = Math.min(frameOf(a), frames - 1);
          set({ start: from, end: Math.max(frameOf(b), from + 1) });
        }}
      />
    {/if}
  {/snippet}
  {#snippet waveEdit(g: Geometry)}{@render edit(g, true)}{/snippet}
  {#snippet peekEdit(g: Geometry)}<Ramps {g} from={sec(start)} to={sec(end)} rampIn={sec(draft.fadeIn ?? 0)} rampOut={sec(draft.fadeOut ?? 0)} />{/snippet}
  <Expand bind:open label="{page.title}, edited">
    {#snippet peek()}
      <div class="peek-wave">
        <Waveform take={take!} playhead={at} {view} look={pictures.look} label="{page.title}'s waveform" overlay={peekEdit} onframe={waveDrawn} />
      </div>
      {#if under === 'spectrogram'}
        <div class="peek-graph">
          <Spectrograph take={take!} playhead={at} {view} look={pictures.look} colour={pictures.byPitch ? 'pitch' : 'ramp'} label="{page.title}'s spectrogram" />
        </div>
      {:else if under === 'scalogram'}
        <div class="peek-graph"><Scalogram take={take!} playhead={at} {view} look={pictures.look} label="{page.title}'s scalogram" /></div>
      {/if}
    {/snippet}
    <div class="small-row">
      <button class="primary" onclick={hearDraft} disabled={rendering} aria-busy={rendering}>
        <Icon name="play" />{rendering ? 'Rendering…' : dirty ? 'The edit' : 'Play'}
      </button>
      <button onclick={stop} aria-label="Stop"><Icon name="stop" /></button>
      <span class="num soft">{length} s{dirty || cuts.length ? ` · ${doing.join(', ')}` : ''}</span>
      <span class="spacer"></span>
      <button class="ghost" onclick={() => (open = true)}>Edit</button>
    </div>
    {#snippet head()}<span class="num soft">{length} s of {(frames / rate).toFixed(3)} s</span>{/snippet}
    {#snippet large()}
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
        </div>

        <div class="wave" use:pinch={pinching}>
          <Waveform take={take!} playhead={at} bind:view look={pictures.look} label="{page.title}'s waveform" overlay={waveEdit} onframe={waveDrawn} />
        </div>
        {#if under === 'spectrogram'}
          <div class="graph" use:pinch={pinching}>
            <Spectrograph
              take={take!}
              playhead={at}
              bind:view
              look={pictures.look}
              colour={pictures.byPitch ? 'pitch' : 'ramp'}
              label="{page.title}'s spectrogram"
              overlay={edit}
            />
          </div>
        {:else if under === 'scalogram'}
          <div class="graph" use:pinch={pinching}>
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
            {#if tap}<Harmonograph
                {tap}
                fx={pitch ?? 261.63}
                ratio={[3, 2]}
                gain={figureGain}
                level={figureLevel}
                q={qOf(resonance)}
                look={pictures.tube}
                label="A harmonograph of what plays"
              />{:else}<p class="blank soft">The harmonograph shows once something has played.</p>{/if}
            <div class="figure-controls">
              <label>
                <span class="label">Size <span class="num">×{figureGain.toFixed(2)}</span></span>
                <Slider min={-1} max={2} step="0.05" value={Math.log2(figureGain)} oninput={(v) => (figureGain = 2 ** v)} aria-label="The figure's size" />
              </label>
              <label>
                <span class="label">Resonance <span class="num">Q {Math.round(qOf(resonance))}</span></span>
                <Slider min={0} max={100} step="1" value={resonance} oninput={(v) => (resonance = v)} aria-label="How sharply the forks ring" />
              </label>
              <button class="flag" aria-pressed={figureLevel} onclick={() => (figureLevel = !figureLevel)} title="A quiet sound framed as large as a loud one, with a soft knee">
                Level
              </button>
            </div>
            <p class="soft">
              {pitch
                ? `Its forks tuned to the selection's pitch, ${pitch.toFixed(1)} Hz, and a fifth above: play the edit.`
                : 'No clear pitch in the selection: its forks are on C4 and G4.'}
            </p>
          </div>
        {/if}

        <div class="transport">
          <button class="primary" onclick={hearDraft} disabled={rendering} aria-busy={rendering}>
            <Icon name="play" />{rendering ? 'Rendering the effect…' : dirty ? 'The edit' : 'Play'}
          </button>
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
          <div class="flags">
            <button class="flag" aria-pressed={!!draft.reverse} onclick={() => set({ reverse: !draft.reverse })}>Reverse</button>
            <button class="flag" aria-pressed={!!draft.normalise} onclick={() => set({ normalise: !draft.normalise })}>Normalise</button>
            {#if dirty}<button class="ghost" onclick={() => (draft = { ...page.recipe })}>Reset</button>{/if}
          </div>
        </div>

        <section class="effect" aria-label="Effect">
          <h4 class="label">Effect <span class="soft">rendered by cells</span></h4>
          <div class="fx">
            {#each EFFECTS as p (p.key)}
              {@const v = draft.effect?.[p.key]}
              <div class="fx-param" class:on={v !== undefined}>
                <button class="flag" aria-pressed={v !== undefined} onclick={() => setEffect(p.key, v === undefined ? p.start : undefined)}>{p.label}</button>
                {#if v !== undefined}
                  <div class="fx-control">
                    {#if p.unit === 'Hz'}
                      <Slider min={0} max={1000} step="1" value={logOf(p, v)} oninput={(x) => setEffect(p.key, ofLog(p, x))} aria-label={p.label} />
                    {:else}
                      <Slider min={p.min} max={p.max} step={String(p.step)} value={v} oninput={(x) => setEffect(p.key, x)} aria-label={p.label} />
                    {/if}
                    <span class="num soft">{shown(p, v)}</span>
                  </div>
                {/if}
              </div>
            {/each}
          </div>
        </section>

        <div class="commit" class:bounce={keep === 'bounce'}>
          <div class="keep">
            <div class="seg" role="group" aria-label="Kept as">
              <button class="ghost" aria-pressed={keep === 'recipe'} onclick={() => (keep = 'recipe')}>Recipe</button>
              <button class="ghost" aria-pressed={keep === 'bounce'} onclick={() => (keep = 'bounce')}>Bounce</button>
            </div>
            {#if keep === 'bounce'}
              <label class="inline">
                <span class="label">Rate</span>
                <select value={resampleTo} onchange={(e) => resampling(Number(e.currentTarget.value))} aria-label="Resample to">
                  <option value={0}>Its own, {kHz(rate)}</option>
                  {#each RATES.filter(([r]) => r !== rate) as [r, name] (r)}<option value={r}>{name}</option>{/each}
                </select>
              </label>
              <label class="inline">
                <span class="label">As</span>
                <select bind:value={depth} aria-label="Depth">
                  <option value="float32">32-bit float</option>
                  <option value="pcm24">24-bit</option>
                  <option value="pcm16">16-bit</option>
                </select>
              </label>
            {/if}
          </div>
          <div class="actions">
            <input class="title" bind:value={title} aria-label="New title" placeholder="New title" />
            <button class="new" disabled={session.busy || !title.trim() || (keep === 'recipe' && !dirty && !cuts.length)} onclick={makeNew}>
              {cuts.length ? `New · ${cuts.length + 1} slices` : 'New'}
            </button>
            <span class="spacer"></span>
            <button
              class="overwrite"
              class:file={keep === 'bounce'}
              disabled={session.busy || !overwrites}
              onclick={overwrite}
              title={cuts.length
                ? 'Cuts make new recordings: clear them to overwrite'
                : keep === 'recipe'
                  ? 'Its recipe replaced; its file as it is'
                  : 'Its file replaced by the edit'}
            >
              {keep === 'recipe' ? 'Overwrite' : 'Overwrite the file'}
            </button>
          </div>
          <p class="soft small">
            {cuts.length && keep === 'recipe'
              ? `New chops it into ${cuts.length + 1} recordings, each its own recipe over this file.`
              : cuts.length
                ? `New chops it into ${cuts.length + 1} files of their own${resampleTo ? ` at ${kHz(resampleTo)}` : ''}, each a recording.`
                : keep === 'recipe'
                  ? `New keeps this file and its own recipe beside ${page.title}; Overwrite replaces ${page.title}'s recipe, its file as it is.`
                  : `New writes the edit as a file of its own${resampleTo ? ` at ${kHz(resampleTo)}` : ''}; Overwrite replaces ${page.title}'s file with it.`}
            Undo takes any of them back.
          </p>
        </div>
      </div>
    {/snippet}
  </Expand>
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
  /* small on the page: an overview, tapped to open the whole editor (decision 077) */
  .peek-wave {
    height: 88px;
  }
  .peek-wave.reading {
    border: 1px solid var(--line);
    border-radius: var(--radius);
    overflow: hidden;
  }
  .peek-graph {
    height: 44px;
    border-top: 1px solid var(--line);
  }
  .small-row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    align-items: center;
  }
  .small-row .num {
    font-size: 0.85rem;
    min-width: 0;
  }
  /* large in its sheet */
  .wave {
    height: clamp(180px, 34dvh, 340px);
    border: 1px solid var(--line);
  }
  .graph {
    height: clamp(140px, 26dvh, 280px);
    border: 1px solid var(--line);
    margin-top: -0.5rem;
  }
  .figure {
    display: grid;
    grid-template-columns: minmax(0, min(100%, 60dvh, 560px)) minmax(12rem, 1fr);
    gap: 0.4rem 1rem;
    align-items: start;
  }
  .figure > :global(:first-child) {
    aspect-ratio: 1;
    border: 1px solid var(--line);
  }
  .figure > .soft {
    grid-column: 1 / -1;
    margin: 0;
  }
  .figure-controls {
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
    align-items: stretch;
  }
  .figure-controls label {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }
  .figure-controls .flag {
    align-self: flex-start;
  }
  @media (max-width: 640px) {
    .figure {
      grid-template-columns: minmax(0, 1fr);
    }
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
    border: 1px solid var(--line);
    padding: 0.8rem 0.9rem;
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }
  .commit.bounce {
    border-color: var(--warn);
  }
  .keep {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem 0.8rem;
    align-items: center;
  }
  .inline {
    display: flex;
    gap: 0.4rem;
    align-items: center;
  }
  .title {
    flex: 1 1 12rem;
    min-width: 0;
    max-width: 24rem;
    min-height: 36px;
  }
  .new,
  .overwrite {
    min-height: 36px;
    font-weight: 700;
    color: var(--accent-ink);
  }
  .new {
    background: var(--ok);
    border-color: var(--ok);
  }
  .overwrite {
    background: var(--accent);
    border-color: var(--accent);
  }
  .overwrite.file {
    background: var(--warn);
    border-color: var(--warn);
  }
  .new:disabled,
  .overwrite:disabled {
    opacity: 0.4;
  }
  .effect {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }
  .effect h4 {
    margin: 0;
  }
  .fx {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
    gap: 0.4rem;
  }
  .fx-param {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    min-width: 0;
  }
  .fx-control {
    display: flex;
    gap: 0.5rem;
    align-items: center;
  }
  .fx-control :global(input) {
    flex: 1;
    min-width: 0;
  }
  .fx-control .num {
    font-size: 0.8rem;
    white-space: nowrap;
    min-width: 4.5em;
    text-align: right;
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
