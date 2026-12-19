// An instrument played from its own page (decisions 122 and 125): once its preconditions hold (decision 123), its keys
// auto-play an audition on it and on nothing else, chosen in a list whose default suits it (a bass over the bassline),
// the notes sounding lit on its keys; an instrument of cells' with its knobs as the page sets them, a knob turned while
// it plays heard live (decision 114), or the audition played again as turned. The knobs are this visit's, by page.
// The audition is a mini performance of two tracks (decision 160): the lead on the instrument itself, locked, and an
// accompaniment, optional, on any other voice (a beat under a synth, a bassline over a kit), moved and looped as one.
import {
  WITH_SETUP_TAG,
  auditionPlay,
  duet,
  isAccompaniment,
  isReady,
  keysPart,
  scorePartsOf,
  type ItemPage,
  type LibraryPage,
  type MidiFile,
  type Performance,
  type SetupPage,
} from '../core';
import type { Knob } from '../core/cells/perform';
import { panelOfPage } from '../web/cells/client';
import { auditionFile, auditions, drumAuditions } from './auditions.svelte';
import { cells } from './cells.svelte';
import { playableOf } from './contrib/index';
import { allOn, openPerformance, perform, playsLive, savePerformance, transposeLive, turnLive } from './perform.svelte';
import { setups } from './setups.svelte';
import { turnedOf } from './device/voice-turned.svelte';
import { hands } from './hands.svelte';
import { playback } from './playback.svelte';
import { timed, type TransposeMode } from './player';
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

