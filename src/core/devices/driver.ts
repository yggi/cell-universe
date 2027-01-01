/**
 * The device framework (decision 012): a **driver** speaks to one device model; the library holds each of the person's
 * devices as a device page naming its driver (an instance); a device found on a MIDI port is matched to a driver by the
 * port's name. A driver reads through a `Link` (a request and its reply, nothing else), so its reads are pure and run
 * against a fake in the tests. Every request a driver sends is one its maker documents or its maker's tool was recorded
 * sending (decision 004): reads too.
 */

import type { TrackSpec } from '../audio/tracks';
import type { DeviceDocument } from './documents';
import type { FirmwareUpdates, Release } from './releases';
import type { DeviceLook } from './look';
import type { DeviceTool } from './tools';
import type { PadHeld } from './drums';
import type { HostApi } from './host';
import type { TemplateStore } from './templates';
import type { LibraryFile, Sha256 } from '../format/names';
import type { DevicePage, LibraryPage, Placement } from '../format/library';
import type { NamedControl } from '../midi/controls';
import type { DeviceClock, DeviceTransport } from './clock';
import type { Jack, Through } from './jacks';
import type { PadGrid } from './pads';
import { channelsOf, type ControlPart, type RemoteControl } from './remote-control';
import type { SampleStore } from './samples';
import type { DeviceParameter } from './state';
import type { MixerSpec } from './mixer';
import type { EffectPassage, DeviceMix, Recorder } from './flows';
import type { DeviceGraph } from './graph';
import type { DeviceModel } from './model';
import type { Identity } from './identity';
import type { IdentityMatch } from './package';

/** Decision 004's tiers: reading; writing what a vendor documents; writing what a vendor's tool was recorded doing. */
export type Tier = 'read' | 'spec' | 'replay';
export type Standing = 'done' | 'next' | 'planned' | 'blocked';

export interface Capability {
  readonly what: string;
  readonly tier: Tier;
  readonly standing: Standing;
  /** How: a file, a protocol, a core at a tag. */
  readonly via: string;
  /** Its issue: `#n` in this repository, `owner/repo#n` in another. */
  readonly issue?: `#${number}` | `${string}/${string}#${number}`;
  /** The browser APIs it reaches this computer by (cell-universe#80); where this browser lacks one, it is shown with that reason. */
  readonly needs?: readonly HostApi[];
}

/** A connection to a device, as a driver's reads need it: bytes out, and the first reply that fits, or none in time. */
export interface Link {
  send(bytes: Uint8Array): void;
  request(bytes: Uint8Array, fits: (reply: Uint8Array) => boolean, ms: number): Promise<Uint8Array | null>;
  /** Waits, for a device that needs time between messages. */
  pause(ms: number): Promise<void>;
  /**
   * A request answered by several messages (a list, a file in packets): each reply handed to `take` until it says
   * `done`; `more` keeps it and waits for the next, `skip` passes it by. What was kept, in order, or null when no reply
   * came within `first` ms, or none followed the last within `gap` ms (`first` where not given). Absent where the host
   * cannot listen between requests.
   */
  gather?(bytes: Uint8Array, take: (reply: Uint8Array) => 'more' | 'done' | 'skip', first: number, gap?: number): Promise<Uint8Array[] | null>;
  /**
   * The session of the protocol its driver's `protocol` names, over the same wire, opened by the host: a session keeps
   * its timeouts with the host's timers, so core never constructs one; the driver narrows it to its own type.
   */
  readonly session?: unknown;
}

/** How far a read has come: its phase, and n of m. */
export interface Progress {
  readonly phase: 'listing' | 'naming' | 'pulling';
  readonly done: number;
  readonly total: number;
  /** What is being read now: a slot and its name. */
  readonly current?: string;
}

/** A slot as the library last kept it: its placement in the device's latest snapshot, and its item's audio when kept. */
export interface Kept {
  readonly slot: string;
  readonly item: string;
  readonly name?: string;
  /** The device's checksum of the slot when it was kept: where both it and the device's now are known, they decide. */
  readonly crc?: string;
  readonly frames?: number;
  readonly channels?: number;
  readonly bits?: number;
}

