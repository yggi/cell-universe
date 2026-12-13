/**
 * What a device does with audio inside it, beyond what passes from one jack to another (decision 053's `through`):
 * the mix it sums its own tracks and inputs into, the effects an input passes through on its way out, and the
 * recorder it records onto (decision 142). Each is a driver fact read from its maker's documents, naming its page; the
 * roles are found from them (decision 102 §4). Nothing here is sent to a device. Pure.
 */
import type { Binding, Panel, PanelNode } from '@yggi/webmidi/panels';
import { channelsFor, controlsOn, type Driver } from './driver';
import type { NamedControl } from '../midi/controls';
import type { MoreControl } from './remote-control';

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

/**
 * What a device records: onto which jack's medium, how many tracks at once, in what files, where read; or into the
 * library itself (`RECORDS_INTO_LIBRARY`, this computer's takes, decision 167), each take a recording.
 */
export interface Recorder {
  readonly onto: string;
  /** How many tracks at once; none where it is as many as its inputs give (this computer's). */
  readonly tracks?: number;
  readonly format: string;
  readonly seen: string;
}

/** A recorder's `onto` that is no jack: its takes kept in the library as recordings (decision 167). */
export const RECORDS_INTO_LIBRARY = 'library';

/** The control a reference names on a driver, on its parts' default channels; none where its driver names no such control. */
export const controlOf = (d: Driver, ref: ControlRef) => controlsOn(d, channelsFor(d)).find((c) => c.part === ref.part && c.name === ref.name);

/** Every control a driver's mix and effects name, each with whether its driver names it: what a test holds them to. */
export function flowControls(d: Driver): { readonly ref: ControlRef; readonly named: boolean }[] {
  const refs = [...(d.mix?.tracks.flatMap((t) => [t.level, t.pan]) ?? []), ...(d.effects?.flatMap((e) => Object.values(e.sends ?? {})) ?? [])].filter((r): r is ControlRef => !!r);
  return refs.map((ref) => ({ ref, named: !!controlOf(d, ref) }));
}

/**
 * A control's binding as a fader or a knob sends it: a CC over its 0–127, an NRPN over its value's top seven bits as the
 * parameter panels send one (`parameter-panel.ts`); none for any other kind.
 */
function bindingOf(c: NamedControl): Binding | undefined {
  if (c.kind === 'cc') return { kind: 'cc', number: c.number!, channel: c.channel };
  if (c.kind === 'nrpn') return { kind: 'nrpn', number: c.number!, range: [0, 127 * 128], channel: c.channel };
  return undefined;
}

/**
 * A device's mix as a block of its remote control (decision 142): a strip a track, its level a fader and its pan a
 * knob, each bound to the control its driver names, on the channels given; a track with neither is left out. None
 * where the driver declares no mix, or none of its tracks has a control.
 */
export function mixerBlock(d: Driver, channels: Readonly<Record<string, number>>): MoreControl | undefined {
  if (!d.mix) return undefined;
  const named = controlsOn(d, channels);
  const find = (ref: ControlRef | undefined) => (ref ? named.find((c) => c.part === ref.part && c.name === ref.name) : undefined);
  const strips = d.mix.tracks.flatMap((t, i): PanelNode[] => {
    const level = find(t.level);
    const pan = find(t.pan);
    const lb = level && bindingOf(level);
    const pb = pan && bindingOf(pan);
    if (!lb && !pb) return [];
    return [
      {
        group: `track${i + 1}`,
        label: t.label,
        columns: 1,
        children: [
          ...(pb ? [{ type: 'knob' as const, id: 'pan', label: 'Pan', value: 0.5, bind: [pb] }] : []),
          ...(lb ? [{ type: 'fader' as const, id: 'level', label: 'Level', bind: [lb] }] : []),
        ],
      },
    ];
  });
  if (!strips.length) return undefined;
  const panel: Panel = { id: `${d.id}-mixer`, name: `${d.name} mixer`, children: [{ group: 'mixer', columns: strips.length, children: strips }] };
  return { id: 'mixer', label: 'Mixer', note: `its tracks' levels and pans, as its mix names them (${d.mix.seen.split(':')[0]})`, panel };
}
