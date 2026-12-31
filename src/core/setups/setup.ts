/**
 * A setup (decision 048): devices as nodes and routes as wires, each wire's state as plugged and checked now, and where
 * a failed check stops. What links a device to the computer over USB is derived from its page and its driver, never
 * written; the routes between devices (a cable from an output to an input, a MIDI cable) are the person's. Pure: what
 * is plugged in and what was checked come in, states and sentences go out.
 */

import { cablesYaml, type JacksOf } from '../format/cables';
import {
  COMPUTER,
  FORMAT,
  formatAtLeast,
  isHost,
  hostWords,
  linkTo,
  setOfChanges,
  setupChangesYaml,
  slotOfControl,
  type DevicePage,
  type FormatVersion,
  type PatchRoute,
  type Route,
  type SetupPage,
  type Signal,
} from '../format/library';
import { crossingsOf, mixSays, mixYaml, partsOfCrossings, partYaml, type PlayPart } from '../format/play';
import { speaksMidi } from '../devices/audio';
import type { Driver } from '../devices/driver';
import { anchorFor, anchorNamed, anchorsOf, inp, jack, modeOf, outp, passes, streamKey, type Anchor, type Direction, type Jack } from '../devices/jacks';
import { COMPUTER_JACKS, LOCAL_DRIVER, isOwnInterface } from '../devices/local/index';
import { withKey } from '../library/pages';
import { channelPlan, type ChannelPlan } from './channels';
import type { YamlValue } from '../format/yaml';

/** How a wire is carried: over USB between the computer and a device, else a cable the person declared. */
export type Via = 'usb' | 'cable';

/** A wire of a setup: a signal from one node to another, a key to know it by, and whether the person declared it. */
export interface Wire {
  readonly key: string;
  readonly from: string;
  readonly to: string;
  readonly signal: Signal;
  readonly via: Via;
  /** The stream it leaves on its `from` node and the one it enters on its `to`, by key (decision 053); absent where no jack carries it. */
  readonly out?: string;
  readonly in?: string;
  /** The cable it is carried on: a device's USB cable is one bundle of wires, cut only as a whole. */
  readonly cable: string;
  /** The route on the setup's page this wire is, when the person declared it; a USB wire is derived. */
  readonly route?: Route;
  /** Where an end is one of the computer's own audio interfaces: its device page (cell-universe#80). */
  readonly port?: string;
  /** An audio cable's channels as they meet (cell-universe#204), where its ends' channels are known. */
  readonly channels?: ChannelPlan;
}

/** A node: the computer, or a device by its page; its jacks, and their streams as anchors for its wires. */
export interface Node {
  readonly id: string;
  readonly title: string;
  readonly device?: DevicePage;
  readonly driver?: Driver;
  readonly jacks: readonly Jack[];
  readonly anchors: readonly Anchor[];
  /** Its jacks' modes in this setup, by jack id, where not their first (decision 055). */
  readonly modes: Readonly<Record<string, string>>;
  /** The computer's jacks that are its own audio interfaces', by jack id: the interface's device page and its jack there (cell-universe#80). */
  readonly ports?: Readonly<Record<string, InterfacePort>>;
}

/** One of the computer's jacks that is an audio interface's: its device page, and the jack as the interface's driver names it. */
export interface InterfacePort {
  readonly device: string;
  /** The interface's title, as its page has it. */
  readonly title: string;
  readonly jack: string;
  readonly label: string;
}

/** Which sides an audio interface has now (its input, its output), where known; unknown, both are drawn. */
export type Sides = (device: string) => { readonly input: boolean; readonly output: boolean } | undefined;

/** The computer's jack an interface's jack becomes: its id and its streams' keys prefixed by the interface's page. */
const portJack = (device: string, j: Jack): string => `${device}#${j.id}`;

/** A device's jacks' modes in a setup, by jack id: the setup's `modes` for it, each naming a mode its jack has. */
export function modesIn(setup: Pick<SetupPage, 'modes'>, device: string, jacks: readonly Jack[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of setup.modes ?? []) if (m.device === device && jacks.some((j) => j.id === m.jack && j.modes.some((x) => x.id === m.mode))) out[m.jack] = m.mode;
  return out;
}

