// How the app is doing (decision 076): the long tasks the browser saw (over 50 ms, the main thread held), the tasks the
// app ran and how long each took, and, where the browser says, how much memory and storage it uses. Read in the system tab.

/** A long task the browser reported. */
export interface LongTask {
  readonly at: number;
  readonly ms: number;
}

/** A task of the app's that ended. */
export interface TaskTime {
  readonly what: string;
  readonly ms: number;
  readonly ok: boolean;
  readonly at: Date;
}

const KEEP = 20;

class Perf {
  long = $state.raw<readonly LongTask[]>([]);
  longCount = $state(0);
  longest = $state(0);
  /** The tasks that ended, the newest first. */
  tasks = $state.raw<readonly TaskTime[]>([]);
  /** Whether this browser reports long tasks at all. */
  readonly watching: boolean;

  constructor() {
    let watching = false;
    try {
      if (typeof PerformanceObserver !== 'undefined' && PerformanceObserver.supportedEntryTypes?.includes('longtask')) {
        new PerformanceObserver((list) => this.#took(list.getEntries())).observe({ type: 'longtask', buffered: true });
        watching = true;
      }
    } catch {
      // a browser without it: nothing to say
    }
    this.watching = watching;
  }

  #took(entries: readonly PerformanceEntry[]): void {
    if (!entries.length) return;
    const got = entries.map((e) => ({ at: e.startTime, ms: Math.round(e.duration) }));
    this.longCount += got.length;
    this.longest = Math.max(this.longest, ...got.map((g) => g.ms));
    this.long = [...got.reverse(), ...this.long].slice(0, KEEP);
  }

  /** A task of the app's ended, after `ms`. */
  ended(what: string, ms: number, ok: boolean): void {
    this.tasks = [{ what, ms: Math.round(ms), ok, at: new Date() }, ...this.tasks].slice(0, KEEP);
  }

  /** The JavaScript heap in use, in bytes, where the browser says (Chromium's `performance.memory`). */
  heap(): number | undefined {
    const m = (performance as Performance & { memory?: { usedJSHeapSize?: number } }).memory;
    return m?.usedJSHeapSize;
  }

  forget(): void {
    this.long = [];
    this.longCount = 0;
    this.longest = 0;
  }
}

export const perf = new Perf();
