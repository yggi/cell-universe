/**
 * Where what a device sends on a channel lands (decision 219): the devices a setup's cables lead it to, and what a
 * control change is there, by the names that device has for it. Straight over one cable; what is passed on past the first
 * device isn't followed. Pure: a setup's graph comes in, the names go out.
 */
import { isHost, type DevicePage } from '../format/library';
import type { Driver } from '../devices/driver';
import { programName, type DeviceParameter } from '../devices/state';
import type { Node, Wire } from './setup';

/** The devices a device's MIDI out leads to by cable, once each; `out` the stream it leaves by, any where absent. */
export function cabledTo(graph: { readonly nodes: readonly Node[]; readonly wires: readonly Wire[] }, device: string, out?: string): DevicePage[] {
  const ends = graph.wires.filter((w) => w.signal === 'midi' && w.via !== 'usb' && w.from === device && !isHost(w.to) && (!out || !w.out || w.out === out)).map((w) => w.to);
  return graph.nodes.flatMap((n) => (n.device && ends.includes(n.id) ? [n.device] : []));
}

export interface LandsAs {
  readonly name: string;
  /** The program it stands for, by name, where the number means something else under another. */
  readonly while?: string;
  /** The names of its values, where it has any. */
  readonly values: readonly string[];
}

/** What a control change is to a device on a channel: its parameters there, one for each program that gives the number a name of its own. */
export function landsAs(driver: Pick<Driver, 'parameters'>, channels: Readonly<Record<string, number>>, cc: { readonly channel: number; readonly number: number }): LandsAs[] {
  const all: readonly DeviceParameter[] = driver.parameters ?? [];
  return all.flatMap((p) => {
    if (p.address.kind !== 'cc' || p.address.number !== cc.number || channels[p.address.part] !== cc.channel) return [];
    const chooses = p.when && all.find((x) => x.id === p.when!.parameter);
    const program = p.when && ((chooses && programName(chooses, p.when.value)) ?? `program ${p.when.value + 1}`);
    return [{ name: p.name, ...(program ? { while: program } : {}), values: p.domain.kind === 'choice' ? p.domain.choices.map((c) => c.label) : [] }];
  });
}

/** That in words: `waveform (sine, square)`, `tone while epiano`. */
export const landsWords = (l: LandsAs): string =>
  `${l.name}${l.while ? ` while ${l.while}` : ''}${l.values.length ? ` (${l.values.slice(0, 4).join(', ')}${l.values.length > 4 ? '…' : ''})` : ''}`;