/** What is plugged in now, by device page: its MIDI ports, its audio interface's input (heard here) and output (played to). */
export interface Plugged {
  midi(device: string): boolean;
  audioIn(device: string): boolean;
  audioOut(device: string): boolean;
}

/** A check's outcome: whether the signal got through, how it was known, when, and in words. */
export interface WireCheck {
  readonly ok: boolean;
  readonly how: 'probe' | 'signal' | 'person';
  readonly at: string;
  readonly detail: string;
}

/**
 * A wire's state: `absent`, an end of it not plugged in; `unverified`, both there and nothing checked; `verified`, a
 * signal seen to get through (or the person says so); `failed`, a check found none.
 */
export type WireState = 'absent' | 'unverified' | 'verified' | 'failed';

export const wireKey = (w: { readonly from: string; readonly to: string; readonly signal: Signal; readonly via: Via }): string => `${w.signal}:${w.via}:${w.from}>${w.to}`;

/** Whether a device's audio reaches the computer and the computer's reaches it over USB: its page's `audio`, or its driver's. */
const isInterface = (device: DevicePage, driver: Driver | undefined): boolean => device.audio !== undefined || !!driver?.audio?.length;
/** Whether a device is reached over USB MIDI: its page's `port`, or a driver that speaks MIDI and knows its ports (the generic one knows any). */
const isMidi = (device: DevicePage, driver: Driver | undefined): boolean => speaksMidi(driver) && (device.port !== undefined || (!driver?.generic && !!driver?.ports.length));

/**
 * A device's jacks: its driver's (decision 053), else one USB jack derived from its page and driver: MIDI both ways
 * where it is reached over MIDI, audio both ways where it is an audio interface.
 */
export function jacksOf(device: DevicePage, driver: Driver | undefined): readonly Jack[] {
  if (driver?.jacks) return driver.jacks;
  const streams = [...(isMidi(device, driver) ? [inp('midi'), outp('midi')] : []), ...(isInterface(device, driver) ? [outp('audio'), inp('audio')] : [])];
  return streams.length ? [jack('usb', 'USB', 'USB', streams, 'derived from its page: its MIDI port and its audio', { usb: true })] : [];
}

/** The USB wires a device has to the computer: each stream of its USB jacks in their modes, one bundle on its cable. */
export function usbWires(device: DevicePage, driver: Driver | undefined, modes: Readonly<Record<string, string>> = {}): Wire[] {
  const out: Wire[] = [];
  const cable = `usb:${device.name}`;
  for (const j of jacksOf(device, driver).filter((j) => j.usb)) {
    for (const s of modeOf(j, modes[j.id]).streams) {
      if (s.signal !== 'midi' && s.signal !== 'audio') continue;
      const [from, to] = s.direction === 'out' ? [device.name, COMPUTER] : [COMPUTER, device.name];
      const here = streamKey(j.id, s);
      const there = streamKey('usb', { signal: s.signal, direction: s.direction === 'out' ? 'in' : 'out' });
      const key = wireKey({ from, to, signal: s.signal, via: 'usb' });
      // one wire each way a signal goes over the cable, however many ports carry it (the L6max's three MIDI ports)
      if (out.some((w) => w.key === key)) continue;
      out.push({
        key,
        from,
        to,
        signal: s.signal,
        via: 'usb',
        out: isHost(from) ? there : here,
        in: isHost(from) ? here : there,
        cable,
      });
    }
  }
  return out;
}

/**
 * A setup's nodes and wires: the computer, its devices (its page's and the routes' ends), their USB wires, its routes.
 * A device that is one of the computer's own audio interfaces (the soundcard's, cell-universe#80) is no node: its jacks
 * are the computer's, as `sides` says it has them now, and a route to or from it ends at the computer there.
 */
