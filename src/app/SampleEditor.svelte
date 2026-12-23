<script lang="ts" module>
  /** The harmonograph's size, levelling and resonance as last set, kept for the next page this session. */
  const figure = { gain: 2, level: true, resonance: 52 };
  /** The tags a slice's sound suggests that are ticked before the person says: what it is, not how it was made. */
  const TICKED = new Set(['drum', 'kick', 'snare', 'hat', 'one-shot']);
  const ticked = (tag: string) => TICKED.has(tag) || tag.startsWith('note/');
</script>

<script lang="ts">
  import { Expand, Slider, NumberField, Field, KeepButton, KeyList, Dot, Pill, Segmented, Popover, Sheet, Choice } from '@yggi/cell-ui/ui';
  import Icon from './Icon.svelte';
  // A recording edited (decision 019): its recipe drafted on the waveform (trim by its handles or a finger's grips,
  // fades, gain, reverse, normalise, an effect rendered by cells), heard as it will sound, zoomed by wheel or two
  // fingers, chopped at marks. Then kept (decision 075): as a recipe or a bounce, one switch; New beside it, or
  // Overwrite it: its recipe (amber), or its file (red, asked once more unless the person said not to), Undo either way.
  // A bounce is at its rate or resampled, 32-bit float by default (decision 029).
  // The pictures are cell-ui's Waveform and, on the same view, its Spectrograph or Scalogram, the edit drawn over both by
  // cell-ui's edit layers (decision 028); small on the page and the whole editor in a sheet on a tap (decision 079); or
  // under the waveform, the spectrum of what plays, or a harmonograph tuned to the selection's pitch and a fifth.
  // In its sheet (decisions 082 and 120) nothing scrolls but a card's own list: one narrow row of tools in the sheet's
  // head, the pictures a fixed share of the sheet, and below them a card for every slice, always at least one, each
  // leaning under its slice. A card holds everything of its slice: its play, name, toggle, measures and tags; what it
  // does, in the order the recipe applies it, each step edited or taken off where it stands; the next steps its sound
  // suggests as pills and every other behind "More"; and at its foot how it is kept, New, and Overwrite while it is the
  // only slice.
  // Trim and chop are one (decisions 100 and 110): vertical marks cut the take into sections, made by a tap on the time
  // rail, a trim near the trim's ends and a chop between, as the level rail's tap fades and ducks, each section a slice or dead on the strip under the
  // pictures; the hull's points made by a tap on the level rail above them, a fade near a slice's ends and a duck in
  // between; every mark and point taken off by its ×. The hull's control points are one kind (decision 104): each
  // slice's edges locked to its marks and moved in level alone, silent for a fade, and points between them; the
  // waveform drawn as the hull leaves it. Each slice is named from its sound, its tags suggested, and what
  // saving makes said before it is made. Its commands are named (`commands.ts`, decision 092), so keys drive it now and
  // a MIDI binding can later.
  import { qOf, dbSaid } from '@yggi/cell-ui/dsp';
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
    withOwn,
    readStereo,
    channelsSaid,
    recipeChanges,
    recipeKey,
    HEAD_SECONDS,
    headOf,
    headPath,
    headRecipe,
    type Head,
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
    type SectionSpan,
    type SliceInfo,
    type SliceOwn,
  } from '../core';
  import { bouncedThrough, renderedThrough } from '../web/effect';
  import { keepPeaks } from '../web/peaks';
  import { keepHead, keptHead } from '../web/heads';
  import { bufferOf, output, play, playBuffer, playHead, playbackTap, playhead, seek, stop } from './audio';
  import { playback } from './playback.svelte';
  import { dialogs } from './dialogs.svelte';
  import { pictures } from './pictures.svelte';
  import { settings } from './settings.svelte';
  import { declaredSettings } from './contrib';
  import { bounce, chop, chopBounced, overwriteFile, overwriteRecipe, saveEdit, splitSides } from './edits.svelte';
  import { pinch } from './pinch';
  import { editorAsk } from './editor/open.svelte';
  import SliceCards from '../ui/SliceCards.svelte';
  import HullLayer, { type HullHandle } from './editor/HullLayer.svelte';
  import { said } from '../ui/level';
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
  import { drafts } from './drafts.svelte';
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
  // the draft: what the whole recording plays (its channels and a fold's pan); everything else a slice's own, which its
  // section carries (decision 120), and the trim, fades and envelope the sections and the hull's points hold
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
  /** The marks, frames, and the sections between them, each a slice or dead, with its edges' levels and its own edits (decisions 100, 104, 120). */
  let sections = $state.raw<Sections>(whole);
  /** The hull's points between the edges, frames and dB without the gain (decision 104). */
  let points = $state.raw<EnvelopePoint[]>([]);
  // a direct take's slices, its marks whenever its editor opens (decision 090), the marks made here kept with them
  $effect(() => followSeed(page.name, sections));
  /** The slice chosen: heard, outlined, zoomed to. */
  let selected = $state<number | undefined>(undefined);
  /** Slices named from their sound, or numbered alone. */
  let smartNames = $state(true);
  /** How small a rise counts as a hit, 0 to 1. */
  let sensitivity = $state(0.5);
  /** The person's own word on each slice by its section: its title and its tags; forgotten when the marks change in number. */
  let sliceEdits = $state<{ count: number; list: { name?: string; tags?: Set<string> }[] }>({ count: 0, list: [] });
  /** The hull's control point chosen (`p:<i>` a point, `s:<section>` or `e:<section>` an edge): its level on its slice's card. */
  let chosen = $state<string | undefined>(undefined);
  const point = $derived(chosen?.startsWith('p:') ? Number(chosen.slice(2)) : undefined);
  /** The edge chosen, by its section. */
  const chosenEdge = $derived.by(() => {
    const [kind, n] = chosen?.split(':') ?? [];
    return kind === 's' || kind === 'e' ? { index: Number(n), which: kind === 's' ? ('start' as const) : ('end' as const) } : undefined;
  });
  /** The card showing every step it could take, in place of its own (decision 120). */
  let moreFor = $state<number | undefined>(undefined);
  /** Steps shown on a card before they do anything, so their fields can be set: the trim, the gain. */
  let opened = $state<Set<string>>(new Set());
  /** The step whose fields are unfolded on its card (`<section>:<step>`): one at a time, so a card stays short. */
  let editing = $state<string | undefined>(undefined);
  /** The markers shown on the waveform, and whether its pitches cast their shade. */
  let marking = $state<Set<MarkerKind>>(new Set(['peak', 'clip']));
  let shade = $state(pictures.byPitch);
  /** The seconds shown, shared by the waveform and the spectrogram. */
  let view = $state<[number, number]>([0, 1]);
  /** The picture under the waveform: the take's spectrogram or scalogram, the spectrum of what plays, or the harmonograph. */
  let under = $state<'spectrogram' | 'scalogram' | 'spectrum' | 'harmonograph' | 'sides' | 'none'>(settings.get('editor-picture') as 'spectrogram');
  let tap = $state.raw(playbackTap());
  /** The one slice's title, while there is one: what New names it. */
  let title = $state('');
  /** A bounce's rate, when it resamples (decision 029): 0 keeps the file's own. */
  let resampleTo = $state(0);
  /** A bounce's depth: 32-bit float by default, as a take is. */
  let depth = $state<Depth>('float32');
  /** How an edit is kept: as a recipe over the same file, or bounced into a file (decision 075). */
  let keep = $state<'recipe' | 'bounce'>('recipe');
  /** What plays being made ready, said once it takes long enough to be noticed. */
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
  /** The page's recipe as this editor opens it, nothing edited. */
  let opening = $state.raw<{ sections: Sections; points: EnvelopePoint[] }>({ sections: whole, points: [] });
  /** A recipe as it changes the sound: no edit that does nothing, its effect in order. */
  const plain = (r: Recipe): Recipe => {
    const e = effectClamped(r.effect);
    const kept = Object.fromEntries(Object.entries(r).filter(([k, v]) => k !== 'effect' && v !== undefined && v !== 0 && v !== false));
    return { ...kept, ...(e ? { effect: e } : {}) };
  };
  /** The recipe's channels and pan alone: the draft a page opens with. */
  const channelsOf = (r: Recipe): Recipe => ({ ...(r.channels !== undefined ? { channels: r.channels } : {}), ...(r.pan !== undefined ? { pan: r.pan } : {}) });
  /** The page's recipe as this editor opens it, nothing edited: the edit is an open change only where it differs from this. */
  const unedited = $derived(editedRecipe(channelsOf(page.recipe), opening.sections, opening.points, frames));
  $effect.pre(() => {
    drawn = false;
    const n = untrack(() => decoded?.frames ?? page.frames ?? 1);
    // (an edit left open on it, held in this browser while its recipe is as it was then: decision 201)
    const held = untrack(() => drafts.held<Recipe>(`${page.name}#its recipe`, recipeKey(plain(page.recipe))));
    const from = held ?? page.recipe;
    const fresh = untrack(() => seededSections(page.name, page.recipe, n)) ?? sectionsOf(page.recipe, n);
    // (what it opens as with nothing edited: the edit an open change only where it differs from this)
    opening = { sections: fresh, points: pointsOf(page.recipe, n) };
    draft = channelsOf(from);
    sections = held ? sectionsOf(from, n) : fresh;
    points = pointsOf(from, n);
    selected = undefined;
    sliceEdits = { count: 0, list: [] };
    resampleTo = 0;
    keep = 'recipe';
    chosen = undefined;
    moreFor = undefined;
    opened = new Set();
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
  /** The draft as the sections and the hull make it: its trim, its envelope and, while one section is on, its fades and own edits. */
  const edited = $derived(editedRecipe(draft, sections, points, frames));
  const same = (a: Recipe, b: Recipe) => recipeKey(plain(a)) === recipeKey(plain(b));
  const dirty = $derived(!same(edited, page.recipe));
  /** Each edit that differs from the page's recipe, before and after, in words. */
  const changes = $derived(recipeChanges(page.recipe, edited, frames, rate));
  const changed = $derived(new Set(changes.map((c) => c.key)));
  const tenth = (db: number) => Math.round(db * 10) / 10;
  /** The editor set to a recipe: its channels, its sections and its hull. */
  function setTo(r: Recipe) {
    draft = channelsOf(r);
    sections = sectionsOf(r, frames);
    points = pointsOf(r, frames);
  }
  // its edit an open change (decision 201): listed with every page's, kept as its recipe or reverted from there, held in
  // this browser till then; a chop is a page of its own, never a draft of this one
  $effect(() => {
    const at = `${page.name}#its recipe`;
    const p = page;
    const saved = plain(p.recipe);
    const now = plain(edited);
    // (an edit, against the page's recipe as this editor reads it: a de-click's fades are the recipe's own, not a change)
    const open = !chopped && !same(edited, unedited);
    drafts.hold(at, recipeKey(saved), open ? now : undefined);
    if (!open) return void drafts.say(at, undefined);
    drafts.say(at, {
      page: p.name,
      title: p.title,
      kind: 'its recipe',
      saved,
      now,
      label: (c) => `Its recipe: ${c.path.join(' ')}`,
      set: (x) => setTo(x as Recipe),
      write: async (x) => void (await overwriteRecipe(p, x as Recipe)),
    });
  });
  $effect(() => {
    const at = `${page.name}#its recipe`;
    return () => drafts.close(at);
  });
  function resetAll() {
    draft = channelsOf(page.recipe);
    sections = sectionsOf(page.recipe, frames);
    points = pointsOf(page.recipe, frames);
    chosen = undefined;
    opened = new Set();
  }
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
  /** The sections where they fall in seconds, as the layers take them. */
  const spansSec = $derived(spans.map((p) => ({ ...p, from: p.from / rate, to: p.to / rate })));
  const marksSec = $derived(sections.marks.map((m) => m / rate));

  // --- the hull (decision 104) ---
  /** The hull as a recipe keeps it: one envelope and each slice's fades. */
  const compiled = $derived(compileHull(sections, points, frames));
  const hullSlices = $derived(
    compiled.slices.map((p) => {
      const o = sections.parts[p.index]?.own;
      return { from: p.from / rate, to: p.to / rate, fadeIn: p.fadeIn / rate, fadeOut: p.fadeOut / rate, gain: o?.gain, inCurve: o?.fadeInCurve, outCurve: o?.fadeOutCurve };
    }),
  );
  const hullEnvelope = $derived(compiled.envelope.map((p) => ({ ...p, at: p.at / rate })));
  /** The hull's level at a frame, dB without the gain: what a chop made there starts and ends at. */
  const levelOf = (f: number) => tenth(envelopeAt(compiled.envelope, f));
  /** A slice's own gain, by its section. */
  const gainOf = (index: number) => sections.parts[index]?.own?.gain ?? 0;
  /** A level kept as it is shown, its slice's gain on top; silence as itself. */
  const shownOf = (db: number, g: number) => (db === SILENT ? -Infinity : db + g);
  /** The section a point lies inside, between its edges. */
  const spanOf = (f: number) => ons.find((p) => f > p.from && f < p.to - 1);
  /** Every control point as the layer takes it: each slice's two edges, hidden at full beside a neighbour at full, and the points between. */
  const handles = $derived.by<HullHandle[]>(() => {
    const full = (db: number) => Math.abs(db) < 0.05;
    const out: HullHandle[] = [];
    for (const p of ons) {
      const g = gainOf(p.index);
      const { inner, startDb, endDb } = hullOfSpan(p, points);
      const a = shownOf(startDb, g);
      const b = shownOf(endDb, g);
      const next = inner[0] ? shownOf(inner[0].db, g) : b;
      const prev = inner.length ? shownOf(inner.at(-1)!.db, g) : a;
      const sKey = `s:${p.index}`;
      const eKey = `e:${p.index}`;
      out.push({ key: sKey, at: sec(p.from), db: a, edge: 'start', hidden: chosen !== sKey && full(a) && full(next) });
      out.push({ key: eKey, at: sec(p.to), db: b, edge: 'end', hidden: chosen !== eKey && full(b) && full(prev) });
    }
    points.forEach((q, i) => {
      const p = spanOf(q.at);
      if (p) out.push({ key: `p:${i}`, at: sec(q.at), db: shownOf(q.db, gainOf(p.index)) });
    });
    return out;
  });
  const clampDb = (db: number) => Math.min(24, Math.max(-120, tenth(db)));
  /** A control point moved to a time and a level as shown: an edge in level alone, silent at the foot; a point between its neighbours. */
  function hullMove(key: string, t: number, db: number) {
    const [kind, n] = key.split(':');
    const i = Number(n);
    if (kind === 's' || kind === 'e') return void (sections = setEdge(sections, i, kind === 's' ? 'start' : 'end', db === -Infinity ? SILENT : clampDb(db - gainOf(i))));
    const q = points[i];
    const p = q && spanOf(q.at);
    if (!q || !p) return;
    const lo = Math.max(p.from, points[i - 1]?.at ?? 0) + 1;
    const hi = Math.min(p.to - 1, points[i + 1]?.at ?? frames) - 1;
    const f = Math.min(hi, Math.max(lo, frameOf(t)));
    points = points.map((x, k) => (k === i ? { ...x, at: f, db: db === -Infinity ? -120 : clampDb(db - gainOf(p.index)) } : x));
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
    chooseHull(`p:${t.points.findIndex((p) => p.at === t.chosen)}`);
  }
  /** A control point chosen: its slice chosen with it, so its card shows its level. */
  function chooseHull(k: string | undefined) {
    chosen = k;
    if (!k) return;
    const [kind, n] = k.split(':');
    const f = kind === 'p' ? points[Number(n)]?.at : spans[Number(n)]?.from;
    const i = f === undefined ? -1 : ons.findIndex((q) => f >= q.from && f < q.to);
    if (i >= 0) selected = i;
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
    const rs = sliceRecipes(draft, sections, points, frames);
    const flatNow = rs.every((r) => !r.gain && !r.fadeIn && !r.fadeOut && !r.envelope?.length);
    if (!d || flatNow) return void (levelledTake = null);
    // its peaks made with it, so a long take draws from blocks as the take does (#27), not from a pass over every frame
    const t = setTimeout(
      () => {
        const mono = levelled(d.mono, rs);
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
    const k = ons.findIndex((q) => f >= q.from && f < q.to);
    // while it plays, a tap moves the playhead there: within what plays at once, on another slice by playing it from there
    if (at !== undefined && playback.playing(playKey)) {
      if (seek(t)) return void (k >= 0 && (selected = k));
      if (k >= 0) return hearSlice(k, sec(f - ons[k]!.from));
    }
    selected = k < 0 ? undefined : k;
  }
  const CURVE_NAMES: Record<Curve, string> = { linear: 'Linear', power: 'Equal power', exp: 'Exponential', log: 'Logarithmic', s: 'S-curve', hold: 'Hold' };
  const MARK_NAMES: Record<MarkerKind, string> = { peak: 'Peak', clip: 'Clipping', silence: 'Silence', onset: 'Hits', dc: 'DC offset' };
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
  /** A length as a card says it. */
  const lengthSaid = (f: number) => (f >= rate ? `${(f / rate).toFixed(2)} s` : `${Math.round((f / rate) * 1000)} ms`);

  // the playhead while something plays: where in this recording it is; from the tap that plays until the sound starts,
  // where it will start, so a tap is answered in the frame it lands in
  let at = $state<number | undefined>(undefined);
  let pendingAt = $state<number | undefined>(undefined);
  const headAt = $derived(at ?? pendingAt);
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
  const toFrames = (v: number) => Math.max(0, Math.round((v / 1000) * rate));
  const length = $derived(((end - start) / rate).toFixed(3));

  // --- the slices (decisions 082, 100 and 120): every section that is on a card, the one slice too ---
  /** Each card's recipe: the edit while one section is on, each slice's own while more are. */
  const recipes = $derived(chopped ? sliceRecipes(draft, sections, points, frames) : ons.length ? [edited] : []);
  /** The slices' stretches, frames. */
  const ranges = $derived(ons.map((p) => [p.from, p.to] as const));
  const rangesKey = $derived(`${sensitivity}:${ranges.map(([a, b]) => `${a}-${b}`).join(',')}`);
  /** What each slice is, measured once the marks rest a moment: its sound, its hits, where it sounds and whether its ends click. */
  interface Measured {
    readonly info?: SliceInfo | undefined;
    readonly hits: readonly number[];
    readonly sounding: readonly [number, number];
    readonly clicks: boolean;
  }
  let infos = $state.raw<{ key: string; list: Measured[] }>({ key: '', list: [] });
  $effect(() => {
    const key = rangesKey;
    const mono = decoded?.mono;
    const r = rate;
    const list = ranges;
    const s = sensitivity;
    // measured only while the sheet is open (the small editor shows no card), a slice a task so none holds the page up,
    // and none longer than 20 s, which the page's own features (measured in a worker) speak for
    if (!open || !mono || !list.length || infos.key === key) return;
    if (list.length > 128) return void (infos = { key, list: [] });
    const gap = Math.round(r * 0.03);
    const out: Measured[] = [];
    let timer = setTimeout(function next() {
      const [a, b] = list[out.length]!;
      const long = b - a > r * 20;
      out.push({
        info: long ? undefined : sliceInfo(mono, r, a, b),
        hits: long ? [] : onsets(mono, r, a, b, s).filter((f) => f > a + gap && f < b - gap),
        sounding: long ? [a, b] : soundingSpan(mono, r, a, b),
        clicks: Math.abs(mono[a] ?? 0) > 0.02 || Math.abs(mono[b - 1] ?? 0) > 0.02,
      });
      if (out.length < list.length) timer = setTimeout(next, 0);
      else infos = { key, list: out };
    }, 180);
    return () => clearTimeout(timer);
  });
  const measured = $derived(infos.key === rangesKey ? infos.list : []);
  /** The person's word on each section's slice, while the sections are as many as when it was said. */
  const edits = $derived(sliceEdits.count === sections.parts.length ? sliceEdits.list : []);
  function editSlice(i: number, patch: { name?: string; tags?: Set<string> }) {
    const k = ons[i]?.index;
    if (k === undefined) return;
    if (!chopped && patch.name !== undefined) title = patch.name;
    const list = sliceEdits.count === sections.parts.length ? [...sliceEdits.list] : [];
    list[k] = { ...list[k], ...patch };
    sliceEdits = { count: sections.parts.length, list };
  }
  /** What slices are named from: the recording's title, or the one slice's while it was renamed. */
  const base = $derived(title.trim() === `${page.title} edit` ? page.title : title.trim() || page.title);
  const madeNames = $derived(
    sliceTitles(
      base,
      ranges.map((_, i) => (smartNames ? measured[i]?.info : undefined)),
    ),
  );
  const legend = $derived(
    ons.map((p, i) => {
      const made = chopped ? madeNames[i]! : `${page.title} edit`;
      const info = measured[i]?.info;
      const e = edits[p.index];
      return {
        key: p.index,
        seconds: (p.to - p.from) / rate,
        made,
        name: chopped ? e?.name?.trim() || made : title,
        placeholder: made,
        info,
        tags: e?.tags ?? new Set((info?.tags ?? []).map((t) => t.tag).filter(ticked)),
      };
    }),
  );
  /** The slices Keep all makes: each its recipe, its title and its ticked tags. */
  const parts = $derived<NamedSlice[]>(legend.map((s, i) => ({ recipe: recipes[i]!, title: s.name, tags: [...s.tags] })));
  /** The strip's cells: each section, a slice numbered and named or dead. */
  const cells = $derived.by(() => {
    let n = 0;
    return spansSec.map((p) => (p.on ? { ...p, slice: ++n, ...(chopped ? { name: legend[n - 1]?.name } : {}) } : p));
  });
  $effect.pre(() => {
    if (selected !== undefined && selected >= ranges.length) selected = ranges.length ? ranges.length - 1 : undefined;
    if (moreFor !== undefined && moreFor >= ranges.length) moreFor = undefined;
  });
  /** The slice chosen, outlined on the pictures while there are more than one. */
  const selectedSpan = $derived(chopped && selected !== undefined ? ons[selected] : undefined);
  /** The card a step without a slice of its own acts on: the one chosen, else the first. */
  const current = $derived(selected ?? 0);
  // while it plays, the slice under the playhead is the one chosen, as the playhead crosses into it; chosen by hand
  // meanwhile, it stays until the playhead crosses into another
  let under_: number | undefined;
  $effect(() => {
    const f = at === undefined ? undefined : frameOf(at);
    const k = f === undefined ? -1 : ons.findIndex((q) => f >= q.from && f < q.to);
    if (k < 0 || k === under_) return void (under_ = k < 0 ? undefined : k);
    under_ = k;
    untrack(() => selected !== k && (selected = k));
  });
  /** Where each slice lies across the view, 0 to 1: its card leans under it. */
  const cardSpans = $derived(ons.map((p) => [(sec(p.from) - view[0]) / (view[1] - view[0]), (sec(p.to) - view[0]) / (view[1] - view[0])] as const));

  // the marks (decision 100): made on the time rail, by a card's chop, by C; each taken off by its ×
  /** A tap on the time rail (decision 110): a trim near the trim's ends, a chop between, as the level rail fades and ducks. */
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
  /** The trim kept with its outer edges and the first slice's own edits, no chop inside it. */
  function unchopped(): Sections {
    let s = trimmed(whole, frames, start, end);
    const k = s.parts.findIndex((p) => p.on);
    const [first, last] = [ons[0], ons.at(-1)];
    if (first?.startDb !== undefined) s = setEdge(s, k, 'start', first.startDb);
    if (last?.endDb !== undefined) s = setEdge(s, k, 'end', last.endDb);
    return first?.own ? withOwn(s, k, first.own) : s;
  }
  /** The trim kept, its inside chopped anew at frames, every section on, each chop at the hull's level there. */
  const rechop = (at: readonly number[]) => (sections = at.reduce((s, f) => addMark(s, frames, f, undefined, levelOf(f)), unchopped()));
  const atHits = () => decoded && rechop(onsets(decoded.mono, rate, start, end, sensitivity));
  /** One slice chopped at frames inside it, each new slice keeping its own edits. */
  function chopSlice(i: number, at: readonly number[]) {
    const p = ons[i];
    if (!p) return;
    sections = at.filter((f) => f > p.from && f < p.to).reduce((s, f) => addMark(s, frames, f, undefined, levelOf(f)), sections);
    selected = i;
  }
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
  /** One slice's silence before and after its sound left out: the trim while it is the only one, dead sections while more are. */
  function trimSilence(i: number) {
    const p = ons[i];
    if (!decoded || !p) return;
    const [a, b] = measured[i]?.sounding ?? soundingSpan(decoded.mono, rate, p.from, p.to);
    sections = chopped ? keepWithin(sections, frames, p.index, a, b) : trimmed(sections, frames, a, b);
  }
  /** Every chop taken off, the trim kept. */
  const clearChops = () => ((sections = unchopped()), (selected = undefined));
  /** A slice's own edits changed (decision 120). */
  const setOwn = (i: number, patch: Partial<Record<keyof SliceOwn, unknown>>) => {
    const p = ons[i];
    if (p) sections = withOwn(sections, p.index, patch);
  };
  /** Every slice's own edits changed alike. */
  const setEach = (patch: Partial<Record<keyof SliceOwn, unknown>>) => (sections = ons.reduce((s, p) => withOwn(s, p.index, patch), sections));
  /** A de-click: at least 2 ms in and 8 ms out. */
  const declick = $derived([Math.round(rate * 0.002), Math.round(rate * 0.008)] as const);
  /** One parameter of a slice's effect set, or taken off (`undefined`); the effect gone with its last. */
  function setEffect(i: number, key: string, value: number | undefined) {
    const own = ons[i]?.own;
    const { [key]: _, ...rest } = own?.effect ?? {};
    setOwn(i, { effect: effectClamped(value === undefined ? rest : { ...rest, [key]: value }) });
  }
  /** A fade made on a slice as the level rail's tap near its end makes one: its edge silent, its knee a tenth in, at most 50 ms. */
  function fadeSlice(i: number, side: 'start' | 'end') {
    const p = ons[i];
    if (!p) return;
    const k = Math.max(1, Math.min(Math.round((p.to - p.from) * 0.1), Math.round(rate * 0.05)));
    const t = hullTap(sections, points, frames, side === 'start' ? p.from + k : p.to - 1 - k);
    if (!t) return;
    sections = t.sections;
    points = t.points;
  }
  /** A slice's fade taken off: its edge back at the hull's level next to it, its knee let go. */
  function unfade(i: number, side: 'start' | 'end') {
    const p = ons[i];
    if (!p) return;
    const { inner } = hullOfSpan(p, points);
    const knee = side === 'start' ? inner[0] : inner.at(-1);
    sections = setEdge(sections, p.index, side, knee ? knee.db : 0);
    if (knee) points = points.filter((q) => q !== knee);
    setOwn(i, side === 'start' ? { fadeInCurve: undefined } : { fadeOutCurve: undefined });
  }
  /** Ready-made ways through: marks found and what each slice gets, in one. */
  const WORKFLOWS: readonly { id: string; label: string; run: () => void }[] = [
    { id: 'hits', label: 'At hits, normalise each', run: () => (atHits(), snapped(), setEach({ normalise: true, declick })) },
    { id: 'tight', label: 'At hits, silence dead', run: () => (atHits(), tightened(), setEach({ declick })) },
    { id: 'even16', label: '16 equal, de-clicked', run: () => (rechop(evenCuts(start, end, 16)), snapped(), setEach({ declick })) },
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
  /**
   * What plays made ready ahead of the tap (decision 120): each recipe rendered (an effect by cells) and decoded once,
   * kept by its recipe and rate while the page is open, so a tap plays it at once.
   */
  type Ready = AudioBuffer | { readonly problem: string };
  let prepared = new Map<string, Promise<Ready>>();
  /** What `prepared` has made, to play in the tap itself. */
  let ready = new Map<string, AudioBuffer>();
  /** Each recipe's head (decision 121), to play while its whole is made; `whole` when it is all there is. */
  let heads = new Map<string, { buffer: AudioBuffer; whole: boolean }>();
  $effect.pre(() => {
    void wav;
    void pageName;
    prepared = new Map();
    ready = new Map();
    heads = new Map();
  });
  /** The rate a recipe is heard at: the bounce's, so a resample is heard through its filter. */
  const heardRate = $derived((keep === 'bounce' && resampleTo) || rate);
  const keyOf = (recipe: Recipe) => `${heardRate}|${channels}|${recipeKey(recipe)}`;
  function prepare(recipe: Recipe): Promise<Ready> {
    const w = wav;
    if (!w) return Promise.resolve({ problem: 'The file is not read yet' });
    const to = heardRate;
    const key = keyOf(recipe);
    const had = prepared.get(key);
    if (had) return had;
    const multi = channels > 1;
    const [n, r, hash, store, into] = [frames, rate, page.hash, session.store, ready];
    const made: Promise<Ready> = (async () => {
      // a stereo file heard in stereo, as its bounce would be: folded or a side alone where the bounce says so
      const out = multi ? await bouncedThrough(w, recipe, to, 'float32') : await renderedThrough(w, recipe, { rate: to });
      if ('problem' in out) return out;
      const b = await bufferOf(out.wav);
      into.set(key, b);
      // a head only the whole could give kept for the next time this recording opens
      if (hash && store && !headRecipe(recipe, n, r) && b.duration > HEAD_SECONDS) {
        const k = Math.round(HEAD_SECONDS * b.sampleRate);
        const head = { channels: Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c).slice(0, k)), rate: b.sampleRate, whole: false };
        void keepHead(store, headPath(hash, recipe, to, multi), head).catch(() => undefined);
      }
      return b;
    })().catch((e: unknown) => ({ problem: e instanceof Error ? e.message : String(e) }));
    prepared.set(key, made);
    if (prepared.size > 32) {
      const first = prepared.keys().next().value!;
      prepared.delete(first);
      ready.delete(first);
    }
    return made;
  }
  /** A head as Web Audio plays it. */
  function bufferOfHead(h: Head): AudioBuffer {
    const b = output().context.createBuffer(h.channels.length, Math.max(1, h.channels[0]?.length ?? 1), h.rate);
    h.channels.forEach((c, i) => b.copyToChannel(c as Float32Array<ArrayBuffer>, i));
    return b;
  }
  /** A recipe's head: made from the channels read when the recipe allows, else the one kept when its whole was made. */
  async function headFor(recipe: Recipe): Promise<{ buffer: AudioBuffer; whole: boolean } | undefined> {
    const key = keyOf(recipe);
    const had = heads.get(key);
    if (had) return had;
    const d = decoded;
    if (!d) return undefined;
    const [into, to, multi, hash, store] = [heads, heardRate, channels > 1, page.hash, session.store];
    let h: Head | { problem: string } | undefined = headOf(d.channels, d.rate, recipe, to, multi);
    if (!h && hash && store) h = await keptHead(store, headPath(hash, recipe, to, multi));
    if (!h || 'problem' in h) return undefined;
    const made = { buffer: bufferOfHead(h), whole: h.whole };
    into.set(key, made);
    if (into.size > 64) into.delete(into.keys().next().value!);
    return made;
  }
  // every card's sound made ready a moment after the edit rests, one at a time, none longer than a minute, no effect
  // (cells renders those when asked)
  $effect(() => {
    const list = recipes;
    void heardRate;
    if (!open || !wav) return;
    const todo = list.filter((r) => !r.effect && (r.end ?? frames) - (r.start ?? 0) <= rate * 60).slice(0, 16);
    // the heads first, which are quick (or a kept one read), so any card plays at once; then the wholes
    const firsts = list.slice(0, 16);
    let timer = setTimeout(function next() {
      const h = firsts.shift();
      if (h) return void headFor(h).then(() => (timer = setTimeout(next, 0)));
      const r = todo.shift();
      if (!r) return;
      void prepare(r).then(() => (timer = setTimeout(next, 0)));
    }, 50);
    return () => clearTimeout(timer);
  });
  /** The card whose slice plays. */
  let playingCard = $state<number | undefined>(undefined);
  const playingNow = $derived(at !== undefined && playback.playing(playKey) ? playingCard : undefined);
  let hearing = 0;
  /** A recipe played from where it starts in the recording, from `offset` s into it when said; its playhead shown at once. */
  async function hear(recipe: Recipe, offset = 0) {
    if (!wav) return;
    const call = ++hearing;
    void output().context.resume(); // inside the tap, as a browser asks
    // where it plays from, read now: the page may be another by the time it is ready; reversed, it has no place in the recording's time
    const from = recipe.reverse ? Number.NaN : sec(recipe.start ?? 0);
    const said = { key: playKey, title: page.title, page: page.name, loop, offset };
    pendingAt = Number.isNaN(from) ? undefined : from + offset;
    // made already: at once
    const full = ready.get(keyOf(recipe));
    if (full) {
      playBuffer(full, from, said);
      pendingAt = undefined;
      return;
    }
    // its head at once, the whole made behind it (after this frame is painted) to take over where the head ends
    const head = await headFor(recipe);
    if (call !== hearing) return;
    if (head?.whole) {
      ready.set(keyOf(recipe), head.buffer);
      playBuffer(head.buffer, from, said);
      pendingAt = undefined;
      return;
    }
    if (head && offset < head.buffer.duration - 0.05) {
      const whole = new Promise<AudioBuffer | undefined>((resolve) =>
        setTimeout(
          () =>
            void prepare(recipe).then((b) => {
              if ('problem' in b) session.problems = [b.problem];
              resolve('problem' in b ? undefined : b);
            }),
          0,
        ),
      );
      const seconds = (Math.min(recipe.end ?? frames, frames) - (recipe.start ?? 0)) / rate;
      playHead(head.buffer, whole, seconds, from, said);
      pendingAt = undefined;
      return;
    }
    const slow = setTimeout(() => call === hearing && (rendering = true), 120);
    try {
      const b = await prepare(recipe);
      if (call !== hearing) return;
      if ('problem' in b) session.problems = [b.problem];
      else playBuffer(b, from, said);
    } finally {
      clearTimeout(slow);
      if (call === hearing) {
        rendering = false;
        pendingAt = undefined;
      }
    }
  }
  function hearSlice(i: number, offset = 0) {
    const r = recipes[i];
    if (!r) return;
    selected = i;
    playingCard = i;
    void hear(r, offset);
  }
  function halt() {
    hearing++;
    pendingAt = undefined;
    rendering = false;
    stop();
  }
  const zoomTo = (a: number, b: number) => {
    const pad = Math.round((b - a) * 0.05);
    view = [sec(Math.max(0, a - pad)), sec(Math.min(frames, b + pad))];
  };
  const zoomToSelection = () => {
    const r = selected !== undefined ? ranges[selected] : undefined;
    if (r && chopped) zoomTo(r[0], r[1]);
    else zoomTo(start, end);
  };
  const fit = () => (view = [0, sec(frames)]);
  const fitted = $derived(view[0] === 0 && view[1] === sec(frames));
  /** Whether the picture under the waveform shares its time, so the strip goes under both. */
  const timed = $derived(under === 'spectrogram' || under === 'scalogram' || (under === 'sides' && !!sidesTake));
  const pinching = $derived({ view: () => view, set: (v: [number, number]) => (view = v), duration: () => sec(frames), narrowest: () => 64 / rate });

  /** What New makes of a card: that slice alone, as a recipe beside it or bounced into a file, its name and ticked tags. */
  function makeNew(i: number = current) {
    const s = legend[i];
    const r = recipes[i];
    if (!s || !r || !canNew(i)) return;
    const t = s.name.trim();
    const tags = [...s.tags];
    open = false; // its toast and its Undo on the page
    if (keep === 'recipe') saveEdit(page, r, t, tags);
    else bounce(page, r, t, resampleTo || undefined, depth, tags);
    // (the edit kept as a page of its own: no longer an open change of this one's)
    if (!chopped) setTo(page.recipe);
  }
  const canNew = (i: number) => !session.busy && !!legend[i]?.name.trim() && (chopped || keep === 'bounce' || dirty);
  /** Every slice made at once, one change with one Undo. */
  function keepAll() {
    if (!chopped || session.busy) return;
    open = false;
    if (keep === 'recipe') chop(page, parts);
    else chopBounced(page, parts, resampleTo || undefined, depth);
  }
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

  /** What the draft does, in a few words: for the page's small editor. */
  const doing = $derived(
    [
      start > 0 || end < frames ? 'trimmed' : '',
      compiled.slices.some((p) => p.fadeIn || p.fadeOut) ? 'faded' : '',
      compiled.envelope.length ? 'shaped' : '',
      ons.some((p) => p.own?.gain) ? 'gain' : '',
      ons.some((p) => p.own?.reverse) ? 'reversed' : '',
      ons.some((p) => p.own?.normalise) ? 'normalised' : '',
      ...EFFECTS.filter((p) => ons.some((q) => q.own?.effect?.[p.key] !== undefined)).map((p) => p.label.toLowerCase()),
      chopped ? `${parts.length} slices` : '',
    ].filter(Boolean),
  );
  /** What New makes of a card, in words. */
  const makes = (i: number) =>
    keep === 'recipe'
      ? `${legend[i]?.name ?? 'a recording'} beside ${page.title}, its own recipe over this file`
      : `${legend[i]?.name ?? 'a recording'}, a file of its own${resampleTo ? ` at ${kHz(resampleTo)}` : ''}, ${DEPTHS[depth]}${outWord ? `, ${outWord}` : ''}`;
  const overwriteSays = $derived(
    keep === 'recipe' ? `${page.title}'s recipe replaced; its file as it is` : `${page.title}'s file replaced by the edit, ${DEPTHS[depth]}${outWord ? `, ${outWord}` : ''}`,
  );

  // --- each card's steps (decision 120) ---
  /** A step a slice takes, in the order its recipe applies it: what it is, how it stands, and whether it differs from what is kept. */
  interface Step {
    readonly key: string;
    readonly label: string;
    readonly value: string;
    readonly changed: boolean;
    readonly off?: () => void;
  }
  /** The steps of a card's slice. */
  function stepsOf(i: number): Step[] {
    const p = ons[i];
    const r = recipes[i];
    if (!p || !r) return [];
    const own = p.own ?? {};
    const hull = compiled.slices.find((q) => q.index === p.index);
    const { inner } = hullOfSpan(p, points);
    const one = !chopped;
    const ch = (k: string) => one && changed.has(k);
    const out: Step[] = [];
    if (channels > 1 && draft.channels !== undefined) out.push({ key: 'channels', label: 'Channels', value: outWord, changed: ch('channels'), off: () => setOut('keep') });
    if (chopped) out.push({ key: 'span', label: 'Slice', value: `${stamp(sec(p.from))} – ${stamp(sec(p.to))}`, changed: false });
    else if (p.from > 0 || p.to < frames || opened.has('trim'))
      out.push({
        key: 'span',
        label: 'Trim',
        value: `${stamp(sec(p.from))} – ${stamp(sec(p.to))}`,
        changed: ch('start') || ch('end'),
        off: () => ((sections = trimmed(sections, frames, 0, frames)), toggleOpened('trim', false)),
      });
    if (hull?.fadeIn) out.push({ key: 'fadeIn', label: 'Fade in', value: lengthSaid(hull.fadeIn), changed: ch('fadeIn') || ch('fadeInCurve'), off: () => unfade(i, 'start') });
    if (hull?.fadeOut) out.push({ key: 'fadeOut', label: 'Fade out', value: lengthSaid(hull.fadeOut), changed: ch('fadeOut') || ch('fadeOutCurve'), off: () => unfade(i, 'end') });
    const ownPoints = inner.filter((q) => !(p.startDb === SILENT && q === inner[0]) && !(p.endDb === SILENT && q === inner.at(-1)));
    const edgeLevels = [p.startDb, p.endDb].filter((d) => d !== undefined && d !== SILENT && d !== 0).length;
    if (ownPoints.length || edgeLevels)
      out.push({
        key: 'points',
        label: 'Shape',
        value: `${ownPoints.length + edgeLevels} point${ownPoints.length + edgeLevels === 1 ? '' : 's'}`,
        changed: ch('envelope'),
        off: () => {
          points = points.filter((q) => !ownPoints.includes(q));
          let s = sections;
          if (p.startDb !== SILENT) s = setEdge(s, p.index, 'start', 0);
          if (p.endDb !== SILENT) s = setEdge(s, p.index, 'end', 0);
          sections = s;
          chosen = undefined;
        },
      });
    if (own.declick) out.push({ key: 'declick', label: 'De-click', value: '2 ms in, 8 ms out', changed: false, off: () => setOwn(i, { declick: undefined }) });
    if (own.gain || opened.has(`gain:${p.index}`))
      out.push({
        key: 'gain',
        label: 'Gain',
        value: dbSaid(own.gain ?? 0),
        changed: ch('gain'),
        off: () => (setOwn(i, { gain: undefined }), toggleOpened(`gain:${p.index}`, false)),
      });
    if (own.reverse) out.push({ key: 'reverse', label: 'Reverse', value: 'back to front', changed: ch('reverse'), off: () => setOwn(i, { reverse: undefined }) });
    if (own.normalise) out.push({ key: 'normalise', label: 'Normalise', value: 'its peak to full', changed: ch('normalise'), off: () => setOwn(i, { normalise: undefined }) });
    for (const e of EFFECTS) {
      const v = own.effect?.[e.key];
      if (v !== undefined) out.push({ key: `effect.${e.key}`, label: e.label, value: shown(e, v), changed: ch(`effect.${e.key}`), off: () => setEffect(i, e.key, undefined) });
    }
    return out;
  }
  const toggleOpened = (k: string, on: boolean) => {
    const next = new Set(opened);
    if (on) next.add(k);
    else next.delete(k);
    opened = next;
  };
  /** A next step a card suggests: a pill. */
  interface Offer {
    readonly key: string;
    readonly label: string;
    readonly title: string;
    readonly run: () => void;
  }
  /** The next steps a slice's sound suggests: a chop at its hits or in half, its silence trimmed, fades, a de-click, normalised. */
  function offersOf(i: number): Offer[] {
    const p = ons[i];
    if (!p) return [];
    const m = measured[i];
    const own = p.own ?? {};
    const hull = compiled.slices.find((q) => q.index === p.index);
    const out: Offer[] = [];
    const n = p.to - p.from;
    const hits = m?.hits ?? [];
    if (hits.length && hits.length <= 15)
      out.push({
        key: 'chop',
        label: `Chop into ${hits.length + 1}`,
        title: `A chop ahead of each of its ${hits.length} hit${hits.length === 1 ? '' : 's'}`,
        run: () => chopSlice(i, hits),
      });
    else if (n > rate * 0.02) out.push({ key: 'chop', label: 'Chop in half', title: 'A chop in its middle', run: () => chopSlice(i, [p.from + Math.round(n / 2)]) });
    if (m) {
      const near = Math.round(rate * 0.01);
      const lead = m.sounding[0] - p.from > near;
      const tail = p.to - m.sounding[1] > near;
      const label = lead && tail ? 'Trim silence' : lead ? 'Trim silent start' : tail ? 'Trim silent end' : '';
      if (label) out.push({ key: 'trim', label, title: `From ${stamp(sec(m.sounding[0]))} to ${stamp(sec(m.sounding[1]))}, where it sounds`, run: () => trimSilence(i) });
    }
    if (!chopped && !(p.from > 0 || p.to < frames) && !opened.has('trim') && !out.some((o) => o.key === 'trim'))
      out.push({ key: 'trim', label: 'Trim', title: 'Its start and end, set by hand', run: () => (toggleOpened('trim', true), (editing = `${p.index}:span`)) });
    if (!hull?.fadeIn) out.push({ key: 'fadeIn', label: 'Fade in', title: 'From silence, a tenth of it in, at most 50 ms', run: () => fadeSlice(i, 'start') });
    if (!hull?.fadeOut) out.push({ key: 'fadeOut', label: 'Fade out', title: 'To silence, over its last tenth, at most 50 ms', run: () => fadeSlice(i, 'end') });
    if (m?.clicks && !own.declick && !hull?.fadeIn && !hull?.fadeOut)
      out.push({ key: 'declick', label: 'De-click', title: 'Its ends start and stop loud: a 2 ms fade in and an 8 ms fade out', run: () => setOwn(i, { declick }) });
    if (!own.normalise) {
      const peak = m?.info?.peakDb;
      const lift = peak !== undefined && peak < -1 && peak > -Infinity ? ` +${Math.round(-peak)} dB` : '';
      out.push({ key: 'normalise', label: `Normalise${lift}`, title: 'Its peak to full scale', run: () => setOwn(i, { normalise: true }) });
    }
    return out;
  }

  /** A command by name, from a key now, a MIDI binding later; a value 0 to 1 for a knob's. */
  function run(id: EditorCommandId, value?: number) {
    const v = Math.min(1, Math.max(0, value ?? 0));
    switch (id) {
      case 'play':
        return at !== undefined ? halt() : hearSlice(current);
      case 'original':
        return wav && void play(wav);
      case 'stop':
        return halt();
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
        return setOwn(current, { normalise: !ons[current]?.own?.normalise });
      case 'reverse':
        return setOwn(current, { reverse: !ons[current]?.own?.reverse });
      case 'new':
        return makeNew();
      case 'gain':
        return setOwn(current, { gain: Math.round((-24 + 36 * v) * 2) / 2 });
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
  /** A slice's start or end moved from its card: the trim's while it is the only one, else the mark there. */
  function moveEdge(p: SectionSpan, which: 'from' | 'to', f: number) {
    if (!chopped) {
      sections = which === 'from' ? trimmed(sections, frames, Math.min(f, end - 1), end) : trimmed(sections, frames, start, Math.min(frames, Math.max(f, start + 1)));
      return;
    }
    const k = sections.marks.indexOf(which === 'from' ? p.from : p.to);
    if (k >= 0) sections = moveMark(sections, frames, k, f);
  }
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
    <HullLayer {g} slices={hullSlices} envelope={hullEnvelope} {handles} {interactive} {chosen} onmove={hullMove} onrelease={tidy} onremove={hullRemove} onchoose={chooseHull} />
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
    <HullLayer {g} slices={hullSlices} envelope={hullEnvelope} dim />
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
        <Waveform take={shownTake!} playhead={headAt} {view} look={pictures.look} label="{page.title}'s waveform" overlay={peekEdit} onframe={waveDrawn} />
      </div>
      {#if under === 'spectrogram'}
        <div class="peek-graph">
          <Spectrograph take={take!} playhead={headAt} {view} look={pictures.look} colour={pictures.byPitch ? 'pitch' : 'ramp'} label="{page.title}'s spectrogram" />
        </div>
      {:else if under === 'scalogram'}
        <div class="peek-graph"><Scalogram take={take!} playhead={headAt} bind:view look={pictures.look} label="{page.title}'s scalogram" /></div>
      {/if}
    {/snippet}
    <div class="small-row cell-ui-row">
      <button class="primary" onclick={() => hearSlice(0)} disabled={rendering} aria-busy={rendering}>
        <Icon name="play" />{rendering ? 'Rendering…' : dirty ? 'The edit' : 'Play'}
      </button>
      <button onclick={halt} aria-label="Stop"><Icon name="stop" /></button>
      <button class="ghost icon" aria-label="Loop" aria-pressed={loop} onclick={() => setLoop(!loop)} title="Loop: what the editor plays comes round at its end">
        <Icon name="loop" />
      </button>
      <span class="num soft">{length} s{dirty || chopped ? ` · ${doing.join(', ')}` : ''}</span>
      <span data-grow></span>
      <button class="ghost" onclick={() => (open = true)}>Edit</button>
    </div>
    {#snippet head()}
      <!-- the sheet's one row of tools (decision 120): what it holds, the pictures' tools, what plays, and the keeping of every slice at once -->
      <div class="toolbar">
        <span class="num soft head-len">{length} s</span>
        {#if changes.length || chopped}
          <Pill title={changes.map((c) => `${c.label}: ${c.from} → ${c.to}`).join('\n') || 'What would be saved'}>
            {changes.length ? `${changes.length} change${changes.length === 1 ? '' : 's'}` : ''}{changes.length && chopped ? ' · ' : ''}{chopped ? `${parts.length} slices` : ''}
          </Pill>
          {#if changes.length}<button class="ghost icon" onclick={resetAll} aria-label="Reset every change" title="Every change put back as kept"><Icon name="undo" /></button>{/if}
        {:else}
          <Pill tone="off">Unchanged</Pill>
        {/if}
        <span class="sep"></span>
        <button class="ghost icon" onclick={fit} disabled={fitted} title="The whole recording (F)" aria-label="Fit"><Icon name="fit" /></button>
        <button class="ghost icon" onclick={zoomToSelection} title="Zoom to the selection, or the slice chosen (Z)" aria-label="Zoom to selection"><Icon name="zoom" /></button>
        <Popover label="Marks" class="ghost icon" width="16rem" title="What the waveform marks and how it is coloured">
          {#snippet button()}<Icon name="flag" />{/snippet}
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
          <Popover label="Channels" class="ghost icon" width="18rem" title={reading ? `Stereo: ${reading.why}` : 'Stereo'} bind:open={channelsOpen}>
            {#snippet button()}<Icon name="stereo" />{#if suggestion}<Dot tone="look" />{/if}{/snippet}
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
        <span class="sep"></span>
        {#if wav}<button class="ghost orig" onclick={() => play(wav)} disabled={!dirty && !chopped} title="The original, as kept (O)">Original</button>{/if}
        <button class="ghost icon" aria-label="Loop" aria-pressed={loop} onclick={() => setLoop(!loop)} title="Loop: what the editor plays comes round at its end">
          <Icon name="loop" />
        </button>
        <span class="keys">
          <Popover label="Keys" class="ghost icon" title="Keys">
            {#snippet button()}<Icon name="keyboard" />{/snippet}
            <KeyList keys={keysOf(EDITOR_COMMANDS)}>
              Tap the time rail near the trim's ends to trim, between them to chop; tap the level rail near a slice's ends for a fade, between them for a duck. Drag a slice's edges
              up or down on the waveform, to the foot for a fade, and its points anywhere; drag a mark's line anywhere along it. Tap a slice to choose it. Tap the strip under the
              pictures to turn a section on or off. Each mark and point has its ×; focused, Delete takes it off and the arrows move it. Each slice's card lists what it does, each
              step edited or taken off there, and offers what to do next.
            </KeyList>
          </Popover>
        </span>
        <a class="tune" href="#/settings/editor" title="What a page opens with, and how pictures look" aria-label="The editor's settings"><Icon name="settings" /></a>
        {#if chopped}
          <span class="all">
            <KeepButton
              disabled={session.busy}
              onclick={keepAll}
              title="Every slice made at once, {keep === 'recipe' ? 'each a recipe over this file' : 'each a file of its own'}: one Undo"
            >
              Keep all {parts.length}
            </KeepButton>
          </span>
        {/if}
      </div>
    {/snippet}
    {#snippet large()}
      <div class="editor sheet-editor" class:timed class:alone={under === 'none'}>
        <Sheet live={at !== undefined ? 'live' : 'rest'} label="The sample editor" share="var(--stage)">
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
                  onchoose={chooseHull}
                />
              </div>
              <div class="wave" use:pinch={pinching} onpointerdowncapture={pressed} onpointerupcapture={released}>
                {#if under === 'sides' && sidesTake}
                  <Waveform take={sidesTake} channel={0} playhead={headAt} bind:view look={pictures.look} label="{page.title}'s left" overlay={waveEdit} onframe={waveDrawn} />
                  <span class="side-name" aria-hidden="true">L</span>
                {:else}
                  <Waveform take={shownTake!} playhead={headAt} bind:view look={pictures.look} label="{page.title}'s waveform" overlay={waveEdit} onframe={waveDrawn} />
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
                  <Waveform take={sidesTake} channel={1} playhead={headAt} bind:view look={pictures.look} label="{page.title}'s right" overlay={underEdit} />
                  <span class="side-name" aria-hidden="true">R</span>
                </div>
              {:else if under === 'spectrogram'}
                <div class="graph" use:pinch={pinching} onpointerdowncapture={pressed} onpointerupcapture={released}>
                  <Spectrograph
                    take={take!}
                    playhead={headAt}
                    bind:view
                    look={pictures.look}
                    colour={pictures.byPitch ? 'pitch' : 'ramp'}
                    label="{page.title}'s spectrogram"
                    overlay={underEdit}
                  />
                </div>
              {:else if under === 'scalogram'}
                <div class="graph" use:pinch={pinching} onpointerdowncapture={pressed} onpointerupcapture={released}>
                  <Scalogram take={take!} playhead={headAt} bind:view look={pictures.look} label="{page.title}'s scalogram" overlay={underEdit} />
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
            {#if ranges.length}
              <SliceCards
                slices={legend}
                selected={chopped ? selected : 0}
                spans={cardSpans}
                playing={playingNow}
                onstop={halt}
                onplay={hearSlice}
                onchoose={(i) => (selected = i)}
                onname={(i, name) => editSlice(i, { name })}
                ontag={(i, t) => {
                  const tags = new Set(legend[i]!.tags);
                  if (!tags.delete(t)) tags.add(t);
                  editSlice(i, { tags });
                }}
                onoff={chopped
                  ? (i) => {
                      const k = ons[i]?.index;
                      if (k !== undefined) sections = toggle(sections, k);
                    }
                  : undefined}
                body={card}
                least={168}
                names={chopped ? undefined : [`${page.title} edit`, ...titles]}
              />
            {:else}
              <p class="soft note room-hint">Every section is dead: tap one on the strip under the pictures to make it a slice.</p>
            {/if}
          {/snippet}
        </Sheet>
      </div>
    {/snippet}
  </Expand>

  {#snippet card(i: number)}
    {@const p = ons[i]!}
    {@const own = p.own ?? {}}
    <div class="card-body">
      {#if moreFor === i}
        <!-- every step a slice can take, grouped, in place of its own (decision 120) -->
        <div class="more" role="group" aria-label="Every step for slice {i + 1}">
          <div class="more-head">
            <b>Every step</b>
            <button class="ghost done" onclick={() => (moreFor = undefined)}>Done</button>
          </div>
          <p class="group-name">Edit</p>
          <div class="chips">
            {#if !chopped}<button class="cell-ui-chip" onclick={() => (toggleOpened('trim', true), (editing = `${p.index}:span`), (moreFor = undefined))}>Trim</button>{/if}
            <button class="cell-ui-chip" onclick={() => trimSilence(i)}>Trim silence</button>
            <button class="cell-ui-chip" onclick={() => fadeSlice(i, 'start')}>Fade in</button>
            <button class="cell-ui-chip" onclick={() => fadeSlice(i, 'end')}>Fade out</button>
            <button class="cell-ui-chip" aria-pressed={!!own.declick} onclick={() => setOwn(i, { declick: own.declick ? undefined : declick })}>De-click</button>
            <button class="cell-ui-chip" aria-pressed={!!own.gain || opened.has(`gain:${p.index}`)} onclick={() => toggleOpened(`gain:${p.index}`, true)}>Gain</button>
            <button class="cell-ui-chip" aria-pressed={!!own.reverse} onclick={() => setOwn(i, { reverse: !own.reverse })} title="R">Reverse</button>
            <button class="cell-ui-chip" aria-pressed={!!own.normalise} onclick={() => setOwn(i, { normalise: !own.normalise })} title="N">Normalise</button>
          </div>
          <p class="group-name">Chop</p>
          <div class="chips">
            {#each [2, 3, 4, 8, 16] as n (n)}<button class="cell-ui-chip" onclick={() => chopSlice(i, evenCuts(p.from, p.to, n))} title="{n} equal slices of it">
                ÷{n}
              </button>{/each}
            <button class="cell-ui-chip" onclick={() => decoded && chopSlice(i, onsets(decoded.mono, rate, p.from, p.to, sensitivity))} title="A chop ahead of each of its hits">
              At hits
            </button>
            <span class="sens" title="Sensitivity: how small a rise counts as a hit">
              <Slider min={0} max={1} step="0.05" bind:value={sensitivity} aria-label="Sensitivity" />
            </span>
          </div>
          <div class="chips">
            {#if chopped}<button class="cell-ui-chip" onclick={clearChops} title="Every chop taken off, the trim kept">Join all</button>{/if}
            <button class="cell-ui-chip" disabled={!sections.marks.length} onclick={snapped} title="Each mark moved to the nearest zero crossing, so no slice clicks">
              Snap marks to zero
            </button>
            <button class="cell-ui-chip" onclick={tightened} title="The silence before and after each slice's sound made dead">Silence dead</button>
          </div>
          <div class="chips">
            {#each WORKFLOWS as w (w.id)}<button class="cell-ui-chip" onclick={w.run}>{w.label}</button>{/each}
          </div>
          {#if chopped}
            <p class="group-name">Every slice</p>
            <div class="chips">
              <button class="cell-ui-chip" onclick={() => setEach({ normalise: true })}>Normalise each</button>
              <button class="cell-ui-chip" onclick={() => setEach({ declick })}>De-click each</button>
              <button
                class="cell-ui-chip"
                aria-pressed={smartNames}
                onclick={() => (smartNames = !smartNames)}
                title="Each named from its sound (kick, hat, a note), or numbered alone"
              >
                Name by sound
              </button>
            </div>
          {/if}
          <p class="group-name">Effect <span class="soft">rendered by cells</span></p>
          <div class="chips">
            {#each EFFECTS as e (e.key)}
              {@const v = own.effect?.[e.key]}
              <button class="cell-ui-chip" aria-pressed={v !== undefined} onclick={() => setEffect(i, e.key, v === undefined ? e.start : undefined)}>{e.label}</button>
            {/each}
          </div>
          <p class="group-name">Kept as</p>
          <div class="params cell-ui-grid">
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
          </div>
        </div>
      {:else}
        <ol class="steps" aria-label="What slice {i + 1} does">
          {#each stepsOf(i) as s (s.key)}
            {@const folds = s.key === 'span' || s.key === 'fadeIn' || s.key === 'fadeOut' || s.key === 'channels'}
            {@const unfolded = editing === `${p.index}:${s.key}`}
            <li class="step" class:changed={s.changed}>
              <div class="step-head">
                {#if folds}
                  <button
                    class="ghost fold"
                    aria-expanded={unfolded}
                    onclick={() => (editing = unfolded ? undefined : `${p.index}:${s.key}`)}
                    title={unfolded ? 'Fold it' : 'Set it'}
                  >
                    <span class="step-name">{s.label}</span>
                    <span class="step-value num soft">{s.value}</span>
                  </button>
                {:else}
                  <span class="step-name">{s.label}</span>
                  <span class="step-value num soft">{s.value}</span>
                {/if}
                {#if s.off}<button class="ghost x" onclick={s.off} aria-label="Take {s.label} off slice {i + 1}" title="Take it off"><Icon name="close" /></button>{/if}
              </div>
              {#if folds && !unfolded}
                <!-- folded: its name and value alone -->
              {:else if s.key === 'span'}
                <div class="step-edit two">
                  <NumberField label="Start ms" min={0} step={0.1} value={ms(p.from)} onchange={(v) => moveEdge(p, 'from', toFrames(v))} />
                  <NumberField label="End ms" min={0} step={0.1} value={ms(p.to)} onchange={(v) => moveEdge(p, 'to', toFrames(v))} />
                </div>
              {:else if s.key === 'fadeIn' || s.key === 'fadeOut'}
                {@const k = s.key === 'fadeIn' ? 'fadeInCurve' : 'fadeOutCurve'}
                <div class="step-edit">
                  <select
                    aria-label="{s.label} curve"
                    value={own[k] ?? 'linear'}
                    onchange={(e) => setOwn(i, { [k]: e.currentTarget.value === 'linear' ? undefined : e.currentTarget.value })}
                  >
                    {#each CURVES as c (c)}<option value={c}>{CURVE_NAMES[c]}</option>{/each}
                  </select>
                </div>
              {:else if s.key === 'points'}
                <div class="step-edit">
                  {#if point !== undefined && points[point] && spanOf(points[point]!.at)?.index === p.index}
                    {@const q = points[point]!}
                    {@const k = point}
                    <NumberField
                      label="Point dB"
                      min={-120}
                      max={24}
                      step={0.5}
                      value={tenth(q.db + (own.gain ?? 0))}
                      onchange={(v) => (points = points.map((x, j) => (j === k ? { ...x, db: clampDb(v - (own.gain ?? 0)) } : x)))}
                    />
                    <select
                      aria-label="The curve to this point"
                      value={q.curve ?? 'linear'}
                      onchange={(e) => {
                        const c = e.currentTarget.value as Curve;
                        points = points.map((x, j) => (j === k ? { at: x.at, db: x.db, ...(c !== 'linear' ? { curve: c } : {}) } : x));
                      }}
                    >
                      {#each CURVES as c (c)}<option value={c}>{CURVE_NAMES[c]}</option>{/each}
                    </select>
                  {:else if chosenEdge && chosenEdge.index === p.index}
                    {@const e = chosenEdge}
                    {@const db = sections.parts[e.index]![e.which === 'start' ? 'startDb' : 'endDb'] ?? 0}
                    <NumberField
                      label="{e.which === 'start' ? 'Start' : 'End'} dB, −120 silent"
                      min={-120}
                      max={24}
                      step={0.5}
                      value={db === SILENT ? -120 : tenth(db + (own.gain ?? 0))}
                      onchange={(v) => (sections = setEdge(sections, e.index, e.which, v <= -120 ? SILENT : clampDb(v - (own.gain ?? 0))))}
                    />
                  {:else}
                    <span class="soft note">A point on the waveform, chosen, is set here.</span>
                  {/if}
                </div>
              {:else if s.key === 'gain'}
                <div class="step-edit">
                  <Slider
                    min={-24}
                    max={12}
                    step="0.5"
                    value={own.gain ?? 0}
                    oninput={(v) => setOwn(i, { gain: v })}
                    ondblclick={() => setOwn(i, { gain: undefined })}
                    aria-label="Slice {i + 1}'s gain"
                  />
                </div>
              {:else if s.key.startsWith('effect.')}
                {@const e = EFFECTS.find((x) => `effect.${x.key}` === s.key)!}
                {@const v = own.effect?.[e.key] ?? e.start}
                <div class="step-edit">
                  {#if e.unit === 'Hz'}
                    <Slider min={0} max={1000} step="1" value={logOf(e, v)} oninput={(x) => setEffect(i, e.key, ofLog(e, x))} aria-label={e.label} />
                  {:else}
                    <Slider min={e.min} max={e.max} step={String(e.step)} value={v} oninput={(x) => setEffect(i, e.key, x)} aria-label={e.label} />
                  {/if}
                </div>
              {:else if s.key === 'channels'}
                <div class="step-edit">
                  <select value={outKey} onchange={(e) => setOut(e.currentTarget.value)} aria-label="Channels of every slice">
                    {#each outs as [o, name] (o)}<option value={o}>{name}</option>{/each}
                  </select>
                </div>
              {/if}
            </li>
          {:else}
            <li class="soft note none">{chopped ? 'Its stretch as it is.' : 'As it was recorded: nothing changed yet.'}</li>
          {/each}
        </ol>
        <div class="offers" role="group" aria-label="Next for slice {i + 1}">
          {#each offersOf(i) as o (o.key)}<button class="cell-ui-chip offer" onclick={o.run} title={o.title}>{o.label}</button>{/each}
          <button class="cell-ui-chip offer more-button" onclick={() => (moreFor = i)} aria-label="More for slice {i + 1}" title="Every step, grouped">… More</button>
        </div>
      {/if}
      <!-- how it is kept: as a recipe or a file, New, and Overwrite while it is the only slice -->
      <div class="out">
        {#if chopped}
          <button
            class="ghost kept"
            onclick={() => (keep = keep === 'recipe' ? 'bounce' : 'recipe')}
            aria-label="Kept as a {keep === 'recipe' ? 'recipe' : 'file'}: switch"
            title="Kept as a recipe over this file, or bounced into a file of its own, for every slice"
          >
            {keep === 'recipe' ? 'Recipe' : 'Bounce'}<Icon name="sync" />
          </button>
        {:else}
          <Segmented
            label="Kept as"
            bind:value={keep}
            options={[
              { value: 'recipe', label: 'Recipe', title: 'Kept as a recipe over this file' },
              { value: 'bounce', label: 'Bounce', title: 'Made into a file' },
            ]}
          />
        {/if}
        {#if keep === 'bounce'}
          <button class="ghost opts num" onclick={() => (moreFor = i)} title="The bounce's rate, depth and channels">
            {kHz(resampleTo || rate)} · {depth === 'float32' ? '32f' : depth === 'pcm24' ? '24' : '16'}
          </button>
        {/if}
        <span data-grow></span>
        <span class="new"><KeepButton disabled={!canNew(i)} onclick={() => makeNew(i)} title="New: {makes(i)} (Ctrl Enter)">New</KeepButton></span>
        {#if !chopped}
          <span class="overwrite">
            <KeepButton tone={keep === 'recipe' ? 'change' : 'danger'} disabled={session.busy || !overwrites} onclick={overwrite} title={overwriteSays}>
              {keep === 'recipe' ? 'Overwrite' : 'Overwrite the file'}
            </KeepButton>
          </span>
        {/if}
      </div>
    </div>
  {/snippet}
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

  /* large in its sheet (decisions 082, 092 and 120): the pictures a fixed share of it, the waveform between a quarter and
     a third of the sheet, the slice cards taking the rest */
  .sheet-editor {
    --rail: 22px;
    --time: 28px;
    --cells: 26px;
    --wave: clamp(7rem, 31cqh, 22rem);
    --under: clamp(3.5rem, 13cqh, 9rem);
    --stage: calc(var(--rail) + var(--wave) + var(--time) + var(--cells) + var(--under) + 2px);
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    container-type: size;
  }
  .sheet-editor.alone {
    --under: 0px;
  }
  .sheet-editor:not(.timed):not(.alone) {
    --under: clamp(5rem, 18cqh, 12rem);
  }
  @media (pointer: coarse) {
    .sheet-editor {
      --rail: 30px;
      --time: 36px;
      --cells: 34px;
    }
  }
  /* the sheet's head: its one row of tools */
  .toolbar {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 0.15rem;
    overflow-x: auto;
    scrollbar-width: none;
  }
  .toolbar > :global(*) {
    flex: none;
  }
  .toolbar :global(button.icon),
  .toolbar :global(.trigger.icon) {
    padding: 0;
    min-width: var(--ctl);
  }
  .sep {
    width: 1px;
    align-self: stretch;
    margin: 0.4rem 0.35rem;
    background: var(--line);
  }
  .orig {
    padding: 0 0.6rem;
  }
  .all {
    margin-left: 0.4rem;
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
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-rows: var(--rail) minmax(0, 1fr) var(--time) var(--cells) var(--under);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    overflow: hidden;
  }
  .pics.timed {
    grid-template-rows: var(--rail) minmax(0, 1fr) var(--time) var(--under) var(--cells);
  }
  .pics.alone {
    grid-template-rows: var(--rail) minmax(0, 1fr) var(--time) var(--cells);
  }
  .rail-row {
    min-height: 0;
    position: relative;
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

  .params {
    --lay-min: 8.5rem;
    --lay-gap: var(--cell-ui-space-3) var(--cell-ui-space-5);
    align-items: start;
  }
  .room-hint {
    padding: 0.5rem 0.2rem;
  }

  /* a card's body (decision 120): what it does, step by step; what it might do next; how it is kept, at its foot */
  .card-body {
    min-height: 100%;
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }
  .steps {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(14rem, 100%), 1fr));
    gap: 0.3rem 0.8rem;
  }
  .step {
    position: relative;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    padding: 0.25rem 0 0.3rem 0.55rem;
    border-left: 2px solid var(--line-strong);
  }
  .step.changed {
    border-left-color: var(--accent);
  }
  .step-head {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 1.6rem;
    font-size: 0.8rem;
  }
  .step-name {
    font-weight: 600;
  }
  .step-value {
    font-size: 0.75rem;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .fold {
    flex: 1;
    min-width: 0;
    min-height: 1.6rem;
    padding: 0;
    gap: 0.5rem;
    justify-content: flex-start;
    border: 0;
    background: transparent;
    font: inherit;
    font-size: 0.8rem;
  }
  .fold:hover .step-value {
    color: var(--text);
  }
  .step .x {
    margin-left: auto;
    min-height: 1.6rem;
    min-width: 1.8rem;
    padding: 0;
    color: var(--soft);
  }
  .step-edit {
    display: flex;
    gap: 0.4rem;
    align-items: center;
    min-width: 0;
  }
  .step-edit > :global(*) {
    flex: 1;
    min-width: 0;
  }
  .step-edit.two :global(input) {
    width: 100%;
  }
  .none {
    padding: 0.2rem 0;
  }
  .offers,
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
    align-items: center;
  }
  .offer {
    min-height: var(--cell-ui-ctl-s, 2rem);
  }
  .more-button {
    color: var(--soft);
  }
  .more {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }
  .more-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 0.85rem;
  }
  .done {
    min-height: 1.8rem;
  }
  .group-name {
    margin: 0.2rem 0 0;
    font-size: 0.72rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--soft);
  }
  .group-name .soft {
    text-transform: none;
    letter-spacing: 0;
    font-weight: 400;
  }
  .out {
    position: sticky;
    bottom: -0.45rem;
    margin: auto -0.45rem -0.45rem;
    padding: 0.4rem 0.45rem;
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    align-items: center;
    border-top: 1px solid var(--line);
    background: var(--raise);
  }
  .kept {
    gap: 0.3rem;
    padding: 0 0.5rem;
    font-size: 0.78rem;
  }
  .out .opts {
    font-size: 0.75rem;
    padding: 0 0.5rem;
  }
  .sens {
    display: inline-flex;
    align-items: center;
  }
  .sens :global(input) {
    width: 6rem;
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

  @media (max-width: 1100px) {
    .orig,
    .head-len {
      display: none;
    }
  }
  @media (max-width: 640px) {
    .keys,
    .tune {
      display: none;
    }
    .sheet-editor :global(.cell-ui-count) {
      display: none;
    }
    .figure-controls {
      min-width: 0;
    }
  }
</style>
