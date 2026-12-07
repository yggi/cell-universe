/**
 * A recording's tracks (decision 088): how an input's channels become tracks, how long a take may run and how much
 * room it has, and where a take that starts on a shared instant begins in an input's blocks. One input may be any
 * device's, and several may record at once; each track is written to a file of its own, mono or a stereo pair, so a
 * multitrack is a bundle of recordings (decision 084). Pure: counts and frames in, tracks and numbers out.
 */

/** One track: a name, and the input's channels it takes from 0 (one, or two as left and right). */
export interface TrackSpec {
  readonly name: string;
  readonly channels: readonly number[];
  /** The jack of the device it carries, by the driver's id, where it carries one (a mixer's channel): how a soundcheck finds the track a route enters (decision 096). */
  readonly jack?: string;
}

export const RECORD_BOUNDS = {
  /** h a background recording runs at most. */
  hours: 3,
  /** Channels from one input. */
  channels: 32,
  /** Inputs at once. */
  inputs: 4,
  /** s of room left under which the recorder warns. */
  warnSeconds: 600,
} as const;

/**
 * An input's tracks by default: one channel a mono track, two a stereo one, more each its own mono track; `names`, a
 * driver's for its channels (a mixer's), name them, and `pairs` (first channels, from 0) join two into a stereo track.
 */
export function tracksOf(channels: number, pairs: readonly number[] = channels === 2 ? [0] : [], names: readonly string[] = []): TrackSpec[] {
  const n = Math.max(1, Math.min(RECORD_BOUNDS.channels, Math.floor(channels)));
  const paired = new Set(pairs.filter((p) => p >= 0 && p + 1 < n));
  const out: TrackSpec[] = [];
  for (let c = 0; c < n; c++) {
    if (paired.has(c)) {
      out.push({ name: names[c] ?? (n === 2 ? 'Stereo' : `${c + 1}/${c + 2}`), channels: [c, c + 1] });
      c++;
    } else out.push({ name: names[c] ?? (n === 1 ? 'Mono' : `${c + 1}`), channels: [c] });
  }
  return out;
}

/** The first channels of the stereo tracks, so a layout can be changed one pair at a time. */
export const pairsOf = (tracks: readonly TrackSpec[]): number[] => tracks.filter((t) => t.channels.length === 2).map((t) => t.channels[0]!);

/** Bytes a frame of one sample takes at a depth. */
const bytesOf = (bits: 24 | 32) => bits / 8;

/**
 * The longest a take may run: `RECORD_BOUNDS.hours`, or less where its widest file would pass a WAV's 4 GiB (its sizes
 * are 32 bits), at `rate` with `widest` channels in one file and `bits` a sample.
 */
export function longestSeconds(rate: number, widest: number, bits: 24 | 32): number {
  const file = Math.floor((2 ** 32 - 1 - 44) / (rate * widest * bytesOf(bits)));
  return Math.min(RECORD_BOUNDS.hours * 3600, file);
}

/** How long the room left holds a take writing `channels` channels in all at `rate` and `bits`. */
export function roomSeconds(bytesFree: number, rate: number, channels: number, bits: 24 | 32): number {
  return Math.max(0, Math.floor(bytesFree / (rate * Math.max(1, channels) * bytesOf(bits))));
}

/** Bytes an hour of `channels` channels takes at `rate` and `bits`. */
export const bytesPerHour = (rate: number, channels: number, bits: 24 | 32): number => rate * channels * bytesOf(bits) * 3600;

/**
 * Where a take that starts at frame `start` of an input begins in a block of `length` frames whose first is `frame`:
 * the frames before it dropped (`skip`), none of it taken when it ends before the start (`skip` equal to `length`).
 */
export function fromStart(frame: number, length: number, start: number): { readonly skip: number } {
  return { skip: Math.max(0, Math.min(length, start - frame)) };
}
