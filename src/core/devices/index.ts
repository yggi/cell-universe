/** The drivers, and what the framework does with any of them: find devices on ports, match them to the library's pages, snapshot what they hold. */

import { writePage } from '../format/page';
import type { YamlValue } from '../format/yaml';
import { embed, isItem, linkTo, type BundlePage, type DevicePage, type LibraryPage, type Placement } from '../format/library';
import { parametersFrontmatter, type Holds } from './history';
import { slug, type LibraryFile, type Sha256, pageHash } from '../format/names';
import { answersAs } from './package';
import type { Identity } from './identity';
import { driverWords, fitsPort, pageFor, readsBy, type DeviceState, type Driver, type Kept, type PortPattern } from './driver';
import type { AudioFound } from './audio';
import { DRIVERS } from './packages';
import { describedBy } from './said';

export * from './driver';
export * from './look';
export * from './tools';
export * from './tier-text';
export * from './jacks';
export * from './audio';
export * from './identity';
export * from './remote-control';
export * from './impacts';
export * from './voices';
export * from './drums';
export { messagesOf, type Parameter } from './parameter-panel';
export * from './circuit-tracks/index';
export * from './ep-133/index';
export * from './livetrak/index';
export * from './device-face';
export * from './samples';
export * from './templates';
export * from './state';
export * from './programs';
export * from './model';
export { soundcardModel } from './soundcard-model';
export * from './roles';
export * from './mixer';
export * from './clock';
export * from './local/index';
export * from './host';
import { releaseOf } from './firmware';
export * from './firmware';
export * from './layers';
export * from '../engines';
export * from './generic';
export * from './microcell/index';
export * from './nts-1/index';
export * from './zoom-ms/index';
export * from './package';
export * from './packages';
export * from './flows';
export * from './graph';
export * from './features';
export * from './said';
export * from './describe';
export * from './names';
export * from './history';
export * from './documents';
export * from './releases';

/**
 * Drivers learned from what a device brought (decision 172), by id: each in place of the driver of that id it was
 * learned from, until forgotten. One a driver: a second unit that brings other controls replaces the first's.
 */
const LEARNED = new Map<string, Driver>();

/** A driver learned from what its device brought takes the place of the one of its id (decision 172). */
export function learnDriver(driver: Driver): void {
  LEARNED.set(driver.id, driver);
}

/** Forgets a learned driver: the one of its id is the package's again. */
export function forgetDriver(id: string): void {
  LEARNED.delete(id);
}

/** Whether a driver of this id was learned (decision 172). */
export const isLearned = (id: string): boolean => LEARNED.has(id);

export const driverOf = (id: string): Driver | undefined => LEARNED.get(id) ?? DRIVERS.find((d) => d.id === id);

const DESCRIBED = new WeakMap<object, { readonly driver: Driver; readonly said: Driver }>();

/**
 * What a device is: its driver, with what its page says laid over it (decision 212). What every view of a device's page
 * reads; `driverOf` is the driver alone, for a driver named without a page. Kept by the page as read, so one page is one
 * driver until it is edited or its driver is learned anew.
 */
export function driverFor(page: Pick<DevicePage, 'driver'> & Partial<Pick<DevicePage, 'meta' | 'port' | 'audio'>>): Driver | undefined {
  const own = driverOf(page.driver);
  // the line its page says it runs, where its driver knows that one too (decision 225)
  const line = typeof page.meta?.firmware === 'string' ? releaseOf(page.meta.firmware)?.line : undefined;
  const driver = (line && own?.lines?.[line]) || own;
  if (!driver || !page.meta || driver.host) return driver;
  const kept = DESCRIBED.get(page.meta);
  if (kept?.driver === driver) return kept.said;
  const said = describedBy(driver, { ...page, meta: page.meta });
  DESCRIBED.set(page.meta, { driver, said });
  return said;
}