export function graphOf(
  setup: Pick<SetupPage, 'devices' | 'routes' | 'modes'>,
  pageOf: (name: string) => DevicePage | undefined,
  driverFor: (page: DevicePage) => Driver | undefined,
  sides: Sides = () => undefined,
): { readonly nodes: readonly Node[]; readonly wires: readonly Wire[] } {
  const names = [...new Set([...setup.devices, ...setup.routes.flatMap((r) => [r.from, r.to])])].filter((n) => !isHost(n));
  const nodes: Node[] = [];
  const wires: Wire[] = [];
  // the computer's own interfaces, by device page: their jacks as the soundcard declares them, without its USB
  const own = new Map<string, readonly Jack[]>();
  for (const name of names) {
    const device = pageOf(name);
    const driver = device ? driverFor(device) : undefined;
    if (!device || !isOwnInterface(driver)) continue;
    const has = sides(name);
    own.set(
      name,
      jacksOf(device, driver).filter((j) => {
        if (j.usb) return false;
        const streams = j.modes[0]!.streams;
        return !has || streams.some((x) => (x.direction === 'in' ? has.input : has.output));
      }),
    );
  }
  const ports: Record<string, InterfacePort> = {};
  const computerJacks: Jack[] = [...COMPUTER_JACKS];
  for (const [name, jacks] of own) {
    const title = pageOf(name)!.title;
    for (const j of jacks) {
      const id = portJack(name, j);
      ports[id] = { device: name, title, jack: j.id, label: j.label };
      computerJacks.push({ ...j, id, label: `${title} ${j.label.toLowerCase()}` });
    }
  }
  nodes.push({ id: COMPUTER, title: hostWords(), driver: LOCAL_DRIVER, jacks: computerJacks, anchors: anchorsOf(computerJacks), modes: {}, ...(own.size ? { ports } : {}) });
  for (const name of names) {
    if (own.has(name)) continue;
    const device = pageOf(name);
    const driver = device ? driverFor(device) : undefined;
    const jacks = device ? jacksOf(device, driver) : [];
    const modes = modesIn(setup, name, jacks);
    nodes.push({
      id: name,
      title: device?.title ?? name.split('/').pop()!,
      ...(device ? { device } : {}),
      ...(driver ? { driver } : {}),
      jacks,
      anchors: anchorsOf(jacks, modes),
      modes,
    });
    if (device) wires.push(...usbWires(device, driver, modes));
  }
  const anchors = (n: string) => nodes.find((x) => x.id === n)?.anchors ?? [];
  // where a route's end anchors: a device's jack; the computer's own (its USB), named as `computer`; an interface's, by its own words
  const endOf = (n: string, signal: Signal, direction: 'in' | 'out', words: string | undefined): { node: string; key?: string; port?: string } => {
    const jacks = own.get(n);
    if (jacks) {
      const a = anchorFor(anchorsOf(jacks), signal, direction, words);
      return { node: COMPUTER, port: n, ...(a ? { key: `${n}#${a.key}` } : {}) };
    }
    const fits = isHost(n) ? anchorsOf(COMPUTER_JACKS) : anchors(n);
    const a = anchorFor(fits, signal, direction, words);
    return { node: n, ...(a ? { key: a.key } : {}) };
  };
  // the stream an end anchors to, by its node's anchors (the computer's, an interface's among them)
  const streamOf = (e: { node: string; key?: string }) => (e.key ? nodes.find((x) => x.id === e.node)?.anchors.find((x) => x.key === e.key)?.stream : undefined);
  for (const route of setup.routes) {
    const a = endOf(route.from, route.signal, 'out', route.out);
    const b = endOf(route.to, route.signal, 'in', route.in);
    if (a.node === b.node) continue;
    const wire = { from: a.node, to: b.node, signal: route.signal, via: 'cable' as const };
    // two cables between the same jacks are told apart by the channels they take (a stereo input split)
    const taken = route.channels ? `:${route.channels.out?.join('+') ?? '*'}>${route.channels.in?.join('+') ?? '*'}` : '';
    const key = `${wireKey(wire)}:${a.key ?? '?'}>${b.key ?? '?'}${taken}`;
    const port = a.port ?? b.port;
    const channels = route.signal === 'audio' ? channelPlan(streamOf(a), streamOf(b), route.channels) : undefined;
    if (!wires.some((w) => w.key === key))
      wires.push({
        ...wire,
        key,
        route,
        cable: key,
        ...(a.key ? { out: a.key } : {}),
        ...(b.key ? { in: b.key } : {}),
        ...(port ? { port } : {}),
        ...(channels ? { channels } : {}),
      });
  }
  return { nodes, wires };
}

