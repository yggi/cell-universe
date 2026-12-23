// The transport's clock as what plays beside a play keeps time by it: the play's ticks, 24 a quarter note from its
// start, every lap counted, against the page's milliseconds as they are heard. One play sounds at a time, so one clock.

export interface PlayClock {
  /** The tick heard at a time of the page's (`performance.now()`), between two a fraction; before its start, less than none. */
  tickAt(ms: number): number;
  /** When a tick is heard. */
  msAt(tick: number): number;
}

let running: PlayClock | null = null;

/** The clock of the play that plays; none while the transport stands, or plays nothing in musical time. */
export const playClock = (): PlayClock | null => running;

/** A play's clock made the transport's; what comes back takes it off again, unless another has taken its place. */
export function runPlayClock(clock: PlayClock): () => void {
  running = clock;
  return () => {
    if (running === clock) running = null;
  };
}

/** A clock of its own, at a tempo from a time of the page's. */
export const ownClock = (bpm: number, start: number): PlayClock => {
  const every = 60000 / bpm / 24;
  return { tickAt: (ms) => (ms - start) / every, msAt: (tick) => start + tick * every };
};
