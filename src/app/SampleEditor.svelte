<script lang="ts" module>
  /** The harmonograph's size, levelling and resonance as last set, kept for the next page this session. */
  const figure = { gain: 2, level: true, resonance: 52 };
  /** The tags a slice's sound suggests that are ticked before the person says: what it is, not how it was made. */
  const TICKED = new Set(['drum', 'kick', 'snare', 'hat', 'one-shot']);
  const ticked = (tag: string) => TICKED.has(tag) || tag.startsWith('note/');
  type Tab = 'edit' | 'slices' | 'effect' | 'changes';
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
  // cell-ui's edit layers (decision 028); small on the page and the whole editor in a sheet on a tap (decision 079); or
  // under the waveform, the spectrum of what plays, or a harmonograph tuned to the selection's pitch and a fifth.
  // In its sheet (decision 082) nothing scrolls: the pictures take what is left over by the tools above them, the
  // slices' legend, a panel of tabs (the edit, the slices, the effect, what changed) and the keeping always at its foot.
  // Trim and chop are one: cuts are placed, moved and widened into dead bands on the picture at any time, each slice
  // named from its sound, its tags suggested, and what saving makes said before it is made. Its commands are named
  // (`editor/commands.ts`), so keys drive it now and a MIDI binding can later.
  import { qOf } from '@yggi/cell-ui/dsp';
  import type { Geometry } from '@yggi/cell-ui/web';
  import { Harmonograph, Region, Scalogram, Spectrograph, Spectrum, Waveform } from '@yggi/cell-ui/widgets';
  import { onMount, untrack } from 'svelte';
  import {
    BITS,
    CURVES,
    DRIVERS,
    MARKER_KINDS,
    EFFECTS,
    cutSpans,
    effectClamped,
    evenCuts,
    MarkerJob,
    monoOf,
    decodeWav,
    nearestZero,
    onsets,
    peaksOf,
    peaksTake,
    readStereo,
    channelsSaid,
    recipeChanges,
    recipeKey,
    revertChange,
    sliceInfo,
    slices,
    sliceTitles,
    soundingSpan,
    suggestNames,
    takePeaks,
    type Curve,
    type Depth,
    type Features,
    type Marker,
    type MarkerKind,
    type ItemPage,
    type NamedSlice,
    type Peaks,
    type Recipe,
    type SliceInfo,
  } from '../core';
  import { bouncedThrough, renderedThrough } from '../web/effect';
  import { keepPeaks } from '../web/peaks';
  import { play, playbackTap, playhead, stop } from './audio';
  import { dialogs } from './dialogs.svelte';
  import { pictures } from './pictures.svelte';
  import { settings } from './settings.svelte';
  import { declaredSettings } from './contrib';
  import { bounce, chop, chopBounced, overwriteFile, overwriteRecipe, saveEdit, splitSides } from './edits.svelte';
  import { pinch } from './pinch';
  import TrimGrips from './TrimGrips.svelte';
  import CutLayer from './editor/CutLayer.svelte';
  import SliceLegend from './editor/SliceLegend.svelte';
  import ShapeLayer, { type ShapePoint } from './editor/ShapeLayer.svelte';
  import MarkLayer from './editor/MarkLayer.svelte';
  import HueLayer from './editor/HueLayer.svelte';
  import { EDITOR_COMMANDS, commandOfKey, editorControl, type EditorCommandId } from './editor/commands';
  import { selectionPitch } from './selection-pitch';
  import { featuresFor } from './suggest.svelte';
  import { session } from './session.svelte';
  import { followSeed, seededCuts } from './editor/seeds';

  /** The file, once read; until then its kept peaks draw the waveform alone (decision 030). */
  let { page, wav, peaks }: { page: ItemPage; wav: Uint8Array | null; peaks?: Peaks } = $props();

  const decoded = $derived.by(() => {
    if (!wav) return null;
    const d = decodeWav(wav);
    if ('problem' in d || !d.channels.length) return null;
    const n = d.channels[0]!.length;
    // a mono file is its own mix: no copy, as a take's is (a 300 s take opens without one, #15)
    return { rate: d.rate, frames: n, mono: monoOf(d.channels), channels: d.channels };
  });
  /** The take the views draw, with the kept peaks as its waveform's blocks when they were kept for it (#27). */
  const take = $derived(decoded ? { channels: [decoded.mono], sampleRate: decoded.rate, peaks: [takePeaks(peaks, decoded.frames, decoded.rate)] } : null);
  const frames = $derived(decoded?.frames ?? 1);
  const rate = $derived(decoded?.rate ?? 48000);
  /** The file's channels: an edit plays all of them unless its recipe picks (decision 088). */
  const channels = $derived(decoded?.channels.length ?? page.channels ?? 1);
  /** Each side as a take of its own, for the left and right lanes. */
  const sidesTake = $derived(decoded && channels > 1 ? { channels: [...decoded.channels], sampleRate: decoded.rate } : null);
  /** What the two sides are, read once the file is: the same sound, one side silent, two voices, or a stereo picture. */
  const reading = $derived(decoded && channels === 2 ? readStereo(decoded.channels[0]!, decoded.channels[1]!, decoded.rate) : undefined);
  // the draft: the page's recipe until it is changed here
  let draft = $state<Recipe>({});
  /** The recipe's pick of channels as one word for the menu: `keep`, `mono`, `left`, `right`, or `c:5,6` (decision 088). */
  const outKey = $derived(draft.channels === undefined ? 'keep' : typeof draft.channels === 'string' ? draft.channels : `c:${draft.channels.join(',')}`);
  /** What the menu offers: for two channels both, a fold, a side; for more, all, a fold, each one and each pair. */
  const outs = $derived.by((): [string, string][] => {
    if (channels <= 2)
      return [
        ['keep', 'Both, stereo'],
        ['mono', 'Mono, by a pan'],
        ['left', 'The left alone'],
        ['right', 'The right alone'],
      ];
    const list: [string, string][] = [
      ['keep', `All ${channels}`],
      ['mono', 'Mono, their mean'],
    ];
    for (let c = 1; c <= channels; c++) list.push([`c:${c}`, `Channel ${c}`]);
    for (let c = 1; c < channels; c += 2) list.push([`c:${c},${c + 1}`, `Channels ${c} and ${c + 1}, stereo`]);
    if (!list.some(([k]) => k === outKey)) list.push([outKey, channelsSaid(draft.channels, draft.pan)]);
    return list;
  });
  const outWord = $derived(channels < 2 ? '' : outKey === 'keep' ? (channels === 2 ? 'stereo' : `all ${channels} channels`) : channelsSaid(draft.channels, draft.pan));
  function panWord(p: number): string {
    return Math.abs(p) < 0.005 ? 'C' : `${p < 0 ? 'L' : 'R'}${Math.round(Math.abs(p) * 100)}`;
  }
  /** The recipe's channels set from the menu's word, a fold's pan with it; `keep` takes them off. */
  function setOut(key: string, pan?: number) {
    const { channels: _c, pan: _p, ...rest } = draft;
    if (key === 'keep') return void (draft = rest);
    const pick = key.startsWith('c:') ? key.slice(2).split(',').map(Number) : (key as 'mono' | 'left' | 'right');
    draft = { ...rest, channels: pick, ...(key === 'mono' && pan ? { pan } : {}) };
  }
  /** The cuts, frames, each `[from, to]`: a line where they are one, a dead band where they are not (decision 082). */
  let cuts = $state<[number, number][]>([]);
  // a direct take's slices, its cuts whenever its editor opens (decision 090), the cuts made here kept with them
  $effect(() => followSeed(page.name, cuts));
  /** A tap on the picture places a cut. */
  let placing = $state(false);
  /** The slice chosen: heard, outlined, zoomed to. */
  let selected = $state<number | undefined>(undefined);
  /** What every slice gets on top of the edit: each normalised, each faded a little so it does not click. */
  let eachNormalise = $state(false);
  let eachDeclick = $state(false);
  /** Slices named from their sound, or numbered alone. */
  let smartNames = $state(true);
  /** How small a rise counts as a hit, 0 to 1. */
  let sensitivity = $state(0.5);
  /** The person's own word on each slice: its title, its tags, whether it is left out; forgotten when the count changes. */
  let sliceEdits = $state<{ count: number; list: { name?: string; tags?: Set<string>; off?: boolean }[] }>({ count: 0, list: [] });
  let tab = $state<Tab>('edit');
  /** The gain envelope's points placed and dragged on the waveform (decision 084), instead of the trim and the cuts. */
  let shaping = $state(false);
  /** The gain point chosen: its curve and level in the Edit tab. */
  let point = $state<number | undefined>(undefined);
  /** The markers shown on the waveform, and whether its pitches cast their shade. */
  let marking = $state<Set<MarkerKind>>(new Set(['peak', 'clip']));
  let shade = $state(pictures.byPitch);
  /** The seconds shown, shared by the waveform and the spectrogram. */
  let view = $state<[number, number]>([0, 1]);
  /** The picture under the waveform: the take's spectrogram or scalogram, the spectrum of what plays, or the harmonograph. */
  let under = $state<'spectrogram' | 'scalogram' | 'spectrum' | 'harmonograph' | 'sides' | 'none'>(settings.get('editor-picture') as 'spectrogram');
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
  const DEPTHS: Record<Depth, string> = { float32: '32-bit float', pcm24: '24-bit', pcm16: '16-bit' };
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
    cuts = untrack(() => seededCuts(page.name)) ?? [];
    selected = undefined;
    placing = false;
    sliceEdits = { count: 0, list: [] };
    resampleTo = 0;
    keep = 'recipe';
    tab = untrack(() => cuts.length) ? 'slices' : 'edit';
    shaping = false;
    point = undefined;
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
  /** Each edit that differs from the page's recipe, before and after, in words. */
  const changes = $derived(recipeChanges(page.recipe, draft, frames, rate));
  const changed = $derived(new Set(changes.map((c) => c.key)));
  // The selection's pitch, for the harmonograph's fork across; worked out only while the harmonograph shows.
  const pitch = $derived(under === 'harmonograph' && decoded ? selectionPitch(decoded.mono, rate, start, end) : undefined);
  /** The recording's markers, found a stretch at a time once the sheet is open and the kinds rest (decision 084). */
  let marks = $state.raw<Marker[]>([]);
  $effect(() => {
    const mono = decoded?.mono;
    const r = rate;
    const kinds = [...marking];
    const s = sensitivity;
    if (!open || !mono || !kinds.length) return void (marks = []);
    let timer: ReturnType<typeof setTimeout>;
    const job = new MarkerJob(mono, r, { kinds, sensitivity: s });
    const run = () => {
      const t = performance.now();
      let more = true;
      while (more && performance.now() - t < 12) more = job.step();
      if (more) timer = setTimeout(run, 0);
      else marks = job.found;
    };
    timer = setTimeout(run, 60);
    return () => clearTimeout(timer);
  });
  /** What the recording sounds like, for the titles suggested (decision 084): measured in a worker, as its tags are. */
  let features = $state.raw<Features | undefined>(undefined);
  $effect(() => {
    const p = page;
    features = undefined;
    if (open) void featuresFor(p).then((f) => p === page && (features = f));
  });
  const titles = $derived(suggestNames(features, { title: page.title }).map((n) => n.title));
  /** A marker tapped: a span or a peak zoomed to, a start of a sound cut at. */
  function pick(m: Marker) {
    if (m.kind === 'onset' && m.at > start && m.at < end && !cuts.some(([a, b]) => m.at >= a && m.at <= b)) {
      setCuts([...cuts, [m.at, m.at]]);
      tab = 'slices';
    } else if (m.to !== undefined && m.kind !== 'dc') zoomTo(m.at, m.to);
    else if (m.kind !== 'dc') zoomTo(Math.max(0, m.at - Math.round(rate * 0.025)), Math.min(frames, m.at + Math.round(rate * 0.025)));
  }
  const set = (patch: Partial<Recipe>) => (draft = { ...draft, ...patch });
  /** The envelope's points in seconds, as the layer takes them; kept in frames. */
  const shapePoints = $derived<ShapePoint[]>((draft.envelope ?? []).map((p) => ({ at: p.at / rate, db: p.db, ...(p.curve ? { curve: p.curve } : {}) })));
  function setPoints(ps: readonly ShapePoint[]) {
    const { envelope: _, ...rest } = draft;
    const envelope = ps.map((p) => ({ at: Math.max(0, Math.round(p.at * rate)), db: Math.round(p.db * 10) / 10, ...(p.curve && p.curve !== 'linear' ? { curve: p.curve } : {}) }));
    draft = envelope.length ? { ...rest, envelope } : rest;
  }
  const setPoint = (i: number, patch: Partial<ShapePoint>) => setPoints(shapePoints.map((p, k) => (k === i ? { ...p, ...patch } : p)));
  const CURVE_NAMES: Record<Curve, string> = { linear: 'Linear', power: 'Equal power', exp: 'Exponential', log: 'Logarithmic', s: 'S-curve', hold: 'Hold' };
  const MARK_NAMES: Record<MarkerKind, string> = { peak: 'Peak', clip: 'Clipping', silence: 'Silence', onset: 'Hits', dc: 'DC offset' };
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
  /** A time as the picture's labels say it: ms under ten seconds, else seconds. */
  const stamp = (s: number) => (Math.abs(s) < 10 ? `${(s * 1000).toFixed(1)} ms` : `${s.toFixed(3)} s`);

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

  // --- the slices (decision 082) ---
  /** What each slice gets on top of the edit. */
  const each = $derived<Recipe>({
    ...(eachNormalise ? { normalise: true } : {}),
    ...(eachDeclick ? { fadeIn: Math.max(draft.fadeIn ?? 0, Math.round(rate * 0.002)), fadeOut: Math.max(draft.fadeOut ?? 0, Math.round(rate * 0.008)) } : {}),
  });
  const sliceRecipes = $derived(cuts.length ? slices(draft, frames, cuts, each) : []);
  /** The slices' stretches, frames. */
  const ranges = $derived(sliceRecipes.map((r) => [r.start ?? 0, r.end ?? frames] as const));
  const rangesKey = $derived(ranges.map(([a, b]) => `${a}-${b}`).join(','));
  /** What each slice sounds like, measured once the cuts rest a moment. */
  let infos = $state.raw<{ key: string; list: SliceInfo[] }>({ key: '', list: [] });
  $effect(() => {
    const key = rangesKey;
    const mono = decoded?.mono;
    const r = rate;
    const list = ranges;
    if (!mono || !key || infos.key === key) return;
    const t = setTimeout(() => (infos = { key, list: list.length <= 128 ? list.map(([a, b]) => sliceInfo(mono, r, a, b)) : [] }), 180);
    return () => clearTimeout(t);
  });
  const sliceInfos = $derived(infos.key === rangesKey ? infos.list : []);
  const edits = $derived(sliceEdits.count === ranges.length ? sliceEdits.list : []);
  function editSlice(i: number, patch: { name?: string; tags?: Set<string>; off?: boolean }) {
    const list = sliceEdits.count === ranges.length ? [...sliceEdits.list] : [];
    list[i] = { ...list[i], ...patch };
    sliceEdits = { count: ranges.length, list };
  }
  /** What slices are named from: the title, or the recording's own while the title is still the one suggested. */
  const base = $derived(title.trim() === `${page.title} edit` ? page.title : title.trim() || page.title);
  const madeNames = $derived(
    sliceTitles(
      base,
      ranges.map((_, i) => (smartNames ? sliceInfos[i] : undefined)),
    ),
  );
  const legend = $derived(
    ranges.map(([a, b], i) => {
      const made = madeNames[i]!;
      const info = sliceInfos[i];
      const e = edits[i];
      return {
        seconds: (b - a) / rate,
        made,
        name: e?.name?.trim() || made,
        info,
        tags: e?.tags ?? new Set((info?.tags ?? []).map((t) => t.tag).filter(ticked)),
        off: !!e?.off,
      };
    }),
  );
  /** The slices New makes: those kept, each its recipe, its title and its ticked tags. */
  const parts = $derived<NamedSlice[]>(legend.flatMap((s, i) => (s.off ? [] : [{ recipe: sliceRecipes[i]!, title: s.name, tags: [...s.tags] }])));
  const sliceMarks = $derived(ranges.map(([a, b], i) => ({ from: sec(a), to: sec(b), name: legend[i]?.name ?? '', off: legend[i]?.off })));
  $effect.pre(() => {
    if (selected !== undefined && selected >= ranges.length) selected = ranges.length ? ranges.length - 1 : undefined;
  });

  const setCuts = (c: readonly (readonly [number, number])[]) => (cuts = c.map(([a, b]) => [Math.round(a), Math.round(b)] as [number, number]).sort((x, y) => x[0] - y[0]));
  /** A cut at the playhead while it plays inside the trim, else mid-view. */
  function cutHere() {
    const f = at !== undefined && frameOf(at) > start && frameOf(at) < end ? frameOf(at) : frameOf((Math.max(view[0], sec(start)) + Math.min(view[1], sec(end))) / 2);
    if (f <= start || f >= end || cuts.some(([a, b]) => f >= a && f <= b)) return;
    setCuts([...cuts, [f, f]]);
    tab = 'slices';
  }
  const evenly = (n: number) => setCuts(evenCuts(start, end, n).map((f) => [f, f]));
  const atHits = () => decoded && setCuts(onsets(decoded.mono, rate, start, end, sensitivity).map((f) => [f, f]));
  const snapped = () => decoded && setCuts(cuts.map(([a, b]) => [nearestZero(decoded.mono, a, Math.round(rate * 0.005)), nearestZero(decoded.mono, b, Math.round(rate * 0.005))]));
  /** Each slice's silence after its sound (and before, after the first) made dead bands, the first's lead and the last's tail trimmed. */
  function tightened() {
    if (!decoded) return;
    const spansNow = cutSpans(cuts, start, end);
    const edges = [start, ...spansNow.flat(), end];
    const sounding = Array.from({ length: spansNow.length + 1 }, (_, i) => soundingSpan(decoded.mono, rate, edges[2 * i]!, edges[2 * i + 1]!));
    setCuts(spansNow.map(([a, b], i) => [Math.min(a, sounding[i]![1]), Math.max(b, sounding[i + 1]![0])]));
    set({ start: sounding[0]![0], end: sounding.at(-1)![1] });
  }
  /** The trim set to where the recording sounds. */
  function trimSilence() {
    if (!decoded) return;
    const [a, b] = soundingSpan(decoded.mono, rate, 0, frames);
    set({ start: a, end: b });
  }
  /** Ready-made ways through: cuts found and what each slice gets, in one. */
  const WORKFLOWS: readonly { id: string; label: string; run: () => void }[] = [
    { id: 'hits', label: 'Chop at hits, normalise each', run: () => (atHits(), snapped(), (eachNormalise = true), (eachDeclick = true)) },
    { id: 'tight', label: 'Chop at hits, silence left out', run: () => (atHits(), tightened(), (eachDeclick = true)) },
    { id: 'even16', label: '16 equal slices, de-clicked', run: () => (evenly(16), snapped(), (eachDeclick = true)) },
    { id: 'even8', label: '8 equal slices', run: () => evenly(8) },
  ];

  function resampling(to: number) {
    // the title follows the rate while it is still the one suggested
    if (title === `${page.title} edit` || (resampleTo && title === `${page.title} at ${kHz(resampleTo)}`)) title = to ? `${page.title} at ${kHz(to)}` : `${page.title} edit`;
    resampleTo = to;
  }

  /** A recipe rendered and played from where it starts in the recording. */
  async function hear(recipe: Recipe) {
    // heard at the rate it will be bounced at, so a resample is heard through its filter; an effect rendered by cells first
    if (!wav || rendering) return;
    rendering = !!recipe.effect;
    // where it plays from, read now: the page may be another by the time it is rendered
    const from = recipe.reverse ? Number.NaN : sec(recipe.start ?? 0); // reversed, it has no place in the recording's time
    try {
      // a stereo file heard in stereo, as its bounce would be: folded or a side alone where the bounce says so
      const to = (keep === 'bounce' && resampleTo) || rate;
      const r = channels > 1 ? await bouncedThrough(wav, recipe, to, 'float32') : await renderedThrough(wav, recipe, { rate: to });
      if ('problem' in r) session.problems = [r.problem];
      else await play(r.wav, from);
    } catch (e) {
      session.problems = [e instanceof Error ? e.message : String(e)];
    } finally {
      rendering = false;
    }
  }
  const hearDraft = () => hear(draft);
  function hearSlice(i: number) {
    const r = sliceRecipes[i];
    if (!r) return;
    selected = i;
    void hear(r);
  }
  const zoomTo = (a: number, b: number) => {
    const pad = Math.round((b - a) * 0.05);
    view = [sec(Math.max(0, a - pad)), sec(Math.min(frames, b + pad))];
  };
  const zoomToSelection = () => {
    const r = selected !== undefined ? ranges[selected] : undefined;
    if (r) zoomTo(r[0], r[1]);
    else zoomTo(start, end);
  };
  const fit = () => (view = [0, sec(frames)]);
  const fitted = $derived(view[0] === 0 && view[1] === sec(frames));
  const pinching = $derived({ view: () => view, set: (v: [number, number]) => (view = v), duration: () => sec(frames), narrowest: () => 64 / rate });
  /** A double tap or click on the picture cuts there. */
  function cutAtPointer(e: MouseEvent) {
    if ((e.target as Element).closest('[data-handle]')) return;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const f = frameOf(view[0] + ((e.clientX - r.left) / r.width) * (view[1] - view[0]));
    if (f <= start || f >= end || cuts.some(([a, b]) => f >= a && f <= b)) return;
    setCuts([...cuts, [f, f]]);
  }

  /** What New makes: the edit chopped at its cuts, saved as a recipe beside it, or bounced into a file beside it. */
  function makeNew() {
    if (!canNew) return;
    const t = title.trim();
    open = false; // its toast and its Undo on the page
    if (cuts.length && keep === 'recipe') chop(page, parts);
    else if (cuts.length) chopBounced(page, parts, resampleTo || undefined, depth);
    else if (keep === 'recipe') saveEdit(page, draft, t);
    else bounce(page, draft, t, resampleTo || undefined, depth);
  }
  const canNew = $derived(!session.busy && !!title.trim() && (cuts.length ? parts.length > 0 : keep === 'bounce' || dirty));
  /** Whether Overwrite would change anything: a recipe that differs, or a file the edit, the rate or the depth makes anew. */
  const overwrites = $derived(!cuts.length && (keep === 'recipe' ? dirty : dirty || !!resampleTo || BITS[depth] !== page.bits));
  async function overwrite() {
    if (keep === 'recipe') {
      open = false;
      return overwriteRecipe(page, draft);
    }
    if (settings.get('editor-overwrite-warning') !== false) {
      const a = await dialogs.askOptOut({
        title: `Overwrite ${page.title}'s file?`,
        body: `Its sound is replaced by the edit, ${resampleTo ? `at ${kHz(resampleTo)}, ` : ''}${DEPTHS[depth]}, and its recipe goes. Every bundle and crate that holds it plays the new file. Undo brings the old one back; a page that only shares the file keeps it.`,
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

  /** The edit's two sides, each a mono recording of its own. */
  function split() {
    if (session.busy || channels < 2) return;
    open = false;
    splitSides(page, draft, title.trim() || page.title, resampleTo || undefined, depth);
  }
  /** What the reading suggests, as one action, where it suggests one. */
  const suggestion = $derived(
    reading?.kind === 'dual'
      ? { say: 'Two voices: split them', act: split }
      : reading?.kind === 'mono'
        ? { say: 'The same in both: fold to mono', act: () => setOut('mono') }
        : reading?.kind === 'one-sided'
          ? { say: `Take the ${reading.balanceDb > 0 ? 'left' : 'right'} alone`, act: () => setOut(reading.balanceDb > 0 ? 'left' : 'right') }
          : undefined,
  );

  /** What the draft does, in a few words: for the page's small editor and the sheet's foot. */
  const doing = $derived(
    [
      start > 0 || end < frames ? 'trimmed' : '',
      draft.fadeIn || draft.fadeOut ? 'faded' : '',
      draft.envelope?.length ? 'shaped' : '',
      draft.gain ? `${draft.gain > 0 ? '+' : ''}${draft.gain.toFixed(1)} dB` : '',
      draft.reverse ? 'reversed' : '',
      draft.normalise ? 'normalised' : '',
      ...EFFECTS.filter((p) => draft.effect?.[p.key] !== undefined).map((p) => p.label.toLowerCase()),
      cuts.length ? `${parts.length} slice${parts.length === 1 ? '' : 's'}${parts.length < ranges.length ? ` of ${ranges.length}` : ''}` : '',
      cuts.length && eachNormalise ? 'each normalised' : '',
    ].filter(Boolean),
  );
  /** What New would make, in words. */
  const makes = $derived(
    cuts.length
      ? `${parts.length} ${keep === 'recipe' ? 'recording' : 'file'}${parts.length === 1 ? '' : 's'}${keep === 'recipe' ? ', each a recipe over this file' : `${resampleTo ? ` at ${kHz(resampleTo)}` : ''}, ${DEPTHS[depth]}`}`
      : keep === 'recipe'
        ? `a recording beside ${page.title}, its own recipe over this file`
        : `a file of its own${resampleTo ? ` at ${kHz(resampleTo)}` : ''}, ${DEPTHS[depth]}${outWord ? `, ${outWord}` : ''}`,
  );
  const overwriteSays = $derived(
    cuts.length
      ? 'Cuts make new recordings: clear them to overwrite'
      : keep === 'recipe'
        ? `${page.title}'s recipe replaced; its file as it is`
        : `${page.title}'s file replaced by the edit, ${DEPTHS[depth]}${outWord ? `, ${outWord}` : ''}`,
  );

  /** A command by name, from a key now, a MIDI binding later; a value 0 to 1 for a knob's. */
  function run(id: EditorCommandId, value?: number) {
    const v = Math.min(1, Math.max(0, value ?? 0));
    switch (id) {
      case 'play':
        return at !== undefined ? stop() : selected !== undefined && ranges.length ? hearSlice(selected) : void hearDraft();
      case 'original':
        return wav && void play(wav);
      case 'stop':
        return stop();
      case 'slice':
        return hearSlice(value ?? 0);
      case 'slice-next':
      case 'slice-prev':
        if (!ranges.length) return;
        return hearSlice(selected === undefined ? 0 : (selected + (id === 'slice-next' ? 1 : ranges.length - 1)) % ranges.length);
      case 'cut':
        return cutHere();
      case 'place':
        return ((placing = !placing), (shaping = false));
      case 'shape':
        return ((shaping = !shaping), (placing = false));
      case 'fit':
        return fit();
      case 'zoom':
        return zoomToSelection();
      case 'normalise':
        return set({ normalise: !draft.normalise });
      case 'reverse':
        return set({ reverse: !draft.reverse });
      case 'new':
        return makeNew();
      case 'gain':
        return set({ gain: Math.round((-24 + 36 * v) * 2) / 2 });
      case 'start':
        return set({ start: Math.min(Math.round(v * frames), end - 1) });
      case 'end':
        return set({ end: Math.max(Math.round(v * frames), start + 1) });
    }
  }
  // While the sheet is open, its keys are the editor's, and so is a binding's command.
  $effect(() => {
    if (!open) return;
    const keys = (e: KeyboardEvent) => {
      const c = commandOfKey(e);
      if (!c) return;
      e.preventDefault();
      run(c.id, c.value);
    };
    window.addEventListener('keydown', keys);
    editorControl.run = run;
    return () => {
      window.removeEventListener('keydown', keys);
      if (editorControl.run === run) editorControl.run = undefined;
    };
  });
  /** One of the small menus at the foot or the top, open; closed by a tap elsewhere. */
  let menu = $state<'keep' | 'keys' | 'marks' | 'channels' | undefined>(undefined);
  $effect(() => {
    if (!menu) return;
    const away = (e: PointerEvent) => !(e.target as Element).closest('.pop') && (menu = undefined);
    window.addEventListener('pointerdown', away);
    return () => window.removeEventListener('pointerdown', away);
  });
</script>

{#if !decoded && peaks}
  <!-- the waveform from the kept peaks while the file is read: the editor comes with it -->
  <div class="small editor">
    <div class="peek-wave reading">
      <Waveform take={peaksTake(peaks)} look={pictures.look} label="{page.title}'s waveform" onframe={waveDrawn} />
    </div>
    <p class="soft note" role="status">Reading the file…</p>
  </div>
{:else if decoded}
  {#snippet hull(g: Geometry, editing = false, withPoints = true)}
    <ShapeLayer
      {g}
      from={sec(start)}
      to={sec(end)}
      fadeIn={sec(draft.fadeIn ?? 0)}
      fadeOut={sec(draft.fadeOut ?? 0)}
      inCurve={draft.fadeInCurve}
      outCurve={draft.fadeOutCurve}
      points={withPoints ? shapePoints : []}
      {editing}
      chosen={point}
      onchange={setPoints}
      onchoose={(i) => ((point = i), i !== undefined && (tab = 'edit'))}
    />
  {/snippet}
  {#snippet edit(g: Geometry, labels = false)}
    {#if labels && shade}<HueLayer {g} mono={under === 'sides' ? decoded!.channels[0]! : decoded!.mono} {rate} />{/if}
    {#if !(labels && shaping)}{@render hull(g, false, labels)}{/if}
    <Region
      {g}
      from={sec(start)}
      to={sec(end)}
      bounds={[0, sec(frames)]}
      label="Selection"
      format={stamp}
      onchange={(a, b) => {
        const from = Math.min(frameOf(a), frames - 1);
        set({ start: from, end: Math.max(frameOf(b), from + 1) });
      }}
    />
    <CutLayer
      {g}
      cuts={cuts.map(([a, b]) => [sec(a), sec(b)] as const)}
      bounds={[sec(start), sec(end)]}
      slices={sliceMarks}
      {selected}
      {placing}
      {labels}
      format={stamp}
      onchange={(c) => setCuts(c.map(([a, b]) => [frameOf(a), frameOf(b)]))}
      onselect={hearSlice}
    />
    {#if labels && marks.length}<MarkLayer {g} {marks} {rate} onpick={pick} />{/if}
    {#if labels && shaping}{@render hull(g, true)}{/if}
    {#if labels}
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
  {#snippet underEdit(g: Geometry)}{@render edit(g, false)}{/snippet}
  {#snippet peekEdit(g: Geometry)}{@render hull(g, false)}{/snippet}
  {#snippet outChoice()}
    <label>
      <span class="label">Channels</span>
      <select value={outKey} onchange={(e) => setOut(e.currentTarget.value)} aria-label="Channels">
        {#each outs as [o, name] (o)}<option value={o}>{name}</option>{/each}
      </select>
    </label>
    {#if outKey === 'mono' && channels === 2}
      <label>
        <span class="label">Pan <span class="num">{panWord(draft.pan ?? 0)}</span></span>
        <Slider min={-1} max={1} step="0.01" value={draft.pan ?? 0} oninput={(v) => setOut('mono', v)} aria-label="The fold's pan" />
      </label>
    {/if}
  {/snippet}
  <Expand bind:open label="{page.title}, edited" fill>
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
    {#snippet head()}
      <span class="num soft head-len">{length} s of {(frames / rate).toFixed(3)} s</span>
      {#if changes.length || cuts.length}
        <button class="pill" onclick={() => (tab = 'changes')} title="What would be saved">
          <i></i>{changes.length ? `${changes.length} change${changes.length === 1 ? '' : 's'}` : ''}{changes.length && cuts.length ? ' · ' : ''}{cuts.length
            ? `${parts.length} slice${parts.length === 1 ? '' : 's'}`
            : ''}
        </button>
      {:else}
        <span class="pill quiet">Unchanged</span>
      {/if}
    {/snippet}
    {#snippet large()}
      <div class="sheet-editor editor">
        <div class="tools">
          <div class="seg" role="group" aria-label="Zoom">
            <button class="ghost" onclick={fit} disabled={fitted} title="The whole recording (F)"><Icon name="fit" /><span class="wide">Fit</span></button>
            <button class="ghost" onclick={zoomToSelection} title="Zoom to the selection, or the slice chosen (Z)">
              <Icon name="zoom" /><span class="wide">Zoom to selection</span>
            </button>
          </div>
          <div class="seg" role="group" aria-label="Cuts">
            <button class="ghost" onclick={cutHere} title="A cut at the playhead, or mid-view (C); or double-click the picture">
              <Icon name="cut" /><span class="wide">Cut</span>
            </button>
            <button class="ghost" aria-pressed={placing} onclick={() => (placing = !placing)} title="Each tap on the picture places a cut (P)">Place</button>
            {#if cuts.length}<button class="ghost wide" onclick={() => ((cuts = []), (selected = undefined))} title="Every cut taken off">Clear</button>{/if}
          </div>
          <button
            class="ghost"
            aria-pressed={shaping}
            aria-label="Gain points"
            onclick={() => ((shaping = !shaping), (placing = false), shaping && (tab = 'edit'))}
            title="Gain points: tap the waveform to place one, drag it, double-click to take it off (G)"
          >
            <Icon name="gain" /><span class="wide">Gain</span>
          </button>
          <div class="pop">
            <button
              class="ghost"
              aria-label="Marks"
              aria-expanded={menu === 'marks'}
              onclick={() => (menu = menu === 'marks' ? undefined : 'marks')}
              title="What the waveform marks and how it is coloured"
            >
              <Icon name="flag" /><span class="wide">Marks</span>{#if marks.length}<span class="count">{marks.length}</span>{/if}
            </button>
            {#if menu === 'marks'}
              <div class="menu down marks-menu" role="dialog" aria-label="Marks">
                {#each MARKER_KINDS as k (k)}
                  <label class="check {k}">
                    <input
                      type="checkbox"
                      checked={marking.has(k)}
                      onchange={() => {
                        const next = new Set(marking);
                        if (!next.delete(k)) next.add(k);
                        marking = next;
                      }}
                    /><i></i>{MARK_NAMES[k]}
                    <span class="soft num">{marks.filter((m) => m.kind === k).length || ''}</span>
                  </label>
                {/each}
                <label class="check"><input type="checkbox" bind:checked={shade} />Shade by pitch</label>
                <p class="soft note">Tap a mark: a span or a peak is zoomed to, a hit cut at. Pitches cast their hue; noise stays grey.</p>
              </div>
            {/if}
          </div>
          {#if channels > 1}
            <div class="pop">
              <button
                class="ghost"
                class:hint={!!suggestion}
                aria-label="Channels"
                aria-expanded={menu === 'channels'}
                onclick={() => (menu = menu === 'channels' ? undefined : 'channels')}
                title={reading ? `Stereo: ${reading.why}` : 'Stereo'}
              >
                <Icon name="stereo" /><span class="wide">
                  {outKey === 'keep'
                    ? channels === 2
                      ? 'Stereo'
                      : `${channels} ch`
                    : outKey === 'mono'
                      ? 'Mono'
                      : outKey === 'left'
                        ? 'Left'
                        : outKey === 'right'
                          ? 'Right'
                          : `Ch ${(draft.channels as readonly number[]).join('+')}`}
                </span>{#if suggestion}<i class="dot"></i>{/if}
              </button>
              {#if menu === 'channels'}
                <div class="menu down channels-menu" role="dialog" aria-label="Channels">
                  {#if reading}<p class="soft note reading">{reading.why[0]!.toUpperCase() + reading.why.slice(1)}.</p>{/if}
                  {#if suggestion}<button class="suggest" onclick={() => (suggestion.act(), suggestion.act !== split || (menu = undefined))}>
                      <Icon name="sparkle" />{suggestion.say}
                    </button>{/if}
                  {@render outChoice()}
                  {#if channels === 2}
                    <button class="ghost" onclick={split} disabled={session.busy} title="Two recordings beside this one, the left and the right each a mono file">
                      Split into left and right
                    </button>
                    <label class="check">
                      <input type="checkbox" checked={under === 'sides'} onchange={(e) => (under = e.currentTarget.checked ? 'sides' : 'spectrogram')} />Show each side
                    </label>
                  {/if}
                </div>
              {/if}
            </div>
          {/if}
          <select
            class="workflow"
            aria-label="Workflow"
            value=""
            title="Ready-made ways to chop"
            onchange={(e) => {
              WORKFLOWS.find((w) => w.id === e.currentTarget.value)?.run();
              e.currentTarget.value = '';
              tab = 'slices';
            }}
          >
            <option value="" disabled>Chop…</option>
            {#each WORKFLOWS as w (w.id)}<option value={w.id}>{w.label}</option>{/each}
          </select>
          <span class="spacer"></span>
          <label class="under">
            <span class="sr">Under the waveform</span>
            <select bind:value={under} aria-label="Under the waveform">
              <option value="spectrogram">Spectrogram</option>
              <option value="scalogram">Scalogram</option>
              <option value="spectrum">Spectrum</option>
              <option value="harmonograph">Harmonograph</option>
              {#if channels === 2}<option value="sides">Left and right</option>{/if}
              <option value="none">Waveform alone</option>
            </select>
          </label>
          <div class="pop keys">
            <button class="ghost icon" aria-expanded={menu === 'keys'} onclick={() => (menu = menu === 'keys' ? undefined : 'keys')} aria-label="Keys" title="Keys">
              <Icon name="keyboard" />
            </button>
            {#if menu === 'keys'}
              <div class="menu down" role="dialog" aria-label="Keys">
                <dl>
                  {#each EDITOR_COMMANDS.filter((c) => c.keys) as c (c.id)}<dt><kbd>{c.keys}</kbd></dt>
                    <dd>{c.label}</dd>{/each}
                </dl>
                <p class="soft note">
                  On the picture: double-click cuts; drag a cut's foot to widen it into a dead band; Delete takes a focused cut off, Alt and the arrows widen it.
                </p>
              </div>
            {/if}
          </div>
          <a class="tune" href="#/settings/editor" title="What a page opens with, and how pictures look" aria-label="The editor's settings"><Icon name="settings" /></a>
        </div>

        <div class="pics" class:alone={under === 'none'} class:figure-row={under === 'harmonograph'}>
          <!-- svelte-ignore a11y_no_static_element_interactions (a pointer's shortcut: C cuts by keyboard) -->
          <div class="wave" use:pinch={pinching} ondblclick={cutAtPointer}>
            {#if under === 'sides' && sidesTake}
              <Waveform take={sidesTake} channel={0} playhead={at} bind:view look={pictures.look} label="{page.title}'s left" overlay={waveEdit} onframe={waveDrawn} />
              <span class="side-name" aria-hidden="true">L</span>
            {:else}
              <Waveform take={take!} playhead={at} bind:view look={pictures.look} label="{page.title}'s waveform" overlay={waveEdit} onframe={waveDrawn} />
            {/if}
          </div>
          {#if under === 'sides' && sidesTake}
            <div class="graph" use:pinch={pinching}>
              <Waveform take={sidesTake} channel={1} playhead={at} bind:view look={pictures.look} label="{page.title}'s right" overlay={underEdit} />
              <span class="side-name" aria-hidden="true">R</span>
            </div>
          {:else if under === 'spectrogram'}
            <div class="graph" use:pinch={pinching}>
              <Spectrograph
                take={take!}
                playhead={at}
                bind:view
                look={pictures.look}
                colour={pictures.byPitch ? 'pitch' : 'ramp'}
                label="{page.title}'s spectrogram"
                overlay={underEdit}
              />
            </div>
          {:else if under === 'scalogram'}
            <div class="graph" use:pinch={pinching}>
              <Scalogram take={take!} playhead={at} bind:view look={pictures.look} label="{page.title}'s scalogram" overlay={underEdit} />
            </div>
          {:else if under === 'spectrum'}
            <div class="graph">
              {#if tap}<Spectrum {tap} look={pictures.tube} label="The spectrum of what plays" />{:else}<p class="blank soft">
                  The spectrum of what plays shows once something has played.
                </p>{/if}
            </div>
          {:else if under === 'harmonograph'}
            <div class="figure">
              <div class="square">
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
              </div>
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
                <p class="soft note tuned">
                  {pitch
                    ? `Its forks tuned to the selection's pitch, ${pitch.toFixed(1)} Hz, and a fifth above: play the edit.`
                    : 'No clear pitch in the selection: its forks are on C4 and G4.'}
                </p>
              </div>
            </div>
          {/if}
        </div>

        {#if ranges.length}
          <SliceLegend
            slices={legend}
            {selected}
            onplay={hearSlice}
            onname={(i, name) => editSlice(i, { name })}
            ontag={(i, t) => {
              const tags = new Set(legend[i]!.tags);
              if (!tags.delete(t)) tags.add(t);
              editSlice(i, { tags });
            }}
            onoff={(i) => editSlice(i, { off: !legend[i]!.off })}
          />
        {/if}

        <div class="panel">
          <div class="tabs" role="tablist" aria-label="The editor's panels">
            {#each [['edit', 'Edit'], ['slices', 'Slices'], ['effect', 'Effect'], ['changes', 'Changes']] as [id, name] (id)}
              <button role="tab" class="tab" aria-selected={tab === id} onclick={() => (tab = id as Tab)}>
                {name}
                {#if id === 'slices' && ranges.length}<span class="count">{ranges.length}</span>{/if}
                {#if id === 'effect' && draft.effect}<span class="count">{Object.keys(draft.effect).length}</span>{/if}
                {#if id === 'changes' && changes.length}<span class="count hot">{changes.length}</span>{/if}
              </button>
            {/each}
          </div>
          <div class="pane" role="tabpanel">
            {#if tab === 'edit'}
              <div class="params">
                <div class="field" class:changed={changed.has('start')}>
                  <span class="label">Start ms</span>
                  <NumberField label="Start ms" min={0} step={0.1} value={ms(start)} onchange={(v) => set({ start: Math.min(toFrames(String(v)), end - 1) })} />
                </div>
                <div class="field" class:changed={changed.has('end')}>
                  <span class="label">End ms</span>
                  <NumberField label="End ms" min={0} step={0.1} value={ms(end)} onchange={(v) => set({ end: Math.min(frames, Math.max(toFrames(String(v)), start + 1)) })} />
                </div>
                <div class="field" class:changed={changed.has('fadeIn')}>
                  <span class="label">Fade in ms</span>
                  <NumberField label="Fade in ms" min={0} step={0.1} value={ms(draft.fadeIn)} onchange={(v) => set({ fadeIn: toFrames(String(v)) })} />
                </div>
                <div class="field" class:changed={changed.has('fadeOut')}>
                  <span class="label">Fade out ms</span>
                  <NumberField label="Fade out ms" min={0} step={0.1} value={ms(draft.fadeOut)} onchange={(v) => set({ fadeOut: toFrames(String(v)) })} />
                </div>
                <div class="field curves" class:changed={changed.has('fadeInCurve') || changed.has('fadeOutCurve')}>
                  <span class="label">Fade curves</span>
                  <div class="row">
                    <select
                      aria-label="Fade in curve"
                      value={draft.fadeInCurve ?? 'linear'}
                      disabled={!draft.fadeIn}
                      onchange={(e) => set({ fadeInCurve: e.currentTarget.value as Curve })}
                    >
                      {#each CURVES as c (c)}<option value={c}>In: {CURVE_NAMES[c]}</option>{/each}
                    </select>
                    <select
                      aria-label="Fade out curve"
                      value={draft.fadeOutCurve ?? 'linear'}
                      disabled={!draft.fadeOut}
                      onchange={(e) => set({ fadeOutCurve: e.currentTarget.value as Curve })}
                    >
                      {#each CURVES as c (c)}<option value={c}>Out: {CURVE_NAMES[c]}</option>{/each}
                    </select>
                  </div>
                </div>
                <div class="field points" class:changed={changed.has('envelope')}>
                  <span class="label">Gain points <span class="num">{shapePoints.length || ''}</span></span>
                  <div class="row">
                    {#if point !== undefined && shapePoints[point]}
                      {@const p = shapePoints[point]!}
                      <NumberField label="Point dB" min={-48} max={12} step={0.5} value={p.db} onchange={(v) => setPoint(point!, { db: v })} />
                      <select aria-label="The curve to this point" value={p.curve ?? 'linear'} onchange={(e) => setPoint(point!, { curve: e.currentTarget.value as Curve })}>
                        {#each CURVES as c (c)}<option value={c}>{CURVE_NAMES[c]}</option>{/each}
                      </select>
                      <button class="ghost" onclick={() => ((point = undefined), setPoints(shapePoints.filter((_, k) => k !== point)))} aria-label="Take the point off">
                        <Icon name="close" />
                      </button>
                    {:else}
                      <button class="flag" aria-pressed={shaping} onclick={() => ((shaping = !shaping), (placing = false))}>
                        {shaping ? 'Adding on the waveform' : 'Add on the waveform'}
                      </button>
                    {/if}
                    {#if shapePoints.length}<button class="ghost" onclick={() => ((point = undefined), setPoints([]))} title="Every gain point taken off">Clear</button>{/if}
                  </div>
                </div>
                <label class="field gain" class:changed={changed.has('gain')}>
                  <span class="label">Gain <span class="num">{(draft.gain ?? 0) > 0 ? '+' : ''}{(draft.gain ?? 0).toFixed(1)} dB</span></span>
                  <Slider min={-24} max={12} step="0.5" value={draft.gain ?? 0} oninput={(v) => set({ gain: v })} ondblclick={() => set({ gain: 0 })} aria-label="Gain" />
                </label>
                <div class="field flags">
                  <span class="label">Shape</span>
                  <div class="row">
                    <button class="flag" class:changed={changed.has('reverse')} aria-pressed={!!draft.reverse} onclick={() => set({ reverse: !draft.reverse })} title="R">
                      Reverse
                    </button>
                    <button class="flag" class:changed={changed.has('normalise')} aria-pressed={!!draft.normalise} onclick={() => set({ normalise: !draft.normalise })} title="N">
                      Normalise
                    </button>
                    <button onclick={trimSilence} title="The trim set to where it sounds: from its first to its last moment within 50 dB of its loudest">Trim silence</button>
                  </div>
                </div>
              </div>
            {:else if tab === 'slices'}
              <div class="slicing">
                <div class="group">
                  <span class="label">Cut</span>
                  <div class="row">
                    <button onclick={atHits} title="A cut ahead of each hit">At hits</button>
                    <label class="sens" title="Sensitivity: how small a rise counts as a hit">
                      <Slider min={0} max={1} step="0.05" bind:value={sensitivity} aria-label="Sensitivity" />
                    </label>
                    <div class="seg" role="group" aria-label="Equal slices">
                      {#each [2, 4, 8, 16] as n (n)}<button onclick={() => evenly(n)} title="{n} equal slices">÷{n}</button>{/each}
                    </div>
                  </div>
                </div>
                <div class="group">
                  <span class="label">Cuts</span>
                  <div class="row">
                    <button disabled={!cuts.length} onclick={snapped} title="Each cut's edges moved to the nearest zero crossing, so no slice clicks">Snap to zero</button>
                    <button
                      disabled={!cuts.length}
                      onclick={tightened}
                      title="The silence after each slice's sound left out as a dead band, the first's lead and the last's tail trimmed"
                    >
                      Leave out silence
                    </button>
                    <button disabled={!cuts.length} onclick={() => setCuts(cuts.map(([a]) => [a, a]))} title="Every dead band made a cut again">Bands to cuts</button>
                    <button disabled={!cuts.length} onclick={() => ((cuts = []), (selected = undefined))} title="Every cut taken off">Clear</button>
                  </div>
                </div>
                <div class="group">
                  <span class="label">Each slice</span>
                  <div class="row">
                    <button class="flag" aria-pressed={eachNormalise} onclick={() => (eachNormalise = !eachNormalise)} title="Each slice normalised on its own">
                      Normalise each
                    </button>
                    <button
                      class="flag"
                      aria-pressed={eachDeclick}
                      onclick={() => (eachDeclick = !eachDeclick)}
                      title="A 2 ms fade in and an 8 ms fade out on each, so none clicks"
                    >
                      De-click
                    </button>
                    <button
                      class="flag"
                      aria-pressed={smartNames}
                      onclick={() => (smartNames = !smartNames)}
                      title="Each named from its sound (kick, hat, a note), or numbered alone"
                    >
                      Name by sound
                    </button>
                  </div>
                </div>
                <div class="group narrow-only">
                  <span class="label">Workflow</span>
                  <select
                    aria-label="Workflow, in one step"
                    value=""
                    onchange={(e) => {
                      WORKFLOWS.find((w) => w.id === e.currentTarget.value)?.run();
                      e.currentTarget.value = '';
                    }}
                  >
                    <option value="" disabled>Chop…</option>
                    {#each WORKFLOWS as w (w.id)}<option value={w.id}>{w.label}</option>{/each}
                  </select>
                </div>
                {#if !cuts.length}
                  <p class="soft note hint">No cuts yet. Cut at hits or in equal slices here; or press C, double-click the picture, or turn on Place and tap it.</p>
                {/if}
              </div>
            {:else if tab === 'effect'}
              <div class="fx" aria-label="Effect, rendered by cells">
                <div class="row chips">
                  {#each EFFECTS as p (p.key)}
                    {@const v = draft.effect?.[p.key]}
                    <button
                      class="flag chip"
                      class:changed={changed.has(`effect.${p.key}`)}
                      aria-pressed={v !== undefined}
                      onclick={() => setEffect(p.key, v === undefined ? p.start : undefined)}
                    >
                      {p.label}
                    </button>
                  {/each}
                  <span class="soft note by">rendered by cells</span>
                </div>
                {#if draft.effect}
                  <div class="fx-on">
                    {#each EFFECTS.filter((p) => draft.effect?.[p.key] !== undefined) as p (p.key)}
                      {@const v = draft.effect![p.key]!}
                      <label class="fx-control">
                        <span class="label">{p.label}</span>
                        {#if p.unit === 'Hz'}
                          <Slider min={0} max={1000} step="1" value={logOf(p, v)} oninput={(x) => setEffect(p.key, ofLog(p, x))} aria-label={p.label} />
                        {:else}
                          <Slider min={p.min} max={p.max} step={String(p.step)} value={v} oninput={(x) => setEffect(p.key, x)} aria-label={p.label} />
                        {/if}
                        <span class="num soft">{shown(p, v)}</span>
                      </label>
                    {/each}
                  </div>
                {:else}
                  <p class="soft note">Switch one on to shape the sound after the edit; it is heard as cells renders it.</p>
                {/if}
              </div>
            {:else}
              <div class="changes">
                <div class="was-now">
                  {#if changes.length}
                    <table>
                      <tbody>
                        {#each changes as c (c.key)}
                          <tr>
                            <th>{c.label}</th>
                            <td class="num was">{c.from}</td>
                            <td class="arrow" aria-hidden="true">→</td>
                            <td class="num now">{c.to}</td>
                            <td>
                              <button
                                class="ghost undo"
                                onclick={() => (draft = revertChange(draft, page.recipe, c.key))}
                                aria-label="Put {c.label} back"
                                title="Put it back as kept"
                              >
                                <Icon name="undo" />
                              </button>
                            </td>
                          </tr>
                        {/each}
                      </tbody>
                    </table>
                  {:else}
                    <p class="soft note">The recipe is as {page.title} keeps it.</p>
                  {/if}
                  {#if changes.length > 1}<button class="ghost reset" onclick={() => (draft = { ...page.recipe })}><Icon name="undo" />Reset every change</button>{/if}
                </div>
                <div class="saves">
                  <p><b class="new-word">New</b> makes {makes}.</p>
                  {#if cuts.length}
                    <ol class="names">
                      {#each legend as s, i (i)}<li class:off={s.off} title={[...s.tags].join(', ')}>
                          {s.name}{#if s.tags.size}<span class="soft">{' · '}{[...s.tags].join(', ')}</span>{/if}
                        </li>{/each}
                    </ol>
                  {/if}
                  <p>
                    <b class="over-word" class:file={keep === 'bounce'}>Overwrite</b>
                    {cuts.length
                      ? 'is off while there are cuts.'
                      : keep === 'recipe'
                        ? `replaces ${page.title}'s recipe; its file is as it is.`
                        : `replaces ${page.title}'s file with the edit.`} Undo takes any of them back.
                  </p>
                </div>
              </div>
            {/if}
          </div>
        </div>

        <footer class="hero" class:bounce={keep === 'bounce'}>
          <div class="transport">
            <button class="primary" onclick={hearDraft} disabled={rendering} aria-busy={rendering} title="Space">
              <Icon name="play" />{rendering ? 'Rendering…' : dirty ? 'The edit' : 'Play'}
            </button>
            {#if wav}<button class="orig" onclick={() => play(wav)} disabled={!dirty} title="The original, as kept (O)">Original</button>{/if}
            <button onclick={stop} aria-label="Stop"><Icon name="stop" /></button>
            <span class="says soft" title={doing.join(', ')}>{doing.length ? doing.join(' · ') : 'No changes yet'}</span>
          </div>
          <div class="keeping">
            <div class="seg" role="group" aria-label="Kept as">
              <button aria-pressed={keep === 'recipe'} onclick={() => (keep = 'recipe')} title="Kept as a recipe over this file">Recipe</button>
              <button aria-pressed={keep === 'bounce'} onclick={() => (keep = 'bounce')} title="Made into a file">Bounce</button>
            </div>
            {#if keep === 'bounce'}
              <div class="pop">
                <button class="opts" aria-expanded={menu === 'keep'} onclick={() => (menu = menu === 'keep' ? undefined : 'keep')} title="The bounce's rate, depth and channels">
                  <span class="num">
                    {kHz(resampleTo || rate)} · {depth === 'float32' ? '32f' : depth === 'pcm24' ? '24' : '16'}{channels > 1
                      ? ` · ${outKey === 'keep' ? (channels === 2 ? 'st' : `${channels}ch`) : outKey === 'mono' ? 'mono' : outKey === 'left' ? 'L' : outKey === 'right' ? 'R' : `ch${(draft.channels as readonly number[]).join('+')}`}`
                      : ''}
                  </span><Icon name="down" />
                </button>
                {#if menu === 'keep'}
                  <div class="menu up" role="dialog" aria-label="The bounce">
                    <label>
                      <span class="label">Rate</span>
                      <select value={resampleTo} onchange={(e) => resampling(Number(e.currentTarget.value))} aria-label="Resample to">
                        <option value={0}>Its own, {kHz(rate)}</option>
                        {#each RATES.filter(([r]) => r !== rate) as [r, name] (r)}<option value={r}>{name}</option>{/each}
                      </select>
                    </label>
                    <label>
                      <span class="label">As</span>
                      <select bind:value={depth} aria-label="Depth">
                        {#each Object.entries(DEPTHS) as [d, name] (d)}<option value={d}>{name}</option>{/each}
                      </select>
                    </label>
                    {#if channels > 1}{@render outChoice()}{/if}
                  </div>
                {/if}
              </div>
            {/if}
            <input
              class="title"
              bind:value={title}
              aria-label="New title"
              placeholder="New title"
              list="edit-titles"
              title={cuts.length ? 'Each slice is named from this' : 'The new recording’s title'}
            />
            <datalist id="edit-titles">
              {#each [`${page.title} edit`, ...titles] as t (t)}<option value={t}></option>{/each}
            </datalist>
            <button class="new" disabled={!canNew} onclick={makeNew} title="New: {makes} (Ctrl Enter)">
              {cuts.length ? `New · ${parts.length}` : 'New'}
            </button>
            <button class="overwrite" class:file={keep === 'bounce'} disabled={session.busy || !overwrites} onclick={overwrite} title={overwriteSays}>
              {keep === 'recipe' ? 'Overwrite' : 'Overwrite the file'}
            </button>
          </div>
        </footer>
      </div>
    {/snippet}
  </Expand>
{/if}

<style>
  .spacer {
    flex: 1;
  }
  .note {
    font-size: 0.78rem;
    margin: 0;
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  /* small on the page: an overview, tapped to open the whole editor (decision 079) */
  .small {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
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

  /* the sheet's head: what changed, a tap from the list of it */
  .head-len {
    font-size: 0.8rem;
  }
  .pill {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    min-height: 0;
    height: 1.6rem;
    padding: 0 0.6rem;
    border-radius: 999px;
    border: 1px solid color-mix(in srgb, var(--accent) 55%, transparent);
    background: var(--accent-soft);
    color: var(--accent);
    font: 600 0.75rem var(--sans);
    white-space: nowrap;
  }
  .pill i {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: currentColor;
  }
  .pill.quiet {
    border-color: var(--line);
    background: transparent;
    color: var(--faint);
  }

  /* large in its sheet: nothing scrolls, the pictures take what the rest leaves (decision 082) */
  .sheet-editor {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    padding: 0.6rem 1rem 0;
  }
  .tools {
    display: flex;
    gap: 0.4rem;
    align-items: center;
    flex: none;
    min-width: 0;
  }
  .tools .seg > button {
    padding: 0 0.65rem;
  }
  .tools .icon {
    padding: 0;
    min-width: var(--ctl);
  }
  .workflow {
    min-height: var(--ctl);
    font-size: 0.8rem;
    width: 7.5rem;
  }
  .tune {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: var(--ctl);
    min-height: var(--ctl);
    color: var(--soft);
  }
  .pics {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-rows: minmax(0, 3fr) minmax(0, 2fr);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    overflow: hidden;
  }
  .pics.alone {
    grid-template-rows: minmax(0, 1fr);
  }
  .pics.figure-row {
    grid-template-rows: minmax(0, 1fr) minmax(0, 1fr);
  }
  .wave {
    min-height: 0;
    position: relative;
  }
  .graph {
    min-height: 0;
    position: relative;
    border-top: 1px solid var(--line);
  }
  .side-name {
    position: absolute;
    top: 0.3rem;
    left: 0.4rem;
    padding: 0 0.3rem;
    border-radius: 3px;
    font: 600 0.68rem/1.2rem var(--mono);
    color: var(--soft);
    background: color-mix(in srgb, var(--bg) 80%, transparent);
    pointer-events: none;
  }
  .graph .blank {
    margin: 0;
    padding: 1rem;
  }
  .figure {
    min-height: 0;
    display: flex;
    gap: 1rem;
    padding: 0.5rem;
    border-top: 1px solid var(--line);
  }
  .square {
    height: 100%;
    aspect-ratio: 1;
    border: 1px solid var(--line);
    flex: none;
  }
  .figure-controls {
    flex: 1;
    min-width: 10rem;
    max-width: 22rem;
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    overflow: auto;
  }
  .figure-controls label {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }
  .figure-controls .flag {
    align-self: flex-start;
  }

  /* the panel: a few tabs, each a short row of controls, never taller than its box */
  .panel {
    flex: none;
    display: flex;
    flex-direction: column;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
  }
  .tabs {
    display: flex;
    gap: 0.1rem;
    padding: 0 0.4rem;
    border-bottom: 1px solid var(--line);
  }
  .tab {
    position: relative;
    min-height: 2.1rem;
    padding: 0 0.75rem;
    border: 0;
    border-radius: 0;
    background: transparent;
    color: var(--soft);
    gap: 0.35rem;
  }
  .tab:hover:not(:disabled) {
    background: transparent;
    color: var(--text);
  }
  .tab[aria-selected='true'] {
    color: var(--text);
  }
  .tab[aria-selected='true']::after {
    content: '';
    position: absolute;
    left: 0.5rem;
    right: 0.5rem;
    bottom: -1px;
    height: 2px;
    border-radius: 2px;
    background: var(--accent);
  }
  .count {
    min-width: 1.15rem;
    height: 1.15rem;
    padding: 0 0.3rem;
    border-radius: 999px;
    background: var(--hover);
    color: var(--soft);
    font: 600 0.68rem/1.15rem var(--mono);
    text-align: center;
  }
  .count.hot {
    background: var(--accent);
    color: var(--accent-ink);
  }
  .pane {
    height: 8.4rem;
    overflow: auto;
    overscroll-behavior: contain;
    padding: 0.55rem 0.7rem;
  }
  .label {
    font-size: 0.68rem;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    align-items: center;
  }
  .params {
    display: grid;
    grid-template-columns: repeat(4, minmax(7.5rem, 1fr)) minmax(11rem, 1.6fr) auto;
    gap: 0.5rem 0.7rem;
    align-items: start;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    min-width: 0;
    position: relative;
  }
  .field.changed > .label::after,
  .flag.changed::after {
    content: '';
    display: inline-block;
    width: 6px;
    height: 6px;
    margin-left: 0.35rem;
    border-radius: 50%;
    background: var(--accent);
    vertical-align: middle;
  }
  .curves {
    grid-column: span 2;
  }
  .points {
    grid-column: span 4;
  }
  .curves select {
    flex: 1;
    min-width: 0;
  }
  .points :global(input) {
    width: 5.5rem;
  }
  .gain :global(input) {
    width: 100%;
    margin: 0.55rem 0 0;
  }
  .flag[aria-pressed='true'] {
    background: var(--accent);
    color: var(--accent-ink);
    border-color: var(--accent);
  }
  .flag.changed[aria-pressed='true']::after {
    background: var(--accent-ink);
  }
  .slicing {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem 1.4rem;
    align-items: flex-start;
  }
  .group {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }
  .sens {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.75rem;
  }
  .sens :global(input) {
    width: 6rem;
  }
  .hint {
    flex-basis: 100%;
  }
  .fx {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .chip {
    min-height: var(--ctl-s);
    padding: 0 0.6rem;
    font-size: 0.78rem;
  }
  .by {
    margin-left: auto;
  }
  .fx-on {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
    gap: 0.35rem 1.2rem;
  }
  .fx-control {
    display: grid;
    grid-template-columns: 5.5rem minmax(0, 1fr) auto;
    gap: 0.5rem;
    align-items: center;
  }
  .fx-control :global(input) {
    flex: 1;
    min-width: 0;
  }
  .fx-control .num {
    font-size: 0.75rem;
    white-space: nowrap;
    min-width: 4.2em;
    text-align: right;
  }
  .changes {
    display: grid;
    grid-template-columns: minmax(0, auto) minmax(14rem, 1fr);
    gap: 0.4rem 2rem;
    align-items: start;
  }
  .was-now {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.3rem;
  }
  .reset {
    min-height: 1.7rem;
    padding: 0 0.4rem;
    font-size: 0.75rem;
    color: var(--soft);
  }
  .changes table {
    border-collapse: collapse;
    font-size: 0.8rem;
  }
  .changes th {
    text-align: left;
    font-weight: 600;
    padding: 0 0.8rem 0 0;
    white-space: nowrap;
  }
  .changes td {
    padding: 0.05rem 0.25rem;
    white-space: nowrap;
  }
  .was {
    color: var(--faint);
    text-decoration: line-through;
  }
  .now {
    color: var(--accent);
    font-weight: 600;
  }
  .arrow {
    color: var(--faint);
  }
  .undo {
    min-height: 1.6rem;
    padding: 0 0.35rem;
    color: var(--soft);
  }
  .saves {
    font-size: 0.8rem;
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    align-items: flex-start;
  }
  .saves p {
    margin: 0;
  }
  .new-word {
    color: var(--ok);
  }
  .over-word {
    color: var(--accent);
  }
  .over-word.file {
    color: var(--warn);
  }
  .names {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr));
    gap: 0.1rem 1.6rem;
    width: 100%;
    margin: 0;
    padding-left: 1.4rem;
    font-size: 0.75rem;
  }
  .names li {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .names .off {
    text-decoration: line-through;
    color: var(--faint);
  }

  /* the foot: the hero actions, always in view */
  .hero {
    flex: none;
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1rem;
    align-items: center;
    justify-content: space-between;
    margin: 0 -1rem;
    padding: 0.6rem 1rem calc(0.6rem + env(safe-area-inset-bottom));
    border-top: 1px solid var(--line);
    background: var(--raise);
  }
  .hero.bounce {
    box-shadow: inset 0 2px 0 color-mix(in srgb, var(--warn) 70%, transparent);
  }
  .hero button {
    white-space: nowrap;
  }
  .transport,
  .keeping {
    display: flex;
    gap: 0.4rem;
    align-items: center;
    min-width: 0;
  }
  .transport {
    flex: 1 1 18rem;
  }
  .keeping {
    flex: 0 1 auto;
    flex-wrap: wrap;
    justify-content: flex-end;
  }
  .says {
    font-size: 0.78rem;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    margin-left: 0.3rem;
  }
  .title {
    flex: 1 1 10rem;
    width: 14rem;
    min-width: 7rem;
  }
  .new,
  .overwrite {
    font-weight: 700;
    color: var(--accent-ink);
    padding: 0 1rem;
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
    background: var(--accent);
    border-color: var(--warn);
  }
  .new:hover:not(:disabled) {
    background: color-mix(in srgb, var(--ok) 85%, var(--text));
  }
  .overwrite:hover:not(:disabled) {
    background: color-mix(in srgb, var(--accent) 85%, var(--text));
  }
  .overwrite.file:hover:not(:disabled) {
    background: color-mix(in srgb, var(--warn) 85%, var(--text));
  }
  /* off, they keep their colour as an outline, so the bar reads the same, quieter */
  .new:disabled,
  .overwrite:disabled {
    opacity: 1;
    background: transparent;
    border-color: color-mix(in srgb, var(--ok) 35%, transparent);
    color: color-mix(in srgb, var(--ok) 50%, transparent);
  }
  .overwrite:disabled {
    border-color: color-mix(in srgb, var(--accent) 35%, transparent);
    color: color-mix(in srgb, var(--accent) 50%, transparent);
  }
  .overwrite.file:disabled {
    border-color: color-mix(in srgb, var(--warn) 35%, transparent);
    color: color-mix(in srgb, var(--warn) 50%, transparent);
  }
  .opts {
    gap: 0.3rem;
    padding: 0 0.5rem 0 0.65rem;
    font-size: 0.78rem;
  }

  /* a small menu, over what is near it */
  .pop {
    position: relative;
  }
  .menu {
    position: absolute;
    right: 0;
    z-index: 5;
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    min-width: 15rem;
    padding: 0.75rem;
    border: 1px solid var(--line-strong);
    border-radius: var(--radius);
    background: var(--panel);
    box-shadow: var(--shadow);
  }
  .menu.up {
    bottom: calc(100% + 6px);
  }
  .menu.down {
    top: calc(100% + 6px);
    width: 21rem;
    max-width: calc(100vw - 2rem);
  }
  .menu label {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }
  .marks-menu {
    width: 16rem;
    gap: 0.35rem;
  }
  .channels-menu {
    width: 18rem;
    gap: 0.5rem;
  }
  .channels-menu .reading {
    line-height: 1.35;
  }
  .suggest {
    justify-content: flex-start;
    gap: 0.4rem;
    border-color: color-mix(in srgb, var(--accent) 60%, var(--line));
    color: var(--accent);
  }
  .dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--accent);
    align-self: flex-start;
  }
  .menu label.check {
    flex-direction: row;
    align-items: center;
    gap: 0.45rem;
    font-size: 0.85rem;
  }
  .check .num {
    margin-left: auto;
    font-size: 0.75rem;
  }
  .check i {
    width: 10px;
    height: 10px;
    border-radius: 2px;
    display: none;
  }
  .check.peak i,
  .check.clip i,
  .check.silence i,
  .check.onset i,
  .check.dc i {
    display: inline-block;
  }
  .check.peak i {
    background: var(--accent);
  }
  .check.clip i {
    background: var(--warn);
  }
  .check.silence i {
    background: repeating-linear-gradient(135deg, var(--faint) 0 2px, transparent 2px 4px);
  }
  .check.onset i {
    width: 2px;
    background: var(--k-static);
  }
  .check.dc i {
    background: color-mix(in srgb, var(--accent) 40%, transparent);
  }
  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 0.3rem 0.8rem;
    margin: 0;
    font-size: 0.8rem;
  }
  dt {
    text-align: right;
  }
  dd {
    margin: 0;
    color: var(--soft);
  }
  kbd {
    font: 600 0.72rem var(--mono);
    padding: 0.1rem 0.35rem;
    border: 1px solid var(--line-strong);
    border-bottom-width: 2px;
    border-radius: 3px;
    background: var(--raise);
    white-space: nowrap;
  }

  @media (max-width: 900px) {
    .params {
      grid-template-columns: repeat(4, minmax(6.5rem, 1fr));
    }
    .gain {
      grid-column: span 2;
    }
    .flags {
      grid-column: span 2;
    }
    .pane {
      height: 10rem;
    }
    .points {
      grid-column: span 2;
    }
  }
  .narrow-only {
    display: none;
  }
  @media (max-width: 640px) {
    .narrow-only {
      display: flex;
    }
    .workflow,
    .orig,
    .says,
    .keys {
      display: none;
    }
    .tools {
      gap: 0.15rem;
    }
    .tools .ghost,
    .tools .seg > button {
      padding: 0 0.45rem;
    }
    .tools .count {
      display: none;
    }
    .under select {
      width: 7.2rem;
    }
    /* the marks' menu across the sheet, whatever button it hangs from */
    .menu.marks-menu,
    .menu.channels-menu {
      position: fixed;
      left: 16px;
      right: 16px;
      top: 7.5rem;
      width: auto;
    }
    /* the foot in two rows: play, stop and the title; then how it is kept and the two that keep it */
    .transport,
    .keeping {
      display: contents;
    }
    .hero {
      gap: 0.45rem;
    }
    .title {
      order: 1;
      flex: 1 1 6rem;
    }
    .keeping > .seg {
      order: 2;
    }
    .keeping > .pop {
      order: 3;
    }
    .new {
      order: 4;
      flex: 1;
    }
    .overwrite {
      order: 5;
      flex: 1;
    }
    .sheet-editor {
      padding: 0.5rem 0.6rem 0;
      gap: 0.45rem;
    }
    .hero {
      margin: 0 -0.6rem;
      padding-left: 0.6rem;
      padding-right: 0.6rem;
    }
    .wide,
    .head-len {
      display: none;
    }
    .params {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .pane {
      height: 9rem;
    }
    .changes {
      grid-template-columns: minmax(0, 1fr);
    }
    .title {
      width: auto;
      min-width: 0;
    }
    .new,
    .overwrite {
      padding: 0 0.7rem;
    }
    .figure-controls {
      min-width: 0;
    }
  }
</style>
