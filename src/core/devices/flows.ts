/**
 * What a device does with audio inside it, beyond what passes from one jack to another (decision 053's `through`):
 * the mix it sums its own tracks and inputs into, the effects an input passes through on its way out, and the
 * recorder it records onto (decision 142). Each is a driver fact read from its maker's documents, naming its page; the
 * roles are found from them (decision 102 §4). Nothing here is sent to a device. Pure.
 */
import { channelsFor, controlsOn, type Driver } from './driver';

/** A control a driver names, by its part and its name, as `controlsOn` lists it (`Project`, `Mixer · Synth 1 level`). */
export interface ControlRef {
  readonly part: string;
  readonly name: string;
}

/** A track of a device's mix: a voice it plays (by its id, decision 068) or an audio input (by its stream's key). */
export interface DeviceMixTrack {
  readonly label: string;
  readonly voice?: string;
  readonly stream?: string;
  /** Its channel on that stream, from 0, where the stream carries several. */
  readonly channel?: number;
  /** The controls that set its level and its pan, where its driver names them. */
  readonly level?: ControlRef;
  readonly pan?: ControlRef;
}

/** A device's own mix: its tracks summed to its outputs, by stream key, with where that was read. */
export interface DeviceMix {
  readonly tracks: readonly DeviceMixTrack[];
  readonly to: readonly string[];
  readonly seen: string;
}

/** An effect audio inputs pass through to outputs, by stream keys: what it is, each input's send by its control, where read. */
export interface EffectPassage {
  readonly id: string;
  readonly label: string;
  readonly from: readonly string[];
  readonly to: readonly string[];
  /** The control that sets how much of an input is sent to it, by the input's stream key, where its driver names one. */
  readonly sends?: Readonly<Record<string, ControlRef>>;
  readonly seen: string;
}

/** What a device records onboard: onto which jack's medium, how many tracks at once, in what files, where read. */
export interface Recorder {
  readonly onto: string;
  readonly tracks: number;
  readonly format: string;
  readonly seen: string;
}

/** The control a reference names on a driver, on its parts' default channels; none where its driver names no such control. */
export const controlOf = (d: Driver, ref: ControlRef) => controlsOn(d, channelsFor(d)).find((c) => c.part === ref.part && c.name === ref.name);

/** Every control a driver's mix and effects name, each with whether its driver names it: what a test holds them to. */
export function flowControls(d: Driver): { readonly ref: ControlRef; readonly named: boolean }[] {
  const refs = [...(d.mix?.tracks.flatMap((t) => [t.level, t.pan]) ?? []), ...(d.effects?.flatMap((e) => Object.values(e.sends ?? {})) ?? [])].filter((r): r is ControlRef => !!r);
  return refs.map((ref) => ({ ref, named: !!controlOf(d, ref) }));
}
