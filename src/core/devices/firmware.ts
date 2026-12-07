/**
 * A device as its hardware plus the firmware it runs (decision 077, cell-universe#86): the hardware what no firmware
 * changes (its ports' names on each system, its other ports, its audio labels, its jacks, its recovery), a firmware a
 * delta of features on its base, and the driver the app sees the fold of the chain from the root to the release run.
 * MIDI 1.0 is the root every line is based on (`generic.ts`, decision 081): what any MIDI device can be asked and played.
 * Pure.
 */
import type { Capability, Driver } from './driver';

/** What no firmware changes: a driver's identity, ports, jacks and recovery. */
export type Hardware = Pick<Driver, 'id' | 'name' | 'maker' | 'recovery' | 'ports'> &
  Partial<Pick<Driver, 'title' | 'siblings' | 'audio' | 'jacks' | 'through' | 'generic' | 'sampleRate'>>;

/** What a feature may give a driver: anything but its hardware. */
export type FeatureGives = Partial<Omit<Driver, keyof Hardware | 'capabilities' | 'firmware'>>;

/** A feature a firmware brings, by id: what it is in a line, what it gives the driver. */
export interface Feature {
  readonly id: string;
  readonly capability: Capability;
  readonly gives: FeatureGives;
}

/** A release of a firmware line: the features it adds, removes and replaces on its base's. */
export interface Firmware {
  /** `<line>@<version>`. */
  readonly id: string;
  readonly line: string;
  readonly version: string;
  /** Where its features were read or seen. */
  readonly seen: string;
  readonly base?: Firmware;
  readonly adds?: readonly Feature[];
  /** Feature ids it takes away. */
  readonly removes?: readonly string[];
  /** Features of its base it changes, by the same id. */
  readonly replaces?: readonly Feature[];
}

/** A release's chain, the root first. */
export function chainOf(release: Firmware): Firmware[] {
  const chain: Firmware[] = [];
  for (let f: Firmware | undefined = release; f; f = f.base) {
    if (chain.includes(f)) throw new Error(`${release.id}: its bases loop at ${f.id}`);
    chain.unshift(f);
  }
  return chain;
}

/** The features a release has: its chain folded, each delta in turn; a delta naming what isn't there is a mistake. */
export function firmwareFeatures(release: Firmware): Feature[] {
  const features = new Map<string, Feature>();
  for (const f of chainOf(release)) {
    for (const id of f.removes ?? []) if (!features.delete(id)) throw new Error(`${f.id} removes ${id}, which ${f.base?.id ?? 'nothing'} has not`);
    for (const r of f.replaces ?? []) {
      if (!features.has(r.id)) throw new Error(`${f.id} replaces ${r.id}, which ${f.base?.id ?? 'nothing'} has not`);
      features.set(r.id, r);
    }
    for (const a of f.adds ?? []) {
      if (features.has(a.id)) throw new Error(`${f.id} adds ${a.id}, which its base has already`);
      features.set(a.id, a);
    }
  }
  return [...features.values()];
}

/** The driver a unit of this hardware running this release is: its hardware, then each feature's gifts in the fold's order. */
export function foldFirmware(hardware: Hardware, release: Firmware): Driver {
  const features = firmwareFeatures(release);
  const gives: FeatureGives = Object.assign({}, ...features.map((f) => f.gives));
  return {
    engines: [],
    ...gives,
    ...hardware,
    capabilities: features.map((f) => f.capability),
    firmware: { id: release.id, line: release.line, version: release.version, chain: chainOf(release).map((f) => f.id), features: features.map((f) => f.id) },
  };
}
