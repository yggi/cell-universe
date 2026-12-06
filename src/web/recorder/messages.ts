// What the page, the capture worklet and the recorder worker say to each other (decision 024). Audio goes from the
// worklet to the worker over a port of its own; the page sends settings and gets the state, latest wins.

import type { TakeEvent, TakeSettings, TakeState, WavFormat } from '../../core';

/** The page to the worker. */
export type ToRecorder =
  | { readonly type: 'init'; readonly audio: MessagePort; readonly rate: number; readonly channels: number; readonly settings: TakeSettings }
  | { readonly type: 'settings'; readonly settings: TakeSettings }
  /** `arming` counts the page's arms and disarms, so a state the worker sent before it saw one is known by its count (#20). */
  | { readonly type: 'arm'; readonly armed: boolean; readonly format: WavFormat; readonly arming: number }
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
  readonly why: 'release' | 'length' | 'disarm';
}

/** The worker to the page. */
export type FromRecorder =
  | { readonly type: 'state'; readonly state: TakeState; readonly frame: number; readonly armed: boolean; readonly arming: number; readonly events: readonly TakeEvent[] }
  | { readonly type: 'take'; readonly take: TakeFile }
  | { readonly type: 'error'; readonly message: string };

/** The folder under the origin's root a take is written into while it is recorded, outside the library's own. */
export const TAKES_DIR = 'takes';
