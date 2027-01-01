// An instrument of cells played by hand on its page (cell-universe#202 rung 3, cells' decision 129): its keys pressed into
// the instrument loaded alone on cells' live shell, at the ring for hands, note for note with no render; a kit's pads its
// members by General MIDI note. The shell opens at the first key struck (a gesture: the audio context may start), is the
// page's while it shows, turns with its knobs, and closes when the page goes. Its keys may go through an arpeggiator
// instead (#158, cells' decision 128): the keys held written as `&held` and loaded at each key struck or let go; an
// arpeggiator latched (decision 185 step 6) keeps the last chord held once its keys are let go, till a new one is struck.
// Or through a sequencer (decision 203), run here by its keys and the transport, its steps pressed at their times.
import { headFor, type Knob } from '../core/cells/perform';
import { handsKnobCell, handsPiece, handsPress, heldPiece, type HandsPiece, type MixedVoice } from '../core/cells/hands';
import { instrumentOf, instrumentText } from '../core/cells/through';
import { panelOfPage } from '../web/cells/client';
import { HANDS_RING, playLive, type LivePiece } from '../web/cells/live';
import { patternOf } from '../core/cells/sequencer';
import { playedByOf } from '../core/perform/play-rules';
import { contextAt, output as audioOutput } from './audio';
import { playClock } from './play-clock';
import { SequencerRun } from './sequencer-run';
import { soundsFor } from './cells-sounds';
import type { AuditionTarget } from './targets.svelte';
import { eventEngineOf, isItem, parametersOf, type FeatureValues } from '../core';
import { latchedText } from '../core/cells/events';
import { processorText } from './auditions.svelte';
import { pageNamed } from './remotes.svelte';
import { stepRecording } from './step-recording.svelte';

interface Open {
  readonly page: string;
  readonly target: AuditionTarget;
  readonly piece: Promise<LivePiece>;
  readonly drums: boolean;
  /** The arpeggiator its keys go through, where they do: a fragment's id, or a processor's page (#272). */
  readonly through?: string;
  /** What its keys go through once read: a fragment's id, and a processor's own piece. */
  fragment?: string;
  own?: string;
  /** The instrument's fragment and the piece its keys are pressed into, once its text is read. */
  instrument: string;
  /** Of an instrument of several heads, the one its keys play (`headFor`). */
  head?: string;
  /** The voices its head mixes, where it does: a key presses each. */
  voices?: readonly MixedVoice[];
  hands: HandsPiece;
  /** The keys held, in the order struck: an arpeggiator's `&held`; latched, the last chord's, kept once let go. */
  order: number[];
  /** Whether what its keys go through is latched: its last chord kept once its keys are let go. */
  latch?: boolean;
  /** A sequencer its keys go through, once its text is read: what presses its steps. */
  sequencer?: SequencerRun;
  /** The velocity each key held was struck at: an arpeggiator's `&heldLevel`. */
  velocities: Map<number, number>;
}

export class Hands {
  problem = $state('');
  /** The keys held now on the page whose shell is open, as MIDI notes. */
  held = $state.raw<ReadonlySet<number>>(new Set());
  /** Seconds from a key struck to the frame it sounds from, the last one (the shell's ring and the ask). */
  waited = $state<number | null>(null);
  /** The page whose shell is open. */
  page = $state<string | null>(null);
  /** The notes a latched arpeggiator holds now, in the order struck: what plays on with no key down. */
  latched = $state.raw<readonly number[]>([]);
  #open: Open | null = null;
  /** The tempo a sequencer its keys start runs at while no play runs. */
  bpm = 120;
  /**
   * Whether it plays a part by itself (a live part), so a sequencer run by the transport plays with no key held; not where
   * keys are played by hand beside a part that plays already: there it is heard while one is.
   */
  readonly #whole: boolean;
  /** What its keys are written into steps by (decision 204), where it isn't the page's id. */
  readonly #steps: string | undefined;
  constructor(whole = false, steps?: string) {
    this.#whole = whole;
    this.#steps = steps;
  }
  /** What each page's keys go through, where the person chose it: cells' arpeggiator (`held_arp`), or a processor's page by its name (#272). */
  through = $state<Record<string, string>>({});
  /** Where a feature's card sets what its keys go through (decision 186's values): those values, by page, over the processor's own. */
  values: Record<string, FeatureValues> = {};

