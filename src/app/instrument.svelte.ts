// An instrument played from its own page (decisions 122 and 125): once its preconditions hold (decision 123), its keys
// auto-play an audition on it and on nothing else, chosen in a list whose default suits it (a bass over the bassline),
// the notes sounding lit on its keys; an instrument of cells' with its knobs as the page sets them, a knob turned while
// it plays heard live (decision 114), or the audition played again as turned. The knobs are this visit's, by page.
// The audition is a mini performance of two tracks (decision 160): the lead on the instrument itself, locked, and an
// accompaniment, optional, on any other voice (a beat under a synth, a bassline over a kit), moved and looped as one; drawn
// and played by the stage every page that plays shares (decision 185 step 6), its transport, lanes and mix.
import {
  WITH_SETUP_TAG,
  auditionPlay,
  isItem,
  sameAudition,
  type Audition,
  auditionStage,
  isReady,
  keysPart,
  scorePartsOf,
  type ItemPage,
  type LibraryPage,
  type MidiFile,
  type Performance,
  type SetupPage,
} from '../core';
import { untrack } from 'svelte';
import type { Knob } from '../core/cells/perform';
import { panelOfPage } from '../web/cells/client';
import { auditionFile, auditions, drumAuditions } from './auditions.svelte';
import { cells } from './cells.svelte';
import { playableOf } from './contrib/index';
import { allOn, openPerformance, perform, playsLive, savePerformance, turnLive } from './perform.svelte';
import { setups } from './setups.svelte';
import { turnedOf } from './device/voice-turned.svelte';
import { hands } from './hands.svelte';
import { drafts } from './drafts.svelte';
import { keepAuditionOf, keptAudition } from './kept-audition';
import { playback } from './playback.svelte';
import { timed } from './player';
import { takesDrums, targets, type AuditionTarget } from './targets.svelte';

/** The audition an instrument's tag asks for first, by the audition's tag: a bass over the bassline, a pad over the chords. */
const SUITS: readonly (readonly [string, string])[] = [
  ['bass', 'bassline'],
  ['lead', 'melody'],
  ['pad', 'chords'],
  ['keys', 'arpeggiator'],
];

/** Whether a page is an instrument of cells: what this plays. */
export const isCellsInstrument = (p: { kind: string; cells?: unknown }): boolean => p.kind === 'instrument' && !!p.cells;

/** How long after the last turn a knob a load moves is loaded, in ms: a drag settles first. */
const LOAD_AFTER = 200;

/** An instrument's audition as its stage stands (decision 185 step 6): its score, how it plays now, its lead's parts. */
export interface Staged {
  readonly file: MidiFile;
  readonly performance: Performance;
  readonly lead: readonly string[];
  /** Plays it, or stops it where it plays: the stage's own Play. */
  readonly hear?: () => Promise<void>;
}

class InstrumentPlay {
  /** Each page's knobs as turned in this visit, by page and knob; a knob not here rests at its default. */
  knobs = $state<Record<string, Record<string, number>>>({});
  /** Each page's panel, read by cells (decision 105): its knobs at their defaults; a kit has none. */
  panels = $state<Record<string, readonly Knob[]>>({});
  /** The audition each page is heard over, where the person chose one. */
  picked = $state<Record<string, string>>({});
  /** Each page's accompaniment, where one is on: the voice it plays on and the score it plays, by id and by page. */
  backing = $state<Record<string, { readonly voice: string; readonly score?: string }>>({});
  /** The pages played along: their accompaniment alone heard, their lead shown on the keys for a hand to play (#350 step 5). */
  alongs = $state<Record<string, true>>({});
  /** Each page's level on its front panel, where turned from 1 (decision 190). */
  levels = $state<Record<string, number>>({});
  /** Each page's audition taken back to what it keeps, counted: its stage made anew. */
  reverts = $state<Record<string, number>>({});
  /** The pages whose kept audition was read into this visit (decision 190 step 4): once a visit, as each opens. */
  #opened = new Set<string>();
  /** Each page's stage as it stands, from its panel. */
  staged = $state.raw<Record<string, Staged>>({});
  /** The pages to play again as their stage comes anew (an audition picked, an accompaniment put on, as it played). */
  #again = new Set<string>();
  problem = $state('');

  private loadLater: ReturnType<typeof setTimeout> | undefined;

