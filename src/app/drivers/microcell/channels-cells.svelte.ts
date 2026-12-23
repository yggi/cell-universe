// What each channel of a device of cells plays, followed while its Flow is shown (decision 200): the instrument with the
// knobs it brought, the processor its notes pass first as the piece it is (its steps read from cells' own text), and the
// clock's place in it. A sequence is edited in that piece and sent back whole to the channel's own slot, taken up on the
// beat; what a slot held from before this visit is kept in the library first (decision 004), and the person is asked once.
import { SvelteMap } from 'svelte/reactivity';
import { decodeCore, encodeCore } from '@yggi/cells';
import {
  driverOf,
  heldPiece,
  pieceAt,
  piecePlaying,
  processorSlot,
  readPieceBack,
  readValues,
  sendPiece,
  valuesMessages,
  type DevicePage,
  type Link,
  type PieceKnob,
  type PiecePlaying,
} from '../../../core';
import { sequenceOf, stepAt, stepsLong, withSequence, type Sequence } from '../../../core/cells/sequence';
import type { ScoreSteps } from '../../../core/perform/score-steps';
import type { Step } from '../../../core/perform/steps';
import { changes } from '../../changes.svelte';
import { deviceStage } from '../../device/node-set.svelte';
import { devices } from '../../devices.svelte';
import { dialogs } from '../../dialogs.svelte';
import { verdictFor } from '../../impacts.svelte';
import { notify } from '../../notify.svelte';
import { states } from '../../states.svelte';
import { channelsSet } from '../channels';
import { manifestOf } from './program.svelte';
import { slots, takesOf } from './slots.svelte';

/** Between two looks at everything, and at the clock while it runs, in ms. */
const LOOK_MS = 1500;
const CLOCK_MS = 250;
/** How often the step heard is worked out between them, in ms. */
const FRAME_MS = 40;
/** Strokes this close to one another are one change to undo, in ms. */
const STROKES_MS = 10_000;

export interface ChannelProcessor {
  /** The slot it was read from, and its hash there. */
  readonly slot: number;
  readonly hash: number;
  readonly name: string;
  readonly text: string;
  readonly sequence?: Sequence;
  /** Why its steps aren't shown, or it wasn't read. */
  readonly problem?: string;
}

const key = (page: { readonly name: string }, channel: number) => `${page.name}\n${channel}`;

class ChannelCells {
  #processors = new SvelteMap<string, ChannelProcessor>();
  #playing = new SvelteMap<string, PiecePlaying>();
  /** Where each channel's processor is, by channel: one run by its keys starts with them, not with the clock. */
  #clocks = new SvelteMap<string, { readonly ticks: number; readonly at: number }>();
  /** Now, while a clock runs. */
  #now = $state(0);
  /** Channels being drawn on or sent: what the device says of them waits. */
  #busy = new Map<string, { again: boolean }>();
  #drawn = new Set<string>();
  /** Devices whose sequences the person let be written this visit; the slots kept in the library since. */
  #allowed = new Set<string>();
  #kept = new Set<string>();
  #strokes = new Map<string, { at: number; id: number }>();