/**
 * A route's end as a setup's page writes it, from where it was drawn on the graph: a device's jack in its own words; the
 * computer's own interface's as that interface's device page and its jack there (cell-universe#80).
 */
export function routeEnd(node: Node, anchor: Anchor): { readonly node: string; readonly words: string } {
  const port = node.ports?.[anchor.jack.id];
  if (port) return { node: port.device, words: port.label };
  return { node: node.id, words: anchor.stream.id ? anchor.label : anchor.jack.label };
}

/** What a wire's end is said as: its jack's label where the route names it by its id or its label, else the words the route gives, else (`anyway`) where it was drawn to. */
export function endSaid(nodes: readonly Node[], wire: Wire, side: Direction, anyway = false): string | undefined {
  const given = side === 'out' ? wire.route?.out : wire.route?.in;
  const node = nodes.find((n) => n.id === (side === 'out' ? wire.from : wire.to));
  const anchor = node?.anchors.find((a) => a.key === (side === 'out' ? wire.out : wire.in));
  if (!node || !anchor || (!given && !anyway)) return given;
  const label = routeEnd(node, anchor).words;
  const port = node.ports?.[anchor.jack.id];
  const known = !given || (port ? [port.jack, port.label].some((x) => x.toLowerCase() === given.trim().toLowerCase()) : !!anchorNamed([anchor], wire.signal, side, given));
  return known ? label : given;
}

/** The jacks a graph's nodes have, by the page a route names them by: a device's, this computer's, and one of its own interfaces'. */
export function graphJacks(nodes: readonly Node[]): JacksOf {
  return (page) => {
    const node = nodes.find((n) => n.id === page);
    if (node) return node.jacks;
    const host = nodes.find((n) => isHost(n.id));
    return host?.jacks.flatMap((j) => {
      const port = host.ports?.[j.id];
      return port?.device === page ? [{ ...j, id: port.jack, label: port.label }] : [];
    });
  };
}

/** The setup of what is plugged in now: the devices online, with no routes but their USB wires (decision 048). */
export const currentSetup = (online: readonly DevicePage[]): Pick<SetupPage, 'devices' | 'routes'> => ({ devices: online.map((d) => d.name), routes: [] });

/** Whether a wire's ends are plugged in: a USB wire by the device's ports, a cable by both devices being online. */
export function present(wire: Wire, plugged: Plugged): boolean {
  // at one of the computer's own interfaces: that interface's side plugged in too
  if (wire.port && !(isHost(wire.to) ? plugged.audioIn(wire.port) : plugged.audioOut(wire.port))) return false;
  const device = isHost(wire.from) ? wire.to : wire.from;
  if (wire.via === 'usb') return wire.signal === 'midi' ? plugged.midi(device) : isHost(wire.from) ? plugged.audioOut(device) : plugged.audioIn(device);
  const online = (n: string) => isHost(n) || plugged.midi(n) || plugged.audioIn(n) || plugged.audioOut(n);
  return online(wire.from) && online(wire.to);
}

/** A wire's state, from what is plugged in and its last check this session. */
export function stateOf(wire: Wire, plugged: Plugged, check: WireCheck | undefined): WireState {
  if (!present(wire, plugged)) return 'absent';
  return check ? (check.ok ? 'verified' : 'failed') : 'unverified';
}

/**
 * The audio wires from `wire` on to the computer, the shortest: a signal on `wire` is heard where the last one enters
 * the computer, an audio interface's input. None when no declared route leads there. What the computer plays to an
 * interface is not taken to come straight back from it: a cable from its output on is what carries it.
 */
