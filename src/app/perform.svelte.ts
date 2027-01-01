// A score performed (decision 069), the one way a score is played: each of its parts (a track's notes on a channel) on
// as many voices as the person gives it (a device's voice, an instrument of cells', this browser), each voice moved by
// semitones of its own, the whole moved, at a tempo and a swing, looping or not; started on one clock as the app's one
// playback (decision 067), cells' voices live on its shell, a score of cells from its own text (decision 154). What a score's page was last performed as is kept in this
// browser; a performance worth keeping is a page of its own, engine `perform`, kept and sent like a mixer's preset.
import {
  accompanied,
  groupOfPage,
  groupValues,
  isAudioFeature,
  crossingsOf,
  engineOfFeature,
  liveColumnsOf,
  liveEntriesOf,
  isHost,
  takesChannel,
  groupsAround,
  groupsInward,
  mixEffectsOf,
  mixGroupsOf,
  mixShape,
  mixed,
  notesForVoice,
  sendsOf,
  stripName,
  WITH_SETUP_TAG,
  forVoice,
  freeName,
  freeTitle,
  notesOfPart,
  partVoice,
  performanceFrontmatter,
  performanceOf,
  plainPerformance,
  scorePartsOf,
  secondsAt,
  swing,
  slug,
  writePage,
  isItem,
  PEAK_BLOCK,
  peaksOfWav,
  samplePages,
  isPerformancePage,
  performanceParameters,
  type LibraryPage,
  PERFORMANCE_TAG,
  type ItemPage,
  type MidiFile,
  type Performance,
  type ScorePart,
  type Sweep,
  type Voicing,
  type YamlValue,
  audioPartsOf,
  barSecondsOf,
  disruptionOf,
  type ChangeKind,
  type Disruption,
  type LiveFacts,
} from '../core';
import { headFor, headsOf, knobCellOf, tempoOf, voiceLine, type CellsPerformance, type CellsVoice } from '../core/cells/perform';
import { SWUNG, withSwing, type CellsPlayer } from '../core/cells/player';
import { chainPlaying, chainTexts, laneOf, playChain, type Lane, type PlayedSends, type PlayedStrip, type SendInto } from './audio-chain';
import { meterPast, startAudioParts, startGroup, type AudioParts, type MixInto, type PlayedGroup } from './audio-parts.svelte';
import { heardOn } from './play-outputs';
import { endlessText, paramsOf, partNames, textKnobCell, textPiece, type TextPart } from '../core/cells/score-text';
import { knobTakesOf, sweepsOf, sweptPiece } from '../core/cells/sweeps';
import { startAt } from '../core/perform/from';
import { eventsOfVoicing, rigOf, type RigKnows } from '../core/perform/rig';
import { pagesResolver, throughPage } from '../core/cells/cells';
import { knobMessages } from '../core/perform/device-knobs';
import { changesPatch, partControls, type PartControl } from '../core/perform/score-controls';
import { differenceDb, LIVE_CHUNK, movesTold, type Take, type TakeMove } from '../core/cells/take';
import { readWav, voiceTap, writeWav, type ThroughForm } from '@yggi/cells';
import { instrumentOf, instrumentText } from '../core/cells/through';
import { patternOf } from '../core/cells/sequencer';
import { ARRANGE_FEATURE } from '../core/events/arrange';
import { TRANSPOSE_PAGE } from '../core/format/play';
import { panelOfPage, performOf, replayOf, type Sounds } from '../web/cells/client';
import type { ShellHeardOnset } from '@yggi/cells/web';
import { LIT_S } from '../core/perform/inside';
import { playLive, type LivePiece } from '../web/cells/live';
import { sha256 } from '../web/codec';
import { dropTake, readTake } from '../web/recorder/capture';
import { recordOutput, type OutputRecording } from '../web/recorder/output';
import { keepPeaks } from '../web/peaks';
import { output as audioOutput } from './audio';
import { clocks, scoreBpm } from './clock.svelte';
import { keep, type Plan } from './changes.svelte';
import { soundsFor } from './cells-sounds';
import { keepJson, keptJson } from './kept';
import { playback } from './playback.svelte';
import { playParts, timed, timedControls, type Part, type TransposeMode } from './player';
import { everyPage, pageNamed } from './remotes.svelte';
import { isEventProcessor, isPerformable, midiOf, movedBy, processorText, throughFeatures } from './auditions.svelte';
import { besideText, takenOn } from './pieces.svelte';
import { partInputs } from './part-inputs.svelte';
import { HOST_PAGE } from './host-page';
import { devices } from './devices.svelte';
import { along, type Chains } from './chains.svelte';
import { route } from './route.svelte';
import { notify } from './notify.svelte';
import { now, session } from './session.svelte';
import { chosen, targets as declared, type AuditionTarget } from './targets.svelte';

/** The voice a part is first given: an instrument named for its range of the kind last chosen, else the target last chosen for drums or for pitches. */
export function voiceFor(part: ScorePart, list: readonly AuditionTarget[] = declared()): AuditionTarget | undefined {
  const first = chosen.for(part.drums, list);
  // (below E3 a bass, from C4 a lead, between a pad)
  const words = part.drums ? [] : part.range[1] < 52 ? [/bass/i] : part.range[0] >= 60 ? [/lead/i, /keys/i] : [/pad/i, /keys/i, /chord/i];
  const fits = list.filter((t) => t.kind === first?.kind && t.role === 'pitched');
  return words.map((w) => fits.find((t) => w.test(t.label))).find(Boolean) ?? first;
}

/** The targets that fit a part, best first: of drums those that play drums; else those named for its range (a bass below E3, a lead or keys from C4, a pad between), then the rest that play pitches of the same kind as its first voice. */
export function suggestionsFor(part: ScorePart, list: readonly AuditionTarget[] = declared()): AuditionTarget[] {
  if (part.drums) return list.filter((t) => t.role === 'drums').slice(0, 6);
  const words = part.range[1] < 52 ? ['bass'] : part.range[0] >= 60 ? ['lead', 'keys'] : ['pad', 'keys'];
  const named = (t: AuditionTarget) => words.some((w) => (t.tags ?? []).includes(w) || new RegExp(w, 'i').test(t.label));
  return list.filter((t) => t.role === 'pitched' && named(t)).slice(0, 6);
}

/** Every part on the voice first given it, `first` where it names one. */
export const defaultPerformance = (
  parts: readonly ScorePart[],
  list: readonly AuditionTarget[] = declared(),
  first: (part: ScorePart) => AuditionTarget | undefined = () => undefined,
): Performance =>
  plainPerformance(
    parts.flatMap((p) => {
      const to = first(p) ?? voiceFor(p, list);
      return to ? [{ part: p.id, to: to.id }] : [];
    }),
  );

/** Every part on one voice (an audition: a score heard on the voice its page is). */
export const allOn = (parts: readonly ScorePart[], to: AuditionTarget, transpose = 0): Performance => ({
  ...plainPerformance(parts.map((p) => ({ part: p.id, to: to.id }))),
  transpose,
});

const KEY = (page: string) => `performance:${page}`;

/** What a score's page was last performed as in this browser, its voices still declared; else a performance kept of it whose voices all are (a cells piece's, on the instruments it takes); else each part on its first voice. */
export function lastPerformance(page: string, parts: readonly ScorePart[], list: readonly AuditionTarget[] = declared()): Performance {
  const kept = keptJson(KEY(page));
  if (kept && typeof kept === 'object') {
    const p = performanceOf({ parameters: kept as Record<string, unknown> });
    const ids = new Set(parts.map((x) => x.id));
    const voicings = p.voicings.filter((v) => ids.has(v.part));
    if (voicings.length || p.voicings.length === 0) return { ...p, voicings };
  }
  return pageDefault(page, parts, list);
}

/**
 * What a score's page starts its play as, nothing changed here: a performance kept of it, every voice of it declared
 * here (a cells piece's on the instruments it takes, decision 140), else each part on the instrument a piece's own text
 * takes for it where that is here (#520), else on its suggested voice.
 */
export function pageDefault(page: string, parts: readonly ScorePart[], list: readonly AuditionTarget[] = declared()): Performance {
  const ids = new Set(list.map((t) => t.id));
  const own = performancesOf(page)
    .map((x) => performanceOf(x.meta))
    .find((x) => x.voicings.length && x.voicings.every((v) => ids.has(v.to)));
  // (a score loops by default, as cells loops a piece; the Loop toggle lets it end after its lap, decision 190)
  return own ?? { ...defaultPerformance(parts, list, (part) => takenOn(page, part, list)), loop: true };
}

export const keepPerformance = (page: string, p: Performance): void => keepJson(KEY(page), performanceParameters(p));

/** The performances kept of a score, by title. */
export const performancesOf = (score: string): LibraryPage[] =>
  everyPage()
    .filter((p) => isPerformancePage(p))
    .filter((p) => !!p.source && 'page' in p.source && p.source.page === score)
    .sort((a, b) => a.title.localeCompare(b.title));

/** Where a performance of a score is kept and what is written there: a page beside the score's processors. */
export function performancePlan(score: ItemPage, p: Performance, title: string, tags: readonly string[] = []): { readonly at: string; readonly plan: Plan } {
  const name = freeTitle(title.trim() || `${score.title}, performed`, 'processors/performances/', session.library?.pages.values() ?? []);
  const at = freeName(`processors/performances/${slug(name, 'performance')}`, (n) => !!session.library?.pages.has(n));
  return {
    at,
    plan: {
      say: `Kept ${name}: ${p.voicings.length} voice${p.voicings.length === 1 ? '' : 's'} over ${score.title}.`,
      creates: [`${at}.md`],
      write: [
        {
          path: `${at}.md`,
          data: writePage({
            frontmatter: performanceFrontmatter(name, now(), score.name, p, tags, session.layered ? 'layer' : 'play'),
            body: `\nHow [[${score.name}]] is performed: each part on its voices.\n`,
          }),
        },
      ],
    },
  };
}

/** A performance kept as a page beside the score's processors; its page's name. */
export async function savePerformance(score: ItemPage, p: Performance, title: string, tags: readonly string[] = []): Promise<string | undefined> {
  let at: string | undefined;
  await session.task('Keeping a performance…', async () => {
    const made = performancePlan(score, p, title, tags);
    at = made.at;
    await keep(made.plan);
  });
  return at;
}

/** The play kept in a setup to start with it (decision 184): the latest tagged `with-setup` that names it, its score here. */
export function setupPlay(setup: string): LibraryPage | undefined {
  return everyPage()
    .filter((p) => isPerformancePage(p) && p.tags.includes(WITH_SETUP_TAG) && performanceOf(p.meta).setup === setup)
    .sort((a, b) => String(b.meta.added ?? '').localeCompare(String(a.meta.added ?? '')))[0];
}

/**
 * The play kept in a setup started, as the person runs the app on it (#350 step 8): as its page plays it, the app's one
 * playback the bar shows and stops; nothing where none is kept in it. Its title, where one starts.
 */
export async function startSetupPlay(setup: string): Promise<string | undefined> {
  const kept = setupPlay(setup);
  const source = kept?.source && 'page' in kept.source ? pageNamed(kept.source.page) : undefined;
  if (!kept || !source || !isPerformable(source)) return undefined;
  const file = await midiOf(source);
  await perform(file, performanceOf(kept.meta), { key: `performance:${kept.name}`, title: kept.title, page: kept.name });
  return kept.title;
}

/** A kept performance changed to this one, its title and its page's prose kept. */
export async function updatePerformance(page: LibraryPage, score: string, p: Performance): Promise<boolean> {
  const added = typeof page.meta.added === 'string' ? page.meta.added : now();
  return session.task('Keeping the performance…', async () => {
    await keep({
      say: `${page.title} kept as it plays now.`,
      write: [
        {
          path: `${page.name}.md`,
          data: writePage({
            frontmatter: {
              ...withoutVersion7(page.meta as Record<string, YamlValue>),
              ...performanceFrontmatter(page.title, added, score, p, [], session.layered || page.meta.kind === 'layer' ? 'layer' : 'play'),
              tags: [...page.tags],
            },
            body: page.body,
          }),
        },
      ],
    });
  });
}

/** A performance's page's other keys, less what version 7 kept and a play holds otherwise (decision 184). */
const withoutVersion7 = (meta: Record<string, YamlValue>): Record<string, YamlValue> =>
  Object.fromEntries(Object.entries(meta).filter(([k]) => !['engine', 'stream', 'parameters'].includes(k)));

