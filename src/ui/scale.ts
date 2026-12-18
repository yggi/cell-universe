// Seconds along a width (decision 107): the rails, the strip and the pictures above them share one view of the time,
// and this is how each places a second and reads one back.
import { clamp } from '@yggi/cell-ui/ui';

export interface TimeScale {
  /** The seconds the view spans, never 0. */
  readonly span: number;
  /** Where a second stands across the width, px. */
  px(t: number): number;
  /** The second under a pointer's x, within 0 and `duration`. */
  at(clientX: number, box: DOMRect, duration: number): number;
}

export function timeScale(view: readonly [number, number], width: number): TimeScale {
  const span = Math.max(1e-9, view[1] - view[0]);
  return {
    span,
    px: (t) => ((t - view[0]) / span) * width,
    at: (clientX, box, duration) => clamp(view[0] + ((clientX - box.left) / box.width) * span, 0, duration),
  };
}

/** Round seconds worth a tick in a view: a step of 1, 2 or 5 in a power of ten, about one every `every` px. */
export function niceTicks(view: readonly [number, number], width: number, every = 90, most = 64): { step: number; list: number[] } {
  const span = Math.max(1e-9, view[1] - view[0]);
  const raw = (span * every) / Math.max(1, width);
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((k) => k * p).find((s) => s >= raw) ?? raw;
  const list: number[] = [];
  for (let t = Math.ceil(view[0] / step) * step; t <= view[1] && list.length < most; t += step) list.push(t);
  return { step, list };
}