export function listenPath(wires: readonly Wire[], wire: Wire, nodes: readonly Node[] = []): Wire[] | undefined {
  // a signal entering a node at one stream leaves at another where the node passes it: its driver says, or nothing is known
  const through = (at: string, from: Wire, next: Wire): boolean => {
    const node = nodes.find((n) => n.id === at);
    const declared = node?.driver?.through !== undefined || !!node?.jacks.some((j) => j.modes.some((m) => m.through));
    if (!node || !declared || !from.in || !next.out) return !(isHost(from.from) && from.via === 'usb' && next.via === 'usb');
    return passes(node.driver?.through, node.jacks, node.modes, from.in, next.out);
  };
  if (wire.signal !== 'audio') return undefined;
  const audio = wires.filter((w) => w.signal === 'audio' && !isHost(w.from));
  const queue: Wire[][] = [[wire]];
  const seen = new Set<string>([wire.key]);
  while (queue.length) {
    const path = queue.shift()!;
    const last = path[path.length - 1]!;
    if (isHost(last.to)) return path;
    for (const next of audio) {
      if (next.from !== last.to || seen.has(next.key)) continue;
      if (!through(last.to, last, next)) continue;
      seen.add(next.key);
      queue.push([...path, next]);
    }
  }
  return undefined;
}

/**
 * What a failed signal check says, once the sources along its path were tried from the first on (`heard[i]`: whether a
 * signal started at `path[i].from` was heard at the end, or `'earlier'`: every wire from it on was checked before): the
 * first source heard shows every wire from it on works, so the wire before it is where the signal stops. `answers` is
 * whether the first source answered MIDI.
 */
export function narrow(
  path: readonly Wire[],
  heard: readonly (boolean | 'earlier' | undefined)[],
  title: (node: string) => string,
  answers?: boolean,
  jack: (wire: Wire, side: Direction) => string | undefined = (w, side) => (side === 'out' ? w.route?.out : w.route?.in),
): { readonly verified: readonly Wire[]; readonly failed?: Wire; readonly unknown: readonly Wire[]; readonly sentence: string } {
  // heard where the last wire enters the computer: one of its own interfaces, or the device whose USB carries it
  const last = path[path.length - 1]!;
  const at = title(last.port ?? last.from);
  const source = title(path[0]!.from);
  const of = (name: string) => (/s$/.test(name) ? `${name}'` : `${name}'s`);
  if (heard[0] === true) return { verified: path, unknown: [], sentence: `${of(source)} sound reaches the computer through ${at}.` };
  const k = heard.findIndex((h, i) => i > 0 && (h === true || h === 'earlier'));
  const works = (i: number) => (heard[i] === 'earlier' ? `${title(path[i]!.from)} on to the computer was checked before` : `${of(title(path[i]!.from))} own does`);
  const midi = answers === undefined ? '' : answers ? `${source} answers MIDI and was played, but ` : `${source} did not answer MIDI, and `;
  // the wires between the last source not heard and the first heard: one is where it stops, else somewhere among them
  const lastQuiet = k > 0 ? Math.max(...heard.slice(0, k).map((h, i) => (h === false ? i : -1))) : -1;
  if (k > 0 && k - lastQuiet > 1) {
    const span = path.slice(lastQuiet, k);
    return {
      verified: path.slice(k),
      unknown: path.slice(0, k),
      sentence: `${midi}no sound from ${source} reached ${at}; ${works(k)}, so the signal stops somewhere from ${title(span[0]!.from)} to ${title(path[k]!.from)}.`,
    };
  }
  if (k > 0) {
    const broken = path[k - 1]!;
    return {
      verified: path.slice(k),
      failed: broken,
      unknown: path.slice(0, k - 1),
      sentence: `${midi}no sound from ${source} reached ${at}; ${works(k)}, so the signal stops between ${title(broken.from)} and ${title(broken.to)}: the cable, ${of(title(broken.from))} output${broken.route?.out ? ` (${jack(broken, 'out')})` : ''} or ${of(title(broken.to))} input${broken.route?.in ? ` (${jack(broken, 'in')})` : ''}.`,
    };
  }
  const tried = heard.filter((h) => h === false).length;
  return {
    verified: [],
    failed: path.length === 1 ? path[0] : undefined,
    unknown: path.length === 1 ? [] : path,
    sentence:
      `${midi}no sound from ${source} reached ${at}` +
      (tried > 1 ? `, nor from anything after it on the way` : '') +
      (path.length > 1 ? `: somewhere from ${source} to ${at}; a device on the way that can be played would narrow it.` : `: ${of(source)} output, its level, or ${of(at)} input.`),
  };
}