export const openPerformance = (name: string): void => route.go('processors', name);

/** Where a score's length lies, in seconds: its end, at the tempo given. */
const lengthOf = (file: MidiFile, tempo = 1): number => secondsAt(file, file.end) / tempo;

/** A part's notes alone, as a file of their own. */
const partFile = (file: MidiFile, part: ScorePart): MidiFile => ({ ...file, notes: notesOfPart(file.notes, part) });

/** Says where a performance is heard, for the transport. */
function where(used: readonly AuditionTarget[]): string {
  const places = [...new Set(used.map((t) => (t.kind === 'browser' ? 'this browser' : t.kind === 'cells' ? `${t.label}` : `${t.group} ${t.label}`)))];
  return places.length <= 2 ? places.join(' and ') : `${places.length} voices`;
}

/** A performance's voices on instruments of cells, as cells takes them (decision 105): each part moved, on its instrument's id, a kit's parts its drums. */
interface CellsVoicing {
  readonly voices: CellsVoice[];
  /** Each voice's place among the performance's voicings, and whether its instrument plays recordings. */
  readonly of: number[];
  readonly pages: { name: string; text: string }[];
  readonly sounds: Record<string, Uint8Array>;
  readonly problems: string[];
}

async function cellsVoice(into: CellsVoicing, at: number, target: AuditionTarget, f: MidiFile, v: Voicing, part: ScorePart): Promise<void> {
  const { knobs, sweeps } = v;
  const text = await target.cells!();
  const instrument = instrumentOf(text);
  if (!instrument) return void into.problems.push(`${target.label} names no instrument of cells.`);
  const { sounds, problems } = await soundsFor(text);
  if (!into.pages.some((x) => x.name === target.id)) {
    into.pages.push({ name: target.id, text });
    Object.assign(into.sounds, sounds);
    into.problems.push(...problems);
  }
  const drums = target.role === 'drums';
  // (a kit's members, read by cells, so a drum it lacks is lent by cells' kit wherever the piece is written; of an
  // instrument of several heads, the one the part's voice is named as, else its first)
  const panel = await panelOfPage(target.id, text).catch(() => null);
  const members = drums ? (panel?.members ?? undefined) : undefined;
  const head = drums ? undefined : headFor(panel?.heads ?? [], partVoice(part));
  into.voices.push({
    notes: f.notes,
    instrument,
    drums,
    ...(knobs ? { knobs } : {}),
    ...(sweeps ? { sweeps } : {}),
    ...(members ? { members } : {}),
    ...(head ? { head } : {}),
  });
  into.of.push(at);
}

/** The rig told of the library: a page's title, and whether it is a processor of events (decision 185). */
const rigKnows: RigKnows = {
  title: (name) => pageNamed(name)?.title,
  isEvents: (name) => {
    const page = pageNamed(name);
    return !!page && isItem(page) && isEventProcessor(page);
  },
  group: (name) => {
    const page = pageNamed(name);
    return page && isItem(page) && page.engine === 'arrange' ? groupValues(groupOfPage(page.meta)) : undefined;
  },
};

/** A performance's parts sorted: those a device or this browser plays, timed, and those cells renders, as one piece. */
/**
 * What one voice of a performance is given to play: its part's notes through its chain's processors of events in turn,
 * each over what the one before gave (decision 185), moved; one the rig refused is left out.
 */
async function voiceFile(file: MidiFile, p: Performance, rig: ReturnType<typeof rigOf>, at: number, part: ScorePart, drums: boolean): Promise<MidiFile> {
  const v = p.voicings[at]!;
  // (the play's own features first, then the part's, each with its values where it is used; a feature that keeps drums on
  // their keys passes a part of drums by, decision 186)
  // (the play's transposition its first feature, a voice's its last, decision 186)
  let own = movedBy(partFile(file, part), p.transpose);
  const lane = rig.lanes[at]!;
  // (split over its voices, decision 193 step 5: those before the split on all of them, then this voice's own share)
  const cut = lane.splitAfter ?? lane.events.length;
  own = await throughFeatures(own, lane.events.slice(0, cut), lane.values.slice(0, cut), drums);
  const mine = notesForVoice(p, v, own.notes);
  if (mine !== own.notes) own = { ...own, notes: [...mine] };
  own = await throughFeatures(own, lane.events.slice(cut), lane.values.slice(cut), drums);
  return movedBy(own, v.transpose ?? 0);
}

async function voicesOf(file: MidiFile, p: Performance) {
  const list = declared();
  const parts = scorePartsOf(file);
  const out: Part[] = [];
  // (the voicing each of `out` plays, by its place among the performance's)
  const outOf: number[] = [];
  const used: AuditionTarget[] = [];
  const cellsVoices: CellsVoicing = { voices: [], of: [], pages: [], sounds: {}, problems: [] };
  // a device's voice's part's own controllers and programs (decision 132), by its place among `out`: asked for as it starts
  const controls: { readonly at: number; readonly target: AuditionTarget; readonly controls: readonly PartControl[] }[] = [];
  const rig = rigOf(p, rigKnows);
  for (const [at, v] of p.voicings.entries()) {
    const part = parts.find((x) => x.id === v.part);
    const target = list.find((t) => t.id === v.to);
    if (!part || !target) continue;
    used.push(target);
    // (what a processor the rig refused leaves out is said once below)
    const f = await voiceFile(file, p, rig, at, part, part.drums || target.role === 'drums');
    if (target.cells) {
      await cellsVoice(cellsVoices, at, target, f, v, part);
      continue;
    }
    // (muted in the mix, or another part soloed: a device's or this browser's voice is not sent its notes, decision 184)
    if (v.muted) continue;
    const notes = timed(f, p.tempo, p.swing);
    const sent = target.voice ? forVoice(notes, target.voice) : target.channel ? notes.map((n) => ({ ...n, channel: target.channel! - 1 })) : notes;
    // (a voice of drums keeps its keys when what plays is transposed as it plays, decision 160)
    const fixed = target.role === 'drums' || part.drums ? { fixed: true } : {};
    if (target.kind === 'browser') {
      out.push({ notes: sent, ...fixed });
      outOf.push(at);
    } else {
      const o = target.output?.();
      if (!o) throw new Error(`${target.group} is not plugged in.`);
      out.push({ notes: sent, output: o, ...fixed });
      outOf.push(at);
      if (target.kind === 'midi' && target.channel && target.allow) {
        const mine = target.knobs?.length ? knobMessages(target.knobs, v.knobs, target.channel, v.chosen) : [];
        const own = partControls(file.controls, part, target.channel, file.ppq, mine);
        if (own.length) controls.push({ at: out.length - 1, target, controls: own });
      }
    }
  }
  return { out, outOf, used, cellsVoices, controls, problems: rig.problems };
}

/** A voice of cells' strip from its voicing's, as the mix has it heard (decision 184): muted, its level 0. */
function stripFor(v: Voicing | undefined): { level?: number; pan?: number } {
  const level = v?.muted ? 0 : v?.level;
  return { ...(level !== undefined && level !== 1 ? { level } : {}), ...(v?.pan ? { pan: v.pan } : {}) };
}

/** The cells voices rendered by cells as one piece, at the performance's tempo; for `seconds`, or cells' own window. */
function renderVoices(file: MidiFile, p: Performance, c: CellsVoicing, title: string, seconds?: number) {
  const micros = Math.round((file.tempos[0]?.micros ?? 500000) / p.tempo);
  const voices = c.voices.map((v, i) => ({ ...v, ...stripFor(p.voicings[c.of[i]!]) }));
  // (a snapshot: a voice's knobs are the view's state, which a worker's message can't clone)
  const performance = $state.snapshot({ ppq: file.ppq, micros, ...(file.meters[0] ? { meter: file.meters[0] } : {}), end: file.end, title, voices });
  return performOf(performance, c.pages, seconds, c.sounds as Sounds);
}

/** A performance's voices of cells as the live piece takes them: round and round, its knobs and sweeps those of `p`. */
function livePerformance(file: MidiFile, p: Performance, c: CellsVoicing, title: string): CellsPerformance {
  const micros = Math.round((file.tempos[0]?.micros ?? 500000) / p.tempo);
  const voices = c.voices.map((v, i) => {
    const { knobs, sweeps } = p.voicings[c.of[i]!] ?? {};
    return {
      // (one with processors of audio has its strip past them, on its lane: #416)
      ...(audioFeaturesOf(p.voicings[c.of[i]!]).length ? {} : stripFor(p.voicings[c.of[i]!])),
      notes: v.notes,
      instrument: v.instrument,
      drums: v.drums,
      ...(v.members ? { members: v.members } : {}),
      ...(v.head ? { head: v.head } : {}),
      ...(knobs ? { knobs: { ...knobs } } : {}),
      ...(sweeps ? { sweeps: $state.snapshot(sweeps) } : {}),
    };
  });
  return { ppq: file.ppq, micros, ...(file.meters[0] ? { meter: file.meters[0] } : {}), end: file.end, title, voices, endless: true };
}

/** The piece a performance's voices of cells play live: round and round, its knobs and sweeps those of `p` (decision 124). */
function livePiece(file: MidiFile, p: Performance, c: CellsVoicing, title: string) {
  const performance = livePerformance(file, p, c, title);
  // (a sweep written by cells on the piece, its instruments resolved from the pages the live player is given; with none, nothing compiles here)
  const r = sweptPiece(performance, { resolve: pagesResolver(undefined, c.pages) });
  if (!('problem' in r) && r.problems.length) notify(`Not every sweep plays: ${r.problems.join('; ')}.`, 'warn');
  return r;
}

/** Each voicing's processors of events as its text's `through`s (decision 201 step 6), by its place; and their texts, handed to cells as pages. */
interface Throughs {
  readonly of: ReadonlyMap<number, readonly ThroughForm[]>;
  readonly pages: readonly { readonly name: string; readonly text: string }[];
  /** Where each of its texts stands, by its id: its part, and its place among the play's own processors and then the part's. */
  readonly places: ReadonlyMap<string, GivenAt>;
  /** What it was made of: a rebuild with other features or values can't take it. */
  readonly made: string;
}

/** A processor of events on a part's way: the play's own count first, then the part's. */
interface GivenAt {
  readonly part: string;
  readonly n: number;
}

/** A short name for a text, the same for the same text. */
const textHash = (text: string): string => {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
};

/** What a voicing's processors of events are made of, to know a rebuild by. */
const throughMade = (p: Performance): string =>
  JSON.stringify([p.transpose ?? 0, p.events ?? [], p.eventValues ?? [], p.voicings.map((v) => [eventsOfVoicing(v), v.eventValues ?? [], v.transpose ?? 0])]);

/**
 * A performance's processors of events written as cells' `through` on its voices' lines (decision 201 step 6, cells
 * decision 148): the play's transposition, the play's own features, the part's, then the voice's transposition, each
 * processor's text as it is used, handed to cells under an id of its own (`cu_0_1_…`, the voicing's place, its own, its text's).
 * Else why not: a part of drums, a part split over its voices, a group, a processor not written as cells.
 */
async function throughsOf(file: MidiFile, p: Performance, onCells: readonly number[]): Promise<Throughs | { readonly why: string }> {
  const rig = rigOf(p, rigKnows);
  const parts = scorePartsOf(file);
  const of = new Map<number, ThroughForm[]>();
  const pages: { name: string; text: string }[] = [];
  const places = new Map<string, GivenAt>();
  const shiftOf = async (n: number) => {
    const page = pageNamed(TRANSPOSE_PAGE);
    return page && isItem(page) ? instrumentText(await processorText(page, { shift: n })) : undefined;
  };
  for (const [vi, v] of p.voicings.entries()) {
    const lane = rig.lanes[vi];
    // (a part on a device or this browser plays its notes through them beside the text, as before)
    if (!lane || !onCells.includes(vi)) continue;
    const features: (string | undefined)[] = [];
    if (p.transpose) features.push(await shiftOf(p.transpose));
    if (lane.events.length && (lane.splitAfter !== undefined || p.splits?.[v.part])) return { why: 'a part is split over its voices' };
    for (const [n, e] of lane.events.entries()) {
      if (e === ARRANGE_FEATURE) return { why: 'a part goes through a group' };
      const engine = engineOfFeature(e);
      if (engine !== undefined) return { why: 'a part goes through a processor run here' };
      const page = pageNamed(e);
      if (!page || !isItem(page)) return { why: 'a part’s processor is not in the library' };
      const md = await processorText(page, lane.values[n]);
      const text = instrumentText(md);
      if (text && patternOf(md)) return { why: 'a part goes through a sequencer of steps' };
      features.push(text);
    }
    if (v.transpose) features.push(await shiftOf(v.transpose));
    if (!features.length) continue;
    if (parts.find((x) => x.id === v.part)?.drums) return { why: 'a part of drums goes through a processor' };
    if (features.some((x) => x === undefined)) return { why: 'a part’s processor has no text of cells' };
    of.set(
      vi,
      features.map((text, n) => {
        // (named by what it is, so a text written again over other values hands cells another)
        const id = `cu_${vi}_${n}_${textHash(text!)}`;
        pages.push(throughPage(id, text!));
        // (a transposition among them is no processor of the lane's: its notes are the next one's)
        const at = n - (p.transpose ? 1 : 0);
        if (at >= 0 && at < lane.events.length) places.set(id, { part: v.part, n: at });
        return { id, args: null };
      }),
    );
  }
  return { of, pages, places, made: throughMade(p) };
}