/** A page a driver brings to a library: its name there, its title, a line on it, and its files, the same bytes everywhere. */
export interface BroughtPage {
  readonly name: string;
  readonly title: string;
  readonly about: string;
  readonly files: (o: { readonly sha256: Sha256; readonly taken: string }) => Promise<readonly LibraryFile[]>;
}

/** What a read is asked for. */
export interface ReadOptions {
  /** A sampler's slots asked for (decision 047): listed, and pulled with `download`; where listing them costs the device, as a Circuit Tracks' file session stops its transport, a plain read leaves them. */
  readonly samples?: boolean;
  /** Pull each slot's contents too, not only its name: a sampler's audio. */
  readonly download?: boolean;
  /** What the library already holds of the device, so an unchanged slot is not pulled again. */
  readonly kept?: readonly Kept[];
  readonly onProgress?: (progress: Progress) => void;
  /** Only these slots named and pulled; every other slot listed is placed as `placed` had it (decision 047). */
  readonly only?: readonly string[];
  /** The last snapshot's placements, for the slots a read leaves alone: those not in `only`, or a kind it has other tools for. */
  readonly placed?: readonly Placement[];
  /**
   * A manifest this browser kept, by its FNV-1a hash (decision 172): a microcell unit that runs controls its driver
   * doesn't keep is asked for its own only when none is kept under the hash its hello says.
   */
  readonly keptManifest?: (hash: number) => string | undefined;
  /**
   * The network, for a read that may look a document up where its maker publishes it (decision 172: a microcell
   * manifest on its Pages by hash, before the unit is asked for it); absent: nothing is fetched.
   */
  readonly fetchText?: (url: string) => Promise<string>;
  /** Stops the read between requests; what was read until then is returned. */
  readonly signal?: { readonly aborted: boolean };
  /** Each part's channel as set on its page (1–16, by part id): where a request that names a channel is sent. */
  readonly channels?: Readonly<Record<string, number>>;
}

/** A fact a device told about itself: its firmware, its identity. */
export interface Fact {
  readonly label: string;
  readonly value: string;
}

/** Something a device holds that can be kept in the library as it was read: a patch in a synth's working memory. */
export interface Held {
  readonly slot: string;
  readonly name: string;
  /** The library's kind for it. */
  readonly kind: 'instrument' | 'recording' | 'score' | 'data';
  readonly engine?: string;
  /** A patch's category, as its engine numbers it (a Circuit patch's byte 16). */
  readonly category?: number;
  /** A patch's genre, as its engine numbers it (a Circuit patch's byte 17). */
  readonly genre?: number;
  /** A recording's audio, as its file holds it. */
  readonly audio?: { readonly rate: number; readonly channels: number; readonly bits: number; readonly frames: number };
  readonly format: string;
  /** The file's extension. */
  readonly ext: string;
  readonly bytes: Uint8Array;
}

/** What a device held when read. */
export interface DeviceState {
  readonly facts: readonly Fact[];
  readonly held: readonly Held[];
  /** Every slot read, by the device's address: its name, and its item's hash when held or kept before. */
  readonly placements: readonly Placement[];
  /** What could not be read, in words. */
  readonly problems: readonly string[];
  /** Its parameters' values as read, by id (decision 227): known as read from then on. */
  readonly values?: Readonly<Record<string, number>>;
  /** The firmware release it said it runs, `<line>@<version>` (decision 077), where its read asks it. */
  readonly firmware?: string;
  /** Who it said it is, where its read asked (the generic driver's, decision 081): a driver it answers as is its own (decision 126). */
  readonly identity?: Identity;
  /**
   * The controls manifest it brought (decision 172), where it runs other controls than its driver keeps: read from it
   * (or kept under its hash) and checked against the hash it says; its driver learned from it by `Driver.learn`.
   */
  readonly manifest?: string;
}

