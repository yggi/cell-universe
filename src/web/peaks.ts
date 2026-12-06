// A recording's peaks kept in the library's hidden `.peaks/` by its file's hash (decision 030): read when its page
// opens, so the waveform draws before the file is read, and written when a file comes in or is first opened.
import { peaksOf, peaksPath, readPeaks, writePeaks, type Peaks } from '../core';
import { readBytes, writeFiles, type Store } from './store';

/** The kept peaks of the file with `hash`, or undefined when none are kept (or they are of another version). */
export async function keptPeaks(store: Store, hash: string): Promise<Peaks | undefined> {
  try {
    const p = readPeaks(await readBytes(store, peaksPath(hash)));
    return 'problem' in p ? undefined : p;
  } catch {
    return undefined;
  }
}

/** Keep the peaks of a mono mix at `rate` for the file with `hash`. */
export async function keepPeaks(store: Store, hash: string, peaks: Peaks | { mono: Float32Array; rate: number }): Promise<void> {
  const p = 'minmax' in peaks ? peaks : peaksOf(peaks.mono, peaks.rate);
  await writeFiles(store, [{ path: peaksPath(hash), data: writePeaks(p) }]);
}