  /** The key its playback goes by. */
  key = (page: LibraryPage): string => `instrument:${page.name}`;
  playing = (page: LibraryPage): boolean => playback.preparing === this.key(page) || playback.playing(this.key(page));

  /** Where it plays, once every precondition holds: its voice; none before (decision 123). */
  voiceOf(page: LibraryPage): AuditionTarget | undefined {
    const p = playableOf(page);
    return p && isReady(p.lines) ? p.voice : undefined;
  }

  drums = (page: LibraryPage): boolean => {
    const v = this.voiceOf(page);
    return v ? takesDrums(v) : page.tags.includes('drums');
  };

  /** What it may be heard over: drum scores for a kit, else the auditions (decision 049). */
  list(page: LibraryPage): ItemPage[] {
    return this.drums(page) ? drumAuditions() : auditions();
  }

  /** The audition it is heard over: the one chosen, else the first its tag suits, else the first. */
  chosen(page: LibraryPage): ItemPage | undefined {
    const all = this.list(page);
    const picked = all.find((a) => a.name === this.picked[page.name]);
    if (picked) return picked;
    const suits = SUITS.filter(([tag]) => page.tags.includes(tag)).map(([, a]) => a);
    return all.find((a) => suits.some((t) => a.tags.includes(t))) ?? all[0];
  }

  /** What may accompany it: beats under a pitched instrument, the auditions over a kit. */
  backingList(page: LibraryPage): ItemPage[] {
    return this.drums(page) ? auditions() : drumAuditions();
  }

  /** The voices an accompaniment may play on: those of the other kind, the instrument's own left out. */
  backingVoices(page: LibraryPage): AuditionTarget[] {
    const own = this.voiceOf(page);
    const drums = this.drums(page);
    return targets().filter((t) => t.role !== 'passed' && !t.shares && takesDrums(t) !== drums && t.id !== own?.id);
  }

  /** Its accompaniment where one is on and its voice is still declared: the voice and the score (the first, else the one chosen). */
  accompaniment(page: LibraryPage): { readonly voice: AuditionTarget; readonly score: ItemPage | undefined } | undefined {
    const b = this.backing[page.name];
    const voice = b && this.backingVoices(page).find((t) => t.id === b.voice);
    if (!voice) return undefined;
    const all = this.backingList(page);
    return { voice, score: all.find((a) => a.name === b.score) ?? all[0] };
  }

  /** An accompaniment put on a voice, or taken off: heard from the start where it plays. */
  accompany(page: LibraryPage, voice: string | undefined): void {
    const { [page.name]: was, ...rest } = this.backing;
    this.backing = voice ? { ...rest, [page.name]: { voice, ...(was?.score ? { score: was.score } : {}) } } : rest;
    this.again(page);
  }

  /** The score its accompaniment plays. */
  backWith(page: LibraryPage, score: string): void {
    const b = this.backing[page.name];
    if (!b) return;
    this.backing = { ...this.backing, [page.name]: { ...b, score } };
    this.again(page);
  }

  /**
   * What plays on it now kept as a play (decision 184, #350 step 8): its lead score's parts on its voice (none where it is
   * played along), the accompaniment's with their score, this computer's keys a live part into it; kept in a setup too,
   * where one is given, the keys' part among its live parts. The play's page, opened; none where nothing plays on it yet.
   */
  async keep(page: LibraryPage, setup?: SetupPage): Promise<string | undefined> {
    this.problem = '';
    const voice = this.voiceOf(page);
    const audition = this.chosen(page);
    if (!voice || !audition) return void (this.problem = 'Nothing to keep yet: it plays nothing.');
    try {
      const lead = await auditionFile(audition);
      const backing = this.accompaniment(page);
      const other = backing?.score ? await auditionFile(backing.score) : undefined;
      // (a device voice's knobs as turned and its patch as picked on its Setup view, sent again as the play starts)
      const device = voice.kind === 'midi' ? turnedOf(voice.id) : {};
      const knobs = this.knobsFor(page, voice) ?? device.knobs;
      const sound = { ...(knobs ? { knobs } : {}), ...(device.chosen ? { chosen: device.chosen } : {}) };
      // (as its stage stands: its lead's voices as the lanes have them, moved and looped as its transport is)
      const staged = this.staged[page.name];
      const leads = staged ? staged.performance.voicings.filter((v) => staged.lead.includes(v.part)) : this.performanceOn(page, voice, lead).voicings;
      const now = {
        lead: other && this.playsAlong(page) ? [] : leads.map((v) => ({ ...v, ...sound })),
        keys: { part: '', to: voice.id, ...sound },
        ...(voice.kind === 'midi' && voice.channel ? { channel: voice.channel } : {}),
        ...(other && backing?.score ? { backing: { score: backing.score.name, parts: scorePartsOf(other).map((x) => x.id), to: backing.voice.id } } : {}),
        transpose: staged?.performance.transpose ?? 0,
        loop: staged?.performance.loop ?? true,
        ...(setup ? { setup: setup.name } : {}),
      };
      const at = await savePerformance(audition, auditionPlay(now), `${page.title}, ${audition.title}`, setup ? [WITH_SETUP_TAG] : []);
      if (setup) await setups.keepPart(setup, keysPart(now));
      if (at) openPerformance(at);
      return at;
    } catch (e) {
      this.problem = e instanceof Error ? e.message : String(e);
      return undefined;
    }
  }