/** A port's name a driver knows its device by, with where it was seen; one it fits but `except` does not. */
export interface PortPattern {
  readonly pattern: RegExp;
  readonly seen: string;
  /** The system that names it so, where only one does (decision 081); absent: any. */
  readonly system?: PortSystem;
  readonly except?: RegExp;
  /**
   * Which of the ports sharing one name it is, counted from 0 in the order the browser lists them, inputs and outputs
   * apart: where a system names every port of a device alike (Android names each by the device's product name).
   */
  readonly nth?: number;
  /** How many ports of its list must share the name for the pattern to fit, where `nth` depends on it. */
  readonly alike?: number;
}

/** The systems that name a device's ports, each its own way (decision 081). */
export type PortSystem = 'macos' | 'windows' | 'linux' | 'android' | 'ios';

/** A device's other MIDI ports, beside the one it is found and spoken to by: what each is, by its names on each system. */
export interface SiblingPorts {
  /** What it is for (`jacks`, `editor`). */
  readonly role: string;
  /** In words: `its MIDI IN and OUT jacks`. */
  readonly label: string;
  readonly ports: readonly PortPattern[];
  /**
   * Its notes are played here, not on the port its driver speaks by (decision 164): a note, its pressure and bend, and
   * a channel's mode (CC 120–127) go here; the patch sends all it passes here, and hears what the device plays here.
   */
  readonly plays?: boolean;
  /** Its driver's requests go here, not on the port its controls are on (decision 227): a mixer's settings, answered on its editor's port. */
  readonly reads?: boolean;
}

/** The sibling port a driver's notes are played on (decision 164), by its role; none where they go to its main port. */
export const playsBy = (driver: Pick<Driver, 'siblings'> | undefined): string | undefined => driver?.siblings?.find((s) => s.plays)?.role;

/** The sibling port a driver's requests go to (decision 227), by its role; none where they go to its main port. */
export const readsBy = (driver: Pick<Driver, 'siblings'> | undefined): string | undefined => driver?.siblings?.find((s) => s.reads)?.role;

/** A message that plays rather than sets (decision 164): a note on or off, its pressure, a bend, a channel's mode (CC 120–127). */
export function isPlayed(data: ArrayLike<number>): boolean {
  const kind = (data[0] ?? 0) & 0xf0;
  return kind === 0x80 || kind === 0x90 || kind === 0xa0 || kind === 0xd0 || kind === 0xe0 || (kind === 0xb0 && (data[1] ?? 0) >= 120);
}

/** Whether a port's name (or its maker's, for MIDI) fits a driver's pattern. */
export const fitsPort = (p: PortPattern, name: string, manufacturer?: string): boolean =>
  !p.except?.test(name) && (p.pattern.test(name) || (!!manufacturer && p.pattern.test(manufacturer)));

/** How a device of a driver is called in a sentence: its maker's and its name, or what any device of a fallback is. */
export const driverWords = (d: Driver): string => (d.fallback ? 'an audio interface' : d.generic ? 'a MIDI device no driver knows yet' : `${d.maker} ${d.name}`);

/**
 * The library's device page a device found by name is: its driver's page that names it under `key` (`port` for MIDI,
 * `audio` for audio ports), else its driver's only page, when that names none; one the generic driver has is known by its
 * port alone, so a stranger plugged in is never taken for a device described by hand (decision 213).
 */
export function pageFor(driver: Driver, key: 'port' | 'audio', name: string, pages: Iterable<LibraryPage>): DevicePage | undefined {
  const mine = [...pages].filter((p): p is DevicePage => p.kind === 'device' && p.driver === driver.id);
  // a page added before a name ending in its model's number kept it (`EP-133` named `EP-`, cell-universe#60) is still that device's
  const cut = name.replace(/\d+$/, '');
  return (
    mine.find((p) => p[key] === name) ??
    (cut !== name ? mine.find((p) => p[key] === cut) : undefined) ??
    (mine.length === 1 && !driver.generic && !mine[0]![key] ? mine[0] : undefined)
  );
}

/** What a driver's `pads` read: each voice of drums' pads, and what could not be read, in words. */
export interface PadsRead {
  readonly held: Readonly<Record<string, readonly PadHeld[]>>;
  readonly problems: readonly string[];
  /** What they were read from, in words (`project 3`). */
  readonly from?: string;
}

