// The sample recorder's state (decisions 024, 031 and 090, #31, #115): the input open or not, its monitoring, the
// take's settings, the rolling buffer's length and the margin; previewing, armed to keep each slice with its margin, or
// recording directly; the rolling buffer's picture and the slices the worker reports, one kept by hand or heard; the
// take under way drawn from the peaks it posts, and the session's takes, each saved as a recording page as soon as it
// ends (decision 031), newest first: renamed, played, chopped or dropped here, a direct take's cuts made its slices.

import type { Clip } from '@yggi/cell-ui/widgets';
import {
  audioName,
  isItem,
  linkTo,
  encodeWavFloat32,
  PEAK_BLOCK,
  ROLLING_DEFAULTS,
  samplePages,
  sliceInfo,
  TAKE_DEFAULTS,
  type DevicePage,
  type ItemPage,
  type Peaks,
  type SamplerMode,
  type SliceInfo,
  type SliceSeen,
  type TakeSettings,
  type TakeState,
  type WavFormat,
} from '../core';
import { sha256 } from '../web/codec';
import { keepPeaks } from '../web/peaks';
import { dropTake, leftTakes, openCapture, readTake, type Capture } from '../web/recorder/capture';
import type { LivePeaks, RingPlace, TakeFile } from '../web/recorder/messages';
import { seedCuts } from './editor/seeds';
import { MicRefused, type Refusal } from '../web/recorder/refused';
import { output } from './output.svelte';
import { devices } from './devices.svelte';
import { clocks } from './clock.svelte';
import { play, stop } from './audio';
import { remove, retitle } from './pages.svelte';
import { dialogs } from './dialogs.svelte';
import { changes, type By } from './changes.svelte';
import { now, session } from './session.svelte';
import { fileOf } from './page-file';
import { editorAsk } from './editor/open.svelte';
import { route, viewOf } from './route.svelte';

/** A take of this session, saved: its page, and what drew it before its file was read. */
export interface SessionTake {
  readonly page: string;
  readonly at: string;
  readonly why: TakeFile['why'] | 'recovered';
  readonly direct: boolean;
  readonly peaks?: Peaks;
  /** A direct take's cuts, frames: the slices the trigger found in it. */
  readonly cuts?: readonly number[];
}

/** The take under way: its peaks as they come, a min and a max a block. */
export interface LiveTake {
  readonly id: number;
  readonly rate: number;
  readonly minmax: Float32Array;
  readonly direct: boolean;
}

/** How the recorder stands: previewing, armed to keep a take on each trigger, or recording directly. */
export type Mode = SamplerMode;

/**
 * How a slice stands in the rolling buffer (decisions 090 and 110): held, soon let go, gone, kept in a take, or in limbo:
 * gone from the ring but held while it is chosen, dropped once another is.
 */
export type SliceStanding = 'held' | 'soon' | 'gone' | 'kept' | 'limbo';

/** The longest slice held in limbo while chosen, s: a longer one is let go with the ring. */
const LIMBO_SECONDS = 60;

const KEPT = 'cell-universe:record:takes';

/** A take's title: its time, to the second, as a name. */
export const takeTitle = (at: string) =>
  `Take ${at
    .replace('T', ' ')
    .replace(/(\.\d+)?Z$/, '')
    .replace(/:/g, '.')}`;