/**
 * A performance played from its score's own text (decision 154): every part on an instrument of cells or off, as
 * written (not moved, no sweep; looped as cells loops a piece, decision 190), each part a voice the text takes `from` an instrument; the text with those
 * lines written anew, and the voices that hold each voicing's knobs. Else why it plays its notes instead. A part on a
 * device or this browser's synth is off in the text and played from the score's MIDI beside it, cells' own rendition
 * of the same text, so both keep one clock (#272).
 */
function scoreText(
  score: ScoreText,
  file: MidiFile,
  p: Performance,
  c: CellsVoicing,
  through: Throughs | { readonly why: string },
): { readonly text: string; readonly names: ReadonlyMap<number, readonly string[]> } | { readonly why: string } {
  if (c.problems.length) return { why: c.problems[0]! };
  if (p.voicings.some((v) => v.sweeps && Object.keys(v.sweeps).length)) return { why: 'a knob plays a sweep' };
  // (its processors of events on its voices' lines, decision 201 step 6: as they were made, or why not)
  if ('why' in through) return through;
  if (through.made !== throughMade(p)) return { why: 'its processors of events changed' };
  if (p.mix?.strips.length) return { why: 'its mix moves a part' };
  if (mixGroupsOf(p).length) return { why: 'its parts are mixed in groups' };
  if (p.voicings.some((v) => audioFeaturesOf(v).length)) return { why: 'a part goes through processors of audio' };
  // (its swing its bar's free(), decision 187: set where the text offers one)
  let text = typeof score === 'string' ? score : score.text;
  if (p.loop) text = endlessText(text);
  if (p.swing !== 0.5) {
    if (!SWUNG.test(text)) return { why: 'it is swung, and its text offers no swing' };
    text = withSwing(text, p.swing);
  }
  const given = new Map<string, number>();
  for (const [i, v] of p.voicings.entries()) {
    if (given.has(v.part)) return { why: 'a part has two voices' };
    given.set(v.part, i);
  }
  const names = new Map<number, readonly string[]>();
  const parts: TextPart[] = [];
  for (const part of scorePartsOf(file)) {
    // (a MIDI score's cells player names each part's voices itself, decision 187; cells' own MIDI out names its tracks by them)
    const ns = typeof score === 'string' ? partNames(part.label) : [...(score.voices.get(part.id) ?? [])];
    const i = given.get(part.id);
    const voice = i === undefined ? undefined : c.voices[c.of.indexOf(i)];
    const page = i === undefined ? undefined : c.pages.find((x) => x.name === p.voicings[i]!.to);
    if (i === undefined || !voice || !page) {
      // (a player's drums are cells' kit's, a collection, whose line takes no `off`)
      if (part.drums && typeof score !== 'string') return { why: 'its drums are off, or not on cells' };
      parts.push({ names: ns });
      continue;
    }
    names.set(i, ns);
    const knobs = p.voicings[i]!.knobs;
    parts.push({
      names: ns,
      on: {
        instrument: voice.instrument,
        heads: headsOf(page.text),
        drums: voice.drums,
        members: voice.members ?? null,
        params: paramsOf(page.text),
        ...(knobs ? { knobs: { ...knobs } } : {}),
        ...(through.of.get(i)?.length ? { through: through.of.get(i)! } : {}),
      },
    });
  }
  const r = textPiece(text, parts);
  return 'problem' in r ? { why: `its text doesn't take each part from an instrument` } : { text: r.text, names };
}

/** Why the last performance of a key played its notes rather than its score's text (decision 154); '' where it played its text. */
export const fromItsText = new (class {
  by = $state<Readonly<Record<string, string>>>({});
  say(key: string, why: string): void {
    if (this.by[key] !== why) this.by = { ...this.by, [key]: why };
  }
})();

/** A take of what plays live (decision 116): the piece and its moves, and the output recorded from its first frame. */
interface LiveTake {
  readonly take: Take & { moves: TakeMove[] };
  /** Seconds each turn waited to be heard. */
  readonly waits: number[];
  readonly recording: OutputRecording | null;
  /** The context's frame its recording starts on: before the piece's first, cut to it when kept. */
  readonly from: number;
  /** What it began as, so its knob moves are written as sweeps on it (decision 124). */
  readonly began: Began;
}

/** A take's performance as it began: its voices of cells as the piece took them, each one's voicing, and their pages. */
interface Began {
  readonly performance: CellsPerformance;
  readonly voicings: readonly Voicing[];
  readonly of: readonly number[];
  readonly pages: readonly { readonly name: string; readonly text: string }[];
  /** Played from its score's text (decision 154); its knob moves are still written as sweeps on its notes' piece, on the same grid. */
  readonly text?: boolean;
}

/**
 * A voicing's voices in a live piece written from its notes (`livePiece`): a pitched one its line's voice (`v1Voice`), a
 * kit its members by name (`bd`, `sd`), so two drum parts on one kit read the same drums.
 */
const lineStems = (c: CellsVoicing, count: number): string[][] =>
  Array.from({ length: count }, (_, v) => c.of.flatMap((w, j) => (w !== v ? [] : c.voices[j]!.drums ? [...(c.voices[j]!.members ?? [])] : [`${voiceLine(j)}Voice`])));
/** A voicing's voices in a piece played from its text (decision 154): its names there, a head of several (`hookV_hookA`) by its voice too. */
const textStems = (names: ReadonlyMap<number, readonly string[]>, count: number): string[][] =>
  Array.from({ length: count }, (_, v) => [...new Set((names.get(v) ?? []).flatMap((n) => [n, n.split('_')[0]!]))]);

/** Each voicing's level as it plays live on cells' shell, by its place: its voices' loudest peak heard now, 0 to 1 (−1 for one not of cells). */
export const liveLevels = new (class {
  key = $state<string | null>(null);
  of = $state.raw<readonly number[]>([]);
})();

/**
 * What each processor of events on a part's way gives out as cells plays it (cells#1291), while a stage's graph watches: the
 * keys passing now, by `givenKey`; `known`, those cells says, in the play that plays from its text. Where it plays from
 * notes laid beforehand cells has no processor to say it of, and the stage reads the score's.
 */