/** The driver a device's identity reply says it is (decision 126): the first whose `identity` it answers, else none. */
export const driverByIdentity = (id: Identity, drivers: readonly Driver[] = DRIVERS): Driver | undefined => drivers.find((d) => d.identity && answersAs(d.identity, id));

/** A MIDI port as the browser lists it. */
export interface Port {
  readonly id: string;
  readonly name: string;
  readonly manufacturer?: string;
}

/** A device found on the ports: its driver, its input and output, the name it goes by. */
export interface Found {
  readonly driver: Driver;
  readonly name: string;
  readonly input?: Port;
  readonly output?: Port;
  /** The pattern it was found by, with where that was seen (decision 081). */
  readonly by?: PortPattern;
  /** Its other ports, known as its (decision 081): none spoken to but one its driver names, for its notes (decision 164) or its reads (decision 227). */
  readonly others?: readonly { readonly role: string; readonly label: string; readonly input?: Port; readonly output?: Port }[];
}

/** A found device by the ports its driver's requests go to (decision 227): itself, or its sibling that is read; a string where that one isn't here. */
export function foundToRead(found: Found): Found | string {
  const role = readsBy(found.driver);
  if (role === undefined) return found;
  const o = found.others?.find((x) => x.role === role);
  if (!o) return `${found.name} is read over another of its ports, ${found.driver.siblings!.find((s) => s.role === role)!.label}, which isn't listed here`;
  const { input: _i, output: _o, ...rest } = found;
  return { ...rest, ...(o.input ? { input: o.input } : {}), ...(o.output ? { output: o.output } : {}) };
}

/**
 * What a port is called where it must be told apart (decision 081): its name, numbered in the browser's order where
 * other ports of its list share it (`L6max #2`, as Android names a device's ports); what the log, a trace and a device
 * page call it. Its id where it isn't listed.
 */
export function portLabel(list: readonly Port[], id: string): string {
  const p = list.find((q) => q.id === id);
  if (!p) return id;
  const alike = list.filter((q) => q.name === p.name);
  return alike.length > 1 ? `${p.name} #${alike.indexOf(p) + 1}` : p.name;
}

/** The port's name without what an OS adds to it (` MIDI 1`, `:0`, a leading `2- `), so an input and an output pair. */
export const baseName = (name: string): string =>
  name
    // Windows' second and later ports of a device: `MIDIIN2 (ZOOM L6)` and `MIDIOUT2 (ZOOM L6)`, one pair
    .replace(/^MIDI(?:IN|OUT)(\d+)\s*\((.+)\)$/i, '$2 ($1)')
    .replace(/^\d+-\s*/, '')
    .replace(/\s*\d+:\d+$/, '')
    // ` MIDI 1`, ` MIDI`, ` IN`, ` 2` after a space only: a name that ends in its model's number (`EP-133` on Android) keeps it
    .replace(/\s+(?:midi\s*)?(?:(?:in|out|input|output)\s*)?\d*$/i, '')
    .trim() || name;

/**
 * Every device a driver recognises among the ports: inputs and outputs of one base name paired, each driver's patterns
 * tried most certain first, then its other ports claimed beside it (decision 081); the generic driver last, claiming
 * what no other did.
 */
