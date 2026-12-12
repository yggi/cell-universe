/**
 * A device as its hardware plus the firmware it runs (decision 077, cell-universe#86): the hardware what no firmware
 * changes (its ports' names on each system, its other ports, its audio labels, its jacks, its recovery), a firmware a
 * delta of features on its base, and the driver the app sees the fold of the chain from the root to the release run.
 * MIDI 1.0 is the root every line is based on (`generic.ts`, decision 081): what any MIDI device can be asked and played.
 * Pure.
 */
import type { Capability, Driver } from './driver';
import type { DeviceParameter } from './state';

/** What no firmware changes: a driver's identity, ports, jacks and recovery. */
export type Hardware = Pick<Driver, 'id' | 'name' | 'maker' | 'recovery' | 'ports'> &
  Partial<
    Pick<
      Driver,
      | 'title'
      | 'siblings'
      | 'audio'
      | 'jacks'
      | 'through'
      | 'generic'
      | 'family'
      | 'identity'
      | 'sampleRate'
      | 'look'
      | 'padGrid'
      | 'documents'
      | 'support'
      | 'releases'
      | 'recordTracks'
    >
  >;

/**
 * A hardware family (decision 126): what its models share, its maker, enclosure, USB, recovery, identity's maker and look,
 * with no jacks of its own; its id names its package (`zoom-ms`).
 */
export type HardwareFamily = { readonly id: string; readonly label: string } & Partial<Omit<Hardware, 'id' | 'name' | 'jacks' | 'through' | 'family'>>;

/** A model of a family: its own id and name, and its differences, its jacks always among them where it has any. */
export type ModelHardware = Pick<Hardware, 'id' | 'name'> & Partial<Omit<Hardware, 'family'>>;

/** A model's hardware: its family's, the model's word over the family's, its jacks the model's alone (decision 126). */
export function hardwareOf(family: HardwareFamily, model: ModelHardware): Hardware {
  const { id: _id, label: _label, ...shared } = family;
  const out = { ...shared, ...model, family: family.id };
  if (!out.maker || !out.recovery || !out.ports) throw new Error(`${model.id}: its family ${family.id} or itself names its maker, its recovery and its ports`);
  return out as Hardware;
}

/** What a feature may give a driver: anything but its hardware. */
export type FeatureGives = Partial<Omit<Driver, keyof Hardware | 'capabilities' | 'firmware'>>;

/** A feature a firmware brings, by id: what it is in a line (a capability the person sees, else none), what it gives the driver. */
export interface Feature {
  readonly id: string;
  readonly capability?: Capability;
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

/**
 * The driver a unit of this hardware running this release is: its hardware, then each feature's gifts in the fold's order,
 * a later gift over an earlier one's, but parameters (decision 074) gathered from every feature, a later one of the same id
 * in an earlier one's place, and tools (decision 146) gathered from every feature.
 */
export function foldFirmware(hardware: Hardware, release: Firmware): Driver {
  const features = firmwareFeatures(release);
  const gives: FeatureGives = Object.assign({}, ...features.map((f) => f.gives));
  const parameters = new Map<string, DeviceParameter>();
  for (const f of features) for (const p of f.gives.parameters ?? []) parameters.set(p.id, p);
  const tools = features.flatMap((f) => f.gives.tools ?? []);
  return {
    engines: [],
    ...gives,
    ...(parameters.size ? { parameters: [...parameters.values()] } : {}),
    ...(tools.length ? { tools } : {}),
    ...hardware,
    capabilities: features.flatMap((f) => (f.capability ? [f.capability] : [])),
    firmware: { id: release.id, line: release.line, version: release.version, chain: chainOf(release).map((f) => f.id), features: features.map((f) => f.id) },
  };
}

/** A release's id taken apart: `<line>@<version>`, each with no space, else nothing. */
export function releaseOf(id: string): { readonly line: string; readonly version: string } | null {
  const m = /^([a-z0-9][a-z0-9.-]*)@([^\s@]+)$/i.exec(id.trim());
  return m ? { line: m[1]!, version: m[2]! } : null;
}

/** Which release a unit runs and how that is known (decision 077): read by its driver this visit, said on its page (or last read there), else assumed. */
export interface FirmwareKnown {
  readonly release: string;
  readonly how: 'read' | 'said' | 'assumed';
  /** The release its driver was folded from, whose features it is shown with. */
  readonly folded: string;
  /** Where the two differ, in words: what is taken as what. */
  readonly note?: string;
}

/**
 * What a unit runs, as far as is known: what its read said this visit, else its page's `firmware:`, else its driver's own
 * release, assumed. Its features are its driver's fold, a release its driver doesn't know shown as taken for that one, so
 * nothing is offered as more than its driver's (decision 004).
 */
export function firmwareKnown(driver: Pick<Driver, 'firmware'>, page: { readonly firmware?: string }, read?: string): FirmwareKnown | null {
  const own = driver.firmware;
  if (!own) return null;
  const [release, how] = read ? [read, 'read' as const] : page.firmware ? [page.firmware, 'said' as const] : [own.id, 'assumed' as const];
  if (release === own.id) return { release, how, folded: own.id };
  const r = releaseOf(release);
  const note = !r
    ? `${release} isn’t <line>@<version>: taken as ${own.id}`
    : own.chain.some((id) => releaseOf(id)?.line === r.line)
      ? own.version === 'unread' && r.line === own.line
        ? undefined
        : `${r.line} ${r.version} isn’t a release its driver knows: taken as ${own.id}`
      : `${r.line} is a line its driver doesn’t know: taken as ${own.id} until its driver knows it`;
  return { release, how, folded: own.id, ...(note ? { note } : {}) };
}