  /**
   * Its keys through an arpeggiator or a processor's page, or (none) note for note, with the values its card sets where it
   * is used: the shell opened anew at the next key.
   */
  choose(page: string, through: string | undefined, values?: FeatureValues): void {
    const on = through !== undefined && through === this.through[page] ? this.#open : null;
    const { [page]: _, ...rest } = this.through;
    this.through = through ? { ...rest, [page]: through } : rest;
    const { [page]: __, ...kept } = this.values;
    this.values = through && values ? { ...kept, [page]: values } : kept;
    // (a sequencer that plays goes on as it is set now, its keys held)
    if (on?.page === page && on.sequencer && through) return void this.#resequence(on, through, values);
    this.close(page);
  }

  async #resequence(open: Open, through: string, values: FeatureValues | undefined): Promise<void> {
    const page = pageNamed(through);
    const pattern = page && isItem(page) ? patternOf(await processorText(page, values).catch(() => '')) : null;
    if (this.#open !== open) return;
    if (pattern) open.sequencer?.set({ pattern, by: this.#playedBy(values) });
    else this.close(open.page);
  }

  #playedBy(values: FeatureValues | undefined) {
    const by = playedByOf(values);
    return !this.#whole && by.run === 'transport' ? { ...by, run: 'gate' as const } : by;
  }

  /** Whether a page's keys are written into its steps now. */
  #recorded(page: string): boolean {
    return !!stepRecording.at(this.#steps ?? page);
  }

  /** How many ticks into its pattern the sequencer of a page's keys is heard now; undefined where none is. */
  place(page: string): number | undefined {
    return this.#open?.page === page ? this.#open.sequencer?.place() : undefined;
  }

  /** The shell opened with no key struck: a sequencer run by the transport plays without one. */
  open(page: string, target: AuditionTarget, knobs?: Readonly<Record<string, number>>, head?: string): void {
    this.#openFor(page, target, knobs, head);
  }

  /** Whether a page's keys are played by hand now: its shell open. */
  playing(page: string): boolean {
    return this.page === page;
  }

  /**
   * MIDI bytes from the page's keys: a note on pressed, a note off (or on at 0) let go; nothing else. `head` names the
   * head an instrument of several is played by (a part's voice), its first where it has none of that name.
   */
  send(page: string, target: AuditionTarget, data: readonly number[], knobs: Readonly<Record<string, number>> | undefined, head?: string): void {
    const [status = 0, note = 0, velocity = 0] = data;
    const kind = status & 0xf0;
    if (kind === 0x90 && velocity > 0) void this.strike(page, target, note, velocity, knobs, head);
    else if (kind === 0x80 || kind === 0x90) void this.unstrike(page, note);
  }

  async strike(page: string, target: AuditionTarget, note: number, velocity: number, knobs?: Readonly<Record<string, number>>, head?: string): Promise<void> {
    const open = this.#openFor(page, target, knobs, head);
    // (latched: the first key struck with none down starts a new chord)
    if (open.latch && !this.held.size) open.order = [];
    this.held = new Set([...this.held, note]);
    if (!open.order.includes(note)) open.order.push(note);
    if (open.latch) this.latched = [...open.order];
    open.velocities.set(note, velocity);
    try {
      const piece = await open.piece;
      if (open.sequencer) {
        // (heard at its next step: no wait to say; let go meanwhile, it was no key held)
        if (this.held.has(note)) open.sequencer.strike(note, velocity);
        if (!playClock() && !this.#recorded(page) && playedByOf(this.values[page]).run !== 'trigger')
          this.problem = 'This sequencer runs with the transport: play the score to hear it.';
        else this.problem = '';
        return;
      }
      if (open.hands.held) {
        const m = await piece.load(
          heldPiece(
            open.hands,
            open.order,
            open.order.map((n) => open.velocities.get(n) ?? 100),
          ),
        );
        if (this.#open !== open) return;
        if (!m.ok) this.problem = 'The arpeggiator didn’t take the keys held: cells refused them.';
        else this.waited = m.wait;
        return;
      }
      // (each voice its head mixes)
      const pressed = await Promise.all(handsPress(open.hands, note, velocity).map((p) => piece.press(p.voice, p.key, p.velocity)));
      const m = pressed.find((p) => !p.ok) ?? pressed[0];
      if (!m) return;
      if (this.#open !== open) return;
      if (!m.ok) this.problem = `${note} wasn’t pressed: cells refused it.`;
      else this.waited = m.wait;
    } catch (e) {
      // (a shell closed meanwhile, its page gone or its keys' way chosen anew, is no problem)
      if (this.#open !== open) return;
      this.problem = e instanceof Error ? e.message : String(e);
      this.close(page);
    }
  }

  async unstrike(page: string, note: number): Promise<void> {
    const open = this.#open;
    if (open?.page !== page || !this.held.has(note)) return;
    this.held = new Set([...this.held].filter((n) => n !== note));
    // (latched: the chord held plays on, nothing loaded; a piece's latch is known once its text is read)
    if (!open.latch) await open.piece.catch(() => {});
    if (open.latch || this.#open !== open) return;
    open.order = open.order.filter((n) => n !== note);
    open.velocities.delete(note);
    if (open.sequencer) return open.sequencer.letGo(note);
    try {
      const piece = await open.piece;
      if (open.hands.held)
        return void (await piece.load(
          heldPiece(
            open.hands,
            open.order,
            open.order.map((n) => open.velocities.get(n) ?? 100),
          ),
        ));
      await Promise.all(handsPress(open.hands, note).map((p) => piece.release(p.voice, p.key)));
    } catch {
      // (its shell closed meanwhile, or never opened: what it held went with it)
    }
  }

  /** A knob turned on the page: moved in place where cells moves it live, else the piece loaded anew, its keys held on. */
  turned(page: string, k: Knob, x: number, knobs: Readonly<Record<string, number>>): void {
    const open = this.#open;
    if (open?.page !== page || open.drums) return;
    void open.piece
      .then(async (piece) => {
        if (k.live && (await piece.knob(handsKnobCell(k.name), x)).ok) return;
        open.hands = handsPiece({
          instrument: open.instrument,
          drums: false,
          knobs,
          ...(open.head ? { head: open.head } : {}),
          ...(open.voices ? { voices: open.voices } : {}),
          ...(open.fragment ? { through: open.fragment } : {}),
          ...(open.own ? { piece: open.own } : {}),
        });
        await piece.load(
          open.hands.held
            ? heldPiece(
                open.hands,
                open.order,
                open.order.map((n) => open.velocities.get(n) ?? 100),
              )
            : open.hands.text,
        );
      })
      .catch(() => {});
  }

  /** The page's shell closed, its keys let go. */
  close(page?: string): void {
    const open = this.#open;
    if (!open || (page && open.page !== page)) return;
    this.#open = null;
    this.page = null;
    this.waited = null;
    this.held = new Set();
    this.latched = [];
    open.sequencer?.stop();
    void open.piece.then((p) => p.close()).catch(() => {});
  }

  #openFor(page: string, target: AuditionTarget, knobs?: Readonly<Record<string, number>>, wanted?: string): Open {
    if (this.#open?.page === page) return this.#open;
    this.close();
    this.problem = '';
    const drums = target.role === 'drums';
    const through = drums ? undefined : this.through[page];
    const here = through ? this.values[page] : undefined;
    // (its text, its instrument and its kit's members read before the shell can load: the first key waits for them)
    const ready = (async () => {
      const text = await target.cells!();
      const instrument = instrumentOf(text);
      if (!instrument) throw new Error(`${target.label} names no instrument of cells.`);
      const panel = await panelOfPage(target.id, text).catch(() => null);
      const members = drums ? (panel?.members ?? undefined) : undefined;
      const head = drums ? undefined : headFor(panel?.heads ?? [], wanted);
      const voices = !drums && panel?.voices.length ? panel.voices : undefined;
      // (a processor's page: its own piece, over `&in` or `&held`, the keys held its input; else its first fragment, #272)
      const processor = through?.includes('/') ? pageNamed(through) : undefined;
      // (an engine's page the piece its parameters write, as a stage plays it, decision 066)
      const md = processor && isItem(processor) ? await processorText(processor, here).catch(() => undefined) : undefined;
      const piece = md ? instrumentText(md) : undefined;
      const pattern = md ? patternOf(md) : null;
      const fragment = pattern ? undefined : processor ? (md ? instrumentOf(md) : undefined) : through;
      const hands = handsPiece({
        instrument,
        drums,
        ...(members ? { members } : {}),
        ...(head ? { head } : {}),
        ...(voices ? { voices } : {}),
        ...(knobs ? { knobs } : {}),
        ...(fragment ? { through: fragment } : {}),
        ...(piece && !pattern ? { piece } : {}),
      });
      if (processor && !hands.held && !pattern) this.problem = `${processor.title} has no voice to play its notes on, nor a fragment its keys go through: they play note for note.`;
      const { sounds } = await soundsFor(text);
      // (cells' latch chosen on its card: the last chord kept once its keys are let go, as the engine's was)
      return { text, instrument, head, voices, hands, sounds, piece, fragment, pattern, latch: !!piece && !pattern && latchedText(piece) };
    })();
    const { context, node } = audioOutput();
    void context.resume();
    const processor = through?.includes('/') ? pageNamed(through) : undefined;
    const item = processor && isItem(processor) ? processor : undefined;
    const engine = item ? eventEngineOf(item.engine) : undefined;
    const open: Open = {
      page,
      target,
      drums,
      ...(through ? { through } : {}),
      ...(engine && item && parametersOf(engine, item.meta, here).latch === true ? { latch: true } : {}),
      order: [],
      velocities: new Map(),
      // (both set once its text is read: every key waits behind it)
      instrument: '',
      hands: { text: '' },
      piece: ready.then(async ({ text, instrument, head, voices, hands, sounds, piece, fragment, pattern, latch }) => {
        open.instrument = instrument;
        if (latch) {
          open.latch = true;
          this.latched = [...open.order];
        }
        if (piece && !pattern) open.own = piece;
        if (fragment) open.fragment = fragment;
        if (head) open.head = head;
        if (voices) open.voices = voices;
        open.hands = hands;
        const live = await playLive({ text: hands.text, pages: [{ name: target.id, text }], sounds, context, destination: node, ring: HANDS_RING });
        if (pattern && this.#open === open) {
          // (beside a play, heard with it; alone, by one reading of the two clocks: how late the output is heard is only
          // known after a while, and would move the steps against each other as it is)
          let offset: number | undefined;
          const at = (ms: number): number => {
            if (playClock()) return contextAt(ms);
            const now = context.currentTime - performance.now() / 1000;
            if (offset === undefined || Math.abs(now - offset) > 0.05) offset = now;
            return ms / 1000 + offset;
          };
          const press = (note: number, velocity: number, ms: number) => {
            for (const p of handsPress(open.hands, note, velocity))
              void (velocity ? live.press(p.voice, p.key, p.velocity, at(ms)) : live.release(p.voice, p.key, at(ms))).catch(() => {});
          };
          open.sequencer = new SequencerRun({ pattern, by: this.#playedBy(this.values[page]) }, press, () => this.bpm, undefined, {
            // (a part of a score: its keys are written where they are struck, whatever they go through, `Struck`)
            by: () => (this.#recorded(page) ? (this.#whole ? stepRecording.at(this.#steps ?? page) : HEARD) : undefined),
            beside: !this.#whole,
          });
        }
        return live;
      }),
    };
    this.#open = open;
    this.page = page;
    return open;
  }
}

/** Keys heard and no more: written elsewhere. */
const HEARD = { strike: () => 0, letGo: () => {} };

export const hands = new Hands();