  /**
   * Its audition as its page keeps it (decision 190 step 4), read into this visit the first time the page opens: what it
   * is heard over, its accompaniment, played along, its knobs, its level. A later visit's choices stand till Revert; those
   * not kept yet are on its draft (decision 211), taken up here.
   */
  open(page: LibraryPage): void {
    if (this.#opened.has(page.name)) return;
    this.#opened.add(page.name);
    this.#take(page, drafts.taken<Audition>(page.name, 'its audition', keptAudition(page) ?? {}) ?? keptAudition(page));
  }

  /** Its audition kept or reverted while its page is closed: the page opens as it is kept, not as this visit left it. */
  closed(name: string): void {
    this.#opened.delete(name);
  }

  /** Its audition as this visit has it, as its page would keep it. */
  auditionNow(page: LibraryPage): Audition {
    const b = this.backing[page.name];
    const knobs = this.knobs[page.name];
    const level = this.levels[page.name];
    return {
      ...(this.picked[page.name] ? { over: this.picked[page.name] } : {}),
      ...(b ? { with: { voice: b.voice, ...(b.score ? { score: b.score } : {}) } } : {}),
      ...(this.alongs[page.name] ? { along: true as const } : {}),
      ...(knobs && Object.keys(knobs).length ? { knobs: { ...knobs } } : {}),
      ...(level !== undefined && level !== 1 ? { level } : {}),
    };
  }

  /** Whether this visit's audition differs from what its page keeps. */
  changed = (page: LibraryPage): boolean => !sameAudition(this.auditionNow(page), keptAudition(page));

  /** This visit's audition kept, on its page or on the page below it (decisions 190 and 210); or the one given (some of its changes, decision 201). */
  keepAudition(page: LibraryPage, a: Audition = this.auditionNow(page)): Promise<boolean> {
    return keepAuditionOf('Keeping its audition…', page, a, `${page.title} opens with this audition now.`);
  }

  /** Its audition taken back to what its page keeps: heard so, its stage made anew. */
  revertAudition(page: LibraryPage): void {
    this.setAudition(page, keptAudition(page));
  }

  /** Its audition set for this visit (some of its changes reverted, decision 201): heard so, its stage made anew. */
  setAudition(page: LibraryPage, a: Audition | undefined): void {
    this.#take(page, a);
    this.reverts = { ...this.reverts, [page.name]: (this.reverts[page.name] ?? 0) + 1 };
    if (isItem(page))
      for (const k of this.panels[page.name] ?? []) {
        this.heardTurned(page, k, this.value(page, k));
        hands.turned(page.name, k, this.value(page, k), this.knobs[page.name] ?? {});
      }
    this.again(page);
  }

  /** Its level on its front panel, kept for this visit. */
  setLevel(page: LibraryPage, level: number): void {
    this.levels = { ...this.levels, [page.name]: level };
  }

  #take(page: LibraryPage, a: Audition | undefined): void {
    const without = <T>(r: Record<string, T>): Record<string, T> => Object.fromEntries(Object.entries(r).filter(([k]) => k !== page.name));
    this.picked = a?.over ? { ...this.picked, [page.name]: a.over } : without(this.picked);
    this.backing = a?.with ? { ...this.backing, [page.name]: { voice: a.with.voice, ...(a.with.score ? { score: a.with.score } : {}) } } : without(this.backing);
    this.alongs = a?.along ? { ...this.alongs, [page.name]: true } : without(this.alongs);
    this.knobs = a?.knobs ? { ...this.knobs, [page.name]: { ...a.knobs } } : without(this.knobs);
    this.levels = a?.level !== undefined ? { ...this.levels, [page.name]: a.level } : without(this.levels);
  }

