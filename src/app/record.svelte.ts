// The Record view's state (issue #14, decision 024): the input open or not, the take's settings, armed or previewing,
// the state the recorder worker reports, and the takes waiting to be saved or let go.

import { decodeWav, peaksOfWav, samplePages, TAKE_DEFAULTS, type TakeEvent, type TakeSettings, type TakeState, type WavFormat } from '../core';
import { sha256 } from '../web/codec';
import { keepPeaks } from '../web/peaks';
import { dropTake, leftTakes, openCapture, readTake, type Capture } from '../web/recorder/capture';
import type { TakeFile } from '../web/recorder/messages';
import { route } from './route.svelte';
import { now, session } from './session.svelte';

/** A take on disk, read back for a look before it is saved. */
export interface Pending {
  readonly path: string;
  readonly bytes: Uint8Array;
  readonly channels: readonly Float32Array[];
  readonly rate: number;
  /** The gain it was recorded at, dB: the page's recipe. */
  readonly gain: number;
  readonly why?: TakeFile['why'];
  readonly source: string;
  readonly at: string;
}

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
  releaseOn = $state(false);
  length = $state(TAKE_DEFAULTS.length);
  armed = $state(false);
  /** The page's arms and disarms, counted, so a state from before the last is not taken for its end. */
  private arming = 0;
  state = $state<TakeState>('waiting');
  /** The last take's start and end, as the machine reported them, previewed or recorded. */
  last = $state.raw<{ start?: TakeEvent; end?: TakeEvent }>({});
  pending = $state.raw<readonly Pending[]>([]);
  error = $state('');

  settings(): TakeSettings {
    return {
      gain: this.gain,
      trigger: this.triggerOn ? this.trigger : null,
      release: this.releaseOn ? this.release : null,
      preRoll: TAKE_DEFAULTS.preRoll,
      length: this.length,
    };
  }

  async open(): Promise<void> {
    this.close();
    this.error = '';
    try {
      this.capture = await openCapture({
        deviceId: this.deviceId || undefined,
        rate: this.rate,
        channels: this.channels,
        settings: this.settings(),
        onstate: (m) => {
          this.state = m.state;
          // the take ended: one take an arming; a state sent before the worker saw the last arm says nothing of it (#20)
          if (m.arming === this.arming && this.armed && !m.armed) this.armed = false;
          for (const e of m.events) this.last = e.kind === 'start' ? { start: e } : { ...this.last, end: e };
        },
        ontake: (t) => void this.received(t),
        onerror: (message) => (this.error = message),
      });
    } catch (e) {
      this.error = e instanceof Error ? e.message : String(e);
    }
  }

  close(): void {
    this.capture?.stop();
    this.capture = undefined;
    this.armed = false;
    this.state = 'waiting';
  }

  /** Send the settings to the worker: after any change. */
  apply(): void {
    this.capture?.set(this.settings());
  }

  arm(armed: boolean): void {
    this.armed = armed;
    this.capture?.arm(armed, this.format, ++this.arming);
  }

  private async received(t: TakeFile, recovered = false): Promise<void> {
    const bytes = await readTake(t.path);
    const decoded = decodeWav(bytes);
    if ('problem' in decoded) {
      this.error = `${t.path}: ${decoded.problem}`;
      return;
    }
    const p: Pending = {
      path: t.path,
      bytes,
      channels: decoded.channels,
      rate: decoded.rate,
      gain: recovered ? 0 : this.gain,
      ...(recovered ? {} : { why: t.why }),
      source: `input: ${this.capture?.label ?? 'an audio input'}`,
      at: now(),
    };
    this.pending = [p, ...this.pending];
  }

  /** Takes a closed or crashed tab left on disk. */
  async recover(): Promise<void> {
    const known = new Set(this.pending.map((p) => p.path));
    for (const path of await leftTakes())
      if (!known.has(path)) await this.received({ path, frames: 0, rate: 0, channels: 0, format: 'float32', trigger: 0, from: 0, why: 'disarm' }, true);
  }

  /** A take saved as a recording page (file raw, gain in the recipe), its file in OPFS let go, and the page opened. */
  save(p: Pending, title: string): Promise<boolean> {
    return session.task('Saving the take…', async () => {
      const got = await samplePages(
        { name: `${title}.wav`, bytes: p.bytes },
        {
          dir: 'recordings/takes',
          sha256,
          added: p.at,
          tags: ['recorded'],
          title,
          ...(p.gain ? { recipe: { gain: p.gain } } : {}),
          source: p.source,
          note: `Recorded from ${p.source.replace(/^input: /, '')}.`,
        },
      );
      if ('problem' in got) throw new Error(got.problem);
      await session.write(got.files);
      const peaks = peaksOfWav(p.bytes);
      if (!('problem' in peaks)) await keepPeaks(session.store!, got.hash, peaks); // decision 030
      await dropTake(p.path);
      this.pending = this.pending.filter((x) => x !== p);
      session.status = `Saved ${title}.`;
      const page = got.files[1]!.path.replace(/\.md$/, '');
      route.go('recordings', page);
    });
  }

  async discard(p: Pending): Promise<void> {
    await dropTake(p.path);
    this.pending = this.pending.filter((x) => x !== p);
  }
}

export const recorder = new Recorder();