export function discover(ports: { readonly inputs: readonly Port[]; readonly outputs: readonly Port[] }, drivers: readonly Driver[] = DRIVERS): Found[] {
  const found: Found[] = [];
  const taken = new Set<string>();
  const ordered = [...drivers.filter((d) => !d.generic), ...drivers.filter((d) => d.generic)];
  // which of the ports of its list sharing its name a port is
  const nth = (list: readonly Port[], p: Port) => list.filter((q) => q.name === p.name).indexOf(p);
  // a port a known driver's name fits is never the generic driver's, whichever of its alike it is: that would be a guess
  const known = (p: Port) => ordered.some((d) => !d.generic && [...d.ports, ...(d.siblings ?? []).flatMap((s) => s.ports)].some((q) => fitsPort(q, p.name, p.manufacturer)));
  const matches = (p: Port, list: readonly Port[], pattern: PortPattern, generic = false) =>
    fitsPort(pattern, p.name, p.manufacturer) &&
    !(generic && known(p)) &&
    (pattern.nth === undefined || nth(list, p) === pattern.nth) &&
    (pattern.alike === undefined || list.filter((q) => q.name === p.name).length === pattern.alike);
  const pair = (pattern: PortPattern, generic = false): { input?: Port; output?: Port }[] => {
    const pairs: { input?: Port; output?: Port }[] = [];
    for (const output of ports.outputs) {
      if (taken.has(`o${output.id}`) || !matches(output, ports.outputs, pattern, generic)) continue;
      // its input: the one of its base name, the same one of those alike where the pattern counts them
      const input = ports.inputs.find(
        (i) =>
          !taken.has(`i${i.id}`) && baseName(i.name) === baseName(output.name) && (pattern.nth === undefined || (i.name === output.name && nth(ports.inputs, i) === pattern.nth)),
      );
      taken.add(`o${output.id}`);
      if (input) taken.add(`i${input.id}`);
      pairs.push({ output, ...(input ? { input } : {}) });
    }
    for (const input of ports.inputs) {
      if (taken.has(`i${input.id}`) || !matches(input, ports.inputs, pattern, generic)) continue;
      taken.add(`i${input.id}`);
      pairs.push({ input });
    }
    return pairs;
  };
  for (const driver of ordered) {
    const mine: Found[] = [];
    for (const pattern of driver.ports)
      for (const p of pair(pattern, !!driver.generic)) {
        const name = baseName((p.output ?? p.input)!.name);
        // ports of one name are one device's (Android names each of a device's ports by it): the first speaks for it, the rest its own
        const at = mine.findIndex((f) => f.name === name);
        if (at < 0) mine.push({ driver, name, ...p, by: pattern });
        else mine[at] = { ...mine[at]!, others: [...(mine[at]!.others ?? []), { role: 'more', label: 'another port of its name', ...p }] };
      }
    // its other ports, beside the first of its devices: two units of one model on one computer aren't told apart by them
    if (mine.length && driver.siblings) {
      const others = driver.siblings.flatMap((s) => s.ports.flatMap((pattern) => pair(pattern).map((p) => ({ role: s.role, label: s.label, ...p }))));
      if (others.length) mine[0] = { ...mine[0]!, others: [...(mine[0]!.others ?? []), ...others] };
    }
    found.push(...mine);
  }
  return found;
}

/**
 * A found device speaking by another of its ports of one name (decision 081): the `n`th of them in the browser's order,
 * counted from 1 as its label numbers it (`NTS-1 … #2`), its main port and that one swapped; as it was where none is the `n`th.
 * The person's choice where a driver's guess is wrong.
 */
export function speakBy(found: Found, n: number, ports: { readonly inputs: readonly Port[]; readonly outputs: readonly Port[] }): Found {
  const nth = (list: readonly Port[], p: Port | undefined) => (p ? list.filter((q) => q.name === p.name).findIndex((q) => q.id === p.id) + 1 : 0);
  const at = (p: { input?: Port; output?: Port }) => nth(ports.outputs, p.output) || nth(ports.inputs, p.input);
  if (at(found) === n) return found;
  const others = found.others ?? [];
  const i = others.findIndex((o) => o.role === 'more' && at(o) === n);
  if (i < 0) return found;
  const chosen = others[i]!;
  const was = { role: 'more', label: 'another port of its name', ...(found.input ? { input: found.input } : {}), ...(found.output ? { output: found.output } : {}) };
  const { input: _i, output: _o, ...rest } = found;
  return { ...rest, ...(chosen.input ? { input: chosen.input } : {}), ...(chosen.output ? { output: chosen.output } : {}), others: others.map((o, j) => (j === i ? was : o)) };
}