  /** Played along or not: heard from the start where it plays. */
  setAlong(page: LibraryPage, on: boolean): void {
    const { [page.name]: _, ...rest } = this.alongs;
    this.alongs = on ? { ...rest, [page.name]: true } : rest;
    this.again(page);
  }

  playsAlong = (page: LibraryPage): boolean => !!this.alongs[page.name];

  /**
   * Its audition as the stage starts it (decision 185 step 6), or why there is none: the lead over the audition chosen on
   * it with its knobs, its accompaniment beside it, and what the playback names it.
   */
  async seedOf(page: LibraryPage): Promise<{ readonly stage: ReturnType<typeof auditionStage>; readonly title: string } | { readonly why: string }> {
    const voice = this.voiceOf(page);
    if (!voice) return { why: 'It can’t be played yet: see what stands in the way above.' };
    const audition = this.chosen(page);
    if (!audition) return { why: 'Nothing to play on it: add the seed (in the palette, Ctrl K), or tag a score `audition`.' };
    const backing = this.accompaniment(page);
    const lead = await auditionFile(audition);
    const other = backing?.score ? { file: await auditionFile(backing.score), voice: backing.voice.id } : undefined;
    const knobs = this.knobsFor(page, voice);
    const level = untrack(() => this.levels[page.name]);
    const stage = auditionStage(lead, voice.id, {
      ...(knobs ? { knobs } : {}),
      ...(other ? { other } : {}),
      along: this.playsAlong(page),
      ...(level !== undefined ? { level } : {}),
    });
    return { stage, title: `${audition.title} on ${page.title}${other && backing?.score ? `, ${backing.score.title} on ${backing.voice.label}` : ''}` };
  }

  /** Its stage as it stands, set by its panel; none once the panel goes. Played where it was to be played again as it came. */
  stage(page: LibraryPage, s: Staged | undefined): void {
    // (read without being followed: set from an effect)
    const { [page.name]: _, ...rest } = untrack(() => this.staged);
    this.staged = s ? { ...rest, [page.name]: s } : rest;
    if (s?.hear && this.#again.delete(page.name)) untrack(() => void s.hear!());
  }

  /** Its panel read by cells once, from its text. */
  async panel(page: ItemPage): Promise<void> {
    if (page.name in this.panels) return;
    this.panels = { ...this.panels, [page.name]: [] };
    try {
      const got = await panelOfPage(page.name, await cells.textOf(page));
      this.panels = { ...this.panels, [page.name]: got.knobs };
    } catch {
      // (a panel cells can't read: no knobs shown, and hearing it says why)
    }
  }

  value(page: LibraryPage, k: Knob): number {
    return this.knobs[page.name]?.[k.name] ?? k.value;
  }

  /** Whether any knob is away from its default. */
  turned(page: LibraryPage): boolean {
    return Object.keys(this.knobs[page.name] ?? {}).length > 0;
  }

  /** The knobs a voice of it takes: an instrument of cells' as turned here; none for a device's. */
  knobsFor(page: LibraryPage, voice: AuditionTarget): Record<string, number> | undefined {
    const knobs = this.knobs[page.name];
    return voice.cells && knobs && Object.keys(knobs).length ? { ...knobs } : undefined;
  }

  /** Every part of a score on it: the performance its keys auto-play, or a score is given to perform on it. */
  performanceOn(page: LibraryPage, voice: AuditionTarget, file: MidiFile): Performance {
    const all = allOn(scorePartsOf(file), voice);
    const knobs = this.knobsFor(page, voice);
    return { ...all, voicings: all.voicings.map((v) => (knobs ? { ...v, knobs } : v)) };
  }

  /** Its keys auto-playing its audition on its stage, or stopped when they do; nothing where its preconditions don't hold. */
  async hear(page: LibraryPage): Promise<void> {
    if (this.playing(page)) return playback.stop();
    this.problem = '';
    const staged = this.staged[page.name];
    if (staged?.hear) return staged.hear();
    // (no stage drawn for it: its audition as the stage would start it)
    const key = this.key(page);
    try {
      playback.prepare(key);
      const seed = await this.seedOf(page);
      if ('why' in seed) {
        playback.prepare(null);
        return void (this.problem = seed.why);
      }
      if (playback.preparing !== key) return; // stopped while its notes were made
      await perform(seed.stage.file, seed.stage.performance, { key, title: seed.title, page: page.name });
    } catch (e) {
      playback.prepare(null);
      this.problem = e instanceof Error ? e.message : String(e);
    }
  }

  /** The notes its lead plays, in seconds from its start, each on the key it lands on (a drum on its pad, a pitch moved as the whole is). */
  #lit(page: LibraryPage): { readonly at: number; readonly length: number; readonly key: number }[] {
    const staged = this.staged[page.name];
    const voice = this.voiceOf(page);
    if (!staged || !voice) return [];
    const p = staged.performance;
    const drums = takesDrums(voice);
    const lit = (k: number) => (drums ? (voice.voice?.drum?.(k) ?? k) : k + p.transpose);
    return timed(staged.file, p.tempo, p.swing)
      .filter((_, i) => staged.lead.includes(`${staged.file.notes[i]!.track}:${staged.file.notes[i]!.channel}`))
      .map((n) => ({ at: n.at, length: n.length, key: lit(n.key) }));
  }

