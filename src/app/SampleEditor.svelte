<script lang="ts" module>
  /** The harmonograph's size, levelling and resonance as last set, kept for the next page this session. */
  const figure = { gain: 2, level: true, resonance: 52 };
  /** The tags a slice's sound suggests that are ticked before the person says: what it is, not how it was made. */
  const TICKED = new Set(['drum', 'kick', 'snare', 'hat', 'one-shot']);
  const ticked = (tag: string) => TICKED.has(tag) || tag.startsWith('note/');
</script>

<script lang="ts">
  import Expand from '../ui/Expand.svelte';
  import Slider from '../ui/Slider.svelte';
  import NumberField from '../ui/NumberField.svelte';
  import Field from '../ui/Field.svelte';
  import KeepButton from '../ui/KeepButton.svelte';
  import KeyList from '../ui/KeyList.svelte';
  import Count from '../ui/Count.svelte';
  import Dot from '../ui/Dot.svelte';
  import Pill from '../ui/Pill.svelte';
  import Segmented from '../ui/Segmented.svelte';
  import Popover from '../ui/Popover.svelte';
  import Tabs from '../ui/Tabs.svelte';
  import Workbench from '../ui/Workbench.svelte';
  import Icon from './Icon.svelte';
  // A recording edited (decision 019): its recipe drafted on the waveform (trim by its handles or a finger's grips,
  // fades, gain, reverse, normalise, an effect rendered by cells), heard as it will sound, zoomed by wheel or two
  // fingers, chopped at marks. Then kept (decision 075): as a recipe or a bounce, one switch; New beside it, titled, or
  // Overwrite it: its recipe (amber), or its file (red, asked once more unless the person said not to), Undo either way.
  // A bounce is at its rate or resampled, 32-bit float by default (decision 029).
  // The pictures are cell-ui's Waveform and, on the same view, its Spectrograph or Scalogram, the edit drawn over both by
  // cell-ui's edit layers (decision 028); small on the page and the whole editor in a sheet on a tap (decision 079); or
  // under the waveform, the spectrum of what plays, or a harmonograph tuned to the selection's pitch and a fifth.
  // In its sheet (decision 082) nothing scrolls: the pictures take what is left over by the tools above them, the
  // slices' legend, a panel of tabs (the edit, the slices, the effect, what changed) and the keeping always at its foot.
  // Trim and chop are one (decisions 100 and 108): vertical marks cut the take into sections, made by a tap on the time
  // rail, a trim near the trim's ends and a chop between, as the level rail's tap fades and ducks, each section a slice or dead on the strip under the
  // pictures; the hull's points made by a tap on the level rail above them, a fade near a slice's ends and a duck in
  // between; every mark and point taken off by its ×. The hull's control points are one kind (decision 104): each
  // slice's edges locked to its marks and moved in level alone, silent for a fade, and points between them; the
  // waveform drawn as the hull leaves it. Each slice is named from its sound, its tags suggested, and what
  // saving makes said before it is made. Its commands are named (`commands.ts`, decision 092), so keys drive it now and
  // a MIDI binding can later.
  import { qOf } from '@yggi/cell-ui/dsp';
  import type { Geometry } from '@yggi/cell-ui/web';
  import { Harmonograph, Scalogram, Spectrograph, Spectrum, Waveform } from '@yggi/cell-ui/widgets';
  import { onMount, untrack } from 'svelte';
  import {
    BITS,
    CURVES,
    DRIVERS,
    MARKER_KINDS,
    EFFECTS,
    addMark,
    compileHull,
    editedRecipe,
    envelopeAt,
    flat,
    hullOfSpan,
    levelled,
    pointsOf,
    setEdge,
    SILENT,
    tidied,
    effectClamped,
    evenCuts,
    MarkerJob,
    monoOf,
    decodeWav,
    nearestZero,
    onsets,
    peaksOf,
    peaksTake,
    hullTap,
    keepWithin,
    moveMark,
    onSpans,
    removeMark,
    sectionsOf,
    sliceRecipes,
    spansOf,
    toggle,
    trimmed,
    trimOf,
    timeTap,
    whole,
    readStereo,
    channelsSaid,
    recipeChanges,
    recipeKey,
    revertChange,
    sliceInfo,
    sliceTitles,
    soundingSpan,
    suggestNames,
    takePeaks,
    type Curve,
    type Depth,
    type EnvelopePoint,
    type Features,
    type Marker,
    type MarkerKind,
    type ItemPage,
    type NamedSlice,
    type Peaks,
    type Recipe,
    type Sections,
    type SliceInfo,
  } from '../core';
  import { bouncedThrough, renderedThrough } from '../web/effect';
  import { keepPeaks } from '../web/peaks';
  import { play, playbackTap, playhead, seek, stop } from './audio';
  import { playback } from './playback.svelte';
  import { dialogs } from './dialogs.svelte';
  import { pictures } from './pictures.svelte';
  import { settings } from './settings.svelte';
  import { declaredSettings } from './contrib';
  import { bounce, chop, chopBounced, overwriteFile, overwriteRecipe, saveEdit, splitSides } from './edits.svelte';
  import { pinch } from './pinch';
  import Choice from '../ui/Choice.svelte';
  import { editorAsk } from './editor/open.svelte';
  import SliceCards from '../ui/SliceCards.svelte';
  import HullLayer, { type HullHandle } from './editor/HullLayer.svelte';
  import { said } from '../ui/level';
  import { dbSaid } from '../ui/levels';
  import SectionLayer from './editor/SectionLayer.svelte';
  import SectionStrip from '../ui/SectionStrip.svelte';
  import TimeRail from '../ui/TimeRail.svelte';
  import LevelRail, { type RailPoint } from '../ui/LevelRail.svelte';
  import MarkLayer from './editor/MarkLayer.svelte';
  import HueLayer from './editor/HueLayer.svelte';
  import { EDITOR_COMMANDS, keysOf, listen, type EditorCommandId } from './commands';
  import { selectionPitch } from './selection-pitch';
  import { featuresFor } from './suggest.svelte';
  import { session } from './session.svelte';
  import { followSeed, seededSections } from './editor/seeds';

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
  // the draft: the page's recipe until it is changed here, less its trim, fades and envelope, which the sections and
  // the hull's points hold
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
  /** The marks, frames, and the sections between them, each a slice or dead, with its edges' levels (decisions 100, 104). */
  let sections = $state.raw<Sections>(whole);
  /** The hull's points between the edges, frames and dB without the gain (decision 104). */
  let points = $state.raw<EnvelopePoint[]>([]);
  // a direct take's slices, its marks whenever its editor opens (decision 090), the marks made here kept with them
  $effect(() => followSeed(page.name, sections));
  /** The slice chosen: heard, outlined, zoomed to. */
  let selected = $state<number | undefined>(undefined);
  /** What every slice gets on top of the edit: each normalised, each faded a little so it does not click. */
  let eachNormalise = $state(false);
  let eachDeclick = $state(false);
  /** Slices named from their sound, or numbered alone. */
  let smartNames = $state(true);
  /** How small a rise counts as a hit, 0 to 1. */
  let sensitivity = $state(0.5);
  /** The person's own word on each slice by its section: its title and its tags; forgotten when the marks change in number. */
  let sliceEdits = $state<{ count: number; list: { name?: string; tags?: Set<string> }[] }>({ count: 0, list: [] });
  let tab = $state<string>('edit');
  /** The hull's control point chosen (`p:<i>` a point, `s:<section>` or `e:<section>` an edge): its level in the Edit tab. */
  let chosen = $state<string | undefined>(undefined);
  const point = $derived(chosen?.startsWith('p:') ? Number(chosen.slice(2)) : undefined);
  /** The edge chosen, by its section. */
  const chosenEdge = $derived.by(() => {
    const [kind, n] = chosen?.split(':') ?? [];
    return kind === 's' || kind === 'e' ? { index: Number(n), which: kind === 's' ? ('start' as const) : ('end' as const) } : undefined;
  });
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
  // the recorder's Edit hands a kept slice over: its sheet opens on it, the ask kept until the person closes it, so an
  // editor made again as the page's file arrives opens too (decision 093)
  $effect(() => {
    if (editorAsk.page === pageName) open = true;
  });
  $effect(() => {
    if (!open && editorAsk.page === pageName && asked) editorAsk.page = null;
    asked = open && editorAsk.page === pageName;
  });
  let asked = false;
  /** The harmonograph's figure: its size, whether it is levelled with a soft knee, and how sharply its forks ring. */
  let figureGain = $state(figure.gain);
  let figureLevel = $state(figure.level);
  let resonance = $state(figure.resonance);
  $effect(() => {
    figure.gain = figureGain;
    figure.level = figureLevel;
    figure.resonance = resonance;
  });
  // another page: its editor starts small; the same page read again (a write, its peaks kept) leaves it as it is
  const pageName = $derived(page.name);
  $effect.pre(() => {
    void pageName;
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
    const n = untrack(() => decoded?.frames ?? page.frames ?? 1);
    const { start: _s, end: _e, fadeIn: _i, fadeOut: _o, envelope: _v, ...others } = page.recipe;
    draft = others;
    sections = untrack(() => seededSections(page.name, page.recipe, n)) ?? sectionsOf(page.recipe, n);
    points = pointsOf(page.recipe, n);
    selected = undefined;
    sliceEdits = { count: 0, list: [] };
    resampleTo = 0;
    keep = 'recipe';
    tab = 'edit';
    chosen = undefined;
    view = [0, (decoded?.frames ?? 1) / (decoded?.rate ?? 48000)];
    title = `${page.title} edit`;
  });
  /** The sections where they fall, frames, and the slices they make. */
  const spans = $derived(spansOf(sections, frames));
  const ons = $derived(onSpans(sections, frames));
  /** More than one section on: a chop, each a recording of its own. */
  const chopped = $derived(ons.length > 1);
  const trim = $derived<[number, number]>(trimOf(sections, frames) ?? [0, frames]);
  const start = $derived(trim[0]);
  const end = $derived(trim[1]);
  /** The draft as the sections and the hull make it: its trim, its envelope and, while one section is on, its fades. */
  const edited = $derived(editedRecipe(draft, sections, points, frames));
  /** A recipe as it changes the sound: no edit that does nothing, its effect in order. */
  const plain = (r: Recipe): Recipe => {
    const e = effectClamped(r.effect);
    const kept = Object.fromEntries(Object.entries(r).filter(([k, v]) => k !== 'effect' && v !== undefined && v !== 0 && v !== false));
    return { ...kept, ...(e ? { effect: e } : {}) };
  };
  const same = (a: Recipe, b: Recipe) => recipeKey(plain(a)) === recipeKey(plain(b));
  const dirty = $derived(!same(edited, page.recipe));
  /** Each edit that differs from the page's recipe, before and after, in words. */
  const changes = $derived(recipeChanges(page.recipe, edited, frames, rate));
  const tenth = (db: number) => Math.round(db * 10) / 10;
  /** The edges of the sections that are on as a recipe has them: silent where it fades (one slice alone), else its level. */
  function edgesOf(r: Recipe, s: Sections): Sections {
    const env = r.envelope ?? [];
    const on = onSpans(s, frames);
    const one = on.length === 1;
    for (const p of on) {
      s = setEdge(s, p.index, 'start', (one ? r.fadeIn : p.startDb === SILENT) ? SILENT : tenth(envelopeAt(env, p.from)));
      s = setEdge(s, p.index, 'end', (one ? r.fadeOut : p.endDb === SILENT) ? SILENT : tenth(envelopeAt(env, p.to - 1)));
    }
    return s;
  }
  /** An edit put back as kept: the trim and the hull through the sections and points, the rest on the draft. */
  function revert(key: string) {
    const r = revertChange(edited, page.recipe, key);
    const { start: a, end: b, fadeIn: _i, fadeOut: _o, envelope: _v, ...others } = r;
    draft = others;
    let s = trimmed(sections, frames, a ?? 0, Math.min(b ?? frames, frames));
    if (key === 'envelope' || key === 'fadeIn' || key === 'fadeOut') {
      s = edgesOf(r, s);
      points = pointsOf(r, frames);
    }
    sections = s;
    chosen = undefined;
  }
  function resetAll() {
    const { start: _s, end: _e, fadeIn: _i, fadeOut: _o, envelope: _v, ...others } = page.recipe;
    draft = others;
    sections = sectionsOf(page.recipe, frames);
    points = pointsOf(page.recipe, frames);
    chosen = undefined;
  }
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
  /** A marker tapped: a span or a peak zoomed to, a start of a sound chopped at. */
  function pick(m: Marker) {
    if (m.kind === 'onset' && m.at > start && m.at < end) sections = addMark(sections, frames, m.at, undefined, levelOf(m.at));
    else if (m.to !== undefined && m.kind !== 'dc') zoomTo(m.at, m.to);
    else if (m.kind !== 'dc') zoomTo(Math.max(0, m.at - Math.round(rate * 0.025)), Math.min(frames, m.at + Math.round(rate * 0.025)));
  }
  const set = (patch: Partial<Recipe>) => (draft = { ...draft, ...patch });
  /** The sections where they fall in seconds, as the layers take them. */
  const spansSec = $derived(spans.map((p) => ({ ...p, from: p.from / rate, to: p.to / rate })));
  const marksSec = $derived(sections.marks.map((m) => m / rate));

  // --- the hull (decision 104) ---
  /** The hull as a recipe keeps it: one envelope and each slice's fades. */
  const compiled = $derived(compileHull(sections, points, frames));
  const hullSlices = $derived(compiled.slices.map((p) => ({ from: p.from / rate, to: p.to / rate, fadeIn: p.fadeIn / rate, fadeOut: p.fadeOut / rate })));
  const hullEnvelope = $derived(compiled.envelope.map((p) => ({ ...p, at: p.at / rate })));
  /** The hull's level at a frame, dB without the gain: what a chop made there starts and ends at. */
  const levelOf = (f: number) => tenth(envelopeAt(compiled.envelope, f));
  const gain = $derived(draft.gain ?? 0);
  /** A level kept as it is shown, the gain on top; silence as itself. */
  const shownOf = (db: number) => (db === SILENT ? -Infinity : db + gain);
  /** The section a point lies inside, between its edges. */
  const spanOf = (f: number) => ons.find((p) => f > p.from && f < p.to - 1);
  /** Every control point as the layer takes it: each slice's two edges, hidden at full beside a neighbour at full, and the points between. */
  const handles = $derived.by<HullHandle[]>(() => {
    const full = (db: number) => Math.abs(db) < 0.05;
    const out: HullHandle[] = [];
    for (const p of ons) {
      const { inner, startDb, endDb } = hullOfSpan(p, points);
      const a = shownOf(startDb);
      const b = shownOf(endDb);
      const next = inner[0] ? shownOf(inner[0].db) : b;
      const prev = inner.length ? shownOf(inner.at(-1)!.db) : a;
      const sKey = `s:${p.index}`;
      const eKey = `e:${p.index}`;
      out.push({ key: sKey, at: sec(p.from), db: a, edge: 'start', hidden: chosen !== sKey && full(a) && full(next) });
      out.push({ key: eKey, at: sec(p.to), db: b, edge: 'end', hidden: chosen !== eKey && full(b) && full(prev) });
    }
    points.forEach((q, i) => spanOf(q.at) && out.push({ key: `p:${i}`, at: sec(q.at), db: shownOf(q.db) }));
    return out;
  });
  const clampDb = (db: number) => Math.min(24, Math.max(-120, tenth(db)));
  /** A control point moved to a time and a level as shown: an edge in level alone, silent at the foot; a point between its neighbours. */
  function hullMove(key: string, t: number, db: number) {
    const [kind, n] = key.split(':');
    const i = Number(n);
    if (kind === 's' || kind === 'e') return void (sections = setEdge(sections, i, kind === 's' ? 'start' : 'end', db === -Infinity ? SILENT : clampDb(db - gain)));
    const q = points[i];
    const p = q && spanOf(q.at);
    if (!q || !p) return;
    const lo = Math.max(p.from, points[i - 1]?.at ?? 0) + 1;
    const hi = Math.min(p.to - 1, points[i + 1]?.at ?? frames) - 1;
    const f = Math.min(hi, Math.max(lo, frameOf(t)));
    points = points.map((x, k) => (k === i ? { ...x, at: f, db: db === -Infinity ? -120 : clampDb(db - gain) } : x));
  }
  /** Once a hand lets go: a point on top of another, or on the line between its neighbours, let go. */
  function tidy() {
    const was = point !== undefined ? points[point] : undefined;
    points = tidied(sections, points, frames, Math.max(1, frameOf((view[1] - view[0]) / 200)));
    if (was) {
      const k = points.indexOf(was);
      chosen = k < 0 ? undefined : `p:${k}`;
    }
  }
  /** A point's × or Delete: a point taken off, an edge back to full. */
  function hullRemove(key: string) {
    const [kind, n] = key.split(':');
    const i = Number(n);
    if (kind === 's' || kind === 'e') sections = setEdge(sections, i, kind === 's' ? 'start' : 'end', 0);
    else points = points.filter((_, k) => k !== i);
    chosen = undefined;
  }
  /** A tap on the level rail: a fade near a slice's ends, a duck between (decisions 100 and 104). */
  function hullAt(s: number) {
    const t = hullTap(sections, points, frames, frameOf(s));
    if (!t) return;
    sections = t.sections;
    points = t.points;
    chosen = `p:${t.points.findIndex((p) => p.at === t.chosen)}`;
  }
  /** The control points on the level rail: each edge shown and each point between. */
  const railPoints = $derived<RailPoint[]>(
    handles.filter((h) => !h.hidden).map((h) => ({ key: h.key, at: h.at, kind: h.edge ? 'edge' : 'point', ...(h.edge ? { side: h.edge } : {}), says: said(h.db) })),
  );
  /** The slices with no control point shown: the rail says what a tap there makes. */
  const quietSlices = $derived(
    ons
      .filter((p) => !handles.some((h) => !h.hidden && (h.edge ? h.key.endsWith(`:${p.index}`) : spanOf(frameOf(h.at))?.index === p.index)))
      .map((p) => [sec(p.from), sec(p.to)] as const),
  );
  function railMove(key: string, t: number) {
    const h = handles.find((q) => q.key === key);
    if (h && !h.edge) hullMove(key, t, h.db);
  }
  /** The waveform as the hull leaves it, drawn a moment after the hull rests; the take as it is while the hull is flat. */
  let levelledTake = $state.raw<typeof take>(null);
  $effect(() => {
    const d = decoded;
    const g = gain;
    const rs = sliceRecipes(draft, sections, points, frames);
    const flatNow = !g && rs.every((r) => !r.fadeIn && !r.fadeOut && !r.envelope?.length);
    if (!d || flatNow) return void (levelledTake = null);
    // its peaks made with it, so a long take draws from blocks as the take does (#27), not from a pass over every frame
    const t = setTimeout(
      () => {
        const mono = levelled(d.mono, rs, g);
        levelledTake = { channels: [mono], sampleRate: d.rate, peaks: [takePeaks(peaksOf(mono, d.rate), d.frames, d.rate)] };
      },
      Math.min(400, 120 + d.frames / 2e5),
    );
    return () => clearTimeout(t);
  });
  const shownTake = $derived(levelledTake ?? take);

  /** A short tap on a picture, not a drag: the slice under it chosen, none on a dead section. */
  let press: { id: number; x: number; y: number } | undefined;
  function pressed(e: PointerEvent) {
    press = e.button === 0 && !(e.target as Element).closest('[data-handle], button, input, select') ? { id: e.pointerId, x: e.clientX, y: e.clientY } : undefined;
  }
  function released(e: PointerEvent) {
    const p = press;
    press = undefined;
    if (p?.id !== e.pointerId || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 5) return;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const t = view[0] + ((e.clientX - r.left) / r.width) * (view[1] - view[0]);
    const f = frameOf(t);
    const k = slicesNow.findIndex((q) => f >= q.from && f < q.to);
    // while it plays, a tap moves the playhead there: within what plays at once, on another slice by playing it from there
    if (at !== undefined && playback.playing(playKey)) {
      if (seek(t)) return void (k >= 0 && (selected = k));
      if (k >= 0) return hearSlice(k, sec(f - slicesNow[k]!.from));
      if (!chopped && f >= start && f < end && !edited.reverse) return void hear(edited, sec(f - start));
    }
    selected = k < 0 ? undefined : k;
  }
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

  // --- the slices (decisions 082 and 100) ---
  /** What each slice gets on top of the edit: normalised, and a fade at least a de-click's (2 ms in, 8 ms out). */
  const each = $derived<Recipe>({
    ...(eachNormalise ? { normalise: true } : {}),
    ...(eachDeclick ? { fadeIn: Math.round(rate * 0.002), fadeOut: Math.round(rate * 0.008) } : {}),
  });
  /** Each section that is on a slice, while more than one is. */
  const slicesNow = $derived(chopped ? ons : []);
  const recipes = $derived(chopped ? sliceRecipes(draft, sections, points, frames, each) : []);
  /** The slices' stretches, frames. */
  const ranges = $derived(slicesNow.map((p) => [p.from, p.to] as const));
  const rangesKey = $derived(ranges.map(([a, b]) => `${a}-${b}`).join(','));
  /** What each slice sounds like, measured once the marks rest a moment. */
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
  /** The person's word on each section's slice, while the sections are as many as when it was said. */
  const edits = $derived(sliceEdits.count === sections.parts.length ? sliceEdits.list : []);
  function editSlice(i: number, patch: { name?: string; tags?: Set<string> }) {
    const k = slicesNow[i]?.index;
    if (k === undefined) return;
    const list = sliceEdits.count === sections.parts.length ? [...sliceEdits.list] : [];
    list[k] = { ...list[k], ...patch };
    sliceEdits = { count: sections.parts.length, list };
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
    slicesNow.map((p, i) => {
      const made = madeNames[i]!;
      const info = sliceInfos[i];
      const e = edits[p.index];
      return {
        key: p.index,
        seconds: (p.to - p.from) / rate,
        made,
        name: e?.name?.trim() || made,
        info,
        tags: e?.tags ?? new Set((info?.tags ?? []).map((t) => t.tag).filter(ticked)),
      };
    }),
  );
  /** The slices New makes: each its recipe, its title and its ticked tags. */
  const parts = $derived<NamedSlice[]>(legend.map((s, i) => ({ recipe: recipes[i]!, title: s.name, tags: [...s.tags] })));
  /** The strip's cells: each section, a slice numbered and named or dead. */
  const cells = $derived.by(() => {
    let n = 0;
    return spansSec.map((p) => (p.on ? { ...p, slice: ++n, ...(chopped ? { name: legend[n - 1]?.name } : {}) } : p));
  });
  $effect.pre(() => {
    if (selected !== undefined && selected >= ranges.length) selected = ranges.length ? ranges.length - 1 : undefined;
  });
  const selectedSpan = $derived(selected !== undefined ? slicesNow[selected] : undefined);
  // while it plays, the slice under the playhead is the one chosen, as the playhead crosses into it; chosen by hand
  // meanwhile, it stays until the playhead crosses into another
  let under_: number | undefined;
  $effect(() => {
    const f = at === undefined ? undefined : frameOf(at);
    const k = f === undefined ? -1 : slicesNow.findIndex((q) => f >= q.from && f < q.to);
    if (k < 0 || k === under_) return void (under_ = k < 0 ? undefined : k);
    under_ = k;
    untrack(() => selected !== k && (selected = k));
  });

  // the marks (decision 100): made on the time rail, by the chop menu, by C; each taken off by its ×
  /** A tap on the time rail (decision 108): a trim near the trim's ends, a chop between, as the level rail fades and ducks. */
  const mark = (at: number) => (sections = timeTap(sections, frames, frameOf(at), levelOf(frameOf(at))));
  /** A mark at the playhead while it plays, else mid-view. */
  function chopHere() {
    const f = at !== undefined ? frameOf(at) : frameOf((view[0] + view[1]) / 2);
    sections = addMark(sections, frames, f, undefined, levelOf(f));
  }
  /** The section at the playhead turned on or off, else the slice chosen's. */
  function toggleHere() {
    const f = at !== undefined ? frameOf(at) : undefined;
    const p = f !== undefined ? spans.find((q) => f >= q.from && f < q.to) : selectedSpan;
    if (p) sections = toggle(sections, p.index);
  }
  /** The trim kept with its outer edges, no chop inside it. */
  function unchopped(): Sections {
    let s = trimmed(whole, frames, start, end);
    const k = s.parts.findIndex((p) => p.on);
    const [first, last] = [ons[0], ons.at(-1)];
    if (first?.startDb !== undefined) s = setEdge(s, k, 'start', first.startDb);
    if (last?.endDb !== undefined) s = setEdge(s, k, 'end', last.endDb);
    return s;
  }
  /** The trim kept, its inside chopped anew at frames, every section on, each chop at the hull's level there. */
  const rechop = (at: readonly number[]) => (sections = at.reduce((s, f) => addMark(s, frames, f, undefined, levelOf(f)), unchopped()));
  const evenly = (n: number) => rechop(evenCuts(start, end, n));
  const atHits = () => decoded && rechop(onsets(decoded.mono, rate, start, end, sensitivity));
  function snapped() {
    if (!decoded) return;
    const reach = Math.round(rate * 0.005);
    let s = sections;
    for (let i = 0; i < s.marks.length; i++) s = moveMark(s, frames, i, nearestZero(decoded.mono, s.marks[i]!, reach));
    sections = s;
  }
  /** Each slice's silence before and after its sound made dead sections of its own. */
  function tightened() {
    if (!decoded) return;
    let s = sections;
    for (const p of [...onSpans(s, frames)].reverse()) {
      const [a, b] = soundingSpan(decoded.mono, rate, p.from, p.to);
      s = keepWithin(s, frames, p.index, a, b);
    }
    sections = s;
  }
  /** The trim set to where the recording sounds. */
  function trimSilence() {
    if (!decoded) return;
    const [a, b] = soundingSpan(decoded.mono, rate, 0, frames);
    sections = trimmed(sections, frames, a, b);
  }
  /** Every chop taken off, the trim kept. */
  const clearChops = () => ((sections = unchopped()), (selected = undefined));
  /** Ready-made ways through: marks found and what each slice gets, in one. */
  const WORKFLOWS: readonly { id: string; label: string; run: () => void }[] = [
    { id: 'hits', label: 'At hits, normalise each', run: () => (atHits(), snapped(), (eachNormalise = true), (eachDeclick = true)) },
    { id: 'tight', label: 'At hits, silence dead', run: () => (atHits(), tightened(), (eachDeclick = true)) },
    { id: 'even16', label: '16 equal, de-clicked', run: () => (evenly(16), snapped(), (eachDeclick = true)) },
  ];

  function resampling(to: number) {
    // the title follows the rate while it is still the one suggested
    if (title === `${page.title} edit` || (resampleTo && title === `${page.title} at ${kHz(resampleTo)}`)) title = to ? `${page.title} at ${kHz(to)}` : `${page.title} edit`;
    resampleTo = to;
  }

  /** Whether what the editor plays comes round at its end: the editor's own, kept while its page is open. */
  let loop = $state(false);
  /** The editor's sound, by its page: its loop turned while it plays. */
  const playKey = $derived(`editor:${page.name}`);
  function setLoop(on: boolean) {
    loop = on;
    if (playback.playing(playKey)) playback.setLoop(on);
  }
  /** A recipe rendered and played from where it starts in the recording; from `offset` s into it when said. */
  async function hear(recipe: Recipe, offset = 0) {
    // heard at the rate it will be bounced at, so a resample is heard through its filter; an effect rendered by cells first
    if (!wav || rendering) return;
    rendering = !!recipe.effect;
    // where it plays from, read now: the page may be another by the time it is rendered
    const from = recipe.reverse ? Number.NaN : sec(recipe.start ?? 0); // reversed, it has no place in the recording's time
    // and what it is said as, read now too: the editor may be gone once it is rendered
    const said = { key: playKey, title: page.title, page: page.name, loop, offset };
    try {
      // a stereo file heard in stereo, as its bounce would be: folded or a side alone where the bounce says so
      const to = (keep === 'bounce' && resampleTo) || rate;
      const r = channels > 1 ? await bouncedThrough(wav, recipe, to, 'float32') : await renderedThrough(wav, recipe, { rate: to });
      if ('problem' in r) session.problems = [r.problem];
      else await play(r.wav, from, said);
    } catch (e) {
      session.problems = [e instanceof Error ? e.message : String(e)];
    } finally {
      rendering = false;
    }
  }
  const hearDraft = () => hear(edited);
  function hearSlice(i: number, offset = 0) {
    const r = recipes[i];
    if (!r) return;
    selected = i;
    void hear(r, offset);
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
  /** Whether the picture under the waveform shares its time, so the strip goes under both. */
  const timed = $derived(under === 'spectrogram' || under === 'scalogram' || (under === 'sides' && !!sidesTake));
  const pinching = $derived({ view: () => view, set: (v: [number, number]) => (view = v), duration: () => sec(frames), narrowest: () => 64 / rate });

  /** What New makes: the edit chopped into its slices, saved as a recipe beside it, or bounced into a file beside it. */
  function makeNew() {
    if (!canNew) return;
    const t = title.trim();
    open = false; // its toast and its Undo on the page
    if (chopped && keep === 'recipe') chop(page, parts);
    else if (chopped) chopBounced(page, parts, resampleTo || undefined, depth);
    else if (keep === 'recipe') saveEdit(page, edited, t);
    else bounce(page, edited, t, resampleTo || undefined, depth);
  }
  const canNew = $derived(!session.busy && !!title.trim() && ons.length > 0 && (chopped || keep === 'bounce' || dirty));
  /** Whether Overwrite would change anything: a recipe that differs, or a file the edit, the rate or the depth makes anew. */
  const overwrites = $derived(!chopped && ons.length > 0 && (keep === 'recipe' ? dirty : dirty || !!resampleTo || BITS[depth] !== page.bits));
  async function overwrite() {
    if (keep === 'recipe') {
      open = false;
      return overwriteRecipe(page, edited);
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
    overwriteFile(page, edited, resampleTo || undefined, depth);
  }

  /** The edit's two sides, each a mono recording of its own. */
  function split() {
    if (session.busy || channels < 2) return;
    open = false;
    splitSides(page, edited, title.trim() || page.title, resampleTo || undefined, depth);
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
      compiled.slices.some((p) => p.fadeIn || p.fadeOut) ? 'faded' : '',
      compiled.envelope.length ? 'shaped' : '',
      draft.gain ? dbSaid(draft.gain) : '',
      draft.reverse ? 'reversed' : '',
      draft.normalise ? 'normalised' : '',
      ...EFFECTS.filter((p) => draft.effect?.[p.key] !== undefined).map((p) => p.label.toLowerCase()),
      chopped ? `${parts.length} slices` : '',
      chopped && eachNormalise ? 'each normalised' : '',
    ].filter(Boolean),
  );
  /** What New would make, in words. */
  const makes = $derived(
    chopped
      ? `${parts.length} ${keep === 'recipe' ? 'recording' : 'file'}${parts.length === 1 ? '' : 's'}${keep === 'recipe' ? ', each a recipe over this file' : `${resampleTo ? ` at ${kHz(resampleTo)}` : ''}, ${DEPTHS[depth]}`}`
      : keep === 'recipe'
        ? `a recording beside ${page.title}, its own recipe over this file`
        : `a file of its own${resampleTo ? ` at ${kHz(resampleTo)}` : ''}, ${DEPTHS[depth]}${outWord ? `, ${outWord}` : ''}`,
  );
  const overwriteSays = $derived(
    chopped
      ? 'Slices make new recordings: one section on to overwrite'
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
      case 'chop':
        return chopHere();
      case 'toggle':
        return toggleHere();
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
        return void (sections = trimmed(sections, frames, Math.min(Math.round(v * frames), end - 1), end));
      case 'end':
        return void (sections = trimmed(sections, frames, start, Math.max(Math.round(v * frames), start + 1)));
    }
  }
  // While the sheet is open, its keys are the editor's, and so is a binding's command (decision 092).
  $effect(() => {
    if (open) return listen('editor', EDITOR_COMMANDS, run);
  });
  /** The channels' menu, open: closed by the suggestion it acts on. */
  let channelsOpen = $state(false);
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
  {#snippet hull(g: Geometry, interactive = false)}
    <HullLayer
      {g}
      slices={hullSlices}
      envelope={hullEnvelope}
      {gain}
      inCurve={draft.fadeInCurve}
      outCurve={draft.fadeOutCurve}
      {handles}
      {interactive}
      {chosen}
      onmove={hullMove}
      onrelease={tidy}
      onremove={hullRemove}
      onchoose={(k) => ((chosen = k), k && (tab = 'edit'))}
    />
  {/snippet}
  {#snippet edit(g: Geometry, labels = false)}
    {#if labels && shade}<HueLayer {g} mono={under === 'sides' ? decoded!.channels[0]! : decoded!.mono} {rate} />{/if}
    <SectionLayer
      {g}
      marks={marksSec}
      spans={spansSec}
      selected={selectedSpan ? [sec(selectedSpan.from), sec(selectedSpan.to)] : undefined}
      onmove={(i, t) => (sections = moveMark(sections, frames, i, frameOf(t)))}
    />
    {#if labels && marks.length}<MarkLayer {g} {marks} {rate} onpick={pick} />{/if}
    {#if labels}{@render hull(g, true)}{/if}
  {/snippet}
  {#snippet waveEdit(g: Geometry)}{@render edit(g, true)}{/snippet}
  {#snippet underEdit(g: Geometry)}
    <HullLayer {g} slices={hullSlices} envelope={hullEnvelope} {gain} inCurve={draft.fadeInCurve} outCurve={draft.fadeOutCurve} dim />
    {@render edit(g, false)}
  {/snippet}
  {#snippet peekEdit(g: Geometry)}<SectionLayer {g} marks={marksSec} spans={spansSec} />{@render hull(g, false)}{/snippet}
  {#snippet outChoice()}
    <Field name="Channels">
      <select value={outKey} onchange={(e) => setOut(e.currentTarget.value)} aria-label="Channels">
        {#each outs as [o, name] (o)}<option value={o}>{name}</option>{/each}
      </select>
    </Field>
    {#if outKey === 'mono' && channels === 2}
      <Field name="Pan" value={panWord(draft.pan ?? 0)}>
        <Slider min={-1} max={1} step="0.01" value={draft.pan ?? 0} oninput={(v) => setOut('mono', v)} aria-label="The fold's pan" />
      </Field>
    {/if}
  {/snippet}
  <Expand bind:open label="{page.title}, edited" fill>
    {#snippet peek()}
      <div class="peek-wave">
        <Waveform take={shownTake!} playhead={at} {view} look={pictures.look} label="{page.title}'s waveform" overlay={peekEdit} onframe={waveDrawn} />
      </div>
      {#if under === 'spectrogram'}
        <div class="peek-graph">
          <Spectrograph take={take!} playhead={at} {view} look={pictures.look} colour={pictures.byPitch ? 'pitch' : 'ramp'} label="{page.title}'s spectrogram" />
        </div>
      {:else if under === 'scalogram'}
        <div class="peek-graph"><Scalogram take={take!} playhead={at} {view} look={pictures.look} label="{page.title}'s scalogram" /></div>
      {/if}
    {/snippet}
    <div class="small-row cell-ui-row">
      <button class="primary" onclick={hearDraft} disabled={rendering} aria-busy={rendering}>
        <Icon name="play" />{rendering ? 'Rendering…' : dirty ? 'The edit' : 'Play'}
      </button>
      <button onclick={stop} aria-label="Stop"><Icon name="stop" /></button>
      <button class="ghost icon" aria-label="Loop" aria-pressed={loop} onclick={() => setLoop(!loop)} title="Loop: what the editor plays comes round at its end">
        <Icon name="loop" />
      </button>
      <span class="num soft">{length} s{dirty || chopped ? ` · ${doing.join(', ')}` : ''}</span>
      <span data-grow></span>
      <button class="ghost" onclick={() => (open = true)}>Edit</button>
    </div>
    {#snippet head()}
      <span class="num soft head-len">{length} s of {(frames / rate).toFixed(3)} s</span>
      {#if changes.length || chopped}
        <Pill onclick={() => (tab = 'changes')} title="What would be saved">
          {changes.length ? `${changes.length} change${changes.length === 1 ? '' : 's'}` : ''}{changes.length && chopped ? ' · ' : ''}{chopped
            ? `${parts.length} slice${parts.length === 1 ? '' : 's'}`
            : ''}
        </Pill>
      {:else}
        <Pill tone="quiet">Unchanged</Pill>
      {/if}
    {/snippet}
    {#snippet large()}
      <div class="editor sheet-editor">
        <Workbench live={at !== undefined ? 'live' : 'rest'} label="The sample editor">
          {#snippet tools()}
            <div class="seg" role="group" aria-label="Zoom">
              <button class="ghost" onclick={fit} disabled={fitted} title="The whole recording (F)" aria-label="Fit"><Icon name="fit" /><span class="wide">Fit</span></button>
              <button class="ghost" onclick={zoomToSelection} title="Zoom to the selection, or the slice chosen (Z)" aria-label="Zoom to selection">
                <Icon name="zoom" /><span class="wide">Zoom to selection</span>
              </button>
            </div>
            <Popover label="Chop" width="19rem" title="Marks found, and what each slice gets">
              {#snippet button()}<Icon name="cut" /><span class="wide">Chop</span>{#if chopped}<Count n={ons.length} />{/if}{/snippet}
              <div class="cell-ui-stack">
                <div class="cell-ui-row">
                  <button onclick={atHits} title="A mark ahead of each hit, inside the trim">At hits</button>
                  <span class="sens" title="Sensitivity: how small a rise counts as a hit">
                    <Slider min={0} max={1} step="0.05" bind:value={sensitivity} aria-label="Sensitivity" />
                  </span>
                </div>
                <div class="seg" role="group" aria-label="Equal slices">
                  {#each [2, 4, 8, 16] as n (n)}<button onclick={() => evenly(n)} title="{n} equal slices inside the trim">÷{n}</button>{/each}
                </div>
                <div class="cell-ui-row">
                  <button disabled={!sections.marks.length} onclick={snapped} title="Each mark moved to the nearest zero crossing, so no slice clicks">Snap to zero</button>
                  <button onclick={tightened} title="The silence before and after each slice's sound made dead">Silence dead</button>
                  <button disabled={!sections.marks.length} onclick={clearChops} title="Every chop taken off, the trim kept">Clear</button>
                </div>
                <p class="soft note">Each slice:</p>
                <div class="cell-ui-row">
                  <button class="flag" aria-pressed={eachNormalise} onclick={() => (eachNormalise = !eachNormalise)} title="Each slice normalised on its own">Normalise</button>
                  <button
                    class="flag"
                    aria-pressed={eachDeclick}
                    onclick={() => (eachDeclick = !eachDeclick)}
                    title="At least a 2 ms fade in and an 8 ms fade out on each, so none clicks"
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
                <p class="soft note">In one go:</p>
                <div class="cell-ui-row">
                  {#each WORKFLOWS as w (w.id)}<button onclick={w.run}>{w.label}</button>{/each}
                </div>
              </div>
            </Popover>
            <Popover label="Marks" width="16rem" title="What the waveform marks and how it is coloured">
              {#snippet button()}<Icon name="flag" /><span class="wide">Marks</span><Count n={marks.length} />{/snippet}
              <div class="cell-ui-stack">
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
              </div>
              <p class="soft note">Tap a mark: a span or a peak is zoomed to, a hit chopped at. Pitches cast their hue; noise stays grey.</p>
            </Popover>
            {#if channels > 1}
              <Popover label="Channels" width="18rem" title={reading ? `Stereo: ${reading.why}` : 'Stereo'} bind:open={channelsOpen}>
                {#snippet button()}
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
                  </span>{#if suggestion}<Dot tone="look" />{/if}
                {/snippet}
                {#if reading}<p class="soft note">{reading.why[0]!.toUpperCase() + reading.why.slice(1)}.</p>{/if}
                {#if suggestion}<button class="suggest" onclick={() => (suggestion.act(), suggestion.act !== split || (channelsOpen = false))}>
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
              </Popover>
            {/if}
            <span data-grow></span>
            <Choice
              label="Under the waveform"
              bind:value={under}
              options={[
                { value: 'spectrogram', label: 'Spectrogram', short: 'Spect.', hint: 'frequency over time' },
                { value: 'scalogram', label: 'Scalogram', short: 'Scalo.', hint: 'by octaves, sharp in time' },
                { value: 'spectrum', label: 'Spectrum', short: 'Spectr.', hint: 'of the selection' },
                { value: 'harmonograph', label: 'Harmonograph', short: 'Harm.', hint: "the selection's pitch, drawn" },
                ...(channels === 2 ? [{ value: 'sides' as const, label: 'Left and right', short: 'L/R', hint: 'the two sides as lanes' }] : []),
                { value: 'none', label: 'Waveform alone', short: 'None' },
              ]}
            />
            <span class="keys">
              <Popover label="Keys" class="ghost icon" title="Keys">
                {#snippet button()}<Icon name="keyboard" />{/snippet}
                <KeyList keys={keysOf(EDITOR_COMMANDS)}>
                  Tap the time rail near the trim's ends to trim, between them to chop; tap the level rail near a slice's ends for a fade, between them for a duck. Drag a slice's
                  edges up or down on the waveform, to the foot for a fade, and its points anywhere; drag a mark's line anywhere along it. Tap a slice to choose it. Tap the strip
                  under the pictures to turn a section on or off. Each mark and point has its ×; focused, Delete takes it off and the arrows move it.
                </KeyList>
              </Popover>
            </span>
            <a class="tune" href="#/settings/editor" title="What a page opens with, and how pictures look" aria-label="The editor's settings"><Icon name="settings" /></a>
          {/snippet}

          {#snippet stage()}
            {#snippet sectionStrip()}
              <div class="rail-row"><SectionStrip {view} sections={cells} selected={selectedSpan?.index} ontoggle={(i) => (sections = toggle(sections, i))} /></div>
            {/snippet}
            <div class="pics" class:alone={under === 'none'} class:timed class:figure-row={under === 'harmonograph'}>
              <div class="rail-row">
                <LevelRail
                  {view}
                  duration={sec(frames)}
                  points={railPoints}
                  slices={quietSlices}
                  {chosen}
                  onadd={hullAt}
                  onmove={railMove}
                  onremove={hullRemove}
                  onchoose={(k) => (chosen = k)}
                />
              </div>
              <div class="wave" use:pinch={pinching} onpointerdowncapture={pressed} onpointerupcapture={released}>
                {#if under === 'sides' && sidesTake}
                  <Waveform take={sidesTake} channel={0} playhead={at} bind:view look={pictures.look} label="{page.title}'s left" overlay={waveEdit} onframe={waveDrawn} />
                  <span class="side-name" aria-hidden="true">L</span>
                {:else}
                  <Waveform take={shownTake!} playhead={at} bind:view look={pictures.look} label="{page.title}'s waveform" overlay={waveEdit} onframe={waveDrawn} />
                {/if}
              </div>
              <div class="rail-row">
                <TimeRail
                  {view}
                  duration={sec(frames)}
                  marks={marksSec}
                  format={stamp}
                  trim={[sec(start), sec(end)]}
                  onadd={mark}
                  onmove={(i, t) => (sections = moveMark(sections, frames, i, frameOf(t)))}
                  onremove={(i) => (sections = removeMark(sections, i))}
                />
              </div>
              {#if !timed}{@render sectionStrip()}{/if}
              {#if under === 'sides' && sidesTake}
                <div class="graph" use:pinch={pinching} onpointerdowncapture={pressed} onpointerupcapture={released}>
                  <Waveform take={sidesTake} channel={1} playhead={at} bind:view look={pictures.look} label="{page.title}'s right" overlay={underEdit} />
                  <span class="side-name" aria-hidden="true">R</span>
                </div>
              {:else if under === 'spectrogram'}
                <div class="graph" use:pinch={pinching} onpointerdowncapture={pressed} onpointerupcapture={released}>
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
                <div class="graph" use:pinch={pinching} onpointerdowncapture={pressed} onpointerupcapture={released}>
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
                    <Field name="Size" value="×{figureGain.toFixed(2)}">
                      <Slider min={-1} max={2} step="0.05" value={Math.log2(figureGain)} oninput={(v) => (figureGain = 2 ** v)} aria-label="The figure's size" />
                    </Field>
                    <Field name="Resonance" value="Q {Math.round(qOf(resonance))}">
                      <Slider min={0} max={100} step="1" value={resonance} oninput={(v) => (resonance = v)} aria-label="How sharply the forks ring" />
                    </Field>
                    <button
                      class="flag"
                      aria-pressed={figureLevel}
                      onclick={() => (figureLevel = !figureLevel)}
                      title="A quiet sound framed as large as a loud one, with a soft knee"
                    >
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
              {#if timed}{@render sectionStrip()}{/if}
            </div>
          {/snippet}

          {#snippet strip()}
            <!-- a fixed room, so a first chop never moves the rails under the finger -->
            <div class="cards-room">
              {#if ranges.length}
                <SliceCards
                  slices={legend}
                  {selected}
                  onplay={hearSlice}
                  onchoose={(i) => (selected = i)}
                  onname={(i, name) => editSlice(i, { name })}
                  ontag={(i, t) => {
                    const tags = new Set(legend[i]!.tags);
                    if (!tags.delete(t)) tags.add(t);
                    editSlice(i, { tags });
                  }}
                  onoff={(i) => {
                    const k = slicesNow[i]?.index;
                    if (k !== undefined) sections = toggle(sections, k);
                  }}
                />
              {:else}
                <p class="soft note room-hint">
                  {ons.length ? 'One slice: chop it on the time rail and each slice gets a card here.' : 'Every section is dead: tap one on the strip to make it a slice.'}
                </p>
              {/if}
            </div>
          {/snippet}

          {#snippet panel()}
            <Tabs
              label="The editor's panels"
              bind:value={tab}
              height="var(--pane)"
              tabs={[
                { id: 'edit', label: 'Edit' },
                { id: 'effect', label: 'Effect', count: draft.effect ? Object.keys(draft.effect).length : 0 },
                { id: 'changes', label: 'Changes', count: changes.length, hot: true },
              ]}
            >
              {#snippet children(t)}
                {#if t === 'edit'}
                  <div class="params cell-ui-grid">
                    <Field name="Start ms" changed={changed.has('start')}>
                      <NumberField
                        label="Start ms"
                        min={0}
                        step={0.1}
                        value={ms(start)}
                        onchange={(v) => (sections = trimmed(sections, frames, Math.min(toFrames(String(v)), end - 1), end))}
                      />
                    </Field>
                    <Field name="End ms" changed={changed.has('end')}>
                      <NumberField
                        label="End ms"
                        min={0}
                        step={0.1}
                        value={ms(end)}
                        onchange={(v) => (sections = trimmed(sections, frames, start, Math.min(frames, Math.max(toFrames(String(v)), start + 1))))}
                      />
                    </Field>
                    <Field name="Fade curves" group span={2} changed={changed.has('fadeInCurve') || changed.has('fadeOutCurve')}>
                      <div class="cell-ui-row curves">
                        <select
                          aria-label="Fade in curve"
                          value={draft.fadeInCurve ?? 'linear'}
                          disabled={!compiled.slices.some((p) => p.fadeIn)}
                          onchange={(e) => set({ fadeInCurve: e.currentTarget.value as Curve })}
                        >
                          {#each CURVES as c (c)}<option value={c}>In: {CURVE_NAMES[c]}</option>{/each}
                        </select>
                        <select
                          aria-label="Fade out curve"
                          value={draft.fadeOutCurve ?? 'linear'}
                          disabled={!compiled.slices.some((p) => p.fadeOut)}
                          onchange={(e) => set({ fadeOutCurve: e.currentTarget.value as Curve })}
                        >
                          {#each CURVES as c (c)}<option value={c}>Out: {CURVE_NAMES[c]}</option>{/each}
                        </select>
                      </div>
                    </Field>
                    <Field
                      name="Hull"
                      value={railPoints.length ? String(railPoints.length) : undefined}
                      group
                      span={2}
                      changed={changed.has('envelope') || changed.has('fadeIn') || changed.has('fadeOut')}
                    >
                      <div class="cell-ui-row points">
                        {#if point !== undefined && points[point]}
                          {@const p = points[point]!}
                          {@const k = point}
                          <NumberField
                            label="Point dB"
                            min={-120}
                            max={24}
                            step={0.5}
                            value={tenth(p.db + gain)}
                            onchange={(v) => (points = points.map((q, j) => (j === k ? { ...q, db: clampDb(v - gain) } : q)))}
                          />
                          <select
                            aria-label="The curve to this point"
                            value={p.curve ?? 'linear'}
                            onchange={(e) => {
                              const c = e.currentTarget.value as Curve;
                              points = points.map((q, j) => (j === k ? { at: q.at, db: q.db, ...(c !== 'linear' ? { curve: c } : {}) } : q));
                            }}
                          >
                            {#each CURVES as c (c)}<option value={c}>{CURVE_NAMES[c]}</option>{/each}
                          </select>
                        {:else if chosenEdge && sections.parts[chosenEdge.index]}
                          {@const e = chosenEdge}
                          {@const db = sections.parts[e.index]![e.which === 'start' ? 'startDb' : 'endDb'] ?? 0}
                          <NumberField
                            label="{e.which === 'start' ? 'Start' : 'End'} dB, −120 silent"
                            min={-120}
                            max={24}
                            step={0.5}
                            value={db === SILENT ? -120 : tenth(db + gain)}
                            onchange={(v) => (sections = setEdge(sections, e.index, e.which, v <= -120 ? SILENT : clampDb(v - gain)))}
                          />
                        {:else}
                          <span class="soft note">Tap the level rail: a fade near a slice's ends, a duck between.</span>
                        {/if}
                        {#if railPoints.length}<button
                            class="ghost"
                            onclick={() => {
                              chosen = undefined;
                              points = [];
                              sections = flat(sections);
                            }}
                            title="Every fade and level point taken off, every edge at full"
                          >
                            Clear
                          </button>{/if}
                      </div>
                    </Field>
                    <Field name="Gain" value={dbSaid(draft.gain ?? 0)} span={2} changed={changed.has('gain')}>
                      <Slider min={-24} max={12} step="0.5" value={draft.gain ?? 0} oninput={(v) => set({ gain: v })} ondblclick={() => set({ gain: 0 })} aria-label="Gain" />
                    </Field>
                    <Field name="Shape" group span={2}>
                      <div class="cell-ui-row">
                        <button class="flag" class:changed={changed.has('reverse')} aria-pressed={!!draft.reverse} onclick={() => set({ reverse: !draft.reverse })} title="R">
                          Reverse
                        </button>
                        <button
                          class="flag"
                          class:changed={changed.has('normalise')}
                          aria-pressed={!!draft.normalise}
                          onclick={() => set({ normalise: !draft.normalise })}
                          title="N"
                        >
                          Normalise
                        </button>
                        <button onclick={trimSilence} title="The trim set to where it sounds: from its first to its last moment within 50 dB of its loudest">Trim silence</button>
                      </div>
                    </Field>
                  </div>
                {:else if t === 'effect'}
                  <div class="fx cell-ui-stack" aria-label="Effect, rendered by cells">
                    <div class="cell-ui-row">
                      {#each EFFECTS as p (p.key)}
                        {@const v = draft.effect?.[p.key]}
                        <button
                          class="flag cell-ui-chip"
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
                      <div class="params cell-ui-grid">
                        {#each EFFECTS.filter((p) => draft.effect?.[p.key] !== undefined) as p (p.key)}
                          {@const v = draft.effect![p.key]!}
                          <Field name={p.label} value={shown(p, v)} changed={changed.has(`effect.${p.key}`)}>
                            {#if p.unit === 'Hz'}
                              <Slider min={0} max={1000} step="1" value={logOf(p, v)} oninput={(x) => setEffect(p.key, ofLog(p, x))} aria-label={p.label} />
                            {:else}
                              <Slider min={p.min} max={p.max} step={String(p.step)} value={v} oninput={(x) => setEffect(p.key, x)} aria-label={p.label} />
                            {/if}
                          </Field>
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
                                  <button class="ghost undo" onclick={() => revert(c.key)} aria-label="Put {c.label} back" title="Put it back as kept">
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
                      {#if changes.length > 1}<button class="ghost reset" onclick={resetAll}><Icon name="undo" />Reset every change</button>{/if}
                    </div>
                    <div class="saves">
                      <p><b class="new-word">New</b> makes {makes}.</p>
                      {#if chopped}
                        <ol class="names">
                          {#each legend as s (s.key)}<li title={[...s.tags].join(', ')}>
                              {s.name}{#if s.tags.size}<span class="soft">{' · '}{[...s.tags].join(', ')}</span>{/if}
                            </li>{/each}
                        </ol>
                      {/if}
                      <p>
                        <b class="over-word" class:file={keep === 'bounce'}>Overwrite</b>
                        {chopped
                          ? 'is off while more than one section is on.'
                          : keep === 'recipe'
                            ? `replaces ${page.title}'s recipe; its file is as it is.`
                            : `replaces ${page.title}'s file with the edit.`} Undo takes any of them back.
                      </p>
                    </div>
                  </div>
                {/if}
              {/snippet}
            </Tabs>
          {/snippet}

          {#snippet transport()}
            <button class="primary" onclick={hearDraft} disabled={rendering} aria-busy={rendering} title="Space">
              <Icon name="play" />{rendering ? 'Rendering…' : dirty ? 'The edit' : 'Play'}
            </button>
            {#if wav}<button class="orig" onclick={() => play(wav)} disabled={!dirty} title="The original, as kept (O)">Original</button>{/if}
            <button onclick={stop} aria-label="Stop"><Icon name="stop" /></button>
            <button class="ghost icon" aria-label="Loop" aria-pressed={loop} onclick={() => setLoop(!loop)} title="Loop: what the editor plays comes round at its end">
              <Icon name="loop" />
            </button>
            <span class="says soft" title={doing.join(', ')}>{doing.length ? doing.join(' · ') : 'No changes yet'}</span>
          {/snippet}
          {#snippet actions()}
            <span class="kept-as">
              <Segmented
                label="Kept as"
                bind:value={keep}
                options={[
                  { value: 'recipe', label: 'Recipe', title: 'Kept as a recipe over this file' },
                  { value: 'bounce', label: 'Bounce', title: 'Made into a file' },
                ]}
              />
            </span>
            {#if keep === 'bounce'}
              <Popover label="The bounce" place="up" width="15rem" class="opts" title="The bounce's rate, depth and channels">
                {#snippet button()}
                  <span class="num">
                    {kHz(resampleTo || rate)} · {depth === 'float32' ? '32f' : depth === 'pcm24' ? '24' : '16'}{channels > 1
                      ? ` · ${outKey === 'keep' ? (channels === 2 ? 'st' : `${channels}ch`) : outKey === 'mono' ? 'mono' : outKey === 'left' ? 'L' : outKey === 'right' ? 'R' : `ch${(draft.channels as readonly number[]).join('+')}`}`
                      : ''}
                  </span><Icon name="down" />
                {/snippet}
                <Field name="Rate">
                  <select value={resampleTo} onchange={(e) => resampling(Number(e.currentTarget.value))} aria-label="Resample to">
                    <option value={0}>Its own, {kHz(rate)}</option>
                    {#each RATES.filter(([r]) => r !== rate) as [r, name] (r)}<option value={r}>{name}</option>{/each}
                  </select>
                </Field>
                <Field name="As">
                  <select bind:value={depth} aria-label="Depth">
                    {#each Object.entries(DEPTHS) as [d, name] (d)}<option value={d}>{name}</option>{/each}
                  </select>
                </Field>
                {#if channels > 1}{@render outChoice()}{/if}
              </Popover>
            {/if}
            <input
              class="title"
              bind:value={title}
              aria-label="New title"
              placeholder="New title"
              list="edit-titles"
              title={chopped ? 'Each slice is named from this' : 'The new recording’s title'}
            />
            <datalist id="edit-titles">
              {#each [`${page.title} edit`, ...titles] as t (t)}<option value={t}></option>{/each}
            </datalist>
            <span class="new"><KeepButton disabled={!canNew} onclick={makeNew} title="New: {makes} (Ctrl Enter)">{chopped ? `New · ${parts.length}` : 'New'}</KeepButton></span>
            <span class="overwrite">
              <KeepButton tone={keep === 'recipe' ? 'change' : 'danger'} disabled={session.busy || !overwrites} onclick={overwrite} title={overwriteSays}>
                {keep === 'recipe' ? 'Overwrite' : 'Overwrite the file'}
              </KeepButton>
            </span>
          {/snippet}
        </Workbench>
      </div>
    {/snippet}
  </Expand>
{/if}

<style>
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
  .small-row .num {
    font-size: 0.85rem;
    min-width: 0;
  }
  .head-len {
    font-size: 0.8rem;
  }

  /* large in its sheet: the workbench (decisions 082 and 092), its panel's pane this tall */
  .sheet-editor {
    --pane: 8.4rem;
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  .sheet-editor :global(.trigger.icon) {
    padding: 0;
    min-width: var(--ctl);
  }
  .seg > button {
    padding: 0 0.65rem;
  }
  .tune {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: var(--ctl);
    min-height: var(--ctl);
    color: var(--soft);
  }
  /* the stack (decision 100): the level rail, the waveform, the time rail, the picture under it when it shares the
     time, the sections' strip, and a picture that does not share it last */
  .pics {
    --rail: 22px;
    --time: 28px;
    --cells: 26px;
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-rows: var(--rail) minmax(0, 3fr) var(--time) var(--cells) minmax(0, 2fr);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    overflow: hidden;
  }
  .pics.timed {
    grid-template-rows: var(--rail) minmax(0, 3fr) var(--time) minmax(0, 2fr) var(--cells);
  }
  .pics.alone {
    grid-template-rows: var(--rail) minmax(0, 1fr) var(--time) var(--cells);
  }
  .pics.figure-row {
    grid-template-rows: var(--rail) minmax(0, 1fr) var(--time) var(--cells) minmax(0, 1fr);
  }
  .rail-row {
    min-height: 0;
    position: relative;
  }
  @media (pointer: coarse) {
    .pics {
      --rail: 30px;
      --time: 36px;
      --cells: 34px;
    }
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
  .figure-controls .flag {
    align-self: flex-start;
  }

  /* the panel's panes: fields in a grid, as the recorder's are */
  .params {
    --lay-min: 8.5rem;
    --lay-gap: var(--cell-ui-space-3) var(--cell-ui-space-5);
    align-items: start;
  }
  .curves select {
    flex: 1;
    min-width: 0;
  }
  .points :global(input) {
    width: 5.5rem;
  }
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
  .cards-room {
    height: 6.4rem;
    overflow: hidden;
  }
  .room-hint {
    padding: 0.5rem 0.2rem;
  }
  .sens {
    display: inline-flex;
    align-items: center;
  }
  .sens :global(input) {
    width: 6rem;
  }
  .fx .params {
    --lay-min: 13rem;
  }
  .by {
    margin-left: auto;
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
    color: var(--text);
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
    color: var(--text);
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

  /* the foot */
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
  .sheet-editor :global(.trigger.opts) {
    gap: 0.3rem;
    padding: 0 0.5rem 0 0.65rem;
    font-size: 0.78rem;
  }

  /* the menus' insides */
  label.check {
    display: flex;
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
  .suggest {
    justify-content: flex-start;
    gap: 0.4rem;
    border-color: var(--line-strong);
  }

  @media (max-width: 900px) {
    .sheet-editor {
      --pane: 10rem;
    }
  }
  @media (max-width: 640px) {
    .orig,
    .says,
    .keys {
      display: none;
    }
    .seg > button {
      padding: 0 0.45rem;
    }
    .sheet-editor :global(.cell-ui-count) {
      display: none;
    }
    .sheet-editor {
      --pane: 9rem;
    }
    .wide,
    .head-len {
      display: none;
    }
    .params {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .changes {
      grid-template-columns: minmax(0, 1fr);
    }
    /* the foot in two rows: play, stop and the title; then how it is kept and the two that keep it */
    .title {
      order: 1;
      flex: 1 1 6rem;
      width: auto;
      min-width: 0;
    }
    .kept-as {
      order: 2;
    }
    .sheet-editor :global(.foot .pop) {
      order: 3;
    }
    .sheet-editor :global(.foot .keep) {
      order: 4;
      flex: 1;
    }
    .figure-controls {
      min-width: 0;
    }
  }
</style>