export const givenKey = (part: string, n: number): string => `${n} ${part}`;
export const liveGives = new (class {
  key = $state<string | null>(null);
  known = $state.raw<ReadonlySet<string>>(new Set());
  of = $state.raw<Readonly<Record<string, readonly number[]>>>({});
  #places = new Map<string, GivenAt>();
  #notes: { readonly at: string; readonly key: number; readonly start: number; readonly end: number }[] = [];
  #watching = 0;

  /** What a piece is probed for as it stands. */
  get ask(): boolean | 'stages' {
    return this.#watching > 0 ? 'stages' : probing();
  }
  /** Read while a graph is drawn; a function that stops it. */
  watch(): () => void {
    if (this.#watching++ === 0) live?.piece.probe(this.ask);
    return () => {
      if (--this.#watching === 0) live?.piece.probe(this.ask);
    };
  }
  /** The processors of a play that plays from its text; more of them as it is moved onto other instruments. */
  follow(key: string, places: ReadonlyMap<string, GivenAt>, more = false): void {
    if (!more) ((this.#places = new Map()), (this.#notes = []), (this.of = {}));
    for (const [id, at] of places) this.#places.set(id, at);
    this.key = key;
    this.known = new Set([...this.#places.values()].map((x) => givenKey(x.part, x.n)));
  }
  drop(): void {
    this.key = null;
    this.known = new Set();
    this.of = {};
    this.#places = new Map();
    this.#notes = [];
  }
  /** The notes a piece said since the last frame, and those passing at the context's second `now`. */
  take(got: readonly ShellHeardOnset[], rate: number, now: number): void {
    for (const o of got) {
      const at = o.stage && this.#places.get(o.stage.id);
      if (at)
        this.#notes.push({
          at: givenKey(at.part, at.n),
          key: Math.round(o.stage!.key) + 60,
          start: o.time,
          end: o.time + Math.max(LIT_S, o.end === null ? 0 : (o.end - o.frame) / rate),
        });
    }
    if (!this.#notes.length && !Object.keys(this.of).length) return;
    this.#notes = this.#notes.filter((n) => n.end > now);
    const of: Record<string, number[]> = {};
    for (const n of this.#notes) if (n.start <= now && !of[n.at]?.includes(n.key)) (of[n.at] ??= []).push(n.key);
    for (const keys of Object.values(of)) keys.sort((a, b) => a - b);
    if (JSON.stringify(of) !== JSON.stringify(this.of)) this.of = of;
  }
})();

/**
 * Whether an end-to-end check asks what plays live to say each note it plays (cells' onset probe, #1161): it sets
 * `__probeLive`, and reads them on `__onsets`, each with `start`, the context's second the piece's first frame played at.
 */
const probing = (): boolean => (globalThis as { __probeLive?: unknown }).__probeLive === true;
const probed = (got: readonly object[], start: number) => {
  const g = globalThis as { __onsets?: object[] };
  (g.__onsets ??= []).push(...got.map((o) => ({ ...o, start })));
};

/** A peak meter's fall: the share of its last level a frame keeps (about 20 dB a second at 60 frames). */
const FALL = 0.96;

/** Every piece a performance plays its voices of cells on: its live piece, and those beside it, each with its voicings' voices. */
const piecesOf = (key: string): readonly { readonly piece: LivePiece; readonly stems: readonly (readonly string[])[]; readonly strip?: PlayedStrip }[] => [
  ...(live?.key === key ? [live] : []),
  ...(around?.key === key ? around.beside : []),
];

/** The voices of what plays live tapped anew (its voicings' voices may have changed), and their levels read each frame until it stops. */
async function meterLive({ key }: { readonly key: string }): Promise<void> {
  await Promise.all(piecesOf(key).map((x) => x.piece.tap([...new Set(x.stems.flat())]).catch(() => {})));
  if (liveLevels.key === key) return;
  liveLevels.key = key;
  liveLevels.of = [];
  const at = new WeakMap<LivePiece, number>();
  const step = () => {
    const all = piecesOf(key);
    if (!all.length) {
      if (liveLevels.key === key) ((liveLevels.key = null), (liveLevels.of = []));
      if (liveGives.key === key) liveGives.drop();
      return;
    }
    // (each piece its own voices': two may call theirs the same)
    const peaks = all.map(({ piece }) => {
      const got = piece.onsets();
      if (got.length && probing())
        probed(
          got.filter((o) => !o.stage),
          piece.start,
        );
      if (piece === live?.piece && liveGives.key === key) liveGives.take(got, piece.rate, audioOutput().context.currentTime);
      const f = piece.heard();
      const fresh = f && f.frame !== at.get(piece) ? f.readings.map((r) => [r.source, Math.max(r.peak[0], r.peak[1])] as const) : [];
      if (f) at.set(piece, f.frame);
      return new Map(fresh);
    });
    const was = liveLevels.of;
    const next = Array.from({ length: Math.max(...all.map((x) => x.stems.length)) }, (_, v) => {
      const on = all.findIndex((x) => x.stems[v]?.length);
      return on < 0 ? -1 : Math.max(Math.max(0, was[v] ?? 0) * FALL, ...all[on]!.stems[v]!.map((n) => (peaks[on]!.get(voiceTap(n)) ?? 0) * (all[on]!.strip?.level ?? 1)));
    });
    if (next.some((x, v) => Math.abs(x - (was[v] ?? 0)) > 1e-4) || next.length !== was.length) liveLevels.of = next;
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** What plays live now: the performance's key, the piece, how its voicings are its lines, and its take (#156). */
let live: {
  readonly key: string;
  readonly piece: LivePiece;
  rebuild(p: Performance): { readonly text: string; readonly lap: number } | null;
  /** The cell that holds a voicing's knob in the piece. */
  cell(voicing: number, knob: string): string | undefined;
  /** Each voicing's voices in the piece by name, by its place (none for one not of cells): what its meter reads (cells' taps). */
  readonly stems: readonly (readonly string[])[];
  /** Every part it plays is of cells, in the live piece: nothing else was laid from the score. */
  readonly alone: boolean;
  /** A voice of it in the live piece plays pitches, which a transposition moves. */
  readonly pitched: boolean;
  readonly lap: number;
  readonly title: string;
  readonly take: LiveTake;
  /** The performance's tempo it began at, every load written at it, so a tempo set goes on through them (cells' decision 127). */
  readonly tempo: number;
  /** The pages its `from` lines name, as the live player was given them. */
  readonly pages: readonly { readonly name: string; readonly text: string }[];
  /** Played from its score's text (decision 154), not its notes. */
  readonly text?: boolean;
  /** Its bpm as it began, and its tempo as a control (found once a tempo moves). */
  readonly bpm: number;
  /** Its parts of cells put on other instruments of cells, or off, swapped in on its beat; false where it can't be (#272). */
  revoice?: (p: Performance) => Promise<boolean>;
  control?: { readonly free: number; readonly lo: number; readonly hi: number } | null;
} | null = null;

/** A piece beside the live one: voices whose sound goes through processors of audio, their own or their group's, first. */
interface Beside {
  readonly piece: LivePiece;
  /** The voicings it plays, by place. */
  readonly of: readonly number[];
  readonly stems: readonly (readonly string[])[];
  cell(voicing: number, knob: string): string | undefined;
  rebuild(p: Performance): string | null;
  /** Its strip where that is past its processors of audio, not in its text (#416). */
  readonly strip?: PlayedStrip;
}

/** What each voice is mixed at on its piece, whatever plays it, but one in `past`, its strip past its processors: what a strip moved at once leaves as it was. */
const mixedAt = (p: Performance, past: ReadonlySet<number>) => JSON.stringify(p.voicings.map((v, i) => (past.has(i) ? null : [v.level ?? 1, v.pan ?? 0, !!v.muted])));

/** What a performance plays beside its live piece, and what of its mix is moved on it as it plays (decision 193 step 5). */
let around: {
  readonly key: string;
  readonly beside: readonly Beside[];
  /** What it was laid out by, as begun (`mixShape`), and what its voices are mixed at now. */
  readonly shape: string;
  at: string;
  /** The voicings whose strip is past their processors of audio, moved on it. */
  readonly past: ReadonlySet<number>;
  /** Nothing of it is laid from the score, on a device or this browser. */
  readonly alone: boolean;
  /** Its groups' and its audio parts' strips moved; false where one can't be. */
  remix(p: Performance): boolean;
} | null = null;

/** How the play that plays now plays, as its changes care (`disruptionOf`): said again whenever its live piece changes. */
const liveNow = $state<{ key: string; facts: LiveFacts }>({
  key: '',
  facts: { live: false, alone: false, text: false, revoice: false, pitched: false, beside: false },
});
function sayLive() {
  const l = live;
  liveNow.key = l?.key ?? around?.key ?? '';
  liveNow.facts = {
    live: !!l,
    alone: !!l?.alone && (around?.alone ?? true),
    text: !!l?.text,
    revoice: !!l?.revoice,
    pitched: !!l?.pitched,
    beside: !!around && around.beside.length > 0,
  };
}
/** How a change of a kind to the play under `key` is heard while it plays: in place, or again from its next bar. */
export function disruptionWhile(key: string, kind: ChangeKind): Disruption {
  return disruptionOf(kind, liveNow.key === key ? liveNow.facts : { live: false, alone: false, text: false, revoice: false, pitched: false, beside: false });
}

/** Whether some of its voices play on pieces beside the live one: what moves that one alone would leave them behind. */
const besides = (key: string) => around?.key === key && around.beside.length > 0;

/** The text each piece plays, so one a change leaves as it was isn't loaded for it. */
const loaded = new WeakMap<LivePiece, string>();
async function loadOn(piece: LivePiece, text: string) {
  const l = await piece.load(text);
  if (l.ok) loaded.set(piece, text);
  return l;
}

/**
 * A knob of a voicing turned while its performance plays live (#156): turned in place where cells moves it live, else
 * the piece written anew and swapped in on its beat; false where it doesn't play live (it plays again as changed). Each
 * move is kept in the take by the frame it is heard from.
 */
export async function turnLive(key: string, p: Performance, voicing: number, knob: string, value: number, moves: boolean): Promise<boolean> {
  const on = around?.key === key ? around.beside.find((x) => x.of.includes(voicing)) : undefined;
  if (on) {
    // (on a piece of its own, beside the one a take keeps: turned there, not in the take)
    const cell = on.cell(voicing, knob);
    if (moves && cell && (await on.piece.knob(cell, value)).ok) return true;
    const text = on.rebuild(mixed(p));
    return text !== null && (await loadOn(on.piece, text)).ok;
  }
  const now = live;
  const cell = now?.key === key ? now.cell(voicing, knob) : undefined;
  if (!now || !cell) return false;
  const { take, waits } = now.take;
  if (moves) {
    const m = await now.piece.knob(cell, value);
    if (m.ok) {
      take.moves.push({ frame: m.frame, cell, value, knob, voicing });
      waits.push(m.wait);
      return true;
    }
  }
  const text = now.rebuild(mixed(p))?.text;
  if (text === undefined) return false;
  const l = await loadOn(now.piece, text);
  if (l.ok) take.moves.push({ frame: l.frame, load: text, knob, value, voicing });
  return l.ok;
}

/**
 * A performance's voices changed while it plays live from its score's text (#272): a part of cells put on another
 * instrument of cells, or turned off or on again, the text written anew and swapped in on its beat, nothing played again
 * from the top; false where it can't be (a part moved onto or off a device or this browser, laid from the score as it
 * began, or anything but its voices changed), and it plays again as changed. The load is kept in the take.
 */
export async function voicesLive(key: string, p: Performance): Promise<boolean> {
  const now = live;
  if (!now || now.key !== key || !now.revoice) return false;
  return now.revoice(p).catch(() => false);
}

/**
 * A performance's mix changed while it plays live (decision 184): a group's strip or an audio part's moved at once
 * (decision 193 step 5); a part's, alone on cells' shell, by its piece written anew and swapped in on its beat, nothing
 * played again from the top; false where it can't be (a part laid from the score, on a device or this browser, or played
 * from its own text; a group or a chain other than it began with), and it plays again as changed. Kept in the take.
 */
export async function mixLive(key: string, p: Performance): Promise<boolean> {
  const on = around;
  if (!on || on.key !== key || on.shape !== mixShape(p)) return false;
  const q = mixed(p);
  const at = mixedAt(q, on.past);
  if (at === on.at) return on.remix(p);
  const now = live?.key === key ? live : null;
  if (!on.alone || now?.text) return false;
  const texts = [
    ...(now ? [{ piece: now.piece, text: now.rebuild(q)?.text, take: now.take.take }] : []),
    ...on.beside.map((x) => ({ piece: x.piece, text: x.rebuild(q) ?? undefined, take: undefined })),
  ];
  if (texts.some((x) => x.text === undefined) || !on.remix(p)) return false;
  on.at = at;
  const got = await Promise.all(
    texts.map(async ({ piece, text, take }) => {
      if (loaded.get(piece) === text) return true;
      const l = await loadOn(piece, text!);
      if (l.ok) take?.moves.push({ frame: l.frame, load: text! });
      return l.ok;
    }),
  );
  return got.every((x) => x);
}

/**
 * A score changed while its performance plays live (a drum pattern's steps, decision 118): the piece written anew from it
 * and swapped in on its beat, as a knob a load moves; false where it can't be (a part on a device or this browser, laid
 * from the score as it was, or a new length), and it plays again as changed. The load is kept in the take.
 */
export async function reloadLive(key: string, file: MidiFile, p: Performance): Promise<boolean> {
  const now = live;
  // (one played from its text too: the score changed is no longer its text, so it goes on as its notes, decision 190)
  if (!now || now.key !== key || !now.alone || besides(key)) return false;
  const q = mixed({ ...followed(file, p), tempo: now.tempo });
  const { out, cellsVoices } = await voicesOf(file, q);
  if (out.length || cellsVoices.problems.length || live !== now) return false;
  const r = livePiece(file, q, cellsVoices, now.title);
  if ('problem' in r || r.lap !== now.lap) return false;
  const l = await loadOn(now.piece, r.text);
  if (!l.ok) return false;
  now.take.take.moves.push({ frame: l.frame, load: r.text });
  // (a knob turned after it rebuilt from this score)
  if (live === now) {
    const { text: _, ...notText } = now;
    live = {
      ...notText,
      stems: lineStems(cellsVoices, q.voicings.length),
      rebuild: (next) => {
        const b = livePiece(file, { ...q, voicings: next.voicings }, cellsVoices, now.title);
        return 'problem' in b ? null : b;
      },
    };
    void meterLive(live);
    sayLive();
  }
  return true;
}

/**
 * The tempo moved while its performance plays live, alone on cells' shell (cells' decision 127): the piece's tempo set
 * with no compile, from the bar it is heard on, the transport following; false where it can't be (a part laid from the
 * score, a device leading, a tempo past the range the piece was written with), and it plays again as changed. The move is
 * kept in the take.
 */
export async function tempoLive(key: string, file: MidiFile, p: Performance): Promise<boolean> {
  const now = live;
  if (!now || now.key !== key || !now.alone || besides(key) || clocks.leading()) return false;
  if (now.control === undefined) now.control = tempoOf(now.take.take.text, { resolve: pagesResolver(undefined, now.pages) });
  const c = now.control;
  const to = scoreBpm(file.tempos[0]?.micros, p.tempo);
  if (!c || !(to >= c.lo && to <= c.hi)) return false;
  const m = await now.piece.set(c.free, to);
  if (!m.ok || live !== now) return false;
  now.take.take.moves.push({ frame: m.frame, free: c.free, value: to, tempo: true });
  now.take.waits.push(m.wait);
  playback.retempo(key, to / now.bpm, m.frame / now.piece.rate);
  return true;
}

/**
 * What plays under `key` transposed to `to` semitones as it plays (decision 160): from the next note, the next lap's
 * start, or that lap alone. The notes this app sends move in the player; a live piece of cells playing pitches alone is
 * written anew at the new transposition and swapped in on its beat as that second comes (and back, once). Undefined where
 * it can't be (a live piece of cells beside parts laid from the score): it plays again as changed. Says in how many ms
 * it is heard, and for `once` when it goes back.
 */
export function transposeLive(key: string, file: MidiFile, p: Performance, to: number, mode: TransposeMode): { readonly inMs: number; readonly backInMs?: number } | undefined {
  const now = live?.key === key ? live : null;
  if (now?.pitched && (!now.alone || now.text)) return undefined;
  if (besides(key)) return undefined;
  const at = playback.transpose(key, to - p.transpose, mode);
  if (!at) return undefined;
  if (now?.pitched) {
    // (a load swaps on its beat: asked a little before the second it should be heard from)
    const load = (by: number) => () => void (live === now && reloadLive(key, file, { ...p, transpose: by }));
    const was = p.transpose;
    setTimeout(load(to), Math.max(0, at.inMs - LOAD_AHEAD));
    if (at.backInMs !== undefined) setTimeout(load(was), Math.max(0, at.backInMs - LOAD_AHEAD));
  }
  return { inMs: at.inMs, ...(at.backInMs !== undefined ? { backInMs: at.backInMs } : {}) };
}

/** How long before the second it is to be heard from a live piece's load is asked for, in ms: it swaps on its beat. */
const LOAD_AHEAD = 150;

/** What a take was heard as: the score, its voices, and the recordings its kit plays. */
interface Heard {
  readonly score: string | undefined;
  readonly title: string;
  readonly names: (voicing: number) => string;
  /** Its voices that play elsewhere (a device's). */
  readonly elsewhere: readonly string[];
  /** Its voices on this browser's synth: in the take, not in its moves rendered headless. */
  readonly browser: readonly string[];
  readonly pages: readonly { readonly name: string; readonly text: string }[];
  readonly sounds: Readonly<Record<string, Uint8Array>>;
}

/** The last take kept in this visit: its page, its moves, and how it measured (decision 116). */
export interface KeptTake {
  readonly key: string;
  readonly page: string;
  readonly title: string;
  readonly score: string | undefined;
  readonly take: Take;
  /** Frames recorded, and the live piece's frames played when it stopped. */
  readonly frames: number;
  readonly played: number;
  /** Render quanta the worklet played as silence. */
  readonly late: number;
  /** The longest a turn waited to be heard, s; null with no turns. */
  readonly worstWait: number | null;
  readonly pages: Heard['pages'];
  readonly sounds: Heard['sounds'];
  /** Parts not in a replay of its moves: on a device, on this browser's synth. */
  readonly outside: number;
  /** Its WAV, as recorded, for this visit. */
  readonly bytes: Uint8Array;
  readonly began: Began;
}
/** The last take kept in this visit, and its moves rendered headless, how far from it. */
export const takes = new (class {
  last = $state.raw<KeptTake | null>(null);
  rendered = $state.raw<{ readonly page: string; readonly differenceDb: number } | null>(null);
})();

const ms = (s: number) => `${Math.round(s * 1000)} ms`;

/** A take ended: the live piece stopped where it stood, its recording closed at that frame and kept as a recording page. */
async function keepTake(it: LivePiece, context: AudioContext, t: LiveTake, heard: Heard, key: string): Promise<void> {
  const late = await it.late().catch(() => 0);
  const end = Math.round(context.currentTime * it.rate);
  const played = it.playing();
  // (the piece sounds on until its recording has its last frame: the quantum being rendered as Stop came is in it)
  const stopped = t.recording!.stop(end).finally(() => it.close());
  await session.task(`Keeping ${heard.title} as it played…`, async () => {
    const f = await stopped;
    // (cut to the piece's first frame: what came before it is the moment it took to start)
    const whole = readWav(await readTake(f.path));
    const lead = Math.max(0, Math.min(it.startFrame - t.from, f.frames));
    const frames = f.frames - lead;
    const bytes = writeWav(
      whole.channels.map((c) => c.slice(lead)),
      f.rate,
      'float32',
    );
    const seconds = frames / f.rate;
    const waits = t.waits;
    const worstWait = waits.length ? Math.max(...waits) : null;
    const meanWait = waits.length ? waits.reduce((a, b) => a + b, 0) / waits.length : null;
    const moved = movesTold(t.take, heard.names);
    const note = [
      `${heard.score ? `[[${heard.score}]]` : heard.title} performed live, recorded from the app's output as it played: ${seconds.toFixed(2)} s, its voices of cells on cells' shell${heard.browser.length ? `, ${heard.browser.join(', ')} on this browser's synth` : ''}.`,
      heard.elsewhere.length ? ` Not in it, played elsewhere: ${heard.elsewhere.join(', ')}.` : '',
      late ? ` ${late} render quanta played late, as silence.` : ' No quantum played late.',
      worstWait !== null && meanWait !== null ? ` Its ${waits.length} turns waited ${ms(meanWait)} to be heard, ${ms(worstWait)} at most.` : '',
      moved.length ? `\n\nMoved as it played:\n\n${moved.map((m) => `- ${m}`).join('\n')}` : '\n\nNothing was moved as it played.',
    ].join('');
    const got = await samplePages(
      { name: `${heard.title}.wav`, bytes },
      {
        dir: 'recordings/performed',
        sha256,
        added: now(),
        tags: ['performed', 'live', 'cells', PERFORMANCE_TAG],
        title: `${heard.title}, live`,
        ...(heard.score ? { source: `[[${heard.score}]]` } : {}),
        note,
        taken: session.taken,
      },
    );
    if ('problem' in got) throw new Error(got.problem);
    const peaks = peaksOfWav(bytes);
    if (!('problem' in peaks) && peaks.block === PEAK_BLOCK) await keepPeaks(session.store!, got.hash, peaks);
    await keep({ say: `${heard.title} kept as it played: ${seconds.toFixed(2)} s.`, write: got.files });
    await dropTake(f.path).catch(() => {});
    const page = got.files[1]!.path.replace(/\.md$/, '');
    takes.last = {
      key,
      page,
      title: heard.title,
      score: heard.score,
      take: { ...t.take, moves: [...t.take.moves] },
      frames,
      played,
      late,
      worstWait,
      pages: heard.pages,
      outside: heard.elsewhere.length + heard.browser.length,
      sounds: heard.sounds,
      bytes,
      began: t.began,
    };
    takes.rendered = null;
  });
}

/**
 * The last take's moves made again headless, on the player cells' shell runs (decision 116), as a recording of its own:
 * how far it is from the take, as the loudest difference against the loudest sample, is said on its page.
 */
export async function renderTake(): Promise<string | undefined> {
  const k = takes.last;
  if (!k) return undefined;
  let at: string | undefined;
  await session.task(`Rendering ${k.title}'s take headless…`, async () => {
    const r = await replayOf(k.take, k.frames, k.pages, k.sounds);
    const recorded = readWav(k.bytes);
    const db = differenceDb(recorded.channels, readWav(r.wav).channels);
    const told = db === -Infinity ? 'sample for sample the same' : `${db.toFixed(1)} dB from it, the loudest difference against its loudest sample`;
    const got = await samplePages(
      { name: `${k.title}.wav`, bytes: r.wav },
      {
        dir: 'recordings/rendered',
        sha256,
        added: now(),
        tags: ['rendered', 'cells', PERFORMANCE_TAG],
        title: `${k.title}, its take rendered`,
        source: `[[${k.page}]]`,
        note: `The moves of [[${k.page}]] made again headless on cells' own player, where they were made live: ${told}${k.outside ? ' (the parts played on a device or this browser’s synth are not in this one)' : ''}.${r.diagnostics.length ? ` cells said: ${r.diagnostics.slice(0, 5).join('; ')}.` : ''}`,
        taken: session.taken,
      },
    );
    if ('problem' in got) throw new Error(got.problem);
    await keep({ say: `${k.title}'s take rendered: ${told}.`, write: got.files });
    at = got.files[1]!.path.replace(/\.md$/, '');
    takes.rendered = { page: at, differenceDb: db };
  });
  return at;
}

/**
 * The last take's knob moves as sweeps (decision 124): each knob's moves written by cells on the piece it began as, a knob
 * not set then given its rest, every sweep cut to whole laps; by voicing, and what cells couldn't write.
 */
export async function sweepsOfTake(k: KeptTake): Promise<{ readonly sweeps: ReadonlyMap<number, Readonly<Record<string, Sweep>>>; readonly problems: readonly string[] }> {
  const { performance, voicings, of, pages } = k.began;
  const taken = knobTakesOf(k.take, (v) => (of.includes(v) ? of.indexOf(v) : undefined));
  if (!taken.length) return { sweeps: new Map(), problems: [] };
  const voices = await Promise.all(
    performance.voices.map(async (v, i) => {
      const mine = taken.filter((t) => t.voice === i);
      if (!mine.length) return v;
      // (a knob this take swept starts from where it was set, its own sweep let go; one not set from its panel's rest)
      const sweeps = Object.fromEntries(Object.entries(v.sweeps ?? {}).filter(([n]) => !mine.some((t) => t.knob === n)));
      const unset = mine.filter((t) => !(t.knob in (v.knobs ?? {})));
      const page = pages.find((x) => x.name === voicings[of[i]!]?.to);
      const panel = unset.length && page ? (await panelOfPage(page.name, page.text)).knobs : [];
      const rest = Object.fromEntries(unset.map((t) => [t.knob, v.sweeps?.[t.knob]?.values[0] ?? panel.find((x) => x.name === t.knob)?.value ?? t.moves[0]!.value]));
      return { ...v, knobs: { ...(v.knobs ?? {}), ...rest }, sweeps };
    }),
  );
  const r = sweepsOf({ ...performance, voices }, taken, k.frames / k.take.rate, { resolve: pagesResolver(undefined, pages) });
  return { sweeps: new Map([...r.sweeps].map(([voice, w]) => [of[voice]!, w])), problems: r.problems };
}

/**
 * A performance's knobs on devices' voices sent as it starts (decisions 117 and 119), each voice's patch recalled first,
 * asked where the person's allowance says to; the voices whose messages didn't go.
 */
export async function sendDeviceKnobs(p: Performance, used: readonly AuditionTarget[], title: string): Promise<string[]> {
  const refused: string[] = [];
  for (const v of p.voicings) {
    const t = used.find((u) => u.id === v.to);
    if (t?.kind !== 'midi' || !t.knobs?.length || (!v.knobs && !v.chosen) || !t.channel || !t.control) continue;
    const messages = knobMessages(t.knobs, v.knobs, t.channel, v.chosen);
    if (messages.length && !(await t.control(messages, `${title} starts with ${t.label}’s sound as it was kept.`))) refused.push(`${t.group} ${t.label}`);
  }
  return refused;
}

/** A voice a performance plays on now, by its id (`<device page>#<voice>`, an instrument's page), with its part's place among the score's parts (its colour) and its words. */
export interface Performing {
  readonly to: string;
  readonly part: number;
  readonly words: string;
}

/** The voices the performance playing now plays on, for a setup's graph to light (cell-universe#282); none while none plays. */
export const performing = new (class {
  key = $state<string | null>(null);
  voices = $state.raw<readonly Performing[]>([]);
})();

/** Whether a performance plays live now, by its key. */
export const playsLive = (key: string): boolean => live?.key === key;

/** A play's score with its parts of other scores beside it (decision 184), each score read from its page; one that can't be, passed by. */
async function accompaniedOf(file: MidiFile, p: Performance): Promise<{ readonly file: MidiFile; readonly performance: Performance }> {
  const names = [...new Set((p.others ?? []).flatMap((x) => (x.score ? [x.score] : [])))];
  if (!names.length) return { file, performance: p };
  const read = new Map<string, MidiFile>();
  for (const n of names) {
    const page = pageNamed(n);
    if (page && isPerformable(page))
      await midiOf(page).then(
        (f) => read.set(n, f),
        () => notify(`${page.title} can’t be read: its parts are left out.`, 'warn'),
      );
  }
  return accompanied(file, p, (n) => read.get(n));
}

/**
 * A play's live parts run while it plays (decision 184): each part's notes from its source through its chain's
 * processors into its instrument, as a setup's chains are; a device's voice on its channel. A function that stops them.
 */
export function runAlong(p: Performance, by: Chains = along): () => void {
  const list = declared();
  const live = (p.others ?? []).flatMap((x) => {
    const i = x.from !== undefined ? x.chain?.instrument : undefined;
    if (!i || !x.chain) return [];
    const channel = i.voice ? list.find((t) => t.id === `${i.to}#${i.voice}`)?.channel : i.channel;
    return [{ ...x, chain: { ...x.chain, instrument: { ...i, ...(channel !== undefined ? { channel } : {}) } } }];
  });
  if (!live.length) return () => {};
  // (one straight into a device's voice is no chain: its notes sent on the voice's channel, as a setup's patch sends them)
  const direct = live.flatMap((x) => {
    const { to, channel } = x.chain.instrument;
    const into = devices.pages().find((d) => d.name === to);
    const head = isHost(x.from!) ? HOST_PAGE : devices.pages().find((d) => d.name === x.from);
    if (!into || !head || x.chain.events.length) return [];
    const send = (data: readonly number[]) => devices.play(into, data, undefined, 'person', false, 'played');
    const held = new Map<string, readonly number[]>();
    const stop = devices.listen(
      head,
      ([status = 0, note = 0, velocity = 0]) => {
        const kind = status & 0xf0;
        const from = (status & 0x0f) + 1;
        if ((kind !== 0x80 && kind !== 0x90) || !takesChannel({ channel: x.channel ?? 0 }, from)) return;
        const out = (typeof channel === 'number' && channel ? channel : from) - 1;
        if (kind === 0x90 && velocity > 0) held.set(`${out}:${note}`, [0x80 | out, note, 0]);
        else held.delete(`${out}:${note}`);
        send([kind | out, note, velocity]);
      },
      'played',
    );
    // (what is held as the play stops let go)
    return [() => (stop(), held.forEach((d) => send(d)))];
  });
  // (each chain set as its part's is: a part's further inputs its own, so a sequencer is one for them all)
  const columns = liveColumnsOf(liveEntriesOf(p));
  const stop = by.run(crossingsOf(live), (c) => {
    const x = columns.find(({ part, more }) => {
      const pages = part.chain?.events.filter((e) => engineOfFeature(e) === undefined) ?? [];
      return [part, ...more].some((y) => y.from === c.from) && part.chain?.instrument?.to === c.to && JSON.stringify(pages) === JSON.stringify(c.through ?? []);
    })?.part;
    if (!x?.chain) return undefined;
    const last = x.chain.events.reduce((at, e, i) => (engineOfFeature(e) === undefined ? i : at), -1);
    const channel = live.find((y) => y.from === x.from && y.chain.instrument.to === c.to)?.chain.instrument.channel;
    const values = x.chain.eventValues?.[last];
    return { part: x.name!, ...(values ? { values } : {}), ...(typeof channel === 'number' && channel ? { channel } : {}) };
  });
  return () => (stop(), direct.forEach((s) => s()));
}

/** A voicing's processors of audio played after its instrument (decision 185 step 7): those of pages, and a Crossover. */
const audioFeaturesOf = (v: Voicing | undefined): string[] => (v?.audio ?? []).filter(isAudioFeature);

/** A score's text of cells: its own (decision 154), or a MIDI score's cells player (decision 187). */
export type ScoreText = string | CellsPlayer;

/** Plays a score as performed, every voice together; settles once it has begun, or throws why not. */
export async function perform(
  file: MidiFile,
  performed: Performance,
  said: { key: string; title: string; page?: string; /** Seconds into it, as played, where it starts (decision 143). */ from?: number },
  record = false,
  /** The score's text of cells, where it has one: played as it is, its parts on their instruments (decisions 154, 187). */
  text?: ScoreText,
): Promise<void> {
  const { stops } = playback;
  /** Whether Stop was pressed since it was asked for, also where another play of it was begun since (#417). */
  const stopped = () => playback.stops !== stops || playback.preparing !== said.key;
  // its parts of other scores laid beside its own (decision 184): their text of cells no longer its own
  const others = await accompaniedOf(file, performed);
  if (others.file !== file) text = undefined;
  file = others.file;
  // its mix on its voices: each part's level, pan and whether it is heard (decision 184)
  performed = mixed(others.performance);
  const p = followed(file, performed);
  const { out, outOf, used, cellsVoices, controls, problems } = await voicesOf(file, p);
  if (problems.length) notify(`${problems.join('; ')}.`, 'warn');
  // its own text where its parts allow (decision 154), its tempo set on it as it starts; else its notes
  const through = text ? await throughsOf(file, p, cellsVoices.of) : { why: 'it has no text of cells' };
  if (!('why' in through)) cellsVoices.pages.push(...through.pages);
  // (what the rest of its text takes of the person's: their fragments, the recordings its own voices name, #520)
  if (typeof text === 'string') {
    const beside = await besideText(text);
    cellsVoices.pages.push(...beside.pages.filter((x) => !cellsVoices.pages.some((y) => y.name === x.name)));
    Object.assign(cellsVoices.sounds, beside.sounds);
    if (beside.problems.length) notify(`Heard without ${beside.problems.join('; ')}.`, 'warn');
  }
  let own = text ? scoreText(text, file, p, cellsVoices, through) : null;
  const ownBpm = scoreBpm(file.tempos[0]?.micros, p.tempo);
  let ownTempo: { readonly free: number; readonly lo: number; readonly hi: number } | null = null;
  if (own && !('why' in own) && p.tempo !== 1) {
    ownTempo = tempoOf(own.text, { resolve: pagesResolver(undefined, cellsVoices.pages) });
    if (!ownTempo || ownBpm < ownTempo.lo || ownBpm > ownTempo.hi) own = { why: 'its tempo is moved past what its text allows' };
  }
  fromItsText.say(said.key, !text ? 'it has no text of cells' : own && 'why' in own ? own.why : '');
  const fromText = own && !('why' in own) ? own : null;
  const audioParts = audioPartsOf(p);
  if (!used.length && !audioParts.length)
    throw new Error(p.voicings.length ? 'None of its voices is here: a device not plugged in, or an instrument gone.' : 'No part has a voice.');
  // a device's voice's patch and knobs set before it begins (decisions 117 and 119), asked first where that is the rule
  const refused = await sendDeviceKnobs(p, used, said.title);
  if (refused.length) notify(`Not sent: ${refused.join(', ')}’s patch and knobs. It plays on with the sound the device has.`, 'warn');
  // the score's own controllers and programs on a device's voice (decision 132), asked for once as it starts
  const unsent: string[] = [];
  for (const c of controls) {
    const kinds = [...new Map(c.controls.map((x) => [`${x.data[0]} ${(x.data[0]! & 0xf0) === 0xc0 ? '' : x.data[1]}`, [...x.data]])).values()];
    const patch = changesPatch(c.controls) ? ' and changes its patch' : '';
    const output = (await c.target.allow!(kinds, `${said.title} moves ${c.target.label}’s controls as its score says${patch}.`)) && c.target.controlOutput?.();
    if (output) out[c.at] = { ...out[c.at]!, controls: timedControls(file, c.controls, p.tempo, p.swing), controlOutput: output };
    else unsent.push(`${c.target.group} ${c.target.label}`);
  }
  if (unsent.length) notify(`Not sent: the score’s own controls on ${unsent.join(', ')}. Its notes play on.`, 'warn');
  // (Stop pressed while its voices were found, what played before still sounding: it doesn't start, #417)
  if (playback.stops !== stops) return;
  playback.prepare(said.key);
  let piece: LivePiece | null = null;
  /** What it started beside its piece (its chains), stopped with it, or here where it never began. */
  const handed: (() => void)[] = [];
  let recording: OutputRecording | null = null;
  try {
    const { context, node } = audioOutput();
    void context.resume();
    // the voices of cells live, on cells' shell (#156), a kit's recordings heard by it (yggi/cells#1097)
    // (a part with processors of audio plays on a shell of its own, its chain behind it, laid on the play's start: route A)
    // (parts of a group too, those without processors of their own together on one, into the group's: decision 193 step 5)
    const groups = mixGroupsOf(p);
    const groupOfVoice = (vi: number) => groupsAround(groups, stripName(p, p.voicings[vi]!.part))[0]?.name;
    const apart: number[][] = [];
    const sharing = new Map<string, number[]>();
    cellsVoices.of.forEach((vi, i) => {
      const name = stripName(p, p.voicings[vi]!.part);
      // (a part that sends to an effect too, its voices together: what it sends is taken off its own, decision 197)
      const g = sendsOf(p, name).length ? `part:${name}` : groupOfVoice(vi) && `group:${groupOfVoice(vi)}`;
      if (audioFeaturesOf(p.voicings[vi]).length) return void apart.push([i]);
      if (g === undefined) return;
      const on = sharing.get(g);
      if (on) return void on.push(i);
      const mine = [i];
      sharing.set(g, mine);
      apart.push(mine);
    });
    const laneAt = apart.flat();
    const past = p.voicings.some((_, vi) => !cellsVoices.of.includes(vi) && groupsAround(groups, stripName(p, p.voicings[vi]!.part)).some((g) => g.audio.length));
    if (past) notify('A group’s processors are heard on its instruments of cells and its audio parts: what a device or this browser plays passes them by.', 'warn');
    if (p.voicings.some((v, vi) => !cellsVoices.of.includes(vi) && sendsOf(p, stripName(p, v.part)).length))
      notify('A shared effect is heard on instruments of cells and audio parts: what a device or this browser plays is not sent to it.', 'warn');
    const unchained = p.voicings.filter((v, vi) => audioFeaturesOf(v).length && !cellsVoices.of.includes(vi));
    if (unchained.length) notify('A part’s processors of audio are heard after an instrument of cells alone: on a device or this browser it plays without them.', 'warn');
    const liveVoices: CellsVoicing = laneAt.length
      ? { ...cellsVoices, voices: cellsVoices.voices.filter((_, i) => !laneAt.includes(i)), of: cellsVoices.of.filter((_, i) => !laneAt.includes(i)) }
      : cellsVoices;
    const written = fromText ? { text: fromText.text, lap: lengthOf(file, p.tempo) } : liveVoices.voices.length ? livePiece(file, p, liveVoices, said.title) : null;
    if (written && 'problem' in written) throw new Error(written.problem);
    // from a point, on its sixteenth (decision 143), cells' live player seeking to it (yggi/cells#1140); a take from the top,
    // its moves kept against the piece's whole
    const asked = startAt(said.from ?? 0, scoreBpm(file.tempos[0]?.micros, p.tempo));
    if (asked && record) notify('A take records from the top: it keeps its moves against the whole piece.', 'warn');
    const from = record ? 0 : asked;
    const lap = written ? written.lap : lengthOf(file, p.tempo);
    // a take recorded from before the piece begins, and kept from its first frame (decision 116)
    if (record && !written) throw new Error('Only a performance with a voice of cells records as it plays: render it instead.');
    recording = record ? await recordOutput({ context, node, format: 'float32', prefix: `take-${Date.now()}` }) : null;
    const recordedFrom = recording?.start ?? 0;
    // its outputs (decision 186): heard on the first of them that is here while it plays
    const back = await heardOn(p.outputs ?? [], (w) => notify(w, 'warn'));
    if (back) handed.push(back);
    // its own main chain (decision 185 step 7): what it plays on this computer through it, then on as the rest is
    let into: AudioNode = node;
    const mainAt = (p.mix?.main ?? []).flatMap((a, n) => (isAudioFeature(a) ? [n] : []));
    const mainNames = mainAt.map((n) => p.mix!.main[n]!);
    if (mainNames.length) {
      const mainValues = mainAt.map((n) => p.mix?.mainValues?.[n]);
      const texts = await chainTexts(mainNames, mainValues);
      if ('why' in texts) notify(`Its main chain is passed by: ${texts.why}`, 'warn');
      else {
        const past = context.createGain();
        past.connect(node);
        const played = await playChain(context, texts.features, past, undefined, mainValues);
        const free = chainPlaying('main', played);
        const quiet = meterPast('main', context, past, node);
        handed.push(() => (free(), quiet(), played.close(), past.disconnect()));
        into = played.head;
      }
    }
    // the effects its parts share (decision 197), each into the mixer beside them
    const shared = new Map<string, PlayedGroup>();
    for (const effect of mixEffectsOf(p)) {
      // (one no part sends to isn't started)
      if (!p.mix?.strips.some((s) => s.sends?.[effect.name])) continue;
      const at = effect.audio.flatMap((a, n) => (isAudioFeature(a) ? [n] : []));
      const texts = await chainTexts(
        at.map((n) => effect.audio[n]!),
        at.map((n) => effect.audioValues?.[n]),
      );
      if ('why' in texts) {
        notify(`${effect.name} is not heard: ${texts.why}`, 'warn');
        continue;
      }
      const e = await startGroup({ context, group: effect, shared: true, into: { head: into, latency: 0 }, warn: (w) => notify(w, 'warn') });
      shared.set(effect.name, e);
      handed.push(() => e.close());
      if (stopped()) return;
    }
    const sendsInto = (name: string): SendInto[] =>
      sendsOf(p, name).flatMap(({ effect, amount }) => {
        const e = shared.get(effect);
        return e ? [{ name: effect, head: e.head, latency: e.latency, amount }] : [];
      });
    // its groups, the outermost first, each into the one it stands in
    const played = new Map<string, PlayedGroup>();
    const goes = (name: string): MixInto => played.get(groupsAround(groups, name)[0]?.name ?? '') ?? { head: into, latency: 0 };
    for (const group of [...groupsInward(groups)].reverse()) {
      const g = await startGroup({ context, group, into: goes(group.name), warn: (w) => notify(w, 'warn') });
      played.set(group.name, g);
      handed.push(() => g.close());
      if (stopped()) return;
    }
    // its parts with processors of audio, each on its own shell into its chain, started first so they can be held back to it
    const beside: Beside[] = [];
    const lanes: Lane[] = [];
    const sending: { readonly name: string; readonly sends: PlayedSends }[] = [];
    const laneName = (vi: number) => scorePartsOf(file).find((x) => x.id === p.voicings[vi]?.part)?.label ?? 'A part';
    for (const mine of apart) {
      const of = mine.map((i) => cellsVoices.of[i]!);
      const vi = of[0]!;
      const lone: CellsVoicing = { ...cellsVoices, voices: mine.map((i) => cellsVoices.voices[i]!), of };
      const r = livePiece(file, p, lone, said.title);
      if ('problem' in r) {
        notify(`${laneName(vi)} is not heard: ${r.problem}`, 'warn');
        continue;
      }
      try {
        const v = p.voicings[vi]!;
        const to = goes(stripName(p, v.part));
        const lane = await laneOf({
          text: r.text,
          pages: cellsVoices.pages,
          sounds: cellsVoices.sounds,
          context,
          from,
          voices: true,
          into: to.head,
          after: to.latency,
          sends: sendsInto(stripName(p, v.part)),
          strip: audioFeaturesOf(v).length ? stripFor(v) : {},
          audio: audioFeaturesOf(v),
          values: (v.audio ?? []).flatMap((a, n) => (isAudioFeature(a) ? [v.audioValues?.[n]] : [])),
        });
        lanes.push(lane);
        sending.push({ name: stripName(p, v.part), sends: lane.sends });
        loaded.set(lane.piece, r.text);
        beside.push({
          piece: lane.piece,
          of,
          ...(audioFeaturesOf(v).length ? { strip: lane.strip } : {}),
          stems: lineStems(lone, p.voicings.length),
          cell: (w, k) => (of.includes(w) ? knobCellOf(voiceLine(of.indexOf(w)), k) : undefined),
          rebuild: (next) => {
            const b = livePiece(file, { ...p, voicings: next.voicings }, lone, said.title);
            return 'problem' in b ? null : b.text;
          },
        });
        const free = audioFeaturesOf(v).length ? chainPlaying(`part:${v.part}`, lane.chain) : () => {};
        const quiet = audioFeaturesOf(v).length ? meterPast(`part:${v.part}`, context, lane.strip.out, to.head) : () => {};
        handed.push(() => (free(), quiet(), lane.close()));
      } catch (e) {
        notify(`${laneName(vi)} is not heard through its processors of audio: ${e instanceof Error ? e.message : String(e)}`, 'warn');
      }
      if (stopped()) return; // stopped while it started
    }
    // its audio parts (a recording, this computer's input), each through its strip and its processors of audio, laid on its start
    let sounding: AudioParts | null = null;
    if (audioParts.length) {
      const started = await startAudioParts({
        context,
        into: goes,
        sends: sendsInto,
        parts: audioParts,
        performance: p,
        from,
        loop: p.loop,
        warn: (w) => notify(w, 'warn'),
        stopped,
      });
      sounding = started;
      handed.push(() => started.close());
      if (stopped()) return;
    }
    // (whether its text is written with no end: from the start while it loops, else once Loop is turned on, and so from then on)
    let endless = p.loop;
    // (the MIDI side's parts laid anew as it plays, once it plays)
    let reroute: ((parts: readonly Part[]) => void) | null = null;
    if (written) {
      piece = await playLive({ text: written.text, pages: cellsVoices.pages, sounds: cellsVoices.sounds, context, destination: into, from, voices: true, probe: liveGives.ask });
      loaded.set(piece, written.text);
      if (stopped()) return piece.close(); // stopped while it started
      for (const l of lanes) if (!l.align(piece.start)) notify('A part with processors of audio started too late to be laid on the rest: heard late.', 'warn');
      sounding?.align(piece.start);
      // (its text's tempo moved as it starts, the transport laid at it: written as the score is, set on its bar's control)
      if (fromText && ownTempo) await piece.set(ownTempo.free, ownBpm);
      const lines = new Map(liveVoices.of.map((v, i) => [v, voiceLine(i)]));
      const it = piece;
      // (a part moved onto a device or this browser, or off it, as it plays (#272): its MIDI laid anew from the next note not
      // yet sent, its part in the text turned off or on; a part kept where it was keeps what it was laid with, its controls too)
      const rest = (q: Performance) => JSON.stringify({ ...q, voicings: [], loop: undefined });
      const keyOf = (v: Voicing | undefined) => (v ? JSON.stringify([v.part, v.to, v.transpose ?? 0]) : '');
      let laid = out.map((part, k) => ({ key: keyOf(p.voicings[outOf[k]!]), part }));
      const revoice = async (score: ScoreText, next: Performance): Promise<boolean> => {
        const q = { ...followed(file, next), loop: endless };
        if (rest(q) !== rest(p)) return false;
        const v = await voicesOf(file, q);
        if (v.cellsVoices.problems.length) return false;
        const th = await throughsOf(file, q, v.cellsVoices.of);
        if (!('why' in th)) v.cellsVoices.pages.push(...th.pages);
        const r = scoreText(score, file, q, v.cellsVoices, th);
        const now = live;
        if ('why' in r || !now || now.piece !== it || !reroute) return false;
        const parts = v.out.map((part, k) => {
          const key = keyOf(q.voicings[v.outOf[k]!]);
          return { key, part: laid.find((x) => x.key === key)?.part ?? part };
        });
        // (a device's voice a part moved onto set to its kept sound first, asked where that is the rule)
        const moved = { ...q, voicings: q.voicings.filter((w) => !laid.some((x) => x.key === keyOf(w))) };
        const refused = await sendDeviceKnobs(moved, v.used, said.title);
        if (refused.length) notify(`Not sent: ${refused.join(', ')}’s patch and knobs. It plays on with the sound the device has.`, 'warn');
        if (live !== now) return false;
        // (every page and recording it took so far kept, so its take plays again headless as it was heard)
        for (const pg of v.cellsVoices.pages) if (!liveVoices.pages.some((x) => x.name === pg.name)) liveVoices.pages.push(pg);
        Object.assign(liveVoices.sounds, v.cellsVoices.sounds);
        it.give(liveVoices.pages, liveVoices.sounds);
        const l = await loadOn(it, r.text);
        if (!l.ok || live !== now) return false;
        reroute(parts.map((x) => x.part));
        laid = parts;
        const at = scorePartsOf(file);
        performing.voices = q.voicings.flatMap((w) => {
          const t = v.used.find((u) => u.id === w.to);
          const i = at.findIndex((x) => x.id === w.part);
          return t ? [{ to: w.to, part: Math.max(0, i), words: `${at[i]?.label ?? 'a part'} on ${t.label}` }] : [];
        });
        now.take.take.moves.push({ frame: l.frame, load: r.text });
        if (!('why' in th)) liveGives.follow(said.key, th.places, true);
        live = {
          ...now,
          cell: (vi, k) => textKnobCell(r.names.get(vi) ?? [], k),
          stems: textStems(r.names, q.voicings.length),
          rebuild: (nx) => {
            const b = scoreText(score, file, { ...q, voicings: nx.voicings, loop: endless }, v.cellsVoices, th);
            return 'why' in b ? null : { text: b.text, lap: written.lap };
          },
        };
        void meterLive(live);
        sayLive();
        return true;
      };
      live = {
        key: said.key,
        piece: it,
        cell: (v, k) => (fromText ? textKnobCell(fromText.names.get(v) ?? [], k) : lines.has(v) ? knobCellOf(lines.get(v)!, k) : undefined),
        stems: fromText ? textStems(fromText.names, p.voicings.length) : lineStems(liveVoices, p.voicings.length),
        rebuild: (next) => {
          if (text && fromText) {
            const r = scoreText(text, file, { ...p, voicings: next.voicings, loop: endless }, liveVoices, through);
            return 'why' in r ? null : { text: r.text, lap: written.lap };
          }
          const r = livePiece(file, { ...p, voicings: next.voicings }, liveVoices, said.title);
          return 'problem' in r ? null : r;
        },
        ...(fromText ? { text: true, ...(ownTempo ? { control: ownTempo } : {}) } : {}),
        ...(fromText && text ? { revoice: (next: Performance) => revoice(text, next) } : {}),
        alone: !out.length,
        pitched: liveVoices.voices.some((v) => !v.drums),
        lap: written.lap,
        title: said.title,
        tempo: p.tempo,
        bpm: scoreBpm(file.tempos[0]?.micros, p.tempo),
        pages: cellsVoices.pages,
        take: {
          take: { text: written.text, rate: it.rate, chunk: LIVE_CHUNK, moves: [] },
          waits: [],
          recording,
          from: recordedFrom,
          began: {
            performance: livePerformance(file, p, liveVoices, said.title),
            voicings: $state.snapshot(p.voicings) as Voicing[],
            of: liveVoices.of,
            pages: liveVoices.pages,
            ...(fromText ? { text: true } : {}),
          },
        },
      };
      recording = null;
      // (watched since it was asked for, maybe)
      piece.probe(liveGives.ask);
      if (fromText && !('why' in through)) liveGives.follow(said.key, through.places);
      else liveGives.drop();
    }
    const it = piece;
    const taken = live?.piece === it ? live.take : null;
    let closed = false;
    const partNames = new Map(scorePartsOf(file).map((x) => [x.id, x.label]));
    const named = (i: number) => {
      const v = p.voicings[i];
      const t = v && used.find((u) => u.id === v.to);
      return `${(v && partNames.get(v.part)) ?? 'a part'} on ${t?.label ?? v?.to ?? 'a voice'}`;
    };
    const heard: Heard = {
      score: said.page,
      title: said.title,
      names: named,
      elsewhere: p.voicings.flatMap((v, i) => (used.find((t) => t.id === v.to)?.kind === 'midi' ? [named(i)] : [])),
      browser: p.voicings.flatMap((v, i) => (used.find((t) => t.id === v.to)?.kind === 'browser' ? [named(i)] : [])),
      pages: cellsVoices.pages,
      sounds: cellsVoices.sounds,
    };
    const playing = playParts(
      out,
      { ...said, kind: 'performance', through: where(used), loop: p.loop, bar: barSecondsOf(file, p.tempo) },
      lap,
      [],
      scoreBpm(file.tempos[0]?.micros, p.tempo),
      it
        ? {
            start: it.start,
            endless: () => {
              if (endless || !fromText || live?.piece !== it) return;
              endless = true;
              // (what it plays now, every change to it so far kept)
              const { take } = live.take;
              const text = endlessText(loaded.get(it)!);
              if (text !== loaded.get(it)) void loadOn(it, text).then((l) => l.ok && take.moves.push({ frame: l.frame, load: text }));
            },
            close: () => {
              if (closed) return;
              closed = true;
              if (live?.piece === it) ((live = null), sayLive());
              if (!taken?.recording) return it.close();
              void keepTake(it, context, taken, heard, said.key);
            },
          }
        : undefined,
      from,
    );
    piece = null;
    reroute = (parts) => playing.reroute(parts);
    // its live parts (this computer's keys, a device's) through their chains while it plays (decision 184)
    // (its parts' chains and its main chain stop with it; with no piece of its own, its parts' chains laid on the latest of them)
    if (!it && (lanes.length || sounding)) {
      const late = Math.max(0, ...[...shared.values()].map((e) => e.latency)); // (time for what an effect adds, decision 197)
      const last = Math.max(context.currentTime + 0.1, ...lanes.map((l) => l.heard)) + late;
      lanes.forEach((l) => l.align(last));
      sounding?.align(last);
    }
    const stripped = new Set(beside.flatMap((b) => (b.strip ? b.of : [])));
    const mine = {
      key: said.key,
      beside,
      shape: mixShape(p),
      at: mixedAt(p, stripped),
      past: stripped,
      alone: !out.length,
      remix: (q: Performance) => {
        if (sounding && !sounding.remix(q)) return false;
        const heard = mixed(q);
        for (const b of beside) b.strip?.move(stripFor(heard.voicings[b.of[0]!]));
        played.forEach((g) => g.remix(q));
        shared.forEach((e) => e.remix(q));
        for (const x of sending) x.sends.move(Object.fromEntries(sendsOf(q, x.name).map((y) => [y.effect, y.amount])));
        return true;
      },
    };
    around = mine;
    sayLive();
    // (each part's level read back as it plays, cells' taps: its meter on the page)
    if (it || beside.length) void meterLive(mine);
    const ends = handed.splice(0);
    void playing.ended.then(() => (ends.forEach((f) => f()), around === mine && ((around = null), sayLive())));
    const stopAlong = runAlong(p);
    void playing.ended.then(stopAlong);
    // the controllers played into its score's parts, heard as its stage hears them (decision 202)
    const partsKey = said.key.replace(/#pick$/, '');
    const voices = new Map(declared().map((t) => [t.id, t]));
    const unhear = partInputs.hear(partsKey, 'play', { performance: performed, parts: scorePartsOf(file), targetOf: (id) => voices.get(id) });
    void playing.ended.then(unhear);
    // its voices lit on a setup's graph while it plays, each in its part's colour (cell-universe#282)
    const partsAt = scorePartsOf(file).map((x) => x.id);
    performing.key = said.key;
    performing.voices = p.voicings.flatMap((v, i) => (used.some((t) => t.id === v.to) ? [{ to: v.to, part: Math.max(0, partsAt.indexOf(v.part)), words: named(i) }] : []));
    void playing.ended.then(() => {
      if (performing.key !== said.key) return;
      performing.key = null;
      performing.voices = [];
    });
    // a device leading: its tempo followed while it plays (decision 106), a part cells renders keeping it where it began
    const began = clocks.leading()?.bpm;
    if (began && !it) void playing.ended.then(clocks.onTempo((bpm) => playback.retempo(said.key, bpm / began)));
  } finally {
    piece?.close();
    handed.forEach((f) => f());
    void recording?.stop().then((f) => dropTake(f.path));
    if (!stopped()) playback.prepare(null);
  }
}

/** A play's parts on instruments of cells as they are heard, each with its instrument's page and its notes in seconds. */
export interface OnCells {
  readonly bpm: number;
  readonly seconds: number;
  readonly bar: number;
  readonly loops: boolean;
  readonly parts: readonly {
    readonly name: string;
    readonly drums: boolean;
    readonly level: number;
    readonly knobs: Readonly<Record<string, number>>;
    readonly notes: readonly { readonly at: number; readonly length: number; readonly key: number; readonly velocity: number }[];
    readonly instrument: { readonly name: string; readonly text: string };
  }[];
  /** What of it is not in them, each in a few words. */
  readonly left: readonly string[];
}

/**
 * What a kept play's instruments of cells are given to play (decision 206): each part's notes through its processors of
 * events, moved, swung and timed, at its strip's level, its instrument's knobs as set; for a device that plays it alone.
 * Its parts of other scores are in it; what only this computer does to a sound isn't, and is said.
 */
export async function playOnCells(page: LibraryPage): Promise<OnCells> {
  const source = page.source && 'page' in page.source ? pageNamed(page.source.page) : undefined;
  if (!source || !isPerformable(source)) throw new Error('it has no score of its own');
  const { file, performance } = await accompaniedOf(await midiOf(source), performanceOf(page.meta));
  const p = mixed(performance, true);
  const here = declared();
  const at = (v: Voicing) => here.find((t) => t.id === v.to);
  const heard = p.voicings.filter((v) => !v.muted && v.level !== 0);
  const mine = heard.filter((v) => at(v)?.cells);
  const { cellsVoices, problems } = await voicesOf(file, { ...p, voicings: mine });
  const parts = scorePartsOf(file);
  const elsewhere = [...new Set(heard.filter((v) => !at(v)?.cells).map((v) => at(v)))].map((t) =>
    t ? `what ${t.kind === 'browser' ? 'this browser' : `${t.group} ${t.label}`} plays` : 'a voice that is gone',
  );
  const audio = mine.some((v) => v.audio?.length) || mixGroupsOf(p).some((g) => g.audio.length) || mixEffectsOf(p).length > 0;
  return {
    bpm: scoreBpm(file.tempos[0]?.micros, p.tempo),
    seconds: lengthOf(file, p.tempo),
    bar: barSecondsOf(file, p.tempo),
    loops: p.loop,
    parts: cellsVoices.voices.map((v, i) => {
      const voicing = mine[cellsVoices.of[i]!]!;
      return {
        name: performance.names?.[voicing.part] ?? parts.find((x) => x.id === voicing.part)?.label ?? voicing.part,
        drums: v.drums,
        level: voicing.level ?? 1,
        knobs: { ...v.knobs },
        notes: timed({ ...file, notes: [...v.notes] }, p.tempo, p.swing),
        instrument: cellsVoices.pages.find((x) => x.name === voicing.to)!,
      };
    }),
    left: [
      ...new Set([
        ...elsewhere,
        ...(audioPartsOf(p).length || p.others?.length ? ['its live parts'] : []),
        ...(audio ? ['its effects'] : []),
        ...(mine.some((v) => v.pan) ? ['where its parts are panned'] : []),
        ...(mine.some((v) => v.sweeps && Object.keys(v.sweeps).length) ? ['its knobs’ moves'] : []),
        ...problems,
      ]),
    ],
  };
}

/** A part of a play as it is heard, on whatever voice it has: its notes in quarter notes of the score, swung. */
export interface HeardVoice {
  readonly name: string;
  readonly drums: boolean;
  readonly level: number;
  readonly pan: number;
  /** The voice it is on, where it is declared here. */
  readonly target?: AuditionTarget;
  readonly voicing: Voicing;
  readonly range: readonly [number, number];
  /** The program its score names for it, General MIDI's, from 0. */
  readonly program?: number;
  readonly notes: readonly { readonly at: number; readonly length: number; readonly key: number; readonly velocity: number }[];
}
/** A kept play as it is heard, each part on its voice, in the score's own time (decision 222): for a device that plays it alone. */
export interface HeardOnVoices {
  readonly source: ItemPage;
  readonly bar: number;
  readonly length: number;
  readonly loops: boolean;
  readonly tempos: readonly { readonly at: number; readonly bpm: number }[];
  /** The quarter note of the score a second of it as written falls on. */
  readonly quarterAt: (seconds: number) => number;
  readonly parts: readonly HeardVoice[];
  readonly left: readonly string[];
}

/** What a kept play's voices are given to play, wherever each is, plugged in or not. */
export async function playOnVoices(page: LibraryPage): Promise<HeardOnVoices> {
  const source = page.source && 'page' in page.source ? pageNamed(page.source.page) : undefined;
  if (!source || !isPerformable(source)) throw new Error('it has no score of its own');
  const { file, performance } = await accompaniedOf(await midiOf(source), performanceOf(page.meta));
  const p = mixed(performance, true);
  const rig = rigOf(p, rigKnows);
  const [here, scored] = [declared(), scorePartsOf(file)];
  const quarters = (tick: number) => swing(tick, file.ppq, p.swing) / file.ppq;
  const parts: HeardVoice[] = [];
  for (const [at, v] of p.voicings.entries()) {
    const part = scored.find((x) => x.id === v.part);
    if (!part || v.muted || v.level === 0) continue;
    const target = here.find((t) => t.id === v.to);
    const drums = target ? target.role === 'drums' : part.drums;
    const f = await voiceFile(file, p, rig, at, part, part.drums || drums);
    const program = file.controls?.find((c) => c.track === part.track && c.channel === part.channel && (c.data[0]! & 0xf0) === 0xc0)?.data[1];
    parts.push({
      name: performance.names?.[v.part] ?? part.label,
      drums,
      level: v.level ?? 1,
      pan: v.pan ?? 0,
      ...(target ? { target } : {}),
      voicing: v,
      range: part.range,
      ...(program !== undefined ? { program } : {}),
      notes: f.notes.map((n) => ({ at: quarters(n.tick), length: quarters(n.tick + n.ticks) - quarters(n.tick), key: n.key, velocity: n.velocity })),
    });
  }
  const meter = file.meters[0] ?? { numerator: 4, denominator: 4 };
  const tempos = file.tempos.length ? file.tempos : [{ tick: 0, micros: 500000 }];
  const audio = p.voicings.some((v) => v.audio?.length) || mixGroupsOf(p).some((g) => g.audio.length) || mixEffectsOf(p).length > 0;
  return {
    source,
    bar: (meter.numerator * 4) / meter.denominator,
    length: file.end / file.ppq,
    loops: p.loop,
    tempos: tempos.map((t) => ({ at: t.tick / file.ppq, bpm: scoreBpm(t.micros, p.tempo) })),
    quarterAt: (seconds) => {
      const last = tempos.filter((t) => secondsAt(file, t.tick) <= seconds + 1e-9).at(-1) ?? tempos[0]!;
      return (last.tick + ((seconds - secondsAt(file, last.tick)) * 1e6 * file.ppq) / last.micros) / file.ppq;
    },
    parts,
    left: [
      ...(audioPartsOf(p).length || p.others?.length ? ['its live parts'] : []),
      ...(audio ? ['its effects'] : []),
      ...(parts.some((x) => x.voicing.sweeps && Object.keys(x.voicing.sweeps).length) ? ['its knobs’ moves'] : []),
      ...(file.controls?.some((c) => (c.data[0]! & 0xf0) === 0xb0 && c.data[1] !== 0 && c.data[1] !== 32) ? ['its score’s controllers'] : []),
      ...rig.problems,
    ],
  };
}

/**
 * A performance's voices of cells rendered to a recording (decision 105), headless and whole: its length at its tempo,
 * the rest rings out; a part on a device or this browser isn't in it, and the note says which. Its source is the score.
 */
export async function renderPerformance(file: MidiFile, p: Performance, score: string, title: string): Promise<string | undefined> {
  let at: string | undefined;
  await session.task(`Rendering ${title}…`, async () => {
    // (its groups' levels on their voices: no processor of audio is in it, a group's no more than a part's)
    const q = mixed({ ...p, loop: false }, true);
    const { used, cellsVoices } = await voicesOf(file, q);
    if (!cellsVoices.voices.length) throw new Error('No voice of it is an instrument of cells: only those render.');
    const left = used.filter((t) => !t.cells).map((t) => `${t.group} ${t.label}`);
    const r = await renderVoices(file, q, cellsVoices, title, lengthOf(file, p.tempo));
    const said = [...cellsVoices.problems, ...r.diagnostics];
    const got = await samplePages(
      { name: `${title}.wav`, bytes: r.wav },
      {
        dir: 'recordings/rendered',
        sha256,
        added: now(),
        tags: ['rendered', 'cells', PERFORMANCE_TAG],
        title,
        source: `[[${score}]]`,
        note: `[[${score}]] performed on instruments of cells and rendered by cells: ${r.seconds.toFixed(2)} s, peak ${r.peakDb.toFixed(1)} dBFS.${left.length ? ` Left out, played elsewhere: ${[...new Set(left)].join(', ')}.` : ''}${said.length ? ` cells said: ${said.slice(0, 5).join('; ')}.` : ''}`,
        taken: session.taken,
      },
    );
    if ('problem' in got) throw new Error(got.problem);
    const peaks = peaksOfWav(r.wav);
    if (!('problem' in peaks) && peaks.block === PEAK_BLOCK) await keepPeaks(session.store!, got.hash, peaks);
    await keep({ say: `${title} rendered: ${r.seconds.toFixed(2)} s.`, write: got.files });
    at = got.files[1]!.path.replace(/\.md$/, '');
  });
  return at;
}

/** A performance at the leader's tempo while a device leads and is heard with one (decision 080), else as it is. */
export function followed(file: MidiFile, p: Performance): Performance {
  const bpm = clocks.leading()?.bpm;
  return bpm ? { ...p, tempo: bpm / scoreBpm(file.tempos[0]?.micros) } : p;
}

/**
 * A performance armed to start on the leader's Start (or Continue) and stop on its Stop, while a device leads
 * (decision 080): one at a time, by its key; arming another disarms it.
 */
class Armed {
  key = $state<string | null>(null);
  #off: (() => void) | null = null;

  arm(file: MidiFile, p: Performance, said: { key: string; title: string; page?: string }, failed: (why: string) => void, text?: ScoreText): void {
    this.disarm();
    this.key = said.key;
    this.#off = clocks.onRun((what) => {
      if (what === 'stop') {
        if (playback.playing(said.key)) playback.stop();
        return;
      }
      if (!playback.playing(said.key)) perform(file, p, said, false, text).catch((e: unknown) => failed(e instanceof Error ? e.message : String(e)));
    });
  }

  disarm(): void {
    this.#off?.();
    this.#off = null;
    this.key = null;
  }
}

export const armed = new Armed();
