/**
 * A take's state machine over blocks of an input (issue #14, decision 024): the gain, a trigger that starts a take, a
 * release that ends it, a pre-roll that keeps the attack, a length limit. One code for preview and recording: unarmed it
 * reports when a take would start and stop and keeps nothing; armed, the same events come with the audio to keep.
 *
 * The level is a sample's, after the gain: the first sample at or over the trigger starts a take, and a take ends once
 * `release` ms pass with no sample at or over it. The audio kept is raw (the gain is the page's recipe, decision 019).
 */

export type TakeState = 'waiting' | 'triggered' | 'releasing' | 'recording';

export interface TakeSettings {
  /** dB added before the trigger sees the input: −24 to +24. */
  readonly gain: number;
  /** dBFS after the gain at which a take starts, −60 to 0; `null`: a take starts on arming. */
  readonly trigger: number | null;
  /** ms below the trigger that end a take, 50 to 5000; `null`: a take ends at its length or on disarming. */
  readonly release: number | null;
  /** ms kept from before the trigger: 50. */
  readonly preRoll: number;
  /** s at most a take, 600 at most: 30. */
  readonly length: number;
}

export const TAKE_BOUNDS = {
  gain: [-24, 24],
  trigger: [-60, 0],
  release: [50, 5000],
  length: [1, 600],
} as const;

export const TAKE_DEFAULTS: TakeSettings = { gain: 0, trigger: -40, release: null, preRoll: 50, length: 30 };

export type TakeEvent =
  /** A take began: `trigger` the frame that crossed (or the arming's), `from` the first frame kept (pre-roll included). */
  | { readonly kind: 'start'; readonly trigger: number; readonly from: number; readonly armed: boolean }
  /** A take ended after frame `to` (exclusive). */
  | { readonly kind: 'end'; readonly to: number; readonly why: 'release' | 'length' | 'disarm'; readonly armed: boolean };

export interface TakeStep {
  readonly events: readonly TakeEvent[];
  /** Armed: the audio to append to the take, in order, one array a channel each; empty when nothing is kept. */
  readonly keep: readonly (readonly Float32Array[])[];
  readonly state: TakeState;
}

export class TakeMachine {
  readonly rate: number;
  readonly channels: number;
  private settings: TakeSettings;
  /** Frames seen since the machine was made. */
  frame = 0;
  state: TakeState = 'waiting';
  private armed = false;
  /** Whether the take under way is being kept (it was armed when it started). */
  private keeping = false;
  private start = 0;
  private lastOver = 0;
  private readonly ring: Float32Array[];
  private ringAt = 0;
  private ringFill = 0;

  constructor(rate: number, channels: number, settings: TakeSettings = TAKE_DEFAULTS) {
    this.rate = rate;
    this.channels = channels;
    this.settings = check(settings);
    const n = Math.max(1, Math.round((this.settings.preRoll / 1000) * rate));
    this.ring = Array.from({ length: channels }, () => new Float32Array(n));
  }

  /** New settings, taking effect from the next block; the pre-roll's length is fixed when the machine is made. */
  set(settings: TakeSettings): void {
    this.settings = check(settings);
  }

  /** Arm or disarm before the next block: disarming ends a kept take. */
  arm(armed: boolean): TakeEvent[] {
    if (armed === this.armed) return [];
    this.armed = armed;
    const events: TakeEvent[] = [];
    if (this.state !== 'waiting') events.push(this.end(this.frame, 'disarm'));
    if (armed && this.settings.trigger === null) events.push(this.begin(this.frame, false));
    return events;
  }

