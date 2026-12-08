// What the page, the capture worklet and the recorder worker say to each other (decisions 024 and 090). Audio goes from
// the worklet to the worker over a port of its own; the page sends settings and the mode, and gets the state, latest
// wins: the rolling buffer's place and new peaks, the slices seen, the take under way.

import type { SamplerMode, SliceSeen, TakeSettings, TakeState, WavFormat } from '../../core';

/** New peaks, a min and a max a block of `PEAK_BLOCK` frames of the mono mix, from block `from`: of the take numbered `take`, or of the input. */
export interface LivePeaks {
  readonly take: number;
  readonly from: number;
  readonly minmax: Float32Array;
}

/** A block of an input from the capture worklet: one array a channel, from the context's frame `frame` (decision 088). */
export interface Block {
  readonly frame: number;
  readonly data: Float32Array[];
}

/** The page to the worker. */
export type ToRecorder =
  | {
      readonly type: 'init';
      readonly audio: MessagePort;
      readonly rate: number;
      readonly channels: number;
      readonly settings: TakeSettings;
      /** The rolling buffer's seconds, and the margin around a slice kept, ms (decision 090). */
      readonly seconds: number;
      readonly margin: number;
    }
  | { readonly type: 'settings'; readonly settings: TakeSettings; readonly margin: number }
  /** `arming` counts the page's changes of mode, so a state the worker sent before it saw one is known by its count (#20). */
  | { readonly type: 'mode'; readonly mode: SamplerMode; readonly format: WavFormat; readonly arming: number }
  /** A slice kept by hand, by its id, its margin with it. */
  | { readonly type: 'keep'; readonly slice: number; readonly format: WavFormat }
  /** A slice's frames asked for, to be heard: answered by `heard` with `ask`. */
  | { readonly type: 'hear'; readonly slice: number; readonly ask: number }
  /** The ring held as it is, nothing going in, or let go on (decision 108): only while previewing. */
  | { readonly type: 'pause'; readonly on: boolean }
  /**
   * A slice's frames (its margin with them) copied out of the ring while it is chosen, so it can still be heard and kept
   * once the ring lets it go (its limbo, decision 108); let go again with `on` false.
   */
  | { readonly type: 'hold'; readonly slice: number; readonly on: boolean }
  | { readonly type: 'stop' };

/** A finished take, written to OPFS: `path` under the origin's root. */
export interface TakeFile {
  readonly path: string;
  readonly frames: number;
  readonly rate: number;
  readonly channels: number;
  readonly format: WavFormat;
  /** The frame (since the capture opened) of the trigger's crossing, and the first frame kept. */
  readonly trigger: number;
  readonly from: number;
  /** Why it ended; `hand`, a slice kept by hand from the rolling buffer. */
  readonly why: 'release' | 'length' | 'disarm' | 'hand';
  /** Its number in this capture, as its live peaks carried it (0: a take found on disk). */
  readonly id: number;
  /** Whether it was a direct take: no trigger, no release. */
  readonly direct: boolean;
  /** A direct take's cuts, frames from its start: where each slice the trigger found in it starts. */
  readonly cuts: readonly number[];
  /** Its peaks, whole: a min and a max a block of `PEAK_BLOCK` frames of its mono mix (decision 030), kept as it is saved. */
  readonly minmax: Float32Array;
}

/** Where the rolling buffer stands: its oldest and newest frames held, and how many it holds at most. */
export interface RingPlace {
  readonly start: number;
  readonly end: number;
  readonly capacity: number;
}

/** The worker to the page. */
export type FromRecorder =
  | {
      readonly type: 'state';
      readonly state: TakeState;
      readonly mode: SamplerMode;
      /** Whether the ring is held (decision 108). */
      readonly paused: boolean;
      readonly frame: number;
      readonly arming: number;
      readonly ring: RingPlace;
      /** The input's new peaks since the last state, for the rolling picture. */
      readonly peaks: LivePeaks;
      /** The slices seen, whenever they changed. */
      readonly slices?: readonly SliceSeen[];
      /** The take under way: its number and first frame. */
      readonly current?: { readonly take: number; readonly from: number; readonly direct: boolean };
      /** The take under way's new peaks since the last state, so the page draws it as it records. */
      readonly live?: LivePeaks;
    }
  | { readonly type: 'take'; readonly take: TakeFile }
  | { readonly type: 'heard'; readonly ask: number; readonly data?: Float32Array[]; readonly problem?: string }
  | { readonly type: 'error'; readonly message: string };

/** The folder under the origin's root a take is written into while it is recorded, outside the library's own. */
export const TAKES_DIR = 'takes';
