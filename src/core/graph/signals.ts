/**
 * What an edge carries, as a stack (decision 207): a USB cable holds MIDI, audio and data; MIDI holds its channels,
 * transport and clock; a channel holds notes and controls; stereo is two monos. A signal opens the way a node does, so
 * a setup's cable and a stage's wire are one structure at two depths. Pure.
 */

export type SignalKind = 'usb' | 'midi' | 'channel' | 'notes' | 'controls' | 'transport' | 'clock' | 'audio' | 'mono' | 'data' | 'network';

export interface Signal {
  readonly kind: SignalKind;
  /** Its name in what holds it (`synth1`, `clock`, `1`): a step of an address. */
  readonly id: string;
  /** What it holds; not given, that isn't said, and it takes whatever it meets. */
  readonly holds?: readonly Signal[];
}

/** Where a signal is in another: the names on the way in; none, the whole of it. */
export type Path = readonly string[];

const leaf = (kind: SignalKind, id: string = kind): Signal => ({ kind, id });
export const notes = leaf('notes');
export const controls = leaf('controls');
export const transport = leaf('transport');
export const clock = leaf('clock');
export const data = leaf('data');
export const network = leaf('network');
/** A channel of MIDI by its name: a device's part, whose number the person may set. */
export const channel = (id: string): Signal => ({ kind: 'channel', id, holds: [notes, controls] });
export const midi = (holds?: readonly Signal[], id = 'midi'): Signal => ({ kind: 'midi', id, ...(holds ? { holds } : {}) });
/** Sound on so many channels, or on channels of these names. */
export const audio = (channels: number | readonly string[] = 2, id = 'audio'): Signal => ({
  kind: 'audio',
  id,
  holds: (typeof channels === 'number' ? Array.from({ length: channels }, (_, i) => String(i + 1)) : channels).map((c) => leaf('mono', c)),
});
export const usb = (holds: readonly Signal[]): Signal => ({ kind: 'usb', id: 'usb', holds });

/** The signal at a path; undefined where it holds none of that name. */
export function signalAt(s: Signal, path: Path): Signal | undefined {
  let at: Signal | undefined = s;
  for (const id of path) at = at?.holds?.find((x) => x.id === id);
  return at;
}

/** Where a signal of a kind is held, at any depth, each by its path; the whole of it, where it is one itself. */
export function pathsTo(s: Signal, kind: SignalKind): Path[] {
  if (s.kind === kind) return [[]];
  return (s.holds ?? []).flatMap((x) => pathsTo(x, kind).map((p) => [x.id, ...p]));
}

/** Where a name is held, at any depth. */
export function pathsNamed(s: Signal, id: string): Path[] {
  return (s.holds ?? []).flatMap((x) => (x.id === id ? [[id]] : pathsNamed(x, id).map((p) => [x.id, ...p])));
}

/** Where two signals meet, a path into each: the same signal, or the one branch of one that is the other. */
export interface Meeting {
  readonly from: Path;
  readonly to: Path;
}

const isSound = (s: Signal) => s.kind === 'audio' || s.kind === 'mono';

/**
 * Where a signal out meets one in; undefined where nothing gets through. Of one kind they meet whole, where they hold
 * something in common; sound always meets sound (mono into stereo and back). Of two kinds, the one is looked for in the other,
 * and found only where it is held once: which of several channels a note is meant for, a name has to say.
 */
export function meet(from: Signal, to: Signal): Meeting | undefined {
  if (isSound(from) && isSound(to)) return { from: [], to: [] };
  if (from.kind === to.kind) {
    const shares = !from.holds || !to.holds || from.holds.some((a) => to.holds!.some((b) => a.id === b.id && meet(a, b)));
    return shares ? { from: [], to: [] } : undefined;
  }
  const out = pathsTo(from, to.kind);
  if (out.length === 1) return { from: out[0]!, to: [] };
  const into = pathsTo(to, from.kind);
  return into.length === 1 ? { from: [], to: into[0]! } : undefined;
}

/** Whether two paths into one signal take some of the same: one of them holds the other. */
export const overlap = (a: Path, b: Path): boolean => a.every((x, i) => i >= b.length || x === b[i]);