/**
 * A setup's patch as its live parts (version 8, decision 184): a part it had whose crossings all still stand kept as
 * written (its layers, its audio, its chain's page, its name), the rest followed from each device or this computer through
 * the processors it reaches (`kindOf` says which pages are processors and devices); crossings no source reaches stay
 * in `patch`, which version 8 passes by.
 */
export function partsOfPatch(
  patch: readonly PatchRoute[],
  before: readonly PlayPart[] = [],
  kindOf: (page: string) => string | undefined = () => undefined,
): { readonly parts: PlayPart[]; readonly stranded: PatchRoute[] } {
  const key = (r: PatchRoute) => `${r.from}\u0000${r.to}\u0000${JSON.stringify(r.channel)}`;
  const have = new Set(patch.map(key));
  const kept = before.filter((p) => {
    const made = crossingsOf([p]);
    return made.length > 0 && made.every((r) => have.has(key(r)));
  });
  const used = new Set(crossingsOf(kept).map(key));
  const rest = patch.filter((r) => !used.has(key(r)));
  // a page that passes notes on is a processor where the library can't say (a crossing leaves it)
  const isProcessor = (n: string) => (kindOf(n) !== undefined ? kindOf(n) === 'processor' : !isHost(n) && patch.some((r) => r.from === n) && patch.some((r) => r.to === n));
  const isDevice = (n: string) => isHost(n) || (kindOf(n) !== undefined ? kindOf(n) === 'device' : !patch.some((r) => r.from === n));
  const { parts, stranded } = partsOfCrossings(rest, isProcessor, isDevice);
  return { parts: [...kept, ...parts], stranded };
}

/** A page's text with a setup's cables as `setupFrontmatter` writes them, under the one key of the two that its library's version names (decision 209). */
export function withCables(text: string, yaml: { readonly routes?: YamlValue; readonly cables?: YamlValue }): ReturnType<typeof withKey> {
  const r = withKey(text, 'routes', yaml.routes);
  return 'text' in r ? withKey(r.text, 'cables', yaml.cables) : r;
}

/**
 * A setup's layers and what it sets on other pages, as its page writes them: `layers` and `set` where it is `layered`
 * (version 16, decision 210), each place as `placeOf` says it; else version 15's `base`, the one setup, `stage`, the rest, and `changes`.
 */
export function layerKeys(
  setup: Pick<SetupPage, 'layers' | 'changes'>,
  kindOf: (page: string) => string | undefined = () => undefined,
  how: { readonly layered?: boolean; readonly placeOf?: (page: string, path: string) => string } = {},
): { [key: string]: YamlValue } {
  const { layers = [], changes = [] } = setup;
  if (how.layered)
    return {
      ...(layers.length ? { layers: layers.map(linkTo) } : {}),
      ...(changes.length ? setOfChanges(changes.map((c) => ({ ...c, path: how.placeOf?.(c.page, c.path) ?? c.path }))) : {}),
    };
  const base = layers.find((l) => kindOf(l) === 'setup');
  const stage = layers.filter((l) => l !== base);
  return {
    ...(base !== undefined ? { base: linkTo(base) } : {}),
    ...(changes.length ? { changes: setupChangesYaml(changes) } : {}),
    ...(stage.length ? { stage: stage.map(linkTo) } : {}),
  };
}