class Recorder {
  capture = $state.raw<Capture | undefined>();
  /** The rate asked for: 44 100, 48 000 or 96 000. */
  rate = $state(48000);
  channels = $state(2);
  deviceId = $state('');
  format = $state<WavFormat>('float32');
  gain = $state(TAKE_DEFAULTS.gain);
  trigger = $state<number>(-40);
  triggerOn = $state(true);
  release = $state(600);
  releaseOn = $state(true);
  length = $state(TAKE_DEFAULTS.length);
  preRoll = $state(TAKE_DEFAULTS.preRoll);
  monitoring = $state(false);
  /** The monitor's volume, 0 to 1. */
  volume = $state(0.7);
  mode = $state<Mode>('preview');
  /** The ring held as it is, nothing going in, the scope and the meter still live (decision 110). */
  paused = $state(false);
  /** The page's arms and disarms, counted, so a state from before the last is not taken for its end (#20). */
  private arming = 0;
  state = $state<TakeState>('waiting');
  /** A clip the meter latched. */
  clip = $state<Clip>(null);
  /** The rolling buffer's seconds (5 to 300) and the margin kept around a slice, ms (0 to 2000); from the next opening, and at once. */
  seconds = $state<number>(ROLLING_DEFAULTS.seconds);
  margin = $state<number>(ROLLING_DEFAULTS.margin);
  /** Whether the recorder's sheet is open. */
  sheet = $state(false);
  /** The rolling buffer's place, its picture's peaks in time order (a min and a max a block), and the slices seen. */
  ring = $state.raw<RingPlace>({ start: 0, end: 0, capacity: 1 });
  ringPeaks = $state.raw<Float32Array>(new Float32Array(0));
  slices = $state.raw<readonly SliceSeen[]>([]);
  /** The slice chosen, by its id: heard and kept by hand; `choose` changes it, so its limbo follows. */
  chosen = $state<number | undefined>(undefined);
  /** Slices the worker holds out of the ring while chosen (decision 110). */
  held = $state.raw<ReadonlySet<number>>(new Set());
  /** Slices to be kept once they end, asked while they sounded. */
  wanted = $state.raw<ReadonlySet<number>>(new Set());
  /** Slices kept and then dropped again: their pages gone, so they stand as any slice not kept. */
  dropped = $state.raw<ReadonlySet<number>>(new Set());
  /** Each slice's peaks, a min and a max a block, copied as it ends: the keep area draws them once the ring has let go. */
  slicePeaks = $state.raw<ReadonlyMap<number, Float32Array>>(new Map());
  /** The take being written, and its first frame. */
  current = $state.raw<{ take: number; from: number; direct: boolean } | undefined>(undefined);
  live = $state.raw<LiveTake | null>(null);
  takes = $state.raw<readonly SessionTake[]>(readKept());
  /** Takes on their way to the library. */
  saving = $state(0);
  error = $state('');
  /** Why the microphone was refused, for the help beside the error. */
  refusal = $state<Refusal | null>(null);
  /** The take playing, by page. */
  playing = $state<string | null>(null);
  /** What each slice was measured as, the name the person gave it and the tags they ticked: its page's, once kept (decision 093). */
  infos = $state.raw<ReadonlyMap<number, SliceInfo>>(new Map());
  names = $state.raw<ReadonlyMap<number, string>>(new Map());
  ticked = $state.raw<ReadonlyMap<number, ReadonlySet<string>>>(new Map());
  /** The page each slice was kept as. */
  keptAs = $state.raw<ReadonlyMap<number, string>>(new Map());
  /** The slice to open in the editor once it is kept. */
  #editing: number | undefined;
  #measuring = false;

  private grow = new Float32Array(0);
  /** The ring's peaks by block, `peakRing[(b % blocks) * 2]`, as the worker sends them. */
  private peakRing = new Float32Array(0);
  private liveId = -1;
  private chain: Promise<unknown> = Promise.resolve();

  get armed(): boolean {
    return this.mode !== 'preview';
  }

  /** How a slice stands now. */
  standing(s: SliceSeen): SliceStanding {
    if (this.isKept(s)) return 'kept';
    if (s.from < this.ring.start) return this.held.has(s.id) ? 'limbo' : 'gone';
    return this.ring.end - s.from > this.ring.capacity * 0.75 ? 'soon' : 'held';
  }

  /** Whether a slice went into a take that is still kept. */
  isKept(s: SliceSeen): boolean {
    return s.take !== undefined && !this.dropped.has(s.id);
  }

