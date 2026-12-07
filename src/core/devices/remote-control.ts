/**
 * A device's remote control (decision 020): a panel that plays and controls the device live, as webmidi's panels are
 * (`@yggi/webmidi/panels`, its decisions 005 and 007: a panel is data, rendered by its `PanelView`, played by its pure
 * `PanelRuntime`). A driver brings its remote control as data: the parts whose MIDI channel is a setting (each with the vendor's
 * default), and the panel built for the channels set. Every message a control sends is in the vendor's documented MIDI
 * implementation, and each is named with its source in docs/devices.md; what nobody documented is left out and listed.
 */
import type { DeviceVoice } from './voices';
import type { Panel } from '@yggi/webmidi/panels';
import { nrpnNumber, type NamedControl } from '../midi/controls';
import type { Section } from './parameter-panel';
import type { DeviceFace } from './device-face';
import type { Link } from './driver';

/** A part of a device that listens on a MIDI channel of its own, set on the device. */
export interface ControlPart {
  readonly id: string;
  readonly label: string;
  /** The vendor's default channel, 1–16. */
  readonly channel: number;
  /** The channels the device lets the part take, as the vendor documents them. */
  readonly channels: readonly [number, number];
  /** Where the default and the range were read. */
  readonly seen: string;
}

/**
 * A message that changes something the device keeps across a restart, or loses something it holds (decision 022): the
 * app asks before the first one is sent, once a visit, and the person may stop being asked.
 */
export interface Caution {
  readonly id: string;
  /** What happens, in a line, as the question asks it. */
  readonly says: string;
  readonly matches: (data: ArrayLike<number>) => boolean;
}

/** A program change offered as a choice (decision 022): its channel (1–16), how many programs, what each loads. */
export interface ProgramSelect {
  readonly id: string;
  readonly label: string;
  readonly channel: number;
  /** Programs 1 … count, sent as 0 … count − 1. */
  readonly count: number;
  readonly note: string;
}

/** A program change on a channel (1–16), program 1 … 128 as the guides count them. */
export const programChange = (channel: number, program: number): number[] => [0xc0 | ((channel - 1) & 0x0f), (program - 1) & 0x7f];

/** A folded block of a remote control: its summary, a line on what it changes, its panel. */
export interface MoreControl {
  readonly id: string;
  readonly label: string;
  readonly note: string;
  readonly panel: Panel;
}

export interface RemoteControl {
  readonly parts: readonly ControlPart[];
  /** The panel, its parts on the channels given (each 1–16, by part id; one missing or out of range takes its default). */
  panel(channels: Readonly<Record<string, number>>): Panel;
  /**
   * The face as the device stands (decision 047): a grid of areas holding idle keys, the buttons that choose what it shows,
   * and its parts, each a panel by name on the channels given, played and followed as `panel` is. `panel` stays the
   * whole face in one, for anything that draws no face.
   */
  face?(channels: Readonly<Record<string, number>>): DeviceFace;
  /**
   * What the device's MIDI offers beyond its front panel (decision 021), each a panel of its own shown folded below the
   * device's face: a patch's parameters, the drums', the project's. On the channels given, as `panel`.
   */
  more?(channels: Readonly<Record<string, number>>): readonly MoreControl[];
  /**
   * What the device holds now, read by the vendor's documented request (a read, decision 013), as the messages that would
   * set the controls showing it: a panel takes them in, and nothing goes back (decision 021). With what couldn't be read.
   */
  recall?(link: Link, channels: Readonly<Record<string, number>>): Promise<{ readonly messages: number[][]; readonly problems: readonly string[] }>;
  /** The program changes it offers, each a choice of its own (decision 022). */
  programs?(channels: Readonly<Record<string, number>>): readonly ProgramSelect[];
  /** What it sends that changes what the device keeps, or loses what it holds: asked before (decision 022). */
  cautions?(channels: Readonly<Record<string, number>>): readonly Caution[];
  /** Where it plays a score's notes (decision 068): each part a voice on its channel, drums with their keys. */
  voices?(channels: Readonly<Record<string, number>>): readonly DeviceVoice[];
  /** What the device documents that the remote control leaves out, and why. */
  readonly leftOut: readonly { readonly what: string; readonly why: string }[];
  /**
   * Its controls by name (decision 027), on the channels given: each CC, NRPN, note and program change the vendor
   * documents, with the part it belongs to, so a log or a setup names what it hears.
   */
  controls?(channels: Readonly<Record<string, number>>): readonly NamedControl[];
  /** The vendor documents the remote control's messages come from. */
  readonly sources: readonly string[];
}

/** Each part's channel: the one given when the device takes it, else the vendor's default. */
export function channelsOf(control: Pick<RemoteControl, 'parts'>, given: Readonly<Record<string, unknown>> = {}): Record<string, number> {
  return Object.fromEntries(
    control.parts.map((p) => {
      const c = given[p.id];
      return [p.id, Number.isInteger(c) && (c as number) >= p.channels[0] && (c as number) <= p.channels[1] ? (c as number) : p.channel];
    }),
  );
}

/**
 * Whether a message is live control as decisions 020 and 022 allow it: a note off or on (`8n`, `9n`), a control change
 * (`Bn`), a program change (`Cn`, asked before where it loses something), whole and with its data bytes below 128.
 * Everything else is refused: SysEx, and every other kind no remote control has a control for.
 */
export function isLive(data: ArrayLike<number>): boolean {
  const kind = (data[0] ?? 0) & 0xf0;
  if (kind === 0xc0) return data.length === 2 && data[1]! < 0x80;
  if (data.length !== 3) return false;
  return (kind === 0x80 || kind === 0x90 || kind === 0xb0) && data[1]! < 0x80 && data[2]! < 0x80;
}

/** A parameter's control by name, on its part's channel: a CC or an NRPN as its section lists it. */
export function parameterControls(part: string, channel: number, sections: readonly Section[]): NamedControl[] {
  return sections.flatMap((s) =>
    s.parameters.flatMap((p): NamedControl[] => {
      const name = `${s.label} · ${p.name}`;
      const values = p.values ? { values: p.values } : {};
      if (p.cc !== undefined) return [{ name, part, channel, kind: 'cc', number: p.cc, source: 'driver', ...values }];
      if (p.nrpn) return [{ name, part, channel, kind: 'nrpn', number: nrpnNumber(p.nrpn[0], p.nrpn[1]), source: 'driver', ...values }];
      return [];
    }),
  );
}
