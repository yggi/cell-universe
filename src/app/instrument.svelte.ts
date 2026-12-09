// An instrument of cells played from its own page (decision 122): heard over one audition, chosen in a list whose default
// suits it (a bass over the bassline), with its knobs as the page sets them; a knob turned while it plays is heard
// live (decision 114), or the audition plays again as turned. The knobs are this visit's, by page; nothing is written.
import { scorePartsOf, type ItemPage, type Performance } from '../core';
import type { Knob } from '../core/cells/perform';
import { panelOfPage } from '../web/cells/client';
import { auditionFile, auditions, cellsTargets, drumAuditions } from './auditions.svelte';
import { cells } from './cells.svelte';
import { allOn, perform, playsLive, turnLive } from './perform.svelte';
import { playback } from './playback.svelte';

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

class InstrumentPlay {
  /** Each page's knobs as turned in this visit, by page and knob; a knob not here rests at its default. */
  knobs = $state<Record<string, Record<string, number>>>({});
  /** Each page's panel, read by cells (decision 105): its knobs at their defaults; a kit has none. */
  panels = $state<Record<string, readonly Knob[]>>({});
  /** The audition each page is heard over, where the person chose one. */
  picked = $state<Record<string, string>>({});
  problem = $state('');
  /** What plays now: its page, and the performance it plays as. */
  private now: { page: string; performance: Performance } | null = null;
  private loadLater: ReturnType<typeof setTimeout> | undefined;

  /** The key its playback goes by. */
  key = (page: ItemPage): string => `instrument:${page.name}`;
  playing = (page: ItemPage): boolean => playback.preparing === this.key(page) || playback.playing(this.key(page));
  drums = (page: ItemPage): boolean => page.tags.includes('drums');

  /** What it may be heard over: drum scores for a kit, else the auditions (decision 049). */
  list(page: ItemPage): ItemPage[] {
    return this.drums(page) ? drumAuditions() : auditions();
  }

  /** The audition it is heard over: the one chosen, else the first its tag suits, else the first. */
  chosen(page: ItemPage): ItemPage | undefined {
    const all = this.list(page);
    const picked = all.find((a) => a.name === this.picked[page.name]);
    if (picked) return picked;
    const suits = SUITS.filter(([tag]) => page.tags.includes(tag)).map(([, a]) => a);
    return all.find((a) => suits.some((t) => a.tags.includes(t))) ?? all[0];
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

  value(page: ItemPage, k: Knob): number {
    return this.knobs[page.name]?.[k.name] ?? k.value;
  }

  /** Whether any knob is away from its default. */
  turned(page: ItemPage): boolean {
    return Object.keys(this.knobs[page.name] ?? {}).length > 0;
  }

  /** Heard over its audition, or stopped when it plays. */
  async hear(page: ItemPage): Promise<void> {
    if (this.playing(page)) return playback.stop();
    this.problem = '';
    const audition = this.chosen(page);
    const target = cellsTargets().find((t) => t.id === page.name);
    if (!audition || !target) return void (this.problem = 'Nothing to hear it over: add the seed (in the palette, Ctrl K), or tag a score `audition`.');
    const key = this.key(page);
    try {
      playback.prepare(key);
      const file = await auditionFile(audition);
      if (playback.preparing !== key) return; // stopped while its notes were made
      const knobs = { ...(this.knobs[page.name] ?? {}) };
      const all = allOn(scorePartsOf(file), target);
      const performance: Performance = { ...all, loop: true, voicings: all.voicings.map((v) => (Object.keys(knobs).length ? { ...v, knobs } : v)) };
      this.now = { page: page.name, performance };
      await perform(file, performance, { key, title: `${audition.title} on ${page.title}`, page: page.name });
    } catch (e) {
      playback.prepare(null);
      this.problem = e instanceof Error ? e.message : String(e);
    }
  }

  /** Heard over another audition: again from its start where it plays. */
  pick(page: ItemPage, audition: string): void {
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
  }

  /** Every knob back at its default. */
  reset(page: ItemPage): void {
    const { [page.name]: _, ...rest } = this.knobs;
    this.knobs = rest;
    for (const k of this.panels[page.name] ?? []) this.heardTurned(page, k, k.value);
  }

  private heardTurned(page: ItemPage, k: Knob, x: number): void {
    const key = this.key(page);
    const now = this.now;
    if (!now || now.page !== page.name || !playsLive(key)) return;
    const knobs = { ...(this.knobs[page.name] ?? {}) };
    const performance: Performance = { ...now.performance, voicings: now.performance.voicings.map((v) => ({ ...v, knobs })) };
    this.now = { page: page.name, performance };
    const go = async () => {
      for (const i of performance.voicings.keys()) if (!(await turnLive(key, performance, i, k.name, x, k.live))) return this.again(page);
    };
    clearTimeout(this.loadLater);
    if (k.live) void go();
    else this.loadLater = setTimeout(() => void go(), LOAD_AFTER);
  }

  /** Played again from its start, as turned: where it couldn't be turned in place. */
  private again(page: ItemPage): void {
    if (!playback.playing(this.key(page))) return;
    playback.stop();
    void this.hear(page);
  }
}

export const instrument = new InstrumentPlay();