  /** Whether a slice is to be kept (kept, being written, or asked for while it sounds), else it is let go with the ring. */
  keeps(s: SliceSeen): boolean {
    return this.isKept(s) || this.wanted.has(s.id);
  }

  /** Seconds until a slice's first frame is let go, at the input's pace. */
  leftOf(s: SliceSeen): number {
    return Math.max(0, (s.from - this.ring.start) / (this.capture?.rate ?? 48000));
  }

  settings(): TakeSettings {
    return {
      gain: this.gain,
      trigger: this.triggerOn ? this.trigger : null,
      release: this.releaseOn ? this.release : null,
      preRoll: this.preRoll,
      length: this.length,
    };
  }

  async open(): Promise<void> {
    this.close();
    this.error = '';
    this.refusal = null;
    try {
      this.capture = await openCapture({
        deviceId: this.deviceId || undefined,
        rate: this.rate,
        channels: this.channels,
        settings: this.settings(),
        seconds: this.seconds,
        margin: this.margin,
        onstate: (m) => {
          this.state = m.state;
          this.paused = m.paused;
          // a direct take ended at its length; a state from before the last change of mode says nothing (#20)
          if (m.arming === this.arming) this.mode = m.mode;
          this.ring = m.ring;
          this.ringPeaks_(m.ring, m.peaks);
          if (m.slices) this.slices_(m.slices);
          this.current = m.current;
          if (m.live) this.grow_(m.live, !!m.current?.direct);
        },
        ontake: (t) => void this.keep(t),
        onerror: (message) => (this.error = message),
      });
      this.capture.monitor(this.monitoring, this.volume);
      void output.attach(this.capture.context); // the monitor plays where everything else does
      void output.list(); // the outputs are named once an input is allowed
      void devices.scanAudio(); // and so are the audio interfaces (decision 046)
    } catch (e) {
      this.error = e instanceof Error ? e.message : String(e);
      if (e instanceof MicRefused) this.refusal = e.refusal;
    }
  }

  close(): void {
    if (this.capture) output.detach(this.capture.context);
    this.capture?.stop();
    this.capture = undefined;
    this.mode = 'preview';
    this.paused = false;
    this.state = 'waiting';
    this.slices = [];
    this.chosen = undefined;
    this.held = new Set();
    this.wanted = new Set();
    this.dropped = new Set();
    this.slicePeaks = new Map();
    this.current = undefined;
    this.ringPeaks = new Float32Array(0);
    this.peakRing = new Float32Array(0);
    this.infos = new Map();
    this.names = new Map();
    this.ticked = new Map();
    this.keptAs = new Map();
    this.#editing = undefined;
  }

  /** Send the settings to the worker: after any change. */
  apply(): void {
    this.capture?.set(this.settings(), this.margin);
  }

  /** The monitor as set: after any change. */
  monitor(): void {
    this.capture?.monitor(this.monitoring, this.volume);
  }

  /** Armed, a take is kept each time the trigger fires (or one, at once, with no trigger); disarmed, previewed. */
  arm(armed: boolean): void {
    this.setMode(armed ? (this.triggerOn ? 'armed' : 'direct') : 'preview');
  }

  private setMode(mode: Mode): void {
    this.mode = mode;
    this.capture?.mode(mode, this.format, ++this.arming);
  }

  /** The ring held as it is, or let go on (decision 110): only while previewing; Arm and Record let it go on. */
  pause(on = !this.paused): void {
    if (!this.capture || (on && this.mode !== 'preview')) return;
    this.paused = on;
    this.capture.pause(on);
  }