export interface Driver {
  readonly id: string;
  readonly name: string;
  readonly maker: string;
  /** The title a page of it is given when it is found, where its port's name is no name for it (`L6max Mixer Control Port`); else the port's. */
  readonly title?: string;
  /** Sound models it hosts, a driver's words (`circuit`, `dx7`, `zoom-ms`, `logue`, `cells`). */
  readonly engines: readonly string[];
  /** Its samples' format, when it takes samples: mono 16-bit at this rate. */
  readonly sampleRate?: number;
  /** The way back if a write goes wrong. */
  readonly recovery: string;
  readonly capabilities: readonly Capability[];
  /** Its MIDI ports' names, most certain first, each with where it was seen. Empty: it is no MIDI device. */
  readonly ports: readonly PortPattern[];
  /**
   * Its audio ports' labels, when it is an audio interface (decision 046): the name its input and output share, each
   * pattern with where it was seen or read. Absent: it is no audio interface.
   */
  readonly audio?: readonly PortPattern[];
  /** It is the computer the app runs on (decision 078): always here, its facts the browser's (`hostFacts`), no port to find it by. */
  readonly host?: boolean;
  /** It claims only what no other driver does, whatever the order of `DRIVERS` (the soundcard). */
  readonly fallback?: boolean;
  /** How it looks, its face's parts tied to its parameters, for its icon (`look.ts`); the generic box where absent. */
  readonly look?: DeviceLook;
  /** The tools its page has past its remote control (decision 146), each its layers' gift; the app maps each to its view. */
  readonly tools?: readonly DeviceTool[];
  /** The maker's documents its facts come from (`documents.ts`): listed on its page, kept on the person's click. */
  readonly documents?: readonly DeviceDocument[];
  /** The maker's page for it, its downloads and support: where a document is looked for when its address fails, and its firmware updater. */
  readonly support?: string;
  /** The releases of its firmware lines its maker announced (`releases.ts`): an update checked against them, their files kept. */
  readonly releases?: readonly Release[];
  /** Its line updated from here (decision 161): its maker's releases looked up, one written over its link and kept; absent, its maker's tool updates it. */
  readonly updates?: FirmwareUpdates;
  /** Its other MIDI ports (decision 081): known as its, so none is listed as a stranger, and none spoken to. */
  readonly siblings?: readonly SiblingPorts[];
  /**
   * It claims any MIDI port no other driver does (decision 081): a device no driver knows yet, offered what MIDI 1.0
   * itself allows. Not the soundcard's `fallback`, which claims audio interfaces.
   */
  readonly generic?: boolean;
  /** The hardware family it is a model of (decision 126), its package's id (`zoom-ms`, `zoom-livetrak`); absent: a family of one. */
  readonly family?: string;
  /** The identity it answers the Universal Device Inquiry with (decision 126): a port the generic driver read as this is this driver's. */
  readonly identity?: IdentityMatch;
  /** The firmware it was folded from (decision 077): the release, its chain from the root and the layers it has. */
  readonly firmware?: { readonly id: string; readonly line: string; readonly version: string; readonly chain: readonly string[]; readonly layers: readonly string[] };
  /**
   * What it is on another firmware line it may run, by the line's name (decision 225): the same hardware folded from that
   * line, taken where a device's page says it runs it (`driverFor`); absent, one line.
   */
  readonly lines?: Readonly<Record<string, Driver>>;
  /**
   * A protocol it speaks over its link beyond a request and its reply (`ep133-sysex`), whose session the host opens as
   * the link's `session`; absent: requests are all it needs.
   */
  readonly protocol?: string;
  /**
   * Its driver as a manifest its read brought builds it (decision 172): the same device, with the controls, face and
   * routes that manifest declares; undefined where the manifest isn't its device's.
   */
  readonly learn?: (manifest: string) => Driver | undefined;
  /** Reads its state over a link; absent when nothing may be asked of it yet. */
  readonly read?: (link: Link, options?: ReadOptions) => Promise<DeviceState>;
  /**
   * A round trip that shows it answers MIDI both ways (decision 048): a request its maker documents or its maker's tool
   * was recorded sending, and whether a reply came; absent when nothing may be asked of it.
   */
  readonly probe?: (link: Link) => Promise<boolean>;
  /**
   * How the device probe (decisions 101 and 158) stands for it: a default operation where nothing documents it (MIDI 1.0's
   * line offers it), else a tool on demand once its own driver knows it (its line says so): kept out of the checks and
   * Evaluate all until a profile of it is kept, and offered under Manage › Probe alone.
   */
  readonly probing?: Probing;
  /**
   * A note that makes it sound, as its maker documents it, with where (decision 048): played to hear whether its audio
   * reaches the computer; a note, as its remote control plays, so nothing is kept (decision 020). Channel 1–16.
   */
  readonly trigger?: { readonly channel: number; readonly note: number; readonly velocity: number; readonly seen: string };
  /**
   * Its physical jacks, each with what it carries and where that was seen (decision 053): what a setup's graph anchors
   * its wires to, and what reaches the computer over its own USB cable. Absent: derived from its ports.
   */
  readonly jacks?: readonly Jack[];
  /** What passes through it from a jack in to a jack out (decision 053); absent with its jacks: unknown, so anything may. */
  readonly through?: readonly Through[];
  /**
   * What the pads of its voices of drums hold, read from it (decision 070): by voice id (decision 068), each pad's key,
   * what is printed on it, the slot it plays and that slot's name; a read that writes nothing.
   */
  readonly pads?: (link: Link) => Promise<PadsRead>;
  /**
   * The tracks its audio input's channels are, where its maker documents them (decision 088): a mixer's channels named and
   * its stereo ones paired, for a recording of `channels` channels; none where it sends another count.
   */
  readonly recordTracks?: (channels: number) => readonly TrackSpec[] | undefined;
  /** Its samples, when it is a sampler: its slots, how they come and go, heard on it (decision 047). */
  readonly samples?: SampleStore;
  /** Its configurable controls' templates, where it keeps some and a read brings them (`templates.ts`). */
  readonly templates?: TemplateStore;
  /**
   * Pages it brings to a library, offered to be added (its own templates for other devices, a starting point): each made
   * the same everywhere, its `source` its driver, added on the person's click as the seed's are (decision 049).
   */
  readonly brings?: readonly BroughtPage[];
  /** Its pads as an atlas lays a pack's or a crate's samples on them (decision 103), where it has a grid of them. */
  readonly padGrid?: PadGrid;
  /**
   * The parts it plays on MIDI channels, each with its default and range, where it has no remote control to declare them
   * (the L6max's mixer): the person sets each one's channel as on a remote control's parts.
   */
  readonly parts?: readonly ControlPart[];
  /**
   * Its controls by name on the channels the person set for its parts (decision 027), where it has no remote control to
   * name them: what the MIDI log calls what it hears, and what a driver's blocks follow (decision 055).
   */
  readonly controls?: (channels: Readonly<Record<string, number>>) => readonly NamedControl[];
  /** A panel that plays and controls it live (decision 020); absent when it has none yet. */
  readonly remoteControl?: RemoteControl;
  /**
   * Its parameters, each with what it changes (sound, flow or reach), where it is set and heard, and the jack modes it
   * selects (cell-universe#62): what a device's one state is kept by. Absent: none declared yet.
   */
  readonly parameters?: readonly DeviceParameter[];
  /** Its mixer as a probe sees it (decision 099): its strips and sends by their controls, and where each strip is heard. */
  readonly mixer?: MixerSpec;
  /** Its own mix (decision 142): its tracks, its voices and inputs, summed to its outputs, each by the controls that set its level and pan. */
  readonly mix?: DeviceMix;
  /** Its inside as a graph (decision 207), its ports its jacks'; `setup`, where a setup fills it (this computer's, decision 184). */
  readonly graph?: DeviceGraph | 'setup';
  /** The light it makes from events (decision 164): its LEDs or lit pads, what they show and where that was read; a fact the roles read, nothing sent. */
  readonly light?: { readonly what: string; readonly seen: string };
  /** The effects an audio input passes through to an output (decision 142), each with its send's control. */
  readonly effects?: readonly EffectPassage[];
  /** What it records onboard (decision 142): onto which medium, how many tracks at once, in what files; or into the library (decision 167). */
  readonly recorder?: Recorder;
  /**
   * The ports and interfaces it holds that no other driver claims (decision 167): `audio`, the audio interfaces only the
   * soundcard claims, its own; `midi`, the MIDI ports no device found speaks for. Each says where that was read. This
   * computer's alone so far.
   */
  readonly unclaimed?: { readonly audio?: string; readonly midi?: string };
  /** The output what it plays is heard on, chosen where it says (decision 046): this computer's, chosen in this browser. */
  readonly output?: { readonly chosen: string; readonly seen: string };
  /** It routes MIDI from any port it reaches to any other, channel to channel (decision 167): a setup's patch, this computer's by Web MIDI (decision 095); a MIDI router's too. */
  readonly patchbay?: { readonly midi: string };
  /** The library is kept on it (decision 167): its home, the folder or space that mirrors it, the repositories it reads; this computer's. */
  readonly library?: { readonly seen: string };
  /**
   * The pages it loads whole into a part, beyond what its parameters reach (cell-universe#93): a Circuit Tracks patch page
   * into a synth's working memory by SysEx, what the synth played kept first. A setup's `preset` naming one is so loaded.
   */
  readonly wholePresets?: {
    readonly fits: (page: LibraryPage) => boolean;
    readonly parts: readonly string[];
    /** What loading one does, in words, for the one question asked. */
    readonly says: string;
  };
  /**
   * How it takes and sends a clock (decision 080): MIDI clock on which jacks and when (a parameter's values), whether it
   * passes on a clock it follows, and its pulse jacks' rates. Absent: nothing known, so a setup's check says so.
   */
  readonly clock?: DeviceClock;
  /** A clock of its own its parts play by, where it is run from here: by which parameters. */
  readonly transport?: DeviceTransport;
  /**
   * What its own sequencer holds (decision 163): its units from the largest down (a Circuit Tracks' project, scene and
   * pattern), the format of the library's pages that keep its largest, and where that is documented. Absent: its
   * sequences aren't read.
   */
  readonly sequencer?: Sequencer;
  /**
   * Its model (decision 112): what the device would do as its maker documents it, the messages it takes and sends back,
   * its state and what sounds, for the tests, the end-to-end runs and a setup's devices not plugged in. Absent: none yet.
   */
  readonly model?: (driver: Driver, options?: Readonly<Record<string, unknown>>) => DeviceModel;
}

