/**
 * A device's remote control (decision 020): a panel that plays and controls the device live, as webmidi's panels are
 * (`@yggi/webmidi/panels`, its decisions 005 and 007: a panel is data, rendered by its `PanelView`, played by its pure
 * `PanelRuntime`). A driver brings its remote control as data: the parts whose MIDI channel is a setting (each with the vendor's
 * default), and the panel built for the channels set. Every message a control sends is in the vendor's documented MIDI
 * implementation, and each is named with its source in docs/devices.md; what nobody documented is left out and listed.
 */
import type { Panel } from '@yggi/webmidi/panels';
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
   * What the device's MIDI offers beyond its front panel (decision 021), each a panel of its own shown folded below the
   * device's face: a patch's parameters, the drums', the project's. On the channels given, as `panel`.
   */
  more?(channels: Readonly<Record<string, number>>): readonly MoreControl[];
  /**
   * What the device holds now, read by the vendor's documented request (a read, decision 013), as the messages that would
   * set the controls showing it: a panel takes them in, and nothing goes back (decision 021). With what couldn't be read.
   */
  recall?(link: Link, channels: Readonly<Record<string, number>>): Promise<{ readonly messages: number[][]; readonly problems: readonly string[] }>;
  /** What the device documents that the remote control leaves out, and why. */
  readonly leftOut: readonly { readonly what: string; readonly why: string }[];
  /** The vendor documents the remote control's messages come from. */
  readonly sources: readonly string[];
}

/** Each part's channel: the one given when the device takes it, else the vendor's default. */
export function channelsOf(control: RemoteControl, given: Readonly<Record<string, unknown>> = {}): Record<string, number> {
  return Object.fromEntries(
    control.parts.map((p) => {
      const c = given[p.id];
      return [p.id, Number.isInteger(c) && (c as number) >= p.channels[0] && (c as number) <= p.channels[1] ? (c as number) : p.channel];
    }),
  );
}

/**
 * Whether a message is live control as decision 020 allows it: a note off or on (`8n`, `9n`), a control change (`Bn`),
 * whole and with its data bytes below 128. Everything else is refused: SysEx, a program change (which on the Circuit
 * Tracks loads a patch or a project), and every other kind no remote control has a control for.
 */
export function isLive(data: ArrayLike<number>): boolean {
  if (data.length !== 3) return false;
  const kind = data[0]! & 0xf0;
  return (kind === 0x80 || kind === 0x90 || kind === 0xb0) && data[1]! < 0x80 && data[2]! < 0x80;
}
