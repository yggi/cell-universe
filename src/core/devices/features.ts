/**
 * What a device has, a feature each (decision 215): the nodes of its inside in the order sound and events go through
 * them, then the roles it is said to have that none of them shows. Its page's table is a row each. Pure.
 */
import type { FeatureRole, Graph } from '../graph';
import { partOfRow } from './graph';
import type { Role } from './roles';
import type { DeviceVoice } from './voices';

export interface DeviceFeature {
  /** Its node's id in the device's inside, or `role:<role>` for a role nothing in there shows. */
  readonly id: string;
  readonly label: string;
  /** What it is: its node's role, or the device's own. */
  readonly is: FeatureRole | Role;
  /** The device's roles it is what plays: what is done for one of them is done for it. */
  readonly roles: readonly Role[];
  /** The node of its inside it is, which its Play page opens; none for a role no node shows. */
  readonly node?: string;
  /** Its places, by name, where it has more than one. */
  readonly places: readonly string[];
  /** The device's parts it plays, by id. */
  readonly parts: readonly string[];
}

const SOUNDS: readonly Role[] = ['synthesizer', 'sampler', 'acoustic'];
const OF: Readonly<Partial<Record<FeatureRole, Role>>> = { sequencer: 'sequencer', effect: 'effect', mixer: 'mixer', controller: 'control', recorder: 'recorder' };

/** The roles an instrument is of the device's: all that sound; where several instruments share them, drums are the sampler's and pitches the rest's. */
function sounding(parts: readonly string[], instruments: number, roles: readonly Role[], voices: readonly DeviceVoice[]): Role[] {
  const own = SOUNDS.filter((r) => roles.includes(r));
  if (own.length < 2 || !own.includes('sampler') || instruments < 2) return own;
  const of = voices.filter((v) => parts.includes(v.part));
  if (!of.length) return own;
  return of.every((v) => v.role === 'drums') ? ['sampler'] : own.filter((r) => r !== 'sampler');
}

/** A device's features: a row each of its page's table. What only takes its MIDI or its sound apart (a router) is none. */
export function deviceFeatures(
  graph: Pick<Graph, 'nodes'> | undefined,
  roles: readonly Role[],
  voices: readonly DeviceVoice[] = [],
  words: (r: Role) => string = (r) => r,
): DeviceFeature[] {
  const nodes = (graph?.nodes ?? []).flatMap((n) => (n.role && n.role !== 'router' ? [{ ...n, role: n.role }] : []));
  const instruments = nodes.filter((n) => n.role === 'instrument').length;
  const shown = nodes.map((n): DeviceFeature => {
    const one = OF[n.role];
    const parts = n.role === 'instrument' ? [...new Set(n.rows.map((r) => partOfRow({ nodes: graph!.nodes }, r.of ?? r.id)))] : [];
    return {
      id: n.id,
      label: n.title,
      is: n.role,
      roles: n.role === 'instrument' ? sounding(parts, instruments, roles, voices) : one && roles.includes(one) ? [one] : [],
      node: n.id,
      places: n.rows.length > 1 ? n.rows.map((r) => r.label) : [],
      parts,
    };
  });
  const had = new Set(shown.flatMap((f) => f.roles));
  return [...shown, ...roles.filter((r) => !had.has(r)).map((r): DeviceFeature => ({ id: `role:${r}`, label: words(r), is: r, roles: [r], places: [], parts: [] }))];
}