  /**
   * The slices the worker sent, with those it forgot that this page still needs (one kept, for the keep area, or the
   * one chosen, in limbo); a slice asked for while it sounded kept once it ends; the one chosen held once it ends.
   */
  private slices_(list: readonly SliceSeen[]): void {
    const ids = new Set(list.map((x) => x.id));
    const kept = this.slices.filter((x) => !ids.has(x.id) && (this.isKept(x) || (x.id === this.chosen && this.held.has(x.id))));
    this.slices = [...kept, ...list];
    for (const id of this.wanted) {
      const s = list.find((x) => x.id === id);
      if (s?.to === undefined) continue;
      this.wanted = new Set([...this.wanted].filter((x) => x !== id));
      if (s.take === undefined) this.keepSlice(id);
    }
    this.hold_();
    void this.measure();
  }

  /** A slice chosen: the one before let go from its limbo (dropped, if the ring has let it go), this one held. */
  choose(id: number | undefined): void {
    const was = this.chosen;
    if (was === id) return;
    this.chosen = id;
    if (was !== undefined && this.held.has(was)) {
      this.capture?.hold(was, false);
      this.held = new Set([...this.held].filter((x) => x !== was));
      const s = this.slices.find((x) => x.id === was);
      if (s && !this.isKept(s) && s.from < this.ring.start) this.slices = this.slices.filter((x) => x !== s);
    }
    this.hold_();
  }

  /** The slice chosen copied out of the ring once it has ended, unless kept: so the ring letting it go is its limbo, not its end. */
  private hold_(): void {
    const s = this.slices.find((x) => x.id === this.chosen);
    const rate = this.capture?.rate ?? 48000;
    if (!s || !this.capture || s.to === undefined || this.held.has(s.id) || this.isKept(s) || s.from < this.ring.start) return;
    if (s.to - s.from > LIMBO_SECONDS * rate) return;
    this.capture.hold(s.id, true);
    this.held = new Set([...this.held, s.id]);
  }

  /** The chosen slice, or one by its id, kept by hand as a take while the rolling buffer (or its limbo) holds it (decision 090). */
  keepSlice(id = this.chosen): void {
    const s = this.slices.find((x) => x.id === id);
    if (!s || !this.capture) return;
    if (this.standing(s) === 'gone') return void (this.error = 'That slice has left the rolling buffer: a longer buffer keeps more.');
    this.error = '';
    if (this.dropped.has(s.id)) this.dropped = new Set([...this.dropped].filter((x) => x !== s.id));
    if (this.held.has(s.id)) this.held = new Set([...this.held].filter((x) => x !== s.id)); // the worker lets go what it held once kept
    this.capture.keep(s.id, this.format);
  }

  /**
   * A slice's keep or drop (decision 110): one not kept is kept (once it ends, if it still sounds); one asked for while
   * it sounds is not; one kept is dropped, its page and file deleted, once the person says so.
   */
  async toggle(id = this.chosen): Promise<void> {
    const s = this.slices.find((x) => x.id === id);
    if (!s) return;
    if (this.wanted.has(s.id)) return void (this.wanted = new Set([...this.wanted].filter((x) => x !== s.id)));
    if (!this.isKept(s)) {
      if (s.to === undefined) return void (this.wanted = new Set([...this.wanted, s.id]));
      return this.keepSlice(s.id);
    }
    const page = this.keptAs.get(s.id);
    const take = page ? this.takes.find((t) => t.page === page) : undefined;
    if (!page || !take) return void (this.error = 'It is still being written: drop it once it is kept.');
    const sharing = this.slices.filter((x) => x.take === s.take && this.isKept(x));
    const title = this.pageOf(take)?.title ?? 'the take';
    const inRing = s.from >= this.ring.start;
    const yes = await dialogs.ask({
      title: `Drop ${title}?`,
      body: `Its page and its file are deleted${sharing.length > 1 ? `, and with it the ${sharing.length} slices it holds` : ''}; the toast's Undo brings them back.${inRing ? ' While the rolling buffer holds it, it can be kept again.' : ' It has left the rolling buffer: once dropped it is gone.'}`,
      confirm: 'Drop it',
      danger: true,
    });
    if (!yes) return;
    if (!(await this.drop(take))) return;
    this.dropped = new Set([...this.dropped, ...sharing.map((x) => x.id)]);
    const keptAs = new Map(this.keptAs);
    for (const x of sharing) keptAs.delete(x.id);
    this.keptAs = keptAs;
    // a slice dropped that the ring has let go is gone with its page
    this.slices = this.slices.filter((x) => !(sharing.includes(x) && x.from < this.ring.start && x.id !== this.chosen));
  }