/** Which of its ports of one name a found device speaks by, counted from 1 as its label numbers it; 0 where it has none alike. */
export function speaksByNumber(found: Found, ports: { readonly inputs: readonly Port[]; readonly outputs: readonly Port[] }): number {
  if (!found.others?.some((o) => o.role === 'more')) return 0;
  const p = found.output ?? found.input;
  const list = found.output ? ports.outputs : ports.inputs;
  return p ? list.filter((q) => q.name === p.name).findIndex((q) => q.id === p.id) + 1 : 0;
}

/**
 * A device the generic driver found, as the driver its page names where that page was handed over by its identity
 * (decision 126): a page with its port's name whose driver answers an identity and claims no port's name of its own.
 */
export function claimed(found: Found, pages: Iterable<LibraryPage>, drivers: readonly Driver[] = DRIVERS): Found {
  if (!found.driver.generic) return found;
  for (const p of pages) {
    if (p.kind !== 'device' || p.port !== found.name) continue;
    const d = drivers.find((x) => x.id === p.driver);
    if (d?.identity && !d.generic) return { ...found, driver: d };
  }
  return found;
}

/** The library's device page a found device is: its driver's, with its port's name, else its driver's only one with no port named. */
export const pageOf = (found: Found, pages: Iterable<LibraryPage>): DevicePage | undefined => pageFor(found.driver, 'port', found.name, pages);

/** What a device page the generic driver made says it is, first in its prose, until its driver is known. */
export const UNKNOWN_WORDS = 'A MIDI device no driver knows yet';

/**
 * A page's text with its prose's first words, the generic driver's, saying the driver it was handed to (decision 126);
 * the same text where the person changed them.
 */
export const handedOver = (text: string, to: Driver): string => text.replace(`\n${UNKNOWN_WORDS}, found on`, `\nA ${driverWords(to)}, found on`);

/**
 * A device page for a found device: found on MIDI ports, on audio ports (decision 046), or both, its `port` and its
 * `audio` the names each goes by.
 */
export function devicePage(found: { readonly midi?: Found; readonly audio?: AudioFound }, added: string): LibraryFile {
  const first = (found.midi ?? found.audio)!;
  const driver = first.driver;
  const title = driver.title ?? first.name;
  const name = `devices/${slug(title, driver.id)}`;
  const on = [found.midi && `the MIDI port ${found.midi.name}`, found.audio && `the audio ports ${found.audio.name}`].filter(Boolean).join(' and ');
  const what = driver.fallback ? 'An audio interface' : driver.generic ? UNKNOWN_WORDS : `A ${driverWords(driver)}`;
  return {
    path: `${name}.md`,
    data: writePage({
      frontmatter: {
        kind: 'device',
        title,
        tags: [driver.id],
        added,
        driver: driver.id,
        ...(found.midi ? { port: found.midi.name } : {}),
        ...(found.audio ? { audio: found.audio.name } : {}),
      },
      body: `${what}, found on ${on}.\n`,
    }),
  };
}

/**
 * A device's state as library files: a snapshot, a bundle with the device and the time (its facts, and a placement per
 * slot read, its item the hash of what was read) and, for each thing held that the library lacks (by hash), its file and page, so it can be kept.
 */