  /** The keys sounding now in what auto-plays on it, by where its readhead is; none while it doesn't. */
  sounding(page: LibraryPage): Set<number> {
    const t = playback.playing(this.key(page)) ? playback.at() : undefined;
    if (t === undefined) return new Set();
    return new Set(
      this.#lit(page)
        .filter((n) => n.at <= t && t < n.at + n.length)
        .map((n) => n.key),
    );
  }

  /** The lowest and highest key its lead plays; none before its stage is drawn. */
  span(page: LibraryPage): { readonly low: number; readonly high: number } | undefined {
    const notes = this.#lit(page);
    if (!notes.length) return undefined;
    return { low: Math.min(...notes.map((n) => n.key)), high: Math.max(...notes.map((n) => n.key)) };
  }

  /** Heard over another audition: again from its start where it plays. */
  pick(page: LibraryPage, audition: string): void {
    this.picked = { ...this.picked, [page.name]: audition };
    this.again(page);
  }

  /** A knob turned: kept for this visit, and heard as it plays, in place where cells moves it live, else loaded on its beat. */
  turn(page: ItemPage, k: Knob, x: number): void {
    this.knobs = { ...this.knobs, [page.name]: { ...(this.knobs[page.name] ?? {}), [k.name]: x } };
    this.heardTurned(page, k, x);
    hands.turned(page.name, k, x, this.knobs[page.name]!);
  }

  /** Every knob back at its default. */
  reset(page: ItemPage): void {
    const { [page.name]: _, ...rest } = this.knobs;
    this.knobs = rest;
    for (const k of this.panels[page.name] ?? []) {
      this.heardTurned(page, k, k.value);
      hands.turned(page.name, k, k.value, {});
    }
  }

  private heardTurned(page: ItemPage, k: Knob, x: number): void {
    const key = this.key(page);
    const staged = this.staged[page.name];
    if (!staged || !playsLive(key)) return;
    const knobs = { ...(this.knobs[page.name] ?? {}) };
    const performance: Performance = { ...staged.performance, voicings: staged.performance.voicings.map((v) => (staged.lead.includes(v.part) ? { ...v, knobs } : v)) };
    const go = async () => {
      for (const [i, v] of performance.voicings.entries()) if (staged.lead.includes(v.part) && !(await turnLive(key, performance, i, k.name, x, k.live))) return this.again(page);
    };
    clearTimeout(this.loadLater);
    if (k.live) void go();
    else this.loadLater = setTimeout(() => void go(), LOAD_AFTER);
  }

  /** Played again from its start, as turned or as changed: where it couldn't be changed in place. */
  private again(page: LibraryPage): void {
    if (!playback.playing(this.key(page))) return;
    playback.stop();
    // (its stage comes anew with the change and plays as it comes; none drawn, played here)
    if (this.staged[page.name]) this.#again.add(page.name);
    else void this.hear(page);
  }
}

export const instrument = new InstrumentPlay();
