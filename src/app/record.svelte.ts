// The Record view's state (decision 024, #31): the input open or not, its monitoring, the take's settings, armed to keep
// a take each time the trigger fires, or recording directly; the state the recorder worker reports, the take under way
// drawn from the peaks it posts, and the session's takes, each saved as a recording page as soon as it ends (decision
// 031), newest first: renamed, played, chopped or dropped here.

import type { Clip } from '@yggi/cell-ui/widgets';
import {
  audioName,
  isItem,
  linkTo,
  PEAK_BLOCK,
  samplePages,
  slices,
  TAKE_DEFAULTS,
  type DevicePage,
  type ItemPage,
  type Peaks,
  type TakeEvent,
  type TakeSettings,
  type TakeState,
  type WavFormat,
} from '../core';
import { sha256 } from '../web/codec';
import { keepPeaks } from '../web/peaks';
import { dropTake, leftTakes, openCapture, readTake, type Capture } from '../web/recorder/capture';
import type { LivePeaks, TakeFile } from '../web/recorder/messages';
import { MicRefused, type Refusal } from '../web/recorder/refused';
import { output } from './output.svelte';
import { devices } from './devices.svelte';
import { play, stop } from './audio';
import { chop } from './edits.svelte';
import { remove, retitle } from './pages.svelte';
import { changes, type By } from './changes.svelte';
import { now, session } from './session.svelte';
import { fileOf } from './page-file';

/** A take of this session, saved: its page, and what drew it before its file was read. */
export interface SessionTake {
  readonly page: string;
  readonly at: string;
  readonly why: TakeFile['why'] | 'recovered';
  readonly direct: boolean;
  readonly peaks?: Peaks;
}

/** The take under way: its peaks as they come, a min and a max a block. */
export interface LiveTake {
  readonly id: number;
  readonly rate: number;
  readonly minmax: Float32Array;
  readonly direct: boolean;
}

/** How the recorder stands: previewing, armed to keep a take on each trigger, or recording directly. */
export type Mode = 'preview' | 'armed' | 'direct';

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
  /** The page's arms and disarms, counted, so a state from before the last is not taken for its end (#20). */
  private arming = 0;
  state = $state<TakeState>('waiting');
  /** A clip the meter latched. */
  clip = $state<Clip>(null);
  /** The last take's start and end, as the machine reported them, previewed or recorded. */
  last = $state.raw<{ start?: TakeEvent; end?: TakeEvent }>({});
  live = $state.raw<LiveTake | null>(null);
  takes = $state.raw<readonly SessionTake[]>(readKept());
  /** Takes on their way to the library. */
  saving = $state(0);
  error = $state('');
  /** Why the microphone was refused, for the help beside the error. */
  refusal = $state<Refusal | null>(null);
  /** The take playing, by page. */
  playing = $state<string | null>(null);

  private grow = new Float32Array(0);
  private liveId = -1;
  private chain: Promise<unknown> = Promise.resolve();

  get armed(): boolean {
    return this.mode !== 'preview';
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
        onstate: (m) => {
          this.state = m.state;
          // a take ended a direct recording, or a length a triggerless one; a state from before the last arm says nothing (#20)
          if (m.arming === this.arming && this.armed && !m.armed) this.mode = 'preview';
          for (const e of m.events) this.last = e.kind === 'start' ? { start: e } : { ...this.last, end: e };
          if (m.live) this.grow_(m.live, m.events);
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
    this.state = 'waiting';
  }

  /** Send the settings to the worker: after any change. */
  apply(): void {
    this.capture?.set(this.settings());
  }

  /** The monitor as set: after any change. */
  monitor(): void {
    this.capture?.monitor(this.monitoring, this.volume);
  }

  /** Armed, a take is kept each time the trigger fires (or one, at once, with no trigger); disarmed, previewed. */
  arm(armed: boolean): void {
    this.mode = armed ? 'armed' : 'preview';
    this.capture?.arm(armed, this.format, ++this.arming);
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
    this.mode = on ? 'direct' : 'preview';
    this.capture?.arm(on, this.format, ++this.arming, on);
  }

  /** The take under way's peaks, appended as the worker posts them. */
  private grow_(p: LivePeaks, events: readonly TakeEvent[]): void {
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
    const direct = events.some((e) => e.kind === 'start' && e.direct) || (this.live?.id === p.take && this.live.direct);
    this.live = { id: p.take, rate: this.capture?.rate ?? 48000, minmax: this.grow.subarray(0, need), direct };
  }

  /** The device page the open input belongs to, by its label (decision 046), if it was added. */
  #device(): DevicePage | undefined {
    const label = this.capture?.label;
    const found = label ? devices.audio.find((a) => a.input?.label === label || (!!a.input && a.name === audioName(label))) : undefined;
    return found && devices.pageForAudio(found);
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
        const title = takeTitle(at);
        const got = await samplePages(
          { name: `${title}.wav`, bytes },
          {
            dir: 'recordings/takes',
            sha256,
            added: at,
            tags: ['recorded'],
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
        this.takes = [{ page, at, why: recovered ? 'recovered' : t.why, direct: t.direct, ...(peaks ? { peaks } : {}) }, ...this.takes];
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
      await this.keep({ path, frames: 0, rate: 0, channels: 0, format: 'float32', trigger: 0, from: 0, why: 'disarm', direct: false, minmax: new Float32Array(0), id: 0 }, true);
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

  /** The take's page and file deleted, with the toast's Undo; it leaves the session's list. */
  async drop(t: SessionTake): Promise<void> {
    const page = this.pageOf(t);
    if (this.playing === t.page) this.stop();
    if (page && !(await remove(page))) return;
    this.takes = this.takes.filter((x) => x !== t);
    writeKept(this.takes);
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

  /** The take chopped at the cuts (frames): an edit a slice beside it, the take unchanged (decision 019). */
  chop(t: SessionTake, cuts: readonly number[]): Promise<boolean> {
    const page = this.pageOf(t);
    if (!page) return Promise.resolve(false);
    const parts = slices(page.recipe ?? {}, page.frames ?? Infinity, cuts).map((recipe, i) => ({ recipe, title: `${page.title} ${i + 1}` }));
    return chop(page, parts);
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
    return raw ? (JSON.parse(raw) as SessionTake[]).map(({ page, at, why, direct }) => ({ page, at, why, direct })) : [];
  } catch {
    return [];
  }
}

function writeKept(takes: readonly SessionTake[]): void {
  try {
    sessionStorage.setItem(KEPT, JSON.stringify(takes.map(({ page, at, why, direct }) => ({ page, at, why, direct }))));
  } catch {
    // a private window: the list lives as long as the page
  }
}

export const recorder = new Recorder();