  processor(page: { readonly name: string }, channel: number): ChannelProcessor | undefined {
    return this.#processors.get(key(page, channel));
  }
  playing(page: { readonly name: string }, channel: number): PiecePlaying | undefined {
    return this.#playing.get(key(page, channel));
  }
  /** The step of a channel's sequence heard now; none while the clock stands. */
  step(page: DevicePage, channel: number): number | undefined {
    const s = this.processor(page, channel)?.sequence;
    const c = this.#clocks.get(key(page, channel));
    if (!s || !c) return undefined;
    const tempo = manifestOf(page)?.controls.some((x) => x.id === 'clock.bpm') ? this.#bpm(page) : 120;
    return stepAt(s, c.ticks + (Math.max(0, this.#now - c.at) / 1000) * (tempo / 60) * 24);
  }
  #bpm(page: DevicePage): number {
    const c = manifestOf(page)!.controls.find((x) => x.id === 'clock.bpm')!;
    const w = states.of(page).values[c.id]?.value;
    return w === undefined ? c.def : c.lo + ((c.hi - c.lo) * w) / 16383;
  }

  /** The option a channel's processor control stands at, how many it has, and the control. */
  #choice(page: DevicePage, channel: number) {
    const m = manifestOf(page);
    const id = m?.stage?.parts.find((p) => p.channel === channel)?.processor;
    const p = id === undefined ? undefined : driverOf(page.driver)?.parameters?.find((x) => x.id === id);
    if (!p || p.domain.kind !== 'choice') return undefined;
    const value = states.of(page).values[p.id]?.value ?? p.initial ?? 0;
    const { choices } = p.domain;
    return { parameter: p, option: choices.reduce((at, c, i) => (c.from <= value ? i : at), 0), last: choices.length - 1, sent: choices.at(-1)!.from };
  }

  /** What each of these channels plays read again. */
  async #look(page: DevicePage, channels: readonly number[]): Promise<void> {
    const m = manifestOf(page);
    const takes = takesOf(page);
    if (!m || !takes) return;
    const got = await devices.withLink(page, async (link) => {
      const values = await readValues(link);
      if (values) states.read(page, valuesMessages(m, values, channelsSet(page)));
      for (const channel of channels) {
        const k = key(page, channel);
        const plays = await piecePlaying(link, 1000, channel);
        if (typeof plays !== 'string') (this.#playing.set(k, plays), this.#clock(page, channel, plays));
        if (this.#busy.has(k) || this.#drawn.has(k)) continue;
        const c = this.#choice(page, channel);
        const slot = c && processorSlot(takes, c.last + 1, c.option, channel);
        if (slot === undefined) {
          this.#processors.delete(k);
          continue;
        }
        let there = await pieceAt(link, slot);
        // (nothing sent for the channel yet: what its firmware plays there until something is, its sequencer with no steps)
        if (!there) there = await pieceAt(link, takes.processors!.own + c!.option);
        const was = this.#processors.get(k);
        if (typeof there === 'string') continue;
        if (!there) {
          this.#processors.set(k, { slot, hash: 0, name: '', text: '', problem: 'nothing was sent for this channel yet' });
          continue;
        }
        if (was?.slot === slot && was.hash === there.hash) continue;
        const code = await readPieceBack(link, there);
        if (this.#busy.has(k) || this.#drawn.has(k)) continue;
        this.#processors.set(k, typeof code === 'string' ? { slot, hash: 0, name: there.name, text: '', problem: code } : this.#read(slot, there.hash, there.name, code));
      }
      return { done: true };
    });
    if (typeof got === 'string') throw new Error(got);
  }
  #read(slot: number, hash: number, name: string, code: Uint8Array): ChannelProcessor {
    try {
      const text = decodeCore(code);
      const s = sequenceOf(text);
      return { slot, hash, name, text, ...('problem' in s ? { problem: s.problem } : { sequence: s }) };
    } catch (e) {
      return { slot, hash, name, text: '', problem: e instanceof Error ? e.message : String(e) };
    }
  }
  /** Whether anything of it plays by a clock now. */
  runs(page: { readonly name: string }): boolean {
    return [...this.#clocks.keys()].some((k) => k.startsWith(`${page.name}\n`));
  }
  #still(page: { readonly name: string }): void {
    for (const k of [...this.#clocks.keys()]) if (k.startsWith(`${page.name}\n`)) this.#clocks.delete(k);
  }
  #clock(page: DevicePage, channel: number, plays: PiecePlaying): void {
    if (plays.clock?.running) {
      this.#now = performance.now();
      this.#clocks.set(key(page, channel), { ticks: plays.clock.ticks, at: this.#now });
    } else this.#clocks.delete(key(page, channel));
  }

  /** Followed while its Flow is shown, `channels` the ones with a part there now; stopped by what it returns. */
  watch(page: DevicePage, channels: () => readonly number[]): () => void {
    let live = true;
    const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const frames = setInterval(() => this.runs(page) && !document.hidden && (this.#now = performance.now()), FRAME_MS);
    void slots.read(page);
    void (async () => {
      let looked = -Infinity;
      let turn = 0;
      while (live) {
        const now = devices.pages().find((p) => p.name === page.name);
        if (document.hidden || !now || !devices.foundFor(now)) {
          this.#still(page);
          await pause(500);
          continue;
        }
        try {
          if (performance.now() - looked > LOOK_MS) {
            await this.#look(now, channels());
            looked = performance.now();
          } else {
            // (those with a processor in turn)
            const all = channels().filter((c) => this.processor(now, c));
            const next = all[turn++ % all.length] ?? 0;
            const plays = !all.length ? 'none' : await devices.withLink(now, (link) => piecePlaying(link, 1000, next));
            if (typeof plays !== 'string') this.#clock(now, next, plays);
          }
          await pause(this.runs(page) ? CLOCK_MS : LOOK_MS / 3);
        } catch {
          // (busy with something else, or gone: looked at again)
          await pause(1000);
        }
      }
    })();
    return () => {
      live = false;
      clearInterval(frames);
      this.#still(page);
    };
  }

  /** A sequence changed under a hand: shown at once, sent once it lets go (`lift`). */
  draw(page: DevicePage, channel: number, set: { readonly steps?: readonly Step[]; readonly params?: Readonly<Record<string, number>>; readonly long?: number }): void {
    const k = key(page, channel);
    const p = this.#processors.get(k);
    if (!p?.sequence) return;
    this.#drawn.add(k);
    const steps = set.long === undefined ? set.steps : stepsLong(p.sequence.steps, set.long);
    // (its text is written once the hand lets go: shown meanwhile as it will read)
    const params = p.sequence.params.map((x) => (set.params?.[x.name] === undefined ? x : { ...x, value: set.params[x.name]! }));
    this.#processors.set(k, { ...p, sequence: { ...p.sequence, params, ...(steps ? { steps } : {}) } });
  }

  /** A score's steps in place of a channel's own, at their rate and transposition, and sent. */
  take(page: DevicePage, channel: number, got: Pick<ScoreSteps, 'steps' | 'rate' | 'transpose'>): Promise<void> {
    const set: Record<string, number> = { rate: got.rate, transpose: got.transpose };
    const params = (this.processor(page, channel)?.sequence?.params ?? []).flatMap((p) => (set[p.label] === undefined ? [] : [[p.name, set[p.label]!] as const]));
    this.draw(page, channel, { steps: got.steps, params: Object.fromEntries(params) });
    return this.lift(page, channel);
  }

  /** What was drawn written into the piece and sent to the channel's own slot, which its control is then set to. */
  async lift(page: DevicePage, channel: number): Promise<void> {
    const k = key(page, channel);
    const going = this.#busy.get(k);
    if (going) return void (going.again = true);
    const work = { again: false };
    this.#busy.set(k, work);
    try {
      do {
        work.again = false;
        await this.#send(page, channel);
      } while (work.again);
    } catch (e) {
      notify(`Not sent: ${e instanceof Error ? e.message : String(e)}.`, 'error');
      // (read again as the device holds it)
      this.#processors.delete(k);
    } finally {
      this.#busy.delete(k);
      this.#drawn.delete(k);
    }
  }

  #turns = new Map<string, Promise<unknown>>();
  #inTurn<T>(page: DevicePage, run: (link: Link) => Promise<T>): Promise<T | string> {
    const mine = (this.#turns.get(page.name) ?? Promise.resolve()).then(() => devices.withLink(page, run));
    this.#turns.set(
      page.name,
      mine.catch(() => {}),
    );
    return mine;
  }

  async #send(page: DevicePage, channel: number): Promise<void> {
    const k = key(page, channel);
    const p = this.#processors.get(k);
    const c = this.#choice(page, channel);
    const to = takesOf(page)?.processors;
    if (!p?.sequence || !c || !to) return;
    if (!this.#allowed.has(page.name)) {
      const verdict = verdictFor('person', 'persistent');
      if (verdict === 'never') throw new Error('writing to a device is past what Settings → Acting on devices allows you here');
      const yes =
        verdict === 'do' ||
        (await dialogs.ask({
          title: `Change sequences on ${page.title}?`,
          body: 'Each change is sent as you let go, heard on the beat, and kept on the device. What a channel held before is kept in your library first. Asked once while this app is open.',
          confirm: 'Change them',
        }));
      if (!yes) throw new Error('you said no');
      this.#allowed.add(page.name);
    }
    const text = withSequence(p.text, { steps: p.sequence.steps, params: Object.fromEntries(p.sequence.params.map((x) => [x.name, Number(x.value)])) });
    if (text === p.text) return;
    const name = p.name || 'Sequencer';
    const slot = to.channel + channel;
    // (one piece at a time: the device takes no second while one is on its way)
    const got = await this.#inTurn(page, async (link) => {
      // what the slot holds from before this visit kept in the library first (decision 004)
      if (!this.#kept.has(k)) {
        const there = await pieceAt(link, slot);
        if (typeof there === 'string') return { why: there };
        if (there) {
          const code = await readPieceBack(link, there);
          if (typeof code === 'string') return { why: `what channel ${channel} held could not be kept (${code})` };
          const held = heldPiece(there, code);
          await devices.keep(page, { facts: [], held: [held], placements: [{ slot: held.slot, name: held.name }], problems: [] }, undefined, { part: true });
        }
        this.#kept.add(k);
      }
      return { why: await sendPiece(link, slot, { name, code: encodeCore(text) }) };
    });
    const why = typeof got === 'string' ? got : got.why;
    if (why) throw new Error(why);
    if (c.option !== c.last) deviceStage.set(page, c.parameter, c.sent);
    const drawn = this.#processors.get(k);
    this.#processors.set(k, { ...(drawn ?? p), slot, hash: 0, text });
    this.#remember(page, channel, p.text, c.option === c.last ? undefined : states.of(page).values[c.parameter.id]?.value, name);
  }

  /** The change in the history: strokes in one go are one, undone by what was there before the first. */
  #remember(page: DevicePage, channel: number, was: string, option: number | undefined, name: string): void {
    const k = key(page, channel);
    const last = this.#strokes.get(k);
    const at = performance.now();
    if (last && at - last.at < STROKES_MS && changes.latest?.id === last.id) return void (last.at = at);
    const c = changes.device(`The sequence of channel ${channel} on ${page.title} changed`, async () => {
      const now = devices.pages().find((p) => p.name === page.name);
      const to = now && takesOf(now)?.processors;
      if (!now || !to) throw new Error(`${page.title} is no longer here.`);
      const why = await this.#inTurn(now, async (link) => ({ why: await sendPiece(link, to.channel + channel, { name, code: encodeCore(was) }) }));
      const problem = typeof why === 'string' ? why : why.why;
      if (problem) throw new Error(`Not undone: ${problem}.`);
      const choice = this.#choice(now, channel);
      if (option !== undefined && choice) deviceStage.set(now, choice.parameter, option);
      this.#processors.delete(k);
    });
    this.#strokes.set(k, { at, id: c.id });
  }