  /** A slice heard from the rolling buffer, its margin with it. */
  async hearSlice(id = this.chosen): Promise<void> {
    const s = this.slices.find((x) => x.id === id);
    if (!s || !this.capture) return;
    const got = await this.capture.hear(s.id);
    if ('problem' in got) return void (this.error = `It could not be heard: ${got.problem}.`);
    await play(encodeWavFloat32(got, this.capture.rate), 0, { key: `slice-${s.id}`, title: 'A slice in the rolling buffer' });
  }

  /**
   * The slices ended and not yet measured, one at a time, up to 10 s each: their peak, pitch, the word for their sound and
   * the tags it suggests (decision 084's engine), read from the rolling buffer while it holds them.
   */
  private async measure(): Promise<void> {
    if (this.#measuring || !this.capture) return;
    this.#measuring = true;
    try {
      for (;;) {
        const rate = this.capture?.rate ?? 48000;
        const s = this.slices.find((x) => x.to !== undefined && !this.infos.has(x.id) && x.to - x.from <= 10 * rate && this.standing(x) !== 'gone');
        if (!s || !this.capture) return;
        const got = await this.capture.hear(s.id);
        const next = new Map(this.infos);
        if ('problem' in got || !got.length) next.set(s.id, { seconds: (s.to! - s.from) / rate, peakDb: -Infinity, tags: [] });
        else {
          const mono = got.length === 1 ? got[0]! : got[0]!.map((v, i) => got.reduce((sum, c) => sum + c[i]!, 0) / got.length);
          next.set(s.id, sliceInfo(mono, rate, 0, mono.length));
        }
        this.infos = next;
      }
    } finally {
      this.#measuring = false;
    }
  }

  /** A slice named by the person: its page's title once kept; empty takes back the name made from its sound. */
  name(id: number, name: string): void {
    const next = new Map(this.names);
    if (name.trim()) next.set(id, name.trim());
    else next.delete(id);
    this.names = next;
  }

  /** A suggested tag ticked or not on a slice: on its page once kept. */
  tag(id: number, tag: string): void {
    const now = new Set(this.ticked.get(id));
    if (now.has(tag)) now.delete(tag);
    else now.add(tag);
    this.ticked = new Map(this.ticked).set(id, now);
  }

  /** The name a slice's page is given unless the person names it: the take's time and the word for its sound. */
  madeName(id: number, at: string): string {
    const word = this.infos.get(id)?.word;
    return `${takeTitle(at)}${word ? ` ${word}` : ''}`;
  }

  /**
   * The slice chosen kept and opened in the sample editor (decision 093): the border between the two, the recorder
   * keeping and the editor changing what was kept. A slice already kept opens at once; with none chosen, the last take.
   */
  edit(id = this.chosen): void {
    const s = this.slices.find((x) => x.id === id);
    const page = s ? this.keptAs.get(s.id) : this.takes[0]?.page;
    if (page) return this.openEditor(page);
    if (!s) return;
    this.#editing = s.id;
    this.keepSlice(s.id);
  }

  /** A take of the session opened in the sample editor, its direct take's slices its marks there (decisions 090 and 100). */
  editTake(t: SessionTake): void {
    this.openEditor(t.page);
  }

  private openEditor(page: string): void {
    const p = session.library?.pages.get(page);
    if (!isItem(p)) return;
    this.sheet = false;
    editorAsk.page = page;
    route.go(viewOf(p.kind), p.name);
  }

  /** Who the takes now under way are kept for: the agent's sequence marks its own (decision 063). */
  #by: By = 'person';

  /**
   * Opened for a sequence's takes on an input by its id ('' the default), unless it is open there already; why not,
   * thrown, and refused while the person is armed or taking a take of their own. What it returns puts Record back as the
   * person left it: the input they had open, or none.
   */
  async openOn(deviceId: string): Promise<() => Promise<void>> {
    if (this.mode !== 'preview') throw new Error('The person is recording in Record (armed or taking a take): a sequence’s take waits until they stop.');
    const was = { deviceId: this.deviceId, open: !!this.capture };
    const back = async () => {
      if (this.mode !== 'preview' || (was.open && this.deviceId === was.deviceId)) return;
      this.deviceId = was.deviceId;
      if (was.open) await this.open();
      else this.close();
    };
    if (this.capture && this.deviceId === deviceId) return back;
    this.deviceId = deviceId;
    await this.open();
    if (!this.capture) {
      await back();
      throw new Error(this.error || 'The input could not be opened.');
    }
    return back;
  }

  /**
   * A direct take for the agent (decision 063), its length set long enough for `ms`; what it returns stops it and gives
   * the page it was kept as, once it is.
   */
  takeFor(ms: number, by: By): () => Promise<string | undefined> {
    const known = new Set(this.takes.map((t) => t.page));
    const length = this.length;
    this.length = Math.min(600, Math.ceil(ms / 1000) + 1);
    this.apply();
    this.#by = by;
    this.record(true);
    return async () => {
      this.record(false);
      this.length = length;
      this.apply();
      try {
        for (const end = performance.now() + 15_000; performance.now() < end; await new Promise((r) => setTimeout(r, 50))) {
          await this.chain;
          const t = this.takes.find((x) => !known.has(x.page));
          if (t) return t.page;
        }
        return undefined;
      } finally {
        this.#by = 'person';
      }
    };
  }

  /** A take now, whatever the trigger and the release, until stopped or its length. */
  record(on: boolean): void {
    this.setMode(on ? 'direct' : 'preview');
  }

  /** Whether a take starts on the leading device's Start (or Continue) and stops on its Stop (decision 106). */
  onClock = $state(false);
  #offClock: (() => void) | null = null;

  /** A take armed on the clock's run, or not: while the input is open, the leader's Start records and its Stop stops. */
  armOnClock(on: boolean): void {
    this.#offClock?.();
    this.#offClock = null;
    this.onClock = on;
    if (!on) return;
    this.#offClock = clocks.onRun((what) => {
      if (!this.capture) return;
      if (what === 'stop') {
        if (this.mode === 'direct') this.record(false);
      } else if (this.mode === 'preview') this.record(true);
    });
  }

  /** The rolling buffer's new peaks kept by block, and its picture made again: the last `capacity` frames, oldest first. */
  private ringPeaks_(ring: RingPlace, p: LivePeaks): void {
    const blocks = Math.ceil(ring.capacity / PEAK_BLOCK);
    if (this.peakRing.length !== blocks * 2) this.peakRing = new Float32Array(blocks * 2);
    for (let k = 0; k < p.minmax.length / 2; k++) {
      const at = ((p.from + k) % blocks) * 2;
      this.peakRing[at] = p.minmax[k * 2]!;
      this.peakRing[at + 1] = p.minmax[k * 2 + 1]!;
    }
    const last = Math.floor(ring.end / PEAK_BLOCK);
    const out = new Float32Array(blocks * 2);
    for (let k = 0; k < blocks; k++) {
      const b = last - blocks + k;
      if (b < 0) continue;
      out[k * 2] = this.peakRing[(b % blocks) * 2]!;
      out[k * 2 + 1] = this.peakRing[(b % blocks) * 2 + 1]!;
    }
    this.ringPeaks = out;
    this.peaksOfSlices(ring, blocks);
  }

  /** The take under way's peaks, appended as the worker posts them. */
  private grow_(p: LivePeaks, direct: boolean): void {
    if (p.take !== this.liveId) {
      this.liveId = p.take;
      this.grow = new Float32Array(Math.max(4096, p.minmax.length * 2));
    }
    const need = (p.from + p.minmax.length / 2) * 2;
    if (need > this.grow.length) {
      const more = new Float32Array(Math.max(need, this.grow.length * 2));
      more.set(this.grow);
      this.grow = more;
    }
    this.grow.set(p.minmax, p.from * 2);
    this.live = { id: p.take, rate: this.capture?.rate ?? 48000, minmax: this.grow.subarray(0, need), direct };
  }

  /** The device page the open input belongs to, by its label (decision 046), if it was added. */
  #device(): DevicePage | undefined {
    const label = this.capture?.label;
    const found = label ? devices.audio.find((a) => a.input?.label === label || (!!a.input && a.name === audioName(label))) : undefined;
    return found && devices.pageForAudio(found);
  }

  /** Each slice that has ended whole in the ring, its peaks copied for the keep area; those of slices forgotten let go. */
  private peaksOfSlices(ring: RingPlace, blocks: number): void {
    let next: Map<number, Float32Array> | undefined;
    const ids = new Set(this.slices.map((x) => x.id));
    for (const k of this.slicePeaks.keys()) if (!ids.has(k)) (next ??= new Map(this.slicePeaks)).delete(k);
    for (const s of this.slices) {
      if (s.to === undefined || this.slicePeaks.has(s.id) || s.from < ring.start || s.to > ring.end) continue;
      const a = Math.floor(s.from / PEAK_BLOCK);
      const b = Math.max(a + 1, Math.ceil(s.to / PEAK_BLOCK));
      if (b - a > blocks) continue;
      const out = new Float32Array((b - a) * 2);
      for (let k = a; k < b; k++) {
        out[(k - a) * 2] = this.peakRing[(k % blocks) * 2]!;
        out[(k - a) * 2 + 1] = this.peakRing[(k % blocks) * 2 + 1]!;
      }
      (next ??= new Map(this.slicePeaks)).set(s.id, out);
    }
    if (next) this.slicePeaks = next;
  }

  /** A take ended: saved as a recording page at once, its file in OPFS let go once the page holds it (decision 031). */
  private keep(t: TakeFile, recovered = false): Promise<unknown> {
    this.saving++;
    // a take from a device's audio ports is the device's (decision 046); else it names the input it came from
    const device = recovered ? undefined : this.#device();
    const source = device ? linkTo(device.name) : recovered ? 'input: a take left by a closed tab' : `input: ${this.capture?.label ?? 'an audio input'}`;
    const gain = recovered ? 0 : this.gain;
    const at = now();
    const run = async () => {
      try {
        const bytes = await readTake(t.path);
        // the slice it was kept from names it and tags it (decision 093): the person's name, or its time and its sound's word
        const from = recovered ? undefined : this.slices.find((x) => x.take === t.id);
        const title = from ? (this.names.get(from.id) ?? this.madeName(from.id, at)) : takeTitle(at);
        const tags = ['recorded', ...(from ? [...(this.ticked.get(from.id) ?? [])].filter((x) => x !== 'recorded') : [])];
        const got = await samplePages(
          { name: `${title}.wav`, bytes },
          {
            dir: 'recordings/takes',
            sha256,
            added: at,
            tags,
            title,
            ...(gain ? { recipe: { gain } } : {}),
            source,
            note: recovered
              ? 'Recorded, and found again after the tab that recorded it closed.'
              : device
                ? `Recorded from [[${device.name}]].`
                : `Recorded from ${source.replace(/^input: /, '')}.`,
            taken: session.taken,
          },
        );
        if ('problem' in got) throw new Error(got.problem);
        await changes.apply({ say: `${title} recorded.`, write: got.files }, this.#by);
        const peaks: Peaks | undefined = t.minmax.length && t.rate ? { block: PEAK_BLOCK, rate: t.rate, frames: t.frames, minmax: t.minmax } : undefined;
        if (peaks) await keepPeaks(session.store!, got.hash, peaks); // decision 030
        await dropTake(t.path);
        const page = got.files[1]!.path.replace(/\.md$/, '');
        // a direct take's slices, made its cuts where the editor and the take's row open it (decision 090)
        if (t.cuts.length) seedCuts(page, t.cuts);
        // every slice that went into it is kept as it (an armed take whose margins met holds several)
        if (from) {
          const keptAs = new Map(this.keptAs);
          for (const x of this.slices) if (x.take === t.id) keptAs.set(x.id, page);
          this.keptAs = keptAs;
        }
        if (from && this.#editing === from.id) ((this.#editing = undefined), this.openEditor(page));
        this.takes = [{ page, at, why: recovered ? 'recovered' : t.why, direct: t.direct, ...(peaks ? { peaks } : {}), ...(t.cuts.length ? { cuts: t.cuts } : {}) }, ...this.takes];
        writeKept(this.takes);
        if (this.live?.id === t.id) this.live = null; // the take under way is now the newest in the list
      } catch (e) {
        this.error = `The take ${t.path} stays in the browser's storage, unsaved: ${e instanceof Error ? e.message : String(e)}`;
      } finally {
        this.saving--;
      }
    };
    return (this.chain = this.chain.then(run));
  }

  /** Takes a closed or crashed tab left on disk, saved as any other. */
  async recover(): Promise<void> {
    for (const path of await leftTakes())
      await this.keep(
        { path, frames: 0, rate: 0, channels: 0, format: 'float32', trigger: 0, from: 0, why: 'disarm', direct: false, cuts: [], minmax: new Float32Array(0), id: 0 },
        true,
      );
  }

  /** The session's takes whose pages are still in the library. */
  pageOf(t: SessionTake): ItemPage | undefined {
    const p = session.library?.pages.get(t.page);
    return isItem(p) ? p : undefined;
  }

  rename(t: SessionTake, title: string): Promise<boolean> {
    const page = this.pageOf(t);
    return page ? retitle(page, title) : Promise.resolve(false);
  }

  /** The take's page and file deleted, with the toast's Undo; it leaves the session's list. Whether it went. */
  async drop(t: SessionTake): Promise<boolean> {
    const page = this.pageOf(t);
    if (this.playing === t.page) this.stop();
    if (page && !(await remove(page))) return false;
    this.takes = this.takes.filter((x) => x !== t);
    writeKept(this.takes);
    return true;
  }

  async play(t: SessionTake): Promise<void> {
    const page = this.pageOf(t);
    if (!page?.attachment || !session.store) return;
    this.playing = t.page;
    const p = await play(await fileOf(page), 0, { key: page.name, title: page.title, page: page.name });
    void p?.ended.then(() => this.playing === t.page && (this.playing = null));
  }

  stop(): void {
    stop();
    this.playing = null;
  }

  /** Let the session's list go; the pages stay in the library. */
  clearList(): void {
    this.takes = [];
    writeKept(this.takes);
  }
}

// The session's list survives a reload of the tab: its pages are the library's, so only their names and peaks' absence.
function readKept(): SessionTake[] {
  try {
    const raw = sessionStorage.getItem(KEPT);
    return raw ? (JSON.parse(raw) as SessionTake[]).map(({ page, at, why, direct, cuts }) => ({ page, at, why, direct, ...(cuts ? { cuts } : {}) })) : [];
  } catch {
    return [];
  }
}

function writeKept(takes: readonly SessionTake[]): void {
  try {
    sessionStorage.setItem(KEPT, JSON.stringify(takes.map(({ page, at, why, direct, cuts }) => ({ page, at, why, direct, ...(cuts ? { cuts } : {}) }))));
  } catch {
    // a private window: the list lives as long as the page
  }
}

export const recorder = new Recorder();