export const emptyState = (): DeviceState => ({ facts: [], held: [], placements: [], problems: [] });

/** The parts a driver plays on MIDI channels: its remote control's, else its own. */
export const midiPartsOf = (driver: Driver): readonly ControlPart[] => driver.remoteControl?.parts ?? driver.parts ?? [];

/** Each of a driver's parts on its channel: the one given where the part takes it, else its default. */
export const channelsFor = (driver: Driver, given: Readonly<Record<string, unknown>> = {}): Record<string, number> => channelsOf({ parts: midiPartsOf(driver) }, given);

/** A driver's controls by name on the channels given, its remote control's or its own. */
export const controlsOn = (driver: Driver, channels: Readonly<Record<string, number>>): readonly NamedControl[] =>
  driver.remoteControl?.controls?.(channels) ?? driver.controls?.(channels) ?? [];

/** How the device probe stands for a driver (decision 158): a default operation, or a tool on demand, and why. */
export interface Probing {
  readonly byDefault: boolean;
  /** Why, in a line: what documents it, or that nothing does. */
  readonly why: string;
}

/** A device's own sequencer (decision 163): what it holds, unit within unit, and how the library keeps it. */
export interface Sequencer {
  /** Its units from the largest down, each named as the device names it: `Project`, `Scene`, `Pattern`. */
  readonly units: readonly string[];
  /** The format of the pages that keep its largest unit (a Circuit Tracks project's `.ncs`), read for what it holds. */
  readonly format: string;
  /** Where its units are read from, in words: a sibling's file at a commit, a vendor's document. */
  readonly seen: string;
  /** Where its units come into the library, in words: an import, a read. */
  readonly comes: string;
  /** What of it is not read yet, in words: a unit, a generator (an arpeggiator). */
  readonly unread?: readonly string[];
}