  /** A knob of a channel's instrument turned, 0 to 1: by its NRPN where a control turns it, else its CC on the channel. */
  turn(page: DevicePage, channel: number, knob: PieceKnob, share: number): void {
    const k = key(page, channel);
    const plays = this.#playing.get(k);
    if (!plays) return;
    const value = Math.round(Math.max(0, Math.min(1, share)) * 16383);
    const messages = knobMessages(page, channel, plays.knobs.indexOf(knob), knob, value);
    if (!messages.every((d) => devices.play(page, d, undefined, 'person', false, d.length === 3 && knob.nrpn === BY_CC ? 'played' : undefined)))
      return void notify(`${knob.name} was not sent.`, 'warn');
    this.#playing.set(k, { ...plays, knobs: plays.knobs.map((x) => (x === knob ? { ...x, value } : x)) });
  }
}

const BY_CC = 0x3fff;
function knobMessages(page: DevicePage, channel: number, place: number, knob: PieceKnob, value: number): number[][] {
  if (knob.nrpn === BY_CC) return [[0xb0 | (channel - 1), 70 + place, value >> 7]];
  const m = manifestOf(page);
  const engine = m?.engines.find((e) => e.bank === takesOf(page)?.bank);
  const status = 0xb0 | ((channelsSet(page)[engine?.id ?? ''] ?? 1) - 1);
  return [
    [status, 99, knob.nrpn >> 7],
    [status, 98, knob.nrpn & 0x7f],
    [status, 6, value >> 7],
    [status, 38, value & 0x7f],
  ];
}

export const channelCells = new ChannelCells();