  /** A block of the input, one array a channel, all one length. */
  push(block: readonly Float32Array[]): TakeStep {
    const n = block[0]?.length ?? 0;
    const events: TakeEvent[] = [];
    const keep: Float32Array[][] = [];
    const { gain, trigger, release, length } = this.settings;
    const over = trigger === null ? Infinity : 10 ** ((trigger - gain) / 20); // the raw level that is the trigger after the gain
    const releaseFrames = release === null || trigger === null ? Infinity : Math.round((release / 1000) * this.rate);
    const lengthFrames = Math.round(length * this.rate);
    let keptFrom = 0; // where in this block the kept audio starts
    for (let i = 0; i < n; i++) {
      const f = this.frame + i;
      let loud = false;
      for (let c = 0; c < this.channels && !loud; c++) loud = Math.abs(block[c]![i]!) >= over;
      if (this.state === 'waiting') {
        if (loud) {
          events.push(this.begin(f, true));
          keptFrom = i;
          if (this.keeping) keep.push(this.preRoll());
        }
      } else {
        if (loud) {
          this.lastOver = f;
          if (this.state === 'releasing') this.state = this.keeping ? 'recording' : 'triggered';
        } else if (trigger !== null && f - this.lastOver >= 1) this.state = 'releasing';
        const ended = f - this.start >= lengthFrames ? 'length' : f - this.lastOver >= releaseFrames ? 'release' : undefined;
        if (ended) {
          if (this.keeping) keep.push(slice(block, keptFrom, i));
          events.push(this.end(f, ended));
          continue;
        }
      }
      // The pre-roll ring holds the newest frames while nothing is under way.
      if (this.state === 'waiting') for (let c = 0; c < this.channels; c++) this.ring[c]![this.ringAt] = block[c]![i]!;
      if (this.state === 'waiting') ((this.ringAt = (this.ringAt + 1) % this.ring[0]!.length), (this.ringFill = Math.min(this.ringFill + 1, this.ring[0]!.length)));
    }
    if (this.state !== 'waiting' && this.keeping) keep.push(slice(block, keptFrom, n));
    this.frame += n;
    return { events, keep: keep.filter((k) => (k[0]?.length ?? 0) > 0), state: this.state };
  }

  private begin(f: number, crossed: boolean): TakeEvent {
    this.keeping = this.armed;
    this.state = this.keeping ? 'recording' : 'triggered';
    this.start = f;
    this.lastOver = f;
    const from = crossed ? f - this.ringFill : f;
    if (!crossed) this.ringFill = 0;
    return { kind: 'start', trigger: f, from, armed: this.keeping };
  }

  private end(f: number, why: 'release' | 'length' | 'disarm'): TakeEvent {
    const armed = this.keeping;
    this.state = 'waiting';
    this.keeping = false;
    this.ringFill = 0;
    if (armed) this.armed = false; // one take an arming, as a sampler's record button
    return { kind: 'end', to: f, why, armed };
  }

  /** The ring's frames, oldest first, then empty. */
  private preRoll(): Float32Array[] {
    const size = this.ring[0]!.length;
    const out = this.ring.map((r) => {
      const o = new Float32Array(this.ringFill);
      for (let k = 0; k < this.ringFill; k++) o[k] = r[(this.ringAt - this.ringFill + k + size) % size]!;
      return o;
    });
    this.ringFill = 0;
    return out;
  }
}

const slice = (block: readonly Float32Array[], a: number, b: number) => block.map((ch) => ch.slice(a, b));

const within = (v: number, [lo, hi]: readonly [number, number], what: string) => {
  if (!(v >= lo && v <= hi)) throw new Error(`${what} ${v} is outside ${lo} to ${hi}`);
};

function check(s: TakeSettings): TakeSettings {
  within(s.gain, TAKE_BOUNDS.gain, 'the gain');
  if (s.trigger !== null) within(s.trigger, TAKE_BOUNDS.trigger, 'the trigger');
  if (s.release !== null) within(s.release, TAKE_BOUNDS.release, 'the release');
  within(s.length, TAKE_BOUNDS.length, 'the length');
  if (!(s.preRoll >= 0 && s.preRoll <= 1000)) throw new Error(`the pre-roll ${s.preRoll} is outside 0 to 1000 ms`);
  return s;
}
