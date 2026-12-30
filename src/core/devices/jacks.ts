/**
 * A device's jacks (decision 053): each physical socket a driver declares, with what it carries as streams, each a
 * signal one way; a socket that carries several (a USB cable's MIDI and audio both ways) is a bundle, cut only as a
 * whole; a socket that carries one thing or another (a USB port in an interface's mode or a card reader's, a MIDI Thru
 * that duplicates the Out) has modes, the first its default. What a device passes from a jack in to a jack out is its
 * `through`: where a signal coming in may leave again. Each jack names where it was seen.
 */

/** What a stream carries: sound, notes and controls, a clock's pulses, files, a network's packets. DMX and CV join when a driver needs them. */
export const PORT_SIGNALS = ['audio', 'midi', 'clock', 'storage', 'network'] as const;
export type PortSignal = (typeof PORT_SIGNALS)[number];

export type Direction = 'in' | 'out';

/** A signal one way on a jack: its channels where known, and its own words where the jack's aren't enough. */
export interface JackStream {
  readonly signal: PortSignal;
  readonly direction: Direction;
  readonly channels?: number;
  /** Its channels' own names, where not L and R (the Circuit Tracks' Inputs 1 and 2). */
  readonly names?: readonly string[];
  readonly label?: string;
  /** Its own name on its jack, where the jack carries more than one stream of a signal one way (an interface's two USB MIDI ports). */
  readonly id?: string;
}

/** One way a jack is used, of several: its streams, and what passes through to it in that mode. */
export interface Mode {
  readonly id: string;
  readonly label: string;
  readonly streams: readonly JackStream[];
  /** In this mode, what reaches this jack's out streams from other jacks' in streams, by stream key. */
  readonly through?: readonly Through[];
}

/** A physical socket: its maker's name for it, its connector, its modes (one, when it carries one thing). */
export interface Jack {
  readonly id: string;
  readonly label: string;
  readonly connector: string;
  /** A USB socket: what it carries reaches the computer over the device's own cable, and is derived, not declared. */
  readonly usb?: boolean;
  readonly modes: readonly Mode[];
  readonly seen: string;
}

/** A signal passing a device: from an in stream to an out stream, by key, with where it was seen. */
export interface Through {
  readonly from: string;
  readonly to: string;
  readonly seen: string;
}

/** A stream's key on its device: its jack, its signal, its way (`usb.midi.in`). */
export const streamKey = (jack: string, s: Pick<JackStream, 'signal' | 'direction' | 'id'>): string => `${jack}.${s.signal}.${s.direction}${s.id ? `.${s.id}` : ''}`;

/** A jack that carries one thing: its one mode. */
export const jack = (id: string, label: string, connector: string, streams: readonly JackStream[], seen: string, extra: Partial<Pick<Jack, 'usb'>> = {}): Jack => ({
  id,
  label,
  connector,
  modes: [{ id: 'only', label, streams }],
  seen,
  ...extra,
});

/** Streams, short: `in('audio', 2)`. */
export const inp = (signal: PortSignal, channels?: number, label?: string): JackStream => ({
  signal,
  direction: 'in',
  ...(channels ? { channels } : {}),
  ...(label ? { label } : {}),
});
export const outp = (signal: PortSignal, channels?: number, label?: string): JackStream => ({
  signal,
  direction: 'out',
  ...(channels ? { channels } : {}),
  ...(label ? { label } : {}),
});

/** A jack's mode: the one chosen by id, else its first. */
export const modeOf = (j: Jack, chosen?: string): Mode => j.modes.find((m) => m.id === chosen) ?? j.modes[0]!;

/** A stream as it stands on its device: its key, its jack, and its words for a person. */
export interface Anchor {
  readonly key: string;
  readonly jack: Jack;
  readonly stream: JackStream;
  readonly label: string;
}

const SIGNAL_WORD: Record<PortSignal, string> = { audio: 'audio', midi: 'MIDI', clock: 'sync', storage: 'files', network: 'network' };

/** Every stream of a device's jacks in their modes, in its jacks' order: what a graph anchors wires to. */
export function anchorsOf(jacks: readonly Jack[], modes: Readonly<Record<string, string>> = {}): Anchor[] {
  return jacks.flatMap((j) => {
    const mode = modeOf(j, modes[j.id]);
    const several = mode.streams.filter((s) => s.direction === 'in').length > 1 || mode.streams.filter((s) => s.direction === 'out').length > 1;
    return mode.streams.map((stream) => ({
      key: streamKey(j.id, stream),
      jack: j,
      stream,
      label: stream.label ?? (several || j.usb ? `${j.label} · ${SIGNAL_WORD[stream.signal]}` : j.label),
    }));
  });
}

/** The stream words name: its jack's id or label, its own label, or its id past its jack's (`usb/midi-2`), in any case; none where they name none. */
export function anchorNamed(anchors: readonly Anchor[], signal: PortSignal, direction: Direction, words: string): Anchor | undefined {
  const w = words.trim().toLowerCase();
  const names = (a: Anchor) => [a.jack.id, a.jack.label, a.label, ...(a.stream.id ? [`${a.jack.id}/${a.stream.id}`] : [])];
  const fits = anchors.filter((a) => a.stream.signal === signal && a.stream.direction === direction);
  // (a stream of its own name before the jack it is one of several on)
  return fits.find((a) => a.stream.id && names(a).at(-1)!.toLowerCase() === w) ?? fits.find((a) => names(a).some((x) => x.toLowerCase() === w));
}

/**
 * Where a route's end anchors on a device: the jack its words name (its id or its label, in any case) carrying the
 * signal that way; else the first jack not over USB that does, else one over USB; none when the device has no such
 * stream.
 */
export function anchorFor(anchors: readonly Anchor[], signal: PortSignal, direction: Direction, words?: string): Anchor | undefined {
  const fits = anchors.filter((a) => a.stream.signal === signal && a.stream.direction === direction);
  return (words ? anchorNamed(fits, signal, direction, words) : undefined) ?? fits.find((a) => !a.jack.usb) ?? fits[0];
}

/**
 * Whether a signal entering a device at one stream may leave it at another: by what it declares passes through, its
 * jacks' and their modes'; a device that declares nothing (`undefined`) passes anything of the same signal, as a
 * device was taken to before its jacks were known.
 */
export function passes(through: readonly Through[] | undefined, jacks: readonly Jack[], modes: Readonly<Record<string, string>>, from: string, to: string): boolean {
  const all = [...(through ?? []), ...jacks.flatMap((j) => modeOf(j, modes[j.id]).through ?? [])];
  if (through === undefined && !all.length) return from.split('.')[1] === to.split('.')[1];
  return all.some((t) => t.from === from && t.to === to);
}