export async function snapshotFiles(
  device: DevicePage,
  state: DeviceState,
  options: {
    readonly taken: string;
    readonly sha256: Sha256;
    readonly known: ReadonlySet<string>;
    readonly keep: boolean;
    /** Its parameters' values as the device's state knows them (decisions 074 and 087). */
    readonly parameters?: Readonly<Record<string, number>>;
  },
): Promise<{ readonly files: readonly LibraryFile[]; readonly name: string; readonly held: Holds }> {
  const files: LibraryFile[] = [];
  const stamp = options.taken.replace(/[:]/g, '').replace(/\.\d+/, '');
  const name = `snapshots/${device.name.split('/').pop()}-${stamp}`.toLowerCase();
  const placements: Placement[] = [];
  for (const p of state.placements) {
    const held = state.held.find((h) => h.slot === p.slot);
    if (!held) {
      placements.push({ slot: p.slot, ...(p.item ? { item: p.item } : {}), ...(p.name ? { name: p.name } : {}), ...(p.crc ? { crc: p.crc } : {}) });
      continue;
    }
    const hash = await pageHash(options.sha256, held.bytes);
    placements.push({ slot: p.slot, item: hash, name: held.name, ...(p.crc ? { crc: p.crc } : {}) });
    if (options.keep && !options.known.has(hash)) {
      const dir = `${held.kind === 'instrument' ? 'instruments' : held.kind === 'data' ? 'data' : `${held.kind}s`}/${device.driver}`;
      const base = `${slug(held.name, held.slot)}-${hash.slice(7, 15)}`;
      files.push({ path: `${dir}/${base}.${held.ext}`, data: held.bytes });
      files.push({
        path: `${dir}/${base}.md`,
        data: writePage({
          frontmatter: {
            kind: held.kind,
            title: held.name,
            tags: [...device.tags],
            added: options.taken,
            source: linkTo(device.name),
            ...(held.engine ? { engine: held.engine } : {}),
            ...(held.category !== undefined ? { category: held.category } : {}),
            ...(held.genre !== undefined ? { genre: held.genre } : {}),
            format: held.format,
            ...(held.audio ? { ...held.audio } : {}),
            attachment: `${base}.${held.ext}`,
            hash,
          },
          body: `${held.kind === 'recording' ? `${embed(held.name, `${base}.${held.ext}`)}\n\n` : ''}Read from [[${device.name}]]'s ${held.slot} at ${options.taken}.\n`,
        }),
      });
    }
  }
  const facts: { [key: string]: YamlValue } = Object.fromEntries(state.facts.map((f) => [f.label, f.value]));
  const parameters = options.parameters ?? {};
  files.push({
    path: `${name}.md`,
    data: writePage({
      frontmatter: {
        kind: 'bundle',
        title: `${device.title}, ${options.taken.slice(0, 16).replace('T', ' ')}`,
        tags: [...device.tags],
        device: linkTo(device.name),
        taken: options.taken,
        placements: placements.map((p) => ({ ...p })),
        ...(state.facts.length ? { facts } : {}),
        ...(Object.keys(parameters).length ? { parameters: parametersFrontmatter(parameters) } : {}),
      },
      body: state.problems.length ? `Not read: ${state.problems.join('; ')}.\n` : `What [[${device.name}]] held when read.\n`,
    }),
  });
  return { files, name, held: { facts: Object.fromEntries(state.facts.map((f) => [f.label, String(f.value)])), placements, parameters } };
}

/**
 * What the library kept of a device as its snapshot placed it: each placement with an item the library holds, with the
 * item's audio, so a driver's read can leave an unchanged slot unpulled.
 */
export function keptFrom(snapshot: BundlePage | undefined, pages: Iterable<LibraryPage>): Kept[] {
  if (!snapshot) return [];
  const byHash = new Map<string, LibraryPage>();
  for (const p of pages) if (isItem(p) && p.hash) byHash.set(p.hash, p);
  return snapshot.placements.flatMap((p) => {
    const item = p.item ? byHash.get(p.item) : undefined;
    if (!p.item || !item || !isItem(item)) return [];
    return [
      {
        slot: p.slot,
        item: p.item,
        ...(p.name ? { name: p.name } : {}),
        ...(p.crc ? { crc: p.crc } : {}),
        ...(item.frames !== undefined ? { frames: item.frames } : {}),
        ...(item.channels !== undefined ? { channels: item.channels } : {}),
        ...(item.bits !== undefined ? { bits: item.bits } : {}),
      },
    ];
  });
}