/** A setup's page, written from its devices and routes (decision 048); its patch as its live parts (decision 184). */
export function setupFrontmatter(
  title: string,
  added: string,
  setup: Pick<SetupPage, 'devices' | 'routes' | 'places' | 'modes' | 'loads' | 'clock' | 'patch' | 'parts' | 'mix' | 'controls' | 'layers' | 'absent' | 'ranges' | 'changes'>,
  kindOf?: (page: string) => string | undefined,
  how: { readonly format?: FormatVersion; readonly jacksOf?: JacksOf; readonly layered?: boolean; readonly placeOf?: (page: string, path: string) => string } = {},
): { [key: string]: YamlValue } {
  // a library keeps its version until the person upgrades it, so its setups are written as that version writes them
  const cables = formatAtLeast(how.format ?? FORMAT, 'cell-universe/15');
  const played = setup.patch?.length ? partsOfPatch(setup.patch, setup.parts, kindOf) : { parts: [], stranded: [] };
  const end = (n: string) => (isHost(n) ? COMPUTER : linkTo(n));
  return {
    kind: 'setup',
    title,
    added,
    devices: setup.devices.map(linkTo),
    ...(cables
      ? { cables: cablesYaml(setup.routes, how.jacksOf) }
      : {
          routes: setup.routes.map((r) => ({
            from: end(r.from),
            to: end(r.to),
            signal: r.signal,
            ...(r.out ? { out: r.out } : {}),
            ...(r.in ? { in: r.in } : {}),
            ...(r.channels ? { channels: { ...(r.channels.out ? { out: [...r.channels.out] } : {}), ...(r.channels.in ? { in: [...r.channels.in] } : {}) } } : {}),
            ...(r.note ? { note: r.note } : {}),
          })),
        }),
    ...(setup.places?.length ? { places: setup.places.map((p) => ({ node: end(p.node), x: Math.round(p.x), y: Math.round(p.y) })) } : {}),
    ...(setup.modes?.length ? { modes: setup.modes.map((m) => ({ device: linkTo(m.device), jack: m.jack, mode: m.mode })) } : {}),
    ...(setup.loads?.length
      ? {
          loads: setup.loads.map((l) => ({
            device: linkTo(l.device),
            ...(l.part ? { part: l.part } : {}),
            ...(l.slot !== undefined ? { slot: l.slot } : {}),
            ...(l.preset ? { preset: linkTo(l.preset) } : {}),
          })),
        }
      : {}),
    ...(setup.clock
      ? { clock: { leader: end(setup.clock.leader), followers: setup.clock.followers.map(end), ...(setup.clock.tempo !== undefined ? { tempo: setup.clock.tempo } : {}) } }
      : {}),
    ...(played.parts.length ? { parts: played.parts.map(partYaml) } : {}),
    ...(played.stranded.length
      ? { patch: played.stranded.map((r) => ({ from: end(r.from), to: linkTo(r.to), channel: typeof r.channel === 'number' ? r.channel : [...r.channel] })) }
      : {}),
    ...(mixSays(setup.mix) ? { mix: mixYaml(setup.mix) } : {}),
    ...(setup.controls?.length
      ? {
          controls: setup.controls.map((c) => {
            const slot = slotOfControl(c);
            const at = { from: linkTo(c.from), channel: c.channel, cc: c.cc };
            return slot !== undefined ? { ...at, slot } : { ...at, to: linkTo(c.to), ...(c.voice ? { voice: c.voice } : {}), knob: c.knob };
          }),
        }
      : {}),
    ...layerKeys(setup, kindOf, how),
    ...(setup.absent?.length
      ? {
          absent: setup.absent.map((a): { [key: string]: YamlValue } =>
            'device' in a ? { device: linkTo(a.device) } : { [cables ? 'cable' : 'route']: { from: end(a.route.from), to: end(a.route.to), signal: a.route.signal } },
          ),
        }
      : {}),
    ...(setup.ranges?.length
      ? {
          ranges: setup.ranges.map((r) => ({
            device: linkTo(r.device),
            ...(r.between ? { between: r.between.map(linkTo) } : {}),
            ...(r.parameter ? { parameter: r.parameter } : {}),
            ...(r.min !== undefined ? { min: r.min } : {}),
            ...(r.max !== undefined ? { max: r.max } : {}),
            act: r.act,
          })),
        }
      : {}),
  };
}