/** A note of what auto-plays, in seconds from its start. */
interface Sounding {
  readonly at: number;
  readonly length: number;
  readonly key: number;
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
  /** Each page's audition moved by semitones, drums kept on their keys. */
  transposes = $state<Record<string, number>>({});
  /** The pages whose audition plays once, not round and round. */
  once = $state<Record<string, true>>({});
  /** The pages played along: their accompaniment alone heard, their lead shown on the keys for a hand to play (#350 step 5). */
  alongs = $state<Record<string, true>>({});
  problem = $state('');
  /** What auto-plays now: its page, the performance it plays as, and its notes in seconds. */
  #now = $state.raw<{
    page: string;
    file: MidiFile;
    performance: Performance;
    notes: readonly Sounding[];
    /** Its lead's keys kept as they are (drums), never moved by a transposition. */
    fixed: boolean;
    /** Semitones it is moved by now on top of what it began as (decision 160), as heard. */
    shift: number;
  } | null>(null);
  /** When a transposition made while it plays is heard (decision 160): the next note, the next lap's start, or that lap alone. */
  transposeMode = $state<TransposeMode>('now');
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
    return targets().filter((t) => t.role !== 'passed' && takesDrums(t) !== drums && t.id !== own?.id);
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
      const now = {
        lead: other && this.playsAlong(page) ? [] : this.performanceOn(page, voice, lead).voicings.map((v) => ({ ...v, ...sound })),
        keys: { part: '', to: voice.id, ...sound },
        ...(voice.kind === 'midi' && voice.channel ? { channel: voice.channel } : {}),
        ...(other && backing?.score ? { backing: { score: backing.score.name, parts: scorePartsOf(other).map((x) => x.id), to: backing.voice.id } } : {}),
        transpose: this.transposeOf(page),
        loop: this.loops(page),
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

  /** Played along or not: heard from the start where it plays. */
  setAlong(page: LibraryPage, on: boolean): void {
    const { [page.name]: _, ...rest } = this.alongs;
    this.alongs = on ? { ...rest, [page.name]: true } : rest;
    this.again(page);
  }

  playsAlong = (page: LibraryPage): boolean => !!this.alongs[page.name];
  transposeOf = (page: LibraryPage): number => this.transposes[page.name] ?? 0;
  loops = (page: LibraryPage): boolean => !this.once[page.name];

  /**
   * Moved by semitones (decision 160): where it plays, as its mode says, from the next note, the next lap's start, or for
   * that lap alone, then back; again from its start where what plays can't be moved in place.
   */
  transpose(page: LibraryPage, by: number): void {
    const was = this.transposeOf(page);
    this.transposes = { ...this.transposes, [page.name]: by };
    const now = this.#now;
    const key = this.key(page);
    if (!now || now.page !== page.name || !playback.playing(key)) return;
    const at = transposeLive(key, now.file, now.performance, by, this.transposeMode);
    if (!at) return this.again(page);
    const heard = (to: number) => () => {
      if (this.#now?.file === now.file) this.#now = { ...this.#now, shift: to - now.performance.transpose };
    };
    setTimeout(heard(by), at.inMs);
    if (at.backInMs === undefined) return;
    setTimeout(() => {
      heard(was)();
      // (once: the transposition said as it was, unless it was moved again meanwhile)
      if (this.transposes[page.name] === by) this.transposes = { ...this.transposes, [page.name]: was };
    }, at.backInMs);
  }

  /** Looping or once: the playback's loop set in place. */
  setLoop(page: LibraryPage, loop: boolean): void {
    const { [page.name]: _, ...rest } = this.once;
    this.once = loop ? rest : { ...rest, [page.name]: true };
    if (playback.playing(this.key(page))) playback.setLoop(loop);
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

  /** Its keys auto-playing its audition, or stopped when they do; nothing where its preconditions don't hold. */
  async hear(page: LibraryPage): Promise<void> {
    if (this.playing(page)) return playback.stop();
    this.problem = '';
    const voice = this.voiceOf(page);
    if (!voice) return void (this.problem = 'It can’t be played yet: see what stands in the way above.');
    const audition = this.chosen(page);
    if (!audition) return void (this.problem = 'Nothing to play on it: add the seed (in the palette, Ctrl K), or tag a score `audition`.');
    const key = this.key(page);
    const backing = this.accompaniment(page);
    try {
      playback.prepare(key);
      const lead = await auditionFile(audition);
      const other = backing?.score ? await auditionFile(backing.score) : undefined;
      if (playback.preparing !== key) return; // stopped while its notes were made
      // the lead on it, the accompaniment on its own voice: one score, one performance (decision 160)
      const both = other && backing ? duet(lead, other) : undefined;
      // played along: the lead left to a hand, its notes still lit on the keys as what to play
      const along = !!both && this.playsAlong(page);
      const file = both?.file ?? lead;
      const on = this.performanceOn(page, voice, file);
      const performance: Performance = {
        ...on,
        voicings: on.voicings
          .filter((v) => !along || (both && isAccompaniment(both, v.part)))
          .map((v) => (both && backing && isAccompaniment(both, v.part) ? { part: v.part, to: backing.voice.id } : v)),
        transpose: this.transposeOf(page),
        loop: this.loops(page),
      };
      // the lead's notes lit where they sound: a drum on the pad it lands on, a pitch moved as the whole is
      const lit = (k: number) => (takesDrums(voice) ? (voice.voice?.drum?.(k) ?? k) : k + performance.transpose);
      const mine = timed(file, performance.tempo, performance.swing).filter((_, i) => !both || file.notes[i]!.track < both.split);
      this.#now = { page: page.name, file, performance, notes: mine.map((n) => ({ at: n.at, length: n.length, key: lit(n.key) })), fixed: takesDrums(voice), shift: 0 };
      const title = `${audition.title} on ${page.title}${both && backing?.score ? `, ${backing.score.title} on ${backing.voice.label}` : ''}`;
      await perform(file, performance, { key, title, page: page.name });
    } catch (e) {
      playback.prepare(null);
      this.problem = e instanceof Error ? e.message : String(e);
    }
  }

  /** The keys sounding now in what auto-plays on it, by where its readhead is; none while it doesn't. */
  sounding(page: LibraryPage): Set<number> {
    const now = this.#now;
    const t = playback.playing(this.key(page)) && now?.page === page.name ? playback.at() : undefined;
    if (t === undefined || !now) return new Set();
    const by = now.fixed ? 0 : now.shift;
    return new Set(now.notes.filter((n) => n.at <= t && t < n.at + n.length).map((n) => n.key + by));
  }

  /** The lowest and highest key of what auto-plays on it; none while nothing does. */
  span(page: LibraryPage): { readonly low: number; readonly high: number } | undefined {
    const notes = this.#now?.page === page.name ? this.#now.notes : [];
    if (!notes.length) return undefined;
    const by = this.#now?.fixed ? 0 : (this.#now?.shift ?? 0);
    return { low: Math.min(...notes.map((n) => n.key)) + by, high: Math.max(...notes.map((n) => n.key)) + by };
  }

  /** Heard over another audition: again from its start where it plays. */
  pick(page: LibraryPage, audition: string): void {
    this.picked = { ...this.picked, [page.name]: audition };
    if (playback.playing(this.key(page))) {
      playback.stop();
      void this.hear(page);
    }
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
    const now = this.#now;
    if (!now || now.page !== page.name || !playsLive(key)) return;
    const knobs = { ...(this.knobs[page.name] ?? {}) };
    const performance: Performance = { ...now.performance, voicings: now.performance.voicings.map((v) => ({ ...v, knobs })) };
    this.#now = { ...now, performance };
    // (a piece written anew as turned keeps the transposition heard now)
    const heard: Performance = { ...performance, transpose: performance.transpose + (this.#now?.shift ?? 0) };
    const go = async () => {
      for (const i of heard.voicings.keys()) if (!(await turnLive(key, heard, i, k.name, x, k.live))) return this.again(page);
    };
    clearTimeout(this.loadLater);
    if (k.live) void go();
    else this.loadLater = setTimeout(() => void go(), LOAD_AFTER);
  }

  /** Played again from its start, as turned or as changed: where it couldn't be changed in place. */
  private again(page: LibraryPage): void {
    if (!playback.playing(this.key(page))) return;
    playback.stop();
    void this.hear(page);
  }
}

export const instrument = new InstrumentPlay();
