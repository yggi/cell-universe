/**
 * The library's format, version 7 (docs/format.md, decisions 012, 040, 048, 075, 084 and 088): what each page is, read from its frontmatter, and the library
 * as a whole, its links resolved and its duplicates found. Pure: texts and file names in, pages and problems out.
 */

import { pageLines, readPage, writePage, type Frontmatter, type Problem } from './page';
import { writeYaml, type YamlValue } from './yaml';
import { folderOf } from './names';
import { cablesYaml, plugOf, routesOf, type JacksOf } from './cables';
import { auditionsAsPages } from './audition';
import { playsAsLayers, presetsAsLayers, setOf, setupsAsLayers, setYaml, valueAddress, type SetValue } from './layer';
import { crossingsOf, mixOf, pageV10, pageV9, partsOf, partsOfCrossings, partYaml, playOfV7, type PlayMix, type PlayPart } from './play';
import { cellsOfEngine, eventEngineOf, parametersOf } from '../events/processors';
import { writePiece } from '@yggi/cells';

/** The format this reader writes, as the library's page names it. */
export const FORMAT = 'cell-universe/17';
/**
 * Every format this reader reads: version 1's pages are read as version 2 names them; version 3 is version 2 with the
 * repository's kind (decision 040), version 4 version 3 with the setup's (decision 048), version 5 version 4 with a
 * recipe's effect (decision 075), version 6 version 5 with a recipe's curves and gain envelope and a bundle's mix
 * (decision 084), version 7 version 6 with a recipe's channels and their pan (decision 088), version 8 version 7 with
 * plays, chains and a setup's parts and mix (decision 184), version 9 version 8 with features set where used (decision 186),
 * version 10 version 9 with cells' processors for the engines' (decision 188), version 11 version 10 with a feature's place on
 * the front panel (`panel: true`, decision 190), version 12 version 11 with groups among a chain's features (`split`, `parts` and `join`,
 * decision 193), version 13 version 12 with effects a play's parts share (`effects` and a strip's `sends` in its mix, decision 197), version 14 version 13 with a setup's changes to other pages and the plays it arms (`changes` and `stage`, decision 201), version 15 version 14
 * with a setup's cables, their plugs and splitters, for its routes (`cables`, decision 209), version 16 version 15 with layers (decision 210): a page of values set at addresses, a play, a
 * setup's `layers` and `set`, an audition below its page, version 17 version 16 with what a device's page says of the device (`jacks`, `parts`, `programs` and
 * its `controls`' `when`, `values` and ranges, decision 212); `migrateLibrary` writes any as version 17.
 */
export const FORMATS = [
  'cell-universe/1',
  'cell-universe/2',
  'cell-universe/3',
  'cell-universe/4',
  'cell-universe/5',
  'cell-universe/6',
  'cell-universe/7',
  'cell-universe/8',
  'cell-universe/9',
  'cell-universe/10',
  'cell-universe/11',
  'cell-universe/12',
  'cell-universe/13',
  'cell-universe/14',
  'cell-universe/15',
  'cell-universe/16',
  FORMAT,
] as const;
/** Whether a library's format is `at` or later. */
export const formatAtLeast = (format: FormatVersion, at: FormatVersion): boolean => FORMATS.indexOf(format) >= FORMATS.indexOf(at);
export type FormatVersion = (typeof FORMATS)[number];

/** The library's own page. */
export const LIBRARY_PAGE = 'universe';

/**
 * What an item is, by what flows in and out (decision 012): a **recording** is static audio; a **score** static events; an
 * **instrument** takes events and gives audio; a **processor** gives what it takes, audio or events (its `stream`); **data**
 * is a file of unknown use.
 */
export const ITEM_KINDS = ['recording', 'score', 'instrument', 'processor', 'data'] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

/**
 * The kinds a page's `kind` may name: the items', the two that hold others (a bundle, a crate), a device, a repository
 * (version 3), a setup (version 4), a chain and a play (version 8, decision 184), and a layer (version 16's, read from 15,
 * decision 210). A layer with `parts` is a play: a page's `kind` here is `play` whichever way it is written.
 */
export const KINDS = [...ITEM_KINDS, 'bundle', 'crate', 'device', 'repository', 'setup', 'chain', 'play', 'layer'] as const;

/**
 * A device's roles (decision 102): what it does with audio, events and light, several at once. A device page's `roles`
 * holds those the person said; those its driver shows are never written. Synthesizer, sampler and acoustic are the
 * instruments.
 */
export const DEVICE_ROLES = ['synthesizer', 'sampler', 'acoustic', 'sequencer', 'effect', 'mixer', 'interface', 'recorder', 'control', 'visual'] as const;
export type DeviceRole = (typeof DEVICE_ROLES)[number];

/** What a setup's route carries (decisions 048 and 054): notes and controls, sound, or a clock's pulses (analogue sync). */
export const SIGNALS = ['midi', 'audio', 'clock'] as const;
export type Signal = (typeof SIGNALS)[number];
/** A route's signal in a person's words. */
export const SIGNAL_NAMES: Record<Signal, string> = { midi: 'MIDI', audio: 'Audio', clock: 'Sync' };

/** The end of a route that is the computer the app runs on, a word, since it is no page (decision 048). */
export const COMPUTER = 'computer';

/**
 * Whether an end (a route's, a clock's, a patch's, a node's) is the computer the app runs on (decisions 078 and 149),
 * not a device's page: the one test for it, so what counts as this computer is said in one place.
 */
export const isHost = (end: string | undefined): boolean => end === COMPUTER;

/** Whether a clock is led by this computer, the app's own (decision 095): narrows it to one that is there. */
export const hostLeads = <C extends { readonly leader: string }>(clock: C | undefined): clock is C => !!clock && isHost(clock.leader);

/** This computer in words: `This computer` at a sentence's start or as a label, `this computer` within one. */
export const hostWords = (within = false): string => (within ? 'this computer' : 'This computer');

/** An end in words: this computer's (`hostWords`), else its page's title as `title` gives it, else its name's last part. */
export const endTitle = (end: string, title: (name: string) => string | undefined, within = false): string =>
  isHost(end) ? hostWords(within) : (title(end) ?? end.split('/').pop() ?? end);
export type Kind = (typeof KINDS)[number];

/**
 * How a repository's pages come in (decision 040): read where they are (`remote`), copied home (`pull`), written there
 * from home (`push`), or both ways by decision 015's plan (`sync`).
 */
export const REPOSITORY_MODES = ['remote', 'pull', 'push', 'sync'] as const;
export type RepositoryMode = (typeof REPOSITORY_MODES)[number];
/** What the person grants a repository: to read it, or to write it where its adapter can. */
export const ACCESS = ['read', 'write'] as const;
export type Access = (typeof ACCESS)[number];
/**
 * Keys a repository page never carries: credentials live in the browser, never in a page, so a library that syncs or is
 * shared carries none (decision 040). Compared without case, `-` or `_`.
 */
export const CREDENTIAL_KEYS = ['token', 'password', 'secret', 'key', 'apikey', 'accesstoken', 'auth', 'authorization', 'credentials'] as const;

/** What a processor takes and gives. */
export const STREAMS = ['audio', 'events'] as const;
export type Stream = (typeof STREAMS)[number];

/** Version 1's kinds, as version 2 names them; a set is a bundle when it has slots, else a crate. */
export const V1_KINDS: { readonly [v1: string]: Kind } = {
  sample: 'recording',
  patch: 'instrument',
  config: 'data',
  project: 'bundle',
  snapshot: 'bundle',
  set: 'bundle',
};

/** The layout of a version 1 project, by its format. */
export const PROJECT_LAYOUTS: { readonly [format: string]: string } = { 'circuit-tracks-ncs': 'circuit-tracks/project' };

/** A link to a page as version 2 writes it: a wiki link with the page's full path, which SilverBullet indexes (decision 012). */
export const linkTo = (page: string): string => `[[${page}]]`;

/** A link, or `null` for an empty slot. */
export const linked = (page: string | null): string | null => (page === null ? null : linkTo(page));

/** A page body's embed of its attachment, relative to the page, which SilverBullet shows or plays (decision 012). */
export const embed = (title: string, file: string): string => `![${title.replace(/[[\]\\]/g, '')}](${encodeURI(file)})`;

/**
 * What a wiki link's inside names, as SilverBullet writes one: the page, before a `#` heading, an `@` position or a `|`
 * label; the label, when it has one.
 */
export function wikiTarget(inside: string): { readonly page: string; readonly label?: string } {
  const page = inside.split(/[|#@]/, 1)[0]!.trim();
  const bar = inside.indexOf('|');
  return bar < 0 ? { page } : { page, label: inside.slice(bar + 1).trim() };
}

/** Every wiki link in a text, by what it names, in order. */
export function wikiLinks(text: string): { readonly page: string; readonly label?: string }[] {
  return [...text.matchAll(/\[\[([^[\]]+)\]\]/g)].map((m) => wikiTarget(m[1]!)).filter((l) => l.page !== '');
}

/**
 * A route's `channels` (cell-universe#204): `out` and `in`, each a channel from 1 or a list of them; chosen by the
 * person, so one that can't be read is passed by and the route takes every channel, as before.
 */
export function routeChannelsOf(v: YamlValue | undefined): RouteChannels | undefined {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return undefined;
  const m = v as { readonly [key: string]: YamlValue };
  const side = (x: YamlValue | undefined): number[] | undefined => {
    const list = Array.isArray(x) ? x : x === undefined ? [] : [x];
    const ok = list.every((c) => typeof c === 'number' && Number.isInteger(c) && c >= 1);
    return ok && list.length ? (list as number[]) : undefined;
  };
  const out = side(m.out);
  const into = side(m.in);
  return out || into ? { ...(out ? { out } : {}), ...(into ? { in: into } : {}) } : undefined;
}

/** A route as versions 4 to 14 wrote it; none where it can't be read, or carries a signal this reader doesn't know. */
function routeV14(r: YamlValue): Route[] | undefined {
  if (typeof r !== 'object' || r === null || Array.isArray(r)) return undefined;
  const m = r as { readonly [key: string]: YamlValue };
  const end = (v: YamlValue | undefined) => (v === COMPUTER ? COMPUTER : typeof v === 'string' ? linkedPage(v) : undefined);
  const word = (k: string) => (typeof m[k] === 'string' && m[k] ? (m[k] as string) : undefined);
  const from = end(m.from);
  const to = end(m.to);
  if (from === undefined || to === undefined || !(SIGNALS as readonly unknown[]).includes(m.signal)) return undefined;
  return [{ from, to, signal: m.signal as Signal, ...defined({ out: word('out'), in: word('in'), channels: routeChannelsOf(m.channels), note: word('note') }) }];
}

/** The routes a cable of version 15 makes (decision 209), none where it carries a signal this reader doesn't know; else what is wrong with it. */
function cableRoutes(c: YamlValue): Route[] | string {
  if (typeof c !== 'object' || c === null || Array.isArray(c)) return 'a cable is a map: `from`, `to`, `signal`';
  const m = c as { readonly [key: string]: YamlValue };
  const sides = [];
  for (const key of ['from', 'to'] as const) {
    const plugs = [];
    for (const v of Array.isArray(m[key]) ? m[key] : [m[key]]) {
      const plug = typeof v === 'string' ? plugOf(v) : undefined;
      if (!plug) return `a cable's \`${key}\` is ${JSON.stringify(v ?? null)}: a jack of a device's page, \`[[devices/ep-133#output]]\`, or \`${COMPUTER}\``;
      plugs.push(plug);
    }
    sides.push(plugs);
  }
  if (!(SIGNALS as readonly unknown[]).includes(m.signal)) return [];
  const made = routesOf(sides[0]!, sides[1]!, m.signal as Signal, typeof m.note === 'string' && m.note ? m.note : undefined);
  return made ?? `a cable has ${sides[0]!.length} plugs at one side and ${sides[1]!.length} at the other: one side has one, or both as many`;
}

/** The page a wiki link names, or undefined when the text is no single wiki link to a page alone (a frontmatter value). */
export function linkedPage(text: string): string | undefined {
  const m = /^\[\[([^\[\]|#@]+)\]\]$/.exec(text.trim());
  return m ? m[1]!.trim() : undefined;
}

/** Where an item came from: a page of the library (a device, a bundle), or words (a URL, a note). */
export type Source = { readonly page: string } | { readonly text: string };

/** The keys every kind may have. */
interface Common {
  /** The page's name: its path from the library's root, without `.md`. */
  readonly name: string;
  readonly title: string;
  readonly tags: readonly string[];
  /** When the page entered the library (`created` is SilverBullet's own). */
  readonly added?: string;
  readonly source?: Source;
  /** The whole frontmatter, every key kept as written. */
  readonly meta: Frontmatter;
  readonly body: string;
}

/** A recording's edits, applied when a rendition is made, never to its file. */
export interface Recipe {
  readonly start?: number;
  readonly end?: number;
  readonly gain?: number;
  readonly fadeIn?: number;
  readonly fadeOut?: number;
  readonly reverse?: boolean;
  readonly normalise?: boolean;
  /** An effect over the edited sound, rendered by cells (decision 075): cells' voice parameters by name, each in its range (`EFFECTS`). */
  readonly effect?: Effect;
  /** The shape of the fade in and of the fade out (decision 084); linear when none. */
  readonly fadeInCurve?: Curve;
  readonly fadeOutCurve?: Curve;
  /** The gain drawn over the recording's time (decision 084): points in order, the gain between them shaped by each one's curve. */
  readonly envelope?: readonly EnvelopePoint[];
  /**
   * Which of the recording's channels it plays (decision 088): all of them when none; `mono` every one folded into one
   * (two by `pan`, more by their mean); `left` or `right` one side; or channels by number from 1, in order (`[3]` one,
   * `[5, 6]` a pair as left and right), for a multichannel take.
   */
  readonly channels?: ChannelPick;
  /** Where a fold to `mono` listens between two channels: −1 the left alone, 0 both equally, 1 the right alone. */
  readonly pan?: number;
}

/** A recipe's choice of channels (decision 088). */
export type ChannelPick = 'mono' | 'left' | 'right' | readonly number[];
/** The most channels a recording's recipe names: a pick names channels 1 to this. */
export const MOST_CHANNELS = 64;

/**
 * How a fade or a stretch of an envelope moves from where it starts to where it ends (decision 084): straight, by an
 * equal power (a quarter sine), slowly then fast (`exp`), fast then slowly (`log`), slowly at both ends (`s`), or held
 * until the next point (`hold`).
 */
export const CURVES = ['linear', 'power', 'exp', 'log', 's', 'hold'] as const;
export type Curve = (typeof CURVES)[number];

/** A point of a recipe's gain envelope: at a frame of the recording, a gain in dB, reached from the point before along `curve`. */
export interface EnvelopePoint {
  readonly at: number;
  readonly db: number;
  readonly curve?: Curve;
}

/** A track's place in a multitrack's mix (decision 084): its gain in dB, its pan from −1 (left) to 1 (right), muted, soloed. */
export interface MixTrack {
  readonly gain?: number;
  readonly pan?: number;
  readonly mute?: boolean;
  readonly solo?: boolean;
}

/** A bundle's mix of its `tracks` into a stereo recording, each track by its index, the whole by `gain` dB. */
export interface Mix {
  readonly gain?: number;
  readonly tracks: readonly MixTrack[];
}

/** An effect as a recipe keeps it: cells' voice parameters by name. */
export type Effect = Readonly<Record<string, number>>;

/**
 * The parameters of a recipe's effect, each a cells voice parameter (cells' `lpf`, `room` and the rest) with the range
 * this reader takes, its unit, a step and where a control starts it.
 */
export const EFFECTS: readonly {
  readonly key: string;
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly unit?: string;
  readonly start: number;
}[] = [
  { key: 'lpf', label: 'Low-pass', min: 20, max: 20000, step: 1, unit: 'Hz', start: 4000 },
  { key: 'lpq', label: 'Resonance', min: 0, max: 30, step: 0.1, start: 1 },
  { key: 'hpf', label: 'High-pass', min: 20, max: 20000, step: 1, unit: 'Hz', start: 200 },
  { key: 'distort', label: 'Drive', min: 0, max: 2, step: 0.01, start: 0.3 },
  { key: 'crush', label: 'Bits', min: 1, max: 16, step: 1, start: 8 },
  { key: 'delay', label: 'Delay', min: 0, max: 1, step: 0.01, start: 0.3 },
  { key: 'delaytime', label: 'Delay time', min: 0.01, max: 2, step: 0.01, unit: 's', start: 0.25 },
  { key: 'delayfeedback', label: 'Feedback', min: 0, max: 0.95, step: 0.01, start: 0.4 },
  { key: 'room', label: 'Room', min: 0, max: 1, step: 0.01, start: 0.3 },
];

/** A cells text on a page: a fragment when its frontmatter has an `id`, else a piece (cells decisions 047, 082). */
export interface CellsText {
  readonly role: 'fragment' | 'piece';
  readonly id?: string;
}

/** A file beside a page: an item's, or a bundle's native file. */
interface Filed {
  /** The file's form, a word: `wav`, `syx`, `midi`, `circuit-tracks-ncs`, `cc-map`. */
  readonly format?: string;
  readonly attachment?: string;
  readonly hash?: string;
}

/** An item: what it is, in what form, for which engine, its file or the cells text in its body. */
export interface ItemPage extends Common, Filed {
  readonly kind: ItemKind;
  /** What reads an instrument's or a processor's parameters, a name the code knows: `circuit`, `dx7`, `cells`. */
  readonly engine?: string;
  /** What a processor takes and gives. */
  readonly stream?: Stream;
  /** A recording's audio format, as read when imported. */
  readonly rate?: number;
  readonly channels?: number;
  readonly bits?: number;
  readonly frames?: number;
  /** A recording's edits. */
  readonly recipe: Recipe;
  /** A cells text in the body, when there is one. */
  readonly cells?: CellsText;
  /** A score's facts as its MIDI file was read (`tracks`, `notes`, `seconds`, `tempo`, `meter`, `ppq`), where all are kept. */
  readonly midi?: MidiFacts;
}

/** What a MIDI file holds, kept on its score's page as keys of their own. */
export interface MidiFacts {
  readonly tracks: number;
  readonly notes: number;
  readonly seconds: number;
  /** Its first tempo, in BPM. */
  readonly tempo: number;
  /** Its first meter (`4/4`), where it has one. */
  readonly meter?: string;
  readonly ppq: number;
}

export interface DevicePage extends Common {
  readonly kind: 'device';
  readonly driver: string;
  readonly port?: string;
  /** The name its audio ports share, when it is an audio interface (decision 046). */
  readonly audio?: string;
  /** The firmware it runs, `<line>@<version>`, as said or last read (decision 077). */
  readonly firmware?: string;
  /** The roles the person said it has (decision 102), each once, in the roles' order; a role a later version adds passed by. */
  readonly roles?: readonly DeviceRole[];
  /** How MIDI is sent to it (decision 106, webmidi's device profile): a reader that doesn't know the key passes it by. */
  readonly midi?: DeviceMidi;
}

/**
 * How MIDI is sent to a device (decision 106), webmidi's `DeviceProfile` kept on its page: the note each General MIDI
 * drum is sent as (`drums`, written as a list of `gm` and `note`), its pitch-bend range in semitones, the channels MPE rotates over, and its latency in ms
 * (its clock goes this much earlier). Each optional; one that can't be read is passed by.
 */
export interface DeviceMidi {
  readonly drums?: Readonly<Record<number, number>>;
  readonly bend?: number;
  readonly mpe?: readonly [number, number];
  readonly latency?: number;
}

/**
 * A repository (decision 040): a place outside the library that holds pages, spoken to by its `adapter`, at its
 * `address`; its pages come in by its `mode`, written only with `write` access, and then only under the `editable`
 * paths where it names any; `scope` the part of the library it takes, where it takes a part.
 */
export interface RepositoryPage extends Common {
  readonly kind: 'repository';
  readonly adapter: string;
  readonly address?: string;
  readonly mode: RepositoryMode;
  readonly access: Access;
  readonly editable: readonly string[];
  readonly scope?: string;
  /** The kinds of its pages that stand in the app's lists though the person only reads them, over its adapter's (decision 044); absent, the adapter's. */
  readonly lists?: readonly string[];
}

/**
 * A route of a setup (decision 048): a signal from one end to the other, each a device's page or `COMPUTER`; where it
 * leaves and enters (`out`, `in`, a jack's name) and a note in words, when the person gives them.
 */
export interface Route {
  readonly from: string;
  readonly to: string;
  readonly signal: Signal;
  readonly out?: string;
  readonly in?: string;
  /** Which of its ends' channels an audio route takes, where not all (cell-universe#204): a reader that doesn't know the key passes it by. */
  readonly channels?: RouteChannels;
  readonly note?: string;
}

/** The channels a route takes at its out end and its in end, each from 1; an end not named takes all its jack's. */
export interface RouteChannels {
  readonly out?: readonly number[];
  readonly in?: readonly number[];
}

/**
 * A setup (decision 048): the devices it expects, and the routes between them the person declared; what links each to
 * the computer over USB is its device's own (its ports), derived and never written.
 */
export interface SetupPage extends Common {
  readonly kind: 'setup';
  readonly devices: readonly string[];
  readonly routes: readonly Route[];
  /** Where its graph's nodes stand, when the person kept them (decision 053): a reader that doesn't know the key passes it by. */
  readonly places?: readonly Place[];
  /** The mode each jack is used in where it isn't its first (decision 055): a reader that doesn't know the key passes it by. */
  readonly modes?: readonly JackMode[];
  /** Whose clock it runs on and who follows it (decision 080): a reader that doesn't know the key passes it by. */
  readonly clock?: SetupClock;
  /** What each device loads when the setup is applied (decision 074): a reader that doesn't know the key passes it by. */
  readonly loads?: readonly Load[];
  /**
   * Where this computer passes what each device plays (decision 095): version 7's `patch`, or version 8's `parts` as
   * the crossings they make (`crossingsOf`).
   */
  readonly patch?: readonly PatchRoute[];
  /** Its live parts as written (version 8, decision 184): each a device's or this computer's keys, and its chain. */
  readonly parts?: readonly PlayPart[];
  /** Its mix (version 8, decision 184): its parts' strips and the main chain. */
  readonly mix?: PlayMix;
  /** A controller's controls bound to instruments' knobs (decision 129): a reader that doesn't know the key passes it by. */
  readonly controls?: readonly SetupControl[];
  /** The setup it is a layer on (decision 168): everything that one says, then this page's own over it. */
  readonly base?: string;
  /** What must not be there (decision 168): a device plugged in, or a route heard, stands against it. */
  readonly absent?: readonly SetupAbsence[];
  /** The ranges its devices' values are kept in while the app runs on it (decision 168, #234). */
  readonly ranges?: readonly SetupRange[];
  /**
   * The pages laid under its own rows, bottom first, the later winning (version 16's `layers`, decision 210): a setup, all
   * it says; a layer, its values; a play, armed as the setup is loaded. Version 15 writes the one setup `base`, the plays `stage`.
   */
  readonly layers?: readonly string[];
  /** The values it sets on other pages (`set`; `changes` before version 16, decision 201): read over them while it is loaded, the pages left as saved. */
  readonly changes?: readonly SetupChange[];
}

/** A value set on another page (decisions 201 and 210): where in it, the value while the layer is on (none: taken away), and what it was under it when kept. */
export interface SetupChange {
  readonly page: string;
  /** Its place in the page, as an address says it (`play-place.ts`): `parts.bass.knobs.cutoff`, `mix.tracks.0.gain`, a device's parameter's id. */
  readonly path: string;
  readonly value?: unknown;
  readonly was?: unknown;
}

/** A negative requirement of a setup (decision 168): a device that must not be plugged in, or a route that must not be heard. */
export type SetupAbsence = { readonly device: string } | { readonly route: Pick<Route, 'from' | 'to' | 'signal'> };

/** What a value outside its range does (decision 168): said once until it returns, or (once decided, decision 004) sent back. */
export const RANGE_ACTS = ['warn', 'limit'] as const;
export type RangeAct = (typeof RANGE_ACTS)[number];

/**
 * A range of a setup (decision 168, #234): a device's parameter kept between `min` and `max`, or each of its parameters
 * between the values two presets give it (`between`, the lower's and the upper's, whichever is less first).
 */
export interface SetupRange {
  readonly device: string;
  readonly parameter?: string;
  readonly min?: number;
  readonly max?: number;
  readonly between?: readonly [string, string];
  readonly act: RangeAct;
}

/**
 * A control of a setup (decision 129): a controller's control change (`from` a device's page, its `channel` 1–16 and
 * `cc` 0–119) turns a knob of an instrument (`to` its page, and `voice` where it is a device's voice, the Circuit Tracks'
 * `synth2`), wherever that instrument plays while the setup is the one the app runs on.
 */
export interface SetupControl {
  readonly from: string;
  readonly channel: number;
  readonly cc: number;
  readonly to: string;
  readonly voice?: string;
  readonly knob: string;
}

/**
 * The front panel as a control's `to` (decision 190 step 6, format 11): a control learned to a slot of it, written
 * `slot: <n>` in place of `to` and `knob`, turns whatever stands at that place on the panel; its knob is `slot<n>`.
 */
export const PANEL_TARGET = '#front-panel';
/** The most slots a control may be learned to. */
export const SLOT_MOST = 64;
/** A front panel slot's number, where a control turns one. */
export const slotOfControl = (c: Pick<SetupControl, 'to' | 'knob'>): number | undefined =>
  c.to === PANEL_TARGET && /^slot\d+$/.test(c.knob) ? Number(c.knob.slice(4)) : undefined;
/** A control turning slot `n` of the front panel, as a binding names it. */
export const slotTarget = (n: number): { readonly to: string; readonly knob: string } => ({ to: PANEL_TARGET, knob: `slot${n}` });

/** What a control turns as a voice's id, as a performance names it: an instrument's page, or a device's `<page>#<voice>`. */
export const controlTarget = (c: Pick<SetupControl, 'to' | 'voice'>): string => (c.voice ? `${c.to}#${c.voice}` : c.to);

/**
 * A crossing of a setup's patch (decision 095, webmidi's `Crossing`): what a device plays into this computer (`from`;
 * `COMPUTER`, what is played on this computer's own keys, decision 106)
 * passed on to a device (`to`), on a channel 1–16, as played (0), or on several channels at once (a sorted list). Either
 * end may be a page of cells instead (decision 133): an instrument or a processor the notes go into, a chain followed
 * from crossing to crossing (`chainsOf`); into a page, the channel is the one its notes are taken from.
 */
export interface PatchRoute {
  readonly from: string;
  readonly to: string;
  readonly channel: number | readonly number[];
}

/**
 * What a device loads for a setup: its own stored set by number (`slot`, a scene recalled by its driver's parameter that
 * recalls), then a preset page's `parameters`; one of them or both, the slot first.
 */
export interface Load {
  readonly device: string;
  /** The part whose set `slot` recalls, where the device recalls one on each of several parts (the Circuit Tracks' synths). */
  readonly part?: string;
  readonly slot?: number;
  readonly preset?: string;
}

/**
 * A setup's clock (decision 080): its leader, a device's page or `COMPUTER` (the app's own clock), and who follows it.
 * Where the computer leads, it sends its clock to each follower's MIDI; where a device leads, its followers take it over
 * the setup's wires, and `COMPUTER` among them is the app following. `tempo` is the computer's, in quarter notes a
 * minute, where it leads.
 */
export interface SetupClock {
  readonly leader: string;
  readonly followers: readonly string[];
  readonly tempo?: number;
}

/** The tempo a clock may have, in quarter notes a minute: MIDI's clock has no limit, and these are what devices take. */
export const TEMPO_RANGE = { lo: 20, hi: 300 } as const;

/** A device's jack used in one of its modes in a setup: the device's page, the jack and the mode by their driver's ids. */
export interface JackMode {
  readonly device: string;
  readonly jack: string;
  readonly mode: string;
}

/** Where a node of a setup's graph stands: a device's page or `COMPUTER`, and its place in the graph's units. */
export interface Place {
  readonly node: string;
  readonly x: number;
  readonly y: number;
}

/** A device's slot as read: its own address, the hash of what the library holds there, what the device calls it. */
export interface Placement {
  readonly slot: string;
  readonly item?: string;
  readonly name?: string;
  /** The device's own checksum of what the slot holds, as the device reports it: a slot with the same one is unchanged. */
  readonly crc?: string;
}

/** A bundle's slots by what they hold (`samples`, `patches`, `projects`): a page's name per slot, `null` an empty one. */
export type Slots = { readonly [what: string]: readonly (string | null)[] };

/**
 * A bundle: parts in slots by a layout a driver defines, loaded or played as one; its native file when it has one. A
 * snapshot is a bundle with a device and a time: what that device held then, its addressed slots its placements.
 */
export interface BundlePage extends Common, Filed {
  /** A multitrack's mix of its `tracks` slots (decision 084), version 6's. */
  readonly mix?: Mix;
  readonly kind: 'bundle';
  readonly layout?: string;
  readonly slots: Slots;
  readonly device?: string;
  readonly taken?: string;
  /** A snapshot's: when its device was last seen holding the same (decision 087); absent, only at `taken`. */
  readonly until?: string;
  /** A snapshot's: its device's parameters' values as its state knew them then, by id (decisions 074 and 087). */
  readonly parameters?: Readonly<Record<string, number>>;
  readonly placements: readonly Placement[];
}

/** A crate: pages by the owner's choosing, in the owner's order. */
export interface CratePage extends Common {
  readonly kind: 'crate';
  readonly members: readonly string[];
  /** The order it keeps as pages join (decision 026); absent, its order is the owner's by hand. */
  readonly order?: CrateOrder;
}

/** The orders a crate may keep: `added` the newest first. */
export const CRATE_ORDERS = ['title', 'kind', 'length', 'added'] as const;
export type CrateOrder = (typeof CRATE_ORDERS)[number];

/** Any other page: kept, linked, shown, never an item. */
export interface ProsePage extends Common {
  readonly kind: 'prose';
}

export type LibraryPage = ItemPage | DevicePage | RepositoryPage | SetupPage | BundlePage | CratePage | ChainPage | PlayPage | LayerPage | ProsePage;

/** A chain kept as a page (decision 184): events, an instrument or layers, audio; read whole by `chainOf` from its `meta`. */
export interface ChainPage extends Common {
  readonly kind: 'chain';
}

/** A play (decision 184): parts, their chains and a mix, run by `perform`; read whole by `performanceOf` from its `meta`. */
export interface PlayPage extends Common {
  readonly kind: 'play';
  /** The setup it is played with, where it names one (decision 129). */
  readonly setup?: string;
  /** The values it sets on other pages while a setup arms it, as any layer's (decision 210). */
  readonly set?: readonly SetValue[];
}

/** A layer (decision 210): values laid over other pages, each at its address; a device preset is one. */
export interface LayerPage extends Common {
  readonly kind: 'layer';
  readonly set: readonly SetValue[];
}

export const isItem = (page: LibraryPage | undefined): page is ItemPage => !!page && (ITEM_KINDS as readonly string[]).includes(page.kind);

/** Whether a bundle is a snapshot: what a device held at a time. */
export const isSnapshot = (page: LibraryPage | undefined): page is BundlePage & { readonly device: string; readonly taken: string } =>
  !!page && page.kind === 'bundle' && page.device !== undefined && page.taken !== undefined;

/** The pages a bundle's slots name, each once, in slot order. */
export const slotted = (slots: Slots): string[] => [...new Set(Object.values(slots).flatMap((l) => l.filter((n): n is string => n !== null)))];

/** Whether an item's file is audio a WAV reader takes. */
export const isWav = (page: ItemPage): boolean => page.format === 'wav' || (page.format === undefined && /\.wav$/i.test(page.attachment ?? ''));

const HASH = /^sha256:[0-9a-f]{64}$/;
const TIME = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/;
const CELLS_FENCE = /^```cells\s*$/m;
/**
 * Every key a recipe may have: what its value is, and the format that brought it (decision 088), so a key is one row
 * here and its step in `src/core/audio/render.ts`, and a library older than its format is told to upgrade.
 */
const RECIPE: { readonly [key: string]: { readonly is: 'frames' | 'number' | 'boolean' | 'effect' | 'curve' | 'envelope' | 'channels' | 'pan'; readonly since: FormatVersion } } = {
  start: { is: 'frames', since: 'cell-universe/1' },
  end: { is: 'frames', since: 'cell-universe/1' },
  gain: { is: 'number', since: 'cell-universe/1' },
  fadeIn: { is: 'frames', since: 'cell-universe/1' },
  fadeOut: { is: 'frames', since: 'cell-universe/1' },
  reverse: { is: 'boolean', since: 'cell-universe/1' },
  normalise: { is: 'boolean', since: 'cell-universe/1' },
  effect: { is: 'effect', since: 'cell-universe/5' },
  fadeInCurve: { is: 'curve', since: 'cell-universe/6' },
  fadeOutCurve: { is: 'curve', since: 'cell-universe/6' },
  envelope: { is: 'envelope', since: 'cell-universe/6' },
  channels: { is: 'channels', since: 'cell-universe/7' },
  pan: { is: 'pan', since: 'cell-universe/7' },
};

/** Where a page's attachment is, from the library's root: beside the page. */
export const attachmentPath = (page: string, attachment: string): string => `${folderOf(page)}${attachment}`;

/** A page's name from its path: the path from the library's root without `.md`, or why it can't be one. */
export function pageName(path: string): string | { readonly problem: string } {
  const p = path.replace(/\\/g, '/').replace(/^\.\//, '');
  if (!p.endsWith('.md')) return { problem: `${path} is not a page: a page is a .md file` };
  if (p.startsWith('/') || p.split('/').some((s) => s === '..' || s === '.' || s === '')) return { problem: `${path} is not a path inside the library` };
  return p.slice(0, -3);
}

/** The library's own page read: its format and its title (version 1's `name`), or why the folder isn't a library this reader knows. */
export function readLibraryPage(markdown: string): { readonly format: FormatVersion; readonly name?: string } | { readonly problems: readonly Problem[] } {
  const page = readPage(markdown);
  if ('problems' in page) return page;
  const format = page.frontmatter.format;
  if (format === undefined) return { problems: [{ line: 1, message: `the library's page names no format: \`format: ${FORMAT}\`` }] };
  if (!(FORMATS as readonly unknown[]).includes(format))
    return { problems: [{ line: page.lines.format ?? 1, message: `the library is in the format ${JSON.stringify(format)}; this reader knows ${FORMATS.join(' and ')}` }] };
  const name = page.frontmatter.title ?? page.frontmatter.name;
  return { format: format as FormatVersion, ...(typeof name === 'string' ? { name } : {}) };
}

/**
 * One page read into what it is, or what is wrong with it, each problem naming its line. `format` is the library's: in
 * version 1 a link is a page's plain name and the kinds are version 1's; in version 2 a link is a wiki link.
 */
export function readEntry(name: string, markdown: string, format: FormatVersion = FORMAT): { readonly page: LibraryPage } | { readonly problems: readonly Problem[] } {
  const page = readPage(markdown);
  if ('problems' in page) return page;
  const fm = page.frontmatter;
  const v1 = format === FORMATS[0];
  const problems: Problem[] = [];
  const lineOf = (key: string) => page.lines[key] ?? 1;
  const bad = (key: string, message: string) => problems.push({ line: lineOf(key), message });

  const text = (key: string, required = false): string | undefined => {
    const v = fm[key];
    if (v === undefined || v === null) {
      if (required) bad(key, `a ${String(fm.kind)} page needs \`${key}:\``);
      return undefined;
    }
    if (typeof v !== 'string') {
      bad(key, `\`${key}\` is ${JSON.stringify(v)}, not text`);
      return undefined;
    }
    return v;
  };
  const time = (key: string, required = false) => {
    const v = text(key, required);
    if (v !== undefined && !TIME.test(v)) bad(key, `\`${key}\` is ${JSON.stringify(v)}, not an ISO 8601 time (2026-12-05T14:30:00Z), quoted`);
    return v;
  };
  const whole = (key: string) => {
    const v = fm[key];
    if (v === undefined) return undefined;
    if (typeof v !== 'number' || !Number.isInteger(v) || v <= 0) {
      bad(key, `\`${key}\` is ${JSON.stringify(v)}, not a whole number above 0`);
      return undefined;
    }
    return v;
  };
  const words = (key: string): readonly string[] => {
    const v = fm[key];
    if (v === undefined) return [];
    if (!Array.isArray(v) || !v.every((w) => typeof w === 'string')) {
      bad(key, `\`${key}\` is ${JSON.stringify(v)}, not a list of words`);
      return [];
    }
    return v as readonly string[];
  };
  /** A link's page: a wiki link, or in version 1 a page's plain name. */
  const ref = (key: string, value: string): string | undefined => {
    const linked = linkedPage(value);
    if (linked !== undefined) return linked;
    if (v1) return value;
    bad(key, `\`${key}\` names ${JSON.stringify(value)}; a page is linked as \`"${linkTo(value)}"\`, quoted`);
    return undefined;
  };
  const link = (key: string, required = false) => {
    const v = text(key, required);
    return v === undefined ? undefined : ref(key, v);
  };
  const links = (key: string, required = false): readonly string[] => {
    const v = fm[key];
    if (v === undefined) {
      if (required) bad(key, `a ${String(fm.kind)} page needs \`${key}:\`, a list of links`);
      return [];
    }
    if (!Array.isArray(v) || !v.every((w) => typeof w === 'string')) {
      bad(key, `\`${key}\` is ${JSON.stringify(v)}, not a list of links`);
      return [];
    }
    return (v as readonly string[]).map((w) => ref(key, w)).filter((w): w is string => w !== undefined);
  };

  const common = (): Common => {
    // version 1 wrote `created`; version 2 `added`, since SilverBullet's own `created` hides a page's
    const added = time(v1 && fm.added === undefined ? 'created' : 'added');
    const s = text('source');
    const linked = s === undefined ? undefined : linkedPage(s);
    return {
      name,
      title: text('title') ?? name.split('/').pop()!,
      tags: words('tags'),
      ...(added !== undefined ? { added } : {}),
      ...(s !== undefined ? { source: linked !== undefined ? { page: linked } : { text: s } } : {}),
      meta: fm,
      body: page.body,
    };
  };
  const file = (): Filed => {
    const a = text('attachment');
    if (a !== undefined && (a.includes('/') || a.includes('\\') || a === '' || a.startsWith('.')))
      bad('attachment', `the attachment ${JSON.stringify(a)} is not a file's name beside the page`);
    const h = text('hash', a !== undefined);
    if (h !== undefined && !HASH.test(h)) bad('hash', `the hash ${JSON.stringify(h)} is not \`sha256:\` and 64 lower-case hex digits`);
    if (h !== undefined && a === undefined) bad('hash', 'a hash with no attachment: the hash is of the attachment');
    // version 1's config named its form `scheme`
    const format = text('format') ?? (v1 && fm.kind === 'config' ? text('scheme') : undefined);
    return defined({ format, attachment: a, hash: h });
  };

  const hasCells = CELLS_FENCE.test(page.body);
  const cells: CellsText | undefined = hasCells ? (typeof fm.id === 'string' ? { role: 'fragment', id: fm.id } : { role: 'piece' }) : undefined;
  // (a layer with parts is a play: version 16 writes one so, decision 210)
  let kind = fm.kind === 'layer' && fm.parts !== undefined ? 'play' : fm.kind;
  if (v1 && typeof kind === 'string' && V1_KINDS[kind]) kind = fm.kind === 'set' && fm.slots === undefined ? 'crate' : V1_KINDS[kind];
  else if (!v1 && typeof kind === 'string' && V1_KINDS[kind] && kind !== V1_KINDS[kind])
    return { problems: [{ line: lineOf('kind'), message: `\`${kind}\` is version 1's kind; version 2 calls it a ${fm.kind === 'set' ? 'bundle or a crate' : V1_KINDS[kind]}` }] };
  // A cells page as cells writes it has no kind: a score, a fragment or a piece, until a person says otherwise.
  if ((kind === undefined || kind === null) && cells) kind = 'score';

  let result: LibraryPage;
  if (kind === undefined || kind === null) result = { ...common(), kind: 'prose' };
  else if (typeof kind !== 'string' || !(KINDS as readonly string[]).includes(kind)) {
    return { problems: [{ line: lineOf('kind'), message: `the kind ${JSON.stringify(fm.kind)} is none of ${KINDS.join(', ')}` }] };
  } else if (kind === 'repository' && (format === FORMATS[0] || format === FORMATS[1])) {
    return { problems: [{ line: lineOf('kind'), message: `a repository is a kind of ${FORMATS[2]}; this library is in ${format}, upgrade it first` }] };
  } else if (kind === 'setup' && !formatAtLeast(format, 'cell-universe/4')) {
    return { problems: [{ line: lineOf('kind'), message: `a setup is a kind of ${FORMATS[3]}; this library is in ${format}, upgrade it first` }] };
  } else if (kind === 'setup') {
    const end = (key: string, v: YamlValue | undefined, at: number): string | undefined => {
      if (v === COMPUTER) return COMPUTER;
      const page = typeof v === 'string' ? linkedPage(v) : undefined;
      if (page === undefined) problems.push({ line: at, message: `a route's \`${key}\` is ${JSON.stringify(v ?? null)}: a device's page, linked, or \`${COMPUTER}\`` });
      return page;
    };
    const routes: Route[] = [];
    const list = fm.routes;
    if (list !== undefined && list !== null && !Array.isArray(list)) bad('routes', '`routes` is a list, each a map: `from`, `to`, `signal`');
    for (const r of Array.isArray(list) ? list : []) {
      const at = lineOf('routes');
      if (typeof r !== 'object' || r === null || Array.isArray(r)) {
        problems.push({ line: at, message: 'a route is a map: `from`, `to`, `signal`' });
        continue;
      }
      const from = end('from', r.from, at);
      const to = end('to', r.to, at);
      // a signal this reader doesn't know (a later version's DMX, OSC) is passed by, so the setup still reads
      if (from !== undefined && to !== undefined) routes.push(...(routeV14(r) ?? []));
    }
    // version 15's cables, each the routes its plugs make (decision 209); read in any version, as the keys of a setup are
    const cables = fm.cables;
    if (cables !== undefined && cables !== null && !Array.isArray(cables)) bad('cables', '`cables` is a list, each a map: `from`, `to`, `signal`');
    for (const c of Array.isArray(cables) ? cables : []) {
      const made = cableRoutes(c);
      if (typeof made === 'string') problems.push({ line: lineOf('cables'), message: made });
      else routes.push(...made);
    }
    // where the nodes stand: kept by the person, a convenience, so a place that can't be read is passed by, not a problem
    const places: Place[] = [];
    for (const p of Array.isArray(fm.places) ? fm.places : []) {
      if (typeof p !== 'object' || p === null || Array.isArray(p) || typeof p.x !== 'number' || typeof p.y !== 'number') continue;
      const node = p.node === COMPUTER ? COMPUTER : typeof p.node === 'string' ? linkedPage(p.node) : undefined;
      if (node !== undefined) places.push({ node, x: p.x, y: p.y });
    }
    // the mode each jack is used in: chosen by the person, so one that can't be read is passed by, as a place is
    const modes: JackMode[] = [];
    for (const m of Array.isArray(fm.modes) ? fm.modes : []) {
      if (typeof m !== 'object' || m === null || Array.isArray(m) || typeof m.jack !== 'string' || typeof m.mode !== 'string') continue;
      const device = typeof m.device === 'string' ? linkedPage(m.device) : undefined;
      if (device !== undefined) modes.push({ device, jack: m.jack, mode: m.mode });
    }
    // what each device loads: chosen by the person, so an entry that can't be read is passed by, as a mode is
    const loads: Load[] = [];
    for (const l of Array.isArray(fm.loads) ? fm.loads : []) {
      if (typeof l !== 'object' || l === null || Array.isArray(l)) continue;
      const device = typeof l.device === 'string' ? linkedPage(l.device) : undefined;
      const slot = typeof l.slot === 'number' && Number.isInteger(l.slot) && l.slot >= 0 ? l.slot : undefined;
      const preset = typeof l.preset === 'string' ? linkedPage(l.preset) : undefined;
      const part = typeof l.part === 'string' && l.part ? l.part : undefined;
      if (device !== undefined && (slot !== undefined || preset !== undefined)) loads.push({ device, ...defined({ part, slot, preset }) });
    }
    // whose clock it runs on: the person's choice, so a clock that can't be read is passed by, as a mode is
    const clock = setupClockOf(fm.clock, linkedPage);
    // where this computer passes what is played: a crossing that can't be read is passed by, as a mode is
    // version 8 keeps them as its live parts (decision 184), each a chain, a chain kept as a page followed by `readLibrary`;
    // version 7's crossings still read beside them, and version 7 reads version 8's, as the app writes 8 before an upgrade
    const seven = formatAtLeast(format, 'cell-universe/7');
    const parts = seven ? partsOf(fm.parts, linkedPage) : [];
    const mix = seven ? mixOf(fm.mix, linkedPage) : undefined;
    const made = crossingsOf(parts);
    const patch = [...made, ...setupPatchOf(fm.patch, linkedPage).filter((r) => !made.some((x) => x.from === r.from && x.to === r.to))];
    // which controls turn which knobs: the person's, so a control that can't be read is passed by, as a mode is
    const controls = setupControlsOf(fm.controls, linkedPage);
    // its layer, its absences and its ranges (decision 168): the person's, each passed by where it can't be read
    const base = typeof fm.base === 'string' ? linkedPage(fm.base) : undefined;
    const layers = [...new Set([...(base !== undefined ? [base] : []), ...(Array.isArray(fm.stage) ? links('stage') : []), ...(Array.isArray(fm.layers) ? links('layers') : [])])];
    const absent = setupAbsentOf(fm.absent, linkedPage);
    const ranges = setupRangesOf(fm.ranges, linkedPage);
    // the values it sets on other pages (decisions 201 and 210): passed by where they can't be read
    const set = changesOfSet(fm.set, fm.was);
    const changes = [...setupChangesOf(fm.changes, linkedPage).filter((c) => !set.some((x) => x.page === c.page && x.path === c.path)), ...set];
    result = {
      ...common(),
      kind,
      devices: links('devices'),
      routes,
      ...(places.length ? { places } : {}),
      ...(modes.length ? { modes } : {}),
      ...(loads.length ? { loads } : {}),
      ...(clock ? { clock } : {}),
      ...(patch.length ? { patch } : {}),
      ...(parts.length ? { parts } : {}),
      ...(mix ? { mix } : {}),
      ...(controls.length ? { controls } : {}),
      ...(layers.length ? { layers } : {}),
      ...(absent.length ? { absent } : {}),
      ...(ranges.length ? { ranges } : {}),
      ...(changes.length ? { changes } : {}),
    };
  } else if (kind === 'chain' || kind === 'play') {
    // version 7 reads them too: the app writes version 8's pages before a library is upgraded (decision 184)
    if (!formatAtLeast(format, 'cell-universe/7'))
      return { problems: [{ line: lineOf('kind'), message: `a ${kind} is a kind of cell-universe/8; this library is in ${format}, upgrade it first` }] };
    const setup = kind === 'play' && typeof fm.setup === 'string' ? linkedPage(fm.setup) : undefined;
    const { set } = setOf(kind === 'play' ? fm.set : undefined);
    result = { ...common(), kind, ...(setup ? { setup } : {}), ...(set.length ? { set } : {}) };
  } else if (kind === 'layer') {
    // version 15 reads one too: nothing writes them before version 16 (decision 210)
    if (!formatAtLeast(format, 'cell-universe/15'))
      return { problems: [{ line: lineOf('kind'), message: `a layer is a kind of cell-universe/16; this library is in ${format}, upgrade it first` }] };
    if (fm.set !== undefined && fm.set !== null && (typeof fm.set !== 'object' || Array.isArray(fm.set)))
      bad('set', '`set` is a map of values by address (`"[[devices/l6max]].level-1": 96`)');
    const { set, unread } = setOf(fm.set);
    for (const k of unread) bad('set', `\`set\` holds ${JSON.stringify(k)}: a value is set at an address, \`"[[devices/l6max]].level-1"\``);
    result = { ...common(), kind, set };
  } else if (kind === 'repository') {
    const mode = text('mode') ?? 'remote';
    if (!(REPOSITORY_MODES as readonly string[]).includes(mode)) bad('mode', `\`mode\` is ${JSON.stringify(mode)}: one of ${REPOSITORY_MODES.join(', ')}`);
    const access = text('access') ?? 'read';
    if (!(ACCESS as readonly string[]).includes(access)) bad('access', `\`access\` is ${JSON.stringify(access)}: \`read\` or \`write\``);
    const scope = text('scope');
    const paths = [...words('editable'), ...(scope !== undefined ? [scope] : [])];
    for (const w of paths)
      if (w.startsWith('/') || w.split('/').some((s) => s === '..' || s === '.'))
        bad(w === scope ? 'scope' : 'editable', `${JSON.stringify(w)} is not a path inside the library or the repository`);
    const lists = fm.lists === undefined ? undefined : words('lists');
    for (const k of lists ?? []) if (!(KINDS as readonly string[]).includes(k)) bad('lists', `\`lists\` names ${JSON.stringify(k)}: none of ${KINDS.join(', ')}`);
    for (const key of Object.keys(fm))
      if ((CREDENTIAL_KEYS as readonly string[]).includes(key.toLowerCase().replace(/[-_]/g, '')))
        bad(key, `\`${key}\` looks like a credential: those are kept in the browser, never in a page (decision 040)`);
    result = {
      ...common(),
      kind,
      adapter: text('adapter', true) ?? '',
      mode: mode as RepositoryMode,
      access: access as Access,
      editable: words('editable'),
      ...defined({ address: text('address'), scope }),
      ...(lists !== undefined ? { lists: lists.filter((k) => (KINDS as readonly string[]).includes(k)) } : {}),
    };
  } else if (kind === 'device') {
    const firmware = text('firmware');
    if (firmware !== undefined && !/^[a-z0-9][a-z0-9.-]*@[^\s@]+$/i.test(firmware))
      bad('firmware', `\`firmware\` is ${JSON.stringify(firmware)}: a release is \`<line>@<version>\`, as \`novation-circuit-tracks@1.2\``);
    const said = words('roles');
    const roles = DEVICE_ROLES.filter((r) => said.includes(r));
    const midi = deviceMidiOf(fm.midi);
    result = {
      ...common(),
      kind,
      driver: text('driver', true) ?? '',
      ...defined({ port: text('port'), audio: text('audio'), firmware }),
      ...(roles.length ? { roles } : {}),
      ...(midi ? { midi } : {}),
    };
  } else if (kind === 'crate') {
    const order = (CRATE_ORDERS as readonly unknown[]).includes(fm.order) ? (fm.order as CrateOrder) : undefined;
    result = { ...common(), kind, members: links('members', true), ...defined({ order }) };
  } else if (kind === 'bundle') {
    const device = link('device');
    const taken = time('taken', fm.kind === 'snapshot');
    const until = taken !== undefined ? time('until') : undefined;
    const parameters =
      taken !== undefined && fm.parameters && typeof fm.parameters === 'object' && !Array.isArray(fm.parameters)
        ? Object.fromEntries(Object.entries(fm.parameters as Record<string, unknown>).filter((e): e is [string, number] => typeof e[1] === 'number'))
        : undefined;
    const layout = text('layout') ?? (v1 && fm.kind === 'project' && typeof fm.format === 'string' ? PROJECT_LAYOUTS[fm.format] : undefined);
    result = {
      ...common(),
      ...file(),
      kind,
      slots: slots(fm.slots, lineOf('slots'), problems, (w) => ref('slots', w)),
      placements: placements(fm.placements, lineOf('placements'), problems),
      ...defined({ layout, device, taken, until, parameters, mix: mix(fm.mix, lineOf('mix'), problems, format) }),
    };
  } else {
    const stream = text('stream', kind === 'processor');
    if (stream !== undefined && !(STREAMS as readonly string[]).includes(stream))
      bad('stream', `\`stream\` is ${JSON.stringify(stream)}: a processor takes and gives \`audio\` or \`events\``);
    result = {
      ...common(),
      ...file(),
      kind: kind as ItemKind,
      ...defined({
        engine: text('engine'),
        stream: stream as Stream | undefined,
        rate: whole('rate'),
        channels: whole('channels'),
        bits: whole('bits'),
        frames: whole('frames'),
        cells,
        midi: kind === 'score' ? midiFacts(fm) : undefined,
      }),
      recipe: recipe(fm.recipe, lineOf('recipe'), problems, format),
    };
  }
  return problems.length ? { problems: problems.sort((a, b) => a.line - b.line) } : { page: result };
}

/** A score's MIDI facts as its keys hold them, where all are numbers (the meter a text); else none, and no problem. */
function midiFacts(fm: Frontmatter): MidiFacts | undefined {
  const n = (k: string) => (typeof fm[k] === 'number' && Number.isFinite(fm[k]) && (fm[k] as number) >= 0 ? (fm[k] as number) : undefined);
  const [tracks, notes, seconds, tempo, ppq] = [n('tracks'), n('notes'), n('seconds'), n('tempo'), n('ppq')];
  if (tracks === undefined || notes === undefined || seconds === undefined || tempo === undefined || ppq === undefined) return undefined;
  return { tracks, notes, seconds, tempo, ppq, ...(typeof fm.meter === 'string' ? { meter: fm.meter } : {}) };
}

function defined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

function recipe(v: YamlValue | undefined, line: number, problems: Problem[], format: FormatVersion): Recipe {
  if (v === undefined || v === null) return {};
  if (typeof v !== 'object' || Array.isArray(v)) {
    problems.push({ line, message: '`recipe` is a map of edits (`start: 1200`, `gain: -3`)' });
    return {};
  }
  const out: { [key: string]: number | boolean | Effect | Curve | EnvelopePoint[] | ChannelPick } = {};
  for (const [key, value] of Object.entries(v as { readonly [key: string]: YamlValue })) {
    const row = RECIPE[key];
    const want = row?.is;
    if (!row) problems.push({ line, message: `the recipe's \`${key}\` is no edit: ${Object.keys(RECIPE).join(', ')}` });
    else if (!formatAtLeast(format, row.since))
      problems.push({
        line,
        message:
          key === 'effect'
            ? `a recipe's effect is ${row.since}'s; this library is in ${format}, upgrade it first`
            : `a recipe's \`${key}\` is ${row.since}'s; this library is in ${format}, upgrade it first`,
      });
    else if (want === 'channels') {
      const c = channelPick(value);
      if (c) out.channels = c;
      else
        problems.push({
          line,
          message: `the recipe's \`channels\` is ${JSON.stringify(value)}: \`mono\`, \`left\`, \`right\`, or a list of channels by number from 1 to ${MOST_CHANNELS} (\`[5, 6]\`)`,
        });
    } else if (want === 'pan') {
      if (typeof value === 'number' && value >= -1 && value <= 1) out.pan = value;
      else problems.push({ line, message: `the recipe's \`pan\` is ${JSON.stringify(value)}, not a number from -1 (left) to 1 (right)` });
    } else if (want === 'curve') {
      if (typeof value === 'string' && (CURVES as readonly string[]).includes(value)) out[key] = value as Curve;
      else problems.push({ line, message: `the recipe's \`${key}\` is ${JSON.stringify(value)}, not one of ${CURVES.join(', ')}` });
    } else if (want === 'envelope') {
      const e = envelope(value, line, problems);
      if (e) out.envelope = e;
    } else if (want === 'effect') {
      const e = effect(value, line, problems);
      if (e) out.effect = e;
    } else if (want === 'boolean' ? typeof value !== 'boolean' : typeof value !== 'number' || (want === 'frames' && (!Number.isInteger(value) || value < 0)))
      problems.push({ line, message: `the recipe's \`${key}\` is ${JSON.stringify(value)}, not ${want === 'frames' ? 'a whole number of frames' : `a ${want}`}` });
    else out[key] = value as number | boolean;
  }
  if (typeof out.start === 'number' && typeof out.end === 'number' && out.end <= out.start)
    problems.push({ line, message: `the recipe ends at frame ${out.end}, not after its start, ${out.start}` });
  if (out.pan !== undefined && out.channels !== 'mono') problems.push({ line, message: "the recipe's `pan` is where a fold listens: it goes with `channels: mono`" });
  return out;
}

/** A recipe's `channels` read: a word, or channels by number from 1, none twice. */
function channelPick(v: YamlValue): ChannelPick | undefined {
  if (v === 'mono' || v === 'left' || v === 'right') return v;
  if (!Array.isArray(v) || !v.length || v.length > MOST_CHANNELS) return undefined;
  const ns = v as readonly YamlValue[];
  if (!ns.every((n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= MOST_CHANNELS)) return undefined;
  return new Set(ns).size === ns.length ? ns : undefined;
}

function slots(v: YamlValue | undefined, line: number, problems: Problem[], ref: (w: string) => string | undefined): Slots {
  if (v === undefined || v === null) return {};
  if (typeof v !== 'object' || Array.isArray(v)) {
    problems.push({ line, message: '`slots` is a map of lists (`samples: ["[[recordings/kick]]", null]`), a page per slot, `null` an empty one' });
    return {};
  }
  const out: { [what: string]: (string | null)[] } = {};
  for (const [what, list] of Object.entries(v as { readonly [key: string]: YamlValue })) {
    if (!Array.isArray(list) || !list.every((n) => n === null || typeof n === 'string'))
      problems.push({ line, message: `the slots of \`${what}\` are not a list of links and \`null\`` });
    else out[what] = (list as readonly (string | null)[]).map((n) => (n === null ? null : (ref(n) ?? null)));
  }
  return out;
}

function placements(v: YamlValue | undefined, line: number, problems: Problem[]): readonly Placement[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) {
    problems.push({ line, message: '`placements` is a list, each a map with a `slot`' });
    return [];
  }
  const out: Placement[] = [];
  (v as readonly YamlValue[]).forEach((p, i) => {
    const m = typeof p === 'object' && p !== null && !Array.isArray(p) ? (p as { readonly [key: string]: YamlValue }) : undefined;
    const slot = m?.slot;
    if (!m || (typeof slot !== 'string' && typeof slot !== 'number')) {
      problems.push({ line, message: `placement ${i + 1} has no \`slot\`: each is a map with the device's address, \`slot: "017"\`` });
      return;
    }
    const item = m.item,
      name = m.name,
      crc = m.crc;
    out.push({
      slot: String(slot),
      ...(typeof item === 'string' ? { item } : {}),
      ...(typeof name === 'string' ? { name } : {}),
      ...(typeof crc === 'string' || typeof crc === 'number' ? { crc: String(crc) } : {}),
    });
  });
  return out;
}

/** An effect as one word, its parameters in a fixed order. */
export const effectKey = (e: Effect): string =>
  Object.keys(e)
    .sort()
    .map((k) => `${k}:${e[k]}`)
    .join(';');

/** A recipe as one line, its edits in a fixed order: two recipes that do the same are the same line. */
export const recipeKey = (recipe: Recipe): string =>
  Object.keys(recipe)
    .sort()
    .map(
      (k) =>
        `${k}=${k === 'effect' ? effectKey(recipe.effect ?? {}) : k === 'envelope' ? (recipe.envelope ?? []).map((p) => `${p.at}:${p.db}:${p.curve ?? 'linear'}`).join(';') : k === 'channels' ? JSON.stringify(recipe.channels).replace(/,/g, ' ') : String(recipe[k as keyof Recipe])}`,
    )
    .join(',');

/** A recipe's envelope read: points of a frame and a gain, in order of their frames, each its curve where it has one. */
function envelope(v: YamlValue | undefined, line: number, problems: Problem[]): EnvelopePoint[] | undefined {
  const say = () => problems.push({ line, message: "the recipe's `envelope` is a list of points (`- { at: 4800, db: -6, curve: exp }`), in order of `at`" });
  if (!Array.isArray(v)) return (say(), undefined);
  const out: EnvelopePoint[] = [];
  for (const p of v) {
    if (typeof p !== 'object' || p === null || Array.isArray(p)) return (say(), undefined);
    const { at, db, curve } = p as { readonly [key: string]: YamlValue };
    if (typeof at !== 'number' || !Number.isInteger(at) || at < 0 || typeof db !== 'number' || !Number.isFinite(db) || db > 24 || db < -120) return (say(), undefined);
    if (curve !== undefined && !(typeof curve === 'string' && (CURVES as readonly string[]).includes(curve))) return (say(), undefined);
    if (out.length && at < out[out.length - 1]!.at) return (say(), undefined);
    out.push({ at, db, ...(curve !== undefined && curve !== 'linear' ? { curve: curve as Curve } : {}) });
  }
  return out.length ? out : undefined;
}

/** A bundle's mix read: its gain and one entry per track, each a gain, a pan from −1 to 1, muted or soloed. */
function mix(v: YamlValue | undefined, line: number, problems: Problem[], format: FormatVersion): Mix | undefined {
  if (v === undefined || v === null) return undefined;
  if (!formatAtLeast(format, 'cell-universe/6')) {
    problems.push({ line, message: `a bundle's \`mix\` is cell-universe/6's; this library is in ${format}, upgrade it first` });
    return undefined;
  }
  const say = (m: string) => (problems.push({ line, message: m }), undefined);
  if (typeof v !== 'object' || Array.isArray(v)) return say('`mix` is a map: `gain` (dB) and `tracks`, one `{ gain, pan, mute, solo }` per track');
  const { gain, tracks } = v as { readonly [key: string]: YamlValue };
  if (gain !== undefined && (typeof gain !== 'number' || !Number.isFinite(gain))) return say("the mix's `gain` is a number of dB");
  if (!Array.isArray(tracks)) return say("the mix's `tracks` is a list, one `{ gain, pan, mute, solo }` per track");
  const out: MixTrack[] = [];
  for (const t of tracks) {
    if (t === null) {
      out.push({});
      continue;
    }
    if (typeof t !== 'object' || Array.isArray(t)) return say("each of the mix's tracks is a map: `gain`, `pan`, `mute`, `solo`");
    const { gain: g, pan, mute, solo } = t as { readonly [key: string]: YamlValue };
    if (g !== undefined && (typeof g !== 'number' || !Number.isFinite(g))) return say("a track's `gain` is a number of dB");
    if (pan !== undefined && (typeof pan !== 'number' || pan < -1 || pan > 1)) return say("a track's `pan` is a number from -1 (left) to 1 (right)");
    if ((mute !== undefined && typeof mute !== 'boolean') || (solo !== undefined && typeof solo !== 'boolean')) return say("a track's `mute` and `solo` are true or false");
    out.push(defined({ gain: g as number | undefined, pan: pan as number | undefined, mute: mute as boolean | undefined, solo: solo as boolean | undefined }));
  }
  return { ...(gain !== undefined ? { gain: gain as number } : {}), tracks: out };
}

/** A recipe's effect read: a map of cells' voice parameters, each a number in its range; none when empty. */
function effect(v: YamlValue | undefined, line: number, problems: Problem[]): Effect | undefined {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) {
    problems.push({ line, message: "the recipe's `effect` is a map of cells' voice parameters (`lpf: 800`, `room: 0.4`)" });
    return undefined;
  }
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(v as { readonly [key: string]: YamlValue })) {
    const p = EFFECTS.find((e) => e.key === key);
    if (!p) problems.push({ line, message: `the effect's \`${key}\` is none of ${EFFECTS.map((e) => e.key).join(', ')}` });
    else if (typeof value !== 'number' || !Number.isFinite(value) || value < p.min || value > p.max)
      problems.push({ line, message: `the effect's \`${key}\` is ${JSON.stringify(value)}, not a number from ${p.min} to ${p.max}` });
    else out[key] = value;
  }
  return Object.keys(out).length ? out : undefined;
}

/** A problem in a library, naming its page and line. */
export interface LibraryProblem extends Problem {
  readonly page: string;
}

/** A library read: its name, its format, every page by name, the items kept more than once, and every problem. */
export interface Library {
  readonly name?: string;
  /** The format its page names: every version in `FORMATS` is read, and `migrateLibrary` writes any as the current one. */
  readonly format?: FormatVersion;
  readonly pages: ReadonlyMap<string, LibraryPage>;
  /** Items kept on more than one page, by their hash (and recipe, where they have one), with those pages' names: one item, kept twice. */
  readonly duplicates: ReadonlyMap<string, readonly string[]>;
  readonly problems: readonly LibraryProblem[];
}

/** The pages a page links to, by the key that links them. */
export function linksOf(page: LibraryPage): { readonly key: string; readonly page: string }[] {
  const out: { key: string; page: string }[] = [];
  if (page.source && 'page' in page.source) out.push({ key: 'source', page: page.source.page });
  if (page.kind === 'crate') for (const m of page.members) out.push({ key: 'members', page: m });
  if (page.kind === 'setup') {
    const ends = new Set([...page.devices, ...page.routes.flatMap((r) => [r.from, r.to])].filter((p) => !isHost(p)));
    for (const d of ends) out.push({ key: 'devices', page: d });
    for (const a of page.absent ?? []) if ('device' in a && !ends.has(a.device)) out.push({ key: 'absent', page: a.device });
    for (const p of new Set((page.ranges ?? []).flatMap((r) => r.between ?? []))) out.push({ key: 'ranges', page: p });
    for (const p of new Set((page.changes ?? []).map((c) => c.page))) out.push({ key: page.meta.set ? 'set' : 'changes', page: p });
    // (each under the key its page writes it by: version 15's `base` and `stage`, version 16's `layers`)
    const linksIn = (key: string, p: string) => [page.meta[key]].flat().some((l) => typeof l === 'string' && linkedPage(l) === p);
    for (const p of page.layers ?? []) out.push({ key: ['base', 'stage'].find((k) => linksIn(k, p)) ?? 'layers', page: p });
  }
  if (page.kind === 'play') for (const p of new Set((page.set ?? []).map((s) => s.page))) out.push({ key: 'set', page: p });
  if (page.kind === 'layer') {
    for (const p of new Set(page.set.map((s) => s.page))) out.push({ key: 'set', page: p });
    // (an audition's: the score it is heard over, and its accompaniment's)
    const beside = page.meta.with as { readonly score?: unknown } | null | undefined;
    for (const [key, v] of [
      ['over', page.meta.over],
      ['with', beside?.score],
    ] as const) {
      const to = typeof v === 'string' ? linkedPage(v) : undefined;
      if (to) out.push({ key, page: to });
    }
  }
  // a check's capture kept with its owner (decision 111): its setup's or its device's
  if (page.kind === 'data')
    for (const key of ['setup', 'device'] as const) {
      const v = page.meta[key];
      const to = typeof v === 'string' ? linkedPage(v) : undefined;
      if (to) out.push({ key, page: to });
    }
  if (page.kind === 'bundle') {
    if (page.device) out.push({ key: 'device', page: page.device });
    for (const m of slotted(page.slots)) out.push({ key: 'slots', page: m });
  }
  return out;
}

/**
 * A library read from its pages' texts by path, and the paths of its other files (the attachments). Every page is read
 * in the format the library's page names; a page with problems is left out of `pages` and its problems listed. Every
 * link must name a page, and an attachment must be a file beside its page.
 */
export function readLibrary(texts: Readonly<Record<string, string>>, files: readonly string[] = []): Library {
  const problems: LibraryProblem[] = [];
  const pages = new Map<string, LibraryPage>();
  let libraryName: string | undefined;
  let libraryFormat: FormatVersion | undefined;
  const root = texts[`${LIBRARY_PAGE}.md`];
  if (root === undefined) problems.push({ page: LIBRARY_PAGE, line: 1, message: `no ${LIBRARY_PAGE}.md: a library's root holds its page, \`format: ${FORMAT}\`` });
  else {
    const read = readLibraryPage(root);
    if ('problems' in read) {
      for (const p of read.problems) problems.push({ page: LIBRARY_PAGE, ...p });
      return { pages, duplicates: new Map(), problems };
    }
    libraryName = read.name;
    libraryFormat = read.format;
  }

  for (const [path, text] of Object.entries(texts)) {
    const name = pageName(path);
    if (typeof name !== 'string') {
      problems.push({ page: path, line: 1, message: name.problem });
      continue;
    }
    if (name === LIBRARY_PAGE) continue;
    const read = readEntry(name, text, libraryFormat ?? FORMAT);
    if ('problems' in read) for (const p of read.problems) problems.push({ page: name, ...p });
    else pages.set(name, read.page);
  }

  // a setup's part that names a chain kept as a page is read with that page (decision 184)
  const chainPage = (n: string) => {
    const c = pages.get(n);
    return c?.kind === 'chain' ? c.meta : undefined;
  };
  for (const page of [...pages.values()]) {
    if (page.kind !== 'setup' || !page.parts || !JSON.stringify(page.meta.parts ?? null).includes('"chain":"[[')) continue;
    const parts = partsOf(page.meta.parts, linkedPage, chainPage);
    const made = crossingsOf(parts);
    const patch = [...made, ...setupPatchOf(page.meta.patch, linkedPage).filter((r) => !made.some((x) => x.from === r.from && x.to === r.to))];
    pages.set(page.name, { ...page, parts, ...(patch.length ? { patch } : {}) });
  }
  const fileSet = new Set(files.map((f) => f.replace(/\\/g, '/')));
  const byHash = new Map<string, string[]>();
  // a page of a remote repository is the repository's to hold, named under its page (decision 040)
  const remote = [...pages.values()].filter((p) => p.kind === 'repository' && p.mode === 'remote').map((p) => `${p.name}/`);
  for (const page of pages.values()) {
    if ((isItem(page) || page.kind === 'bundle') && page.attachment) {
      if (!fileSet.has(folderOf(page.name) + page.attachment))
        problems.push({ page: page.name, line: lineOfKey(texts, page.name, 'attachment'), message: `the attachment ${page.attachment} is not beside the page` });
      // one file with one recipe is one item: an edit, the same file with a recipe of its own, is another (decision 019)
      const key = page.hash && isItem(page) && Object.keys(page.recipe).length ? `${page.hash} ${recipeKey(page.recipe)}` : page.hash;
      if (key) byHash.set(key, [...(byHash.get(key) ?? []), page.name]);
    }
    const said = new Set<string>();
    for (const { key, page: to } of linksOf(page)) {
      if (said.has(`${key} ${to}`) || pages.has(to) || texts[`${to}.md`] !== undefined || remote.some((r) => to.startsWith(r))) continue;
      said.add(`${key} ${to}`);
      problems.push({ page: page.name, line: lineOfKey(texts, page.name, key), message: `\`${key}\` names ${to}, which is no page of the library` });
    }
  }
  const duplicates = new Map([...byHash].filter(([, names]) => names.length > 1));
  return { ...(libraryName !== undefined ? { name: libraryName } : {}), ...(libraryFormat ? { format: libraryFormat } : {}), pages, duplicates, problems };
}

function lineOfKey(texts: Readonly<Record<string, string>>, name: string, key: string): number {
  const text = texts[`${name}.md`];
  if (text === undefined) return 1;
  const page = readPage(text);
  return 'problems' in page ? 1 : (page.lines[key] ?? 1);
}

/**
 * A page's text with one frontmatter key's line rewritten (`value` gives the new value from the old, or undefined to
 * leave it), every other line as it was; or with the key added before the closing `---` when the page lacks it and
 * `add` is given. Undefined when nothing changes.
 */
export function rewrite(text: string, key: string, value: (old: string) => string | undefined, to = key, add?: string): string | undefined {
  const page = readPage(text);
  if ('problems' in page) return undefined;
  const line = page.lines[key];
  const old = page.frontmatter[key];
  const { lines, close, join } = pageLines(text);
  if (line === undefined && add !== undefined && lines[0] === '---') {
    if (close < 0) return undefined;
    lines.splice(close, 0, `${to}: ${add}`);
    return join(lines);
  }
  if (line === undefined || typeof old !== 'string') return undefined;
  const next = value(old);
  if (next === undefined) return undefined;
  lines[line - 1] = `${to}: ${next}`;
  return join(lines);
}

/** A YAML scalar written as the subset writes it: plain when it reads back the same, else quoted. */
const scalar = (v: string): string => writeYaml({ v }).slice(3, -1);

/**
 * A library of an earlier version written as the current one (`FORMAT`), each page by the fewest lines (decision 012, section 6): its page's format,
 * and `name` its `title`; a kind of version 1's its name in version 2 (a set with slots a bundle, without a crate; a
 * project a bundle with its layout); a config's `scheme` its `format`; `created` `added`; a page's plain name where a link
 * belongs its wiki link. A library of version 2, 3 or 4 changes only its page's `format`. A jack is written by `jacksOf`
 * and a place a setup sets in a play by `placeOf`, which the app knows. The files to write; none for a library already current.
 */
export function migrateLibrary(texts: Readonly<Record<string, string>>, jacksOf?: JacksOf, placeOf?: (page: string, path: string) => string): { path: string; data: string }[] {
  const root = texts[`${LIBRARY_PAGE}.md`];
  if (root !== undefined) {
    const read = readLibraryPage(root);
    if (!('problems' in read) && read.format === FORMAT) return [];
    // versions 2 to 6 are version 7 without the repository's kind, the setup's, a recipe's effect, its curves and envelope, a mix, or a recipe's channels: only the library's page changes
    if (!('problems' in read) && read.format !== FORMATS[0]) {
      const data = rewrite(root, 'format', () => FORMAT);
      if (data === undefined) return [];
      // (version 8's pages from version 7's, then version 9's from those: a file written twice is written as the last wrote it)
      const v8 = formatAtLeast(read.format, 'cell-universe/8') ? [] : toVersion8(texts);
      const v9 = formatAtLeast(read.format, 'cell-universe/9') ? [] : toVersion9({ ...texts, ...Object.fromEntries(v8.map((f) => [f.path, f.data])) });
      // (the pages of versions 11 to 14 are version 10's; version 15 writes a setup's cables, version 16 layers; version 17 changes none)
      const v10 = formatAtLeast(read.format, 'cell-universe/10') ? [] : toVersion10({ ...texts, ...Object.fromEntries([...v8, ...v9].map((f) => [f.path, f.data])) });
      const files = new Map([...v8, ...v9, ...v10].map((f) => [f.path, f.data]));
      const now = () => ({ ...texts, ...Object.fromEntries(files) });
      const keep = (more: readonly { path: string; data: string }[]) => more.forEach((f) => files.set(f.path, f.data));
      if (!formatAtLeast(read.format, 'cell-universe/15')) keep(toVersion15(now(), jacksOf));
      // (each of version 16's parts over what the one before wrote, decision 210)
      if (!formatAtLeast(read.format, 'cell-universe/16'))
        for (const part of [presetsAsLayers, (t: Readonly<Record<string, string>>) => setupsAsLayers(t, placeOf), auditionsAsPages, playsAsLayers]) keep(part(now()));
      return [{ path: `${LIBRARY_PAGE}.md`, data }, ...[...files].map(([path, d]) => ({ path, data: d }))];
    }
  }
  const isPage = (name: string) => texts[`${name}.md`] !== undefined;
  const asLink = (v: string) => (linkedPage(v) !== undefined ? v : linkTo(v));
  const out: { path: string; data: string }[] = [];
  for (const [path, text] of Object.entries(texts)) {
    const page = readPage(text);
    if ('problems' in page) continue;
    const fm = page.frontmatter;
    let data = text;
    const edit = (key: string, value: (old: string) => string | undefined, to = key, add?: string) => {
      data = rewrite(data, key, value, to, add) ?? data;
    };
    if (path === `${LIBRARY_PAGE}.md`) {
      edit('format', (f) => (f === FORMATS[0] ? FORMAT : undefined));
      if (fm.title === undefined) edit('name', scalar, 'title');
    } else {
      const kind = typeof fm.kind === 'string' ? fm.kind : undefined;
      if (kind && V1_KINDS[kind]) edit('kind', () => (kind === 'set' && fm.slots === undefined ? 'crate' : V1_KINDS[kind]));
      if (kind === 'config' && fm.format === undefined) edit('scheme', scalar, 'format');
      if (kind === 'project' && fm.layout === undefined && typeof fm.format === 'string' && PROJECT_LAYOUTS[fm.format])
        edit('layout', () => undefined, 'layout', PROJECT_LAYOUTS[fm.format]);
      if (fm.added === undefined) edit('created', scalar, 'added');
      edit('device', (d) => (linkedPage(d) === undefined ? scalar(linkTo(d)) : undefined));
      edit('source', (s) => (linkedPage(s) === undefined && isPage(s) ? scalar(linkTo(s)) : undefined));
      // A list of links is written whole, as the subset writes it.
      const lists: { [key: string]: YamlValue } = {};
      if (Array.isArray(fm.members) && fm.members.some((m) => typeof m === 'string' && linkedPage(m) === undefined))
        lists.members = fm.members.map((m) => (typeof m === 'string' ? asLink(m) : m));
      if (fm.slots && typeof fm.slots === 'object' && !Array.isArray(fm.slots)) {
        const s = fm.slots as { readonly [key: string]: YamlValue };
        if (Object.values(s).some((l) => Array.isArray(l) && l.some((m) => typeof m === 'string' && linkedPage(m) === undefined)))
          lists.slots = Object.fromEntries(Object.entries(s).map(([k, l]) => [k, Array.isArray(l) ? l.map((m) => (typeof m === 'string' ? asLink(m) : m)) : l]));
      }
      if (Object.keys(lists).length) {
        const now = readPage(data);
        if (!('problems' in now)) data = writePage({ ...now, frontmatter: { ...now.frontmatter, ...lists } });
      }
    }
    if (data !== text) out.push({ path, data });
  }
  return out;
}

/**
 * Version 14's setups as version 15 writes them (decision 209): their `routes` their `cables`, each jack by its driver's
 * id where `jacksOf` knows it and by the person's words where not, those of one socket one cable; an absence's `route`
 * a `cable`. A route this reader can't read is kept in `routes`. The files to write.
 */
function toVersion15(texts: Readonly<Record<string, string>>, jacksOf?: JacksOf): { path: string; data: string }[] {
  const out: { path: string; data: string }[] = [];
  for (const [path, text] of Object.entries(texts)) {
    const page = readPage(text);
    if ('problems' in page) continue;
    const fm = page.frontmatter;
    const isAbsentRoute = (a: YamlValue) => typeof a === 'object' && a !== null && !Array.isArray(a) && 'route' in a;
    if (fm.kind !== 'setup' || (!Array.isArray(fm.routes) && !(Array.isArray(fm.absent) && fm.absent.some(isAbsentRoute)))) continue;
    const next: { [key: string]: YamlValue } = {};
    for (const [k, v] of Object.entries(fm)) {
      if (k === 'routes' && Array.isArray(v)) {
        const unread = v.filter((r) => !routeV14(r));
        next.cables = [
          ...cablesYaml(
            v.flatMap((r) => routeV14(r) ?? []),
            jacksOf,
          ),
          ...(Array.isArray(fm.cables) ? fm.cables : []),
        ];
        if (unread.length) next.routes = unread;
      } else if (k === 'cables' && Array.isArray(fm.routes)) continue;
      else if (k === 'absent' && Array.isArray(v))
        next.absent = v.map((a) => (isAbsentRoute(a) ? Object.fromEntries(Object.entries(a as object).map(([x, y]) => [x === 'route' ? 'cable' : x, y as YamlValue])) : a));
      else next[k] = v;
    }
    out.push({ path, data: writePage({ ...page, frontmatter: next }) });
  }
  return out;
}

/**
 * Version 7's pages as version 8 writes them (decision 184): a performance (a processor of engine `perform`) a play
 * (`playOfV7`), a setup's `patch` its `parts`, each crossing from a device or this computer followed through the
 * processors it reaches; a crossing no source reaches is kept in `patch`, which version 8 passes by. Rewritten in place,
 * so links hold; the files to write.
 */
function toVersion8(texts: Readonly<Record<string, string>>): { path: string; data: string }[] {
  const kinds = new Map<string, { kind?: string; stream?: string; engine?: string }>();
  const read = new Map<string, ReturnType<typeof readPage>>();
  for (const [path, text] of Object.entries(texts)) {
    const page = readPage(text);
    read.set(path, page);
    if ('problems' in page) continue;
    const fm = page.frontmatter;
    const word = (k: string) => (typeof fm[k] === 'string' ? (fm[k] as string) : undefined);
    kinds.set(path.replace(/\.md$/, ''), { kind: word('kind'), stream: word('stream'), engine: word('engine') });
  }
  const isProcessor = (n: string) => kinds.get(n)?.kind === 'processor';
  const isDevice = (n: string) => isHost(n) || kinds.get(n)?.kind === 'device';
  const out: { path: string; data: string }[] = [];
  for (const [path, page] of read) {
    if (!page || 'problems' in page || path === `${LIBRARY_PAGE}.md`) continue;
    const fm = page.frontmatter;
    if (fm.kind === 'processor' && fm.engine === 'perform') {
      out.push({ path, data: writePage({ ...page, frontmatter: playOfV7(fm, linkedPage) }) });
    } else if (fm.kind === 'setup' && fm.patch !== undefined) {
      const patch = setupPatchOf(fm.patch, linkedPage);
      const { parts, stranded } = partsOfCrossings(patch, isProcessor, isDevice);
      const end = (n: string) => (isHost(n) ? COMPUTER : linkTo(n));
      const next: { [key: string]: YamlValue } = {};
      for (const [k, v] of Object.entries(fm)) {
        if (k !== 'patch') next[k] = v;
        else {
          if (parts.length) next.parts = parts.map(partYaml);
          if (stranded.length) next.patch = stranded.map((r) => ({ from: end(r.from), to: linkTo(r.to), channel: typeof r.channel === 'number' ? r.channel : [...r.channel] }));
        }
      }
      out.push({ path, data: writePage({ ...page, frontmatter: next }) });
    }
  }
  return out;
}

/**
 * Version 8's pages as version 9 writes them (decision 186): a play's `transpose` the first of its own event features, an
 * instrument's the last of its chain's, in plays, setups and chains' pages (`pageV9`). Rewritten in place; the files to write.
 */
function toVersion9(texts: Readonly<Record<string, string>>): { path: string; data: string }[] {
  const out: { path: string; data: string }[] = [];
  for (const [path, text] of Object.entries(texts)) {
    if (path === `${LIBRARY_PAGE}.md`) continue;
    const page = readPage(text);
    if ('problems' in page || !['play', 'setup', 'chain'].includes(String(page.frontmatter.kind))) continue;
    const next = pageV9(page.frontmatter);
    if (next) out.push({ path, data: writePage({ ...page, frontmatter: next }) });
  }
  return out;
}

/**
 * Version 9's pages as version 10 writes them (decision 188): a processor page of the arpeggiator or the step sequencer
 * a page of cells, its piece cells' own processor with the page's parameters its controls' starts (`cellsOfEngine`, what
 * the engine played, note for note), its prose kept; every transposition cells' Transpose (`pageV10`). Rewritten in
 * place, so links hold; the files to write.
 */
function toVersion10(texts: Readonly<Record<string, string>>): { path: string; data: string }[] {
  const out: { path: string; data: string }[] = [];
  for (const [path, text] of Object.entries(texts)) {
    if (path === `${LIBRARY_PAGE}.md`) continue;
    const page = readPage(text);
    if ('problems' in page) continue;
    const fm = page.frontmatter;
    if (fm.kind === 'processor' && typeof fm.engine === 'string') {
      const engine = eventEngineOf(fm.engine);
      const cells = engine && cellsOfEngine(engine, parametersOf(engine, fm));
      if (!cells) continue;
      const frontmatter = Object.fromEntries(Object.entries({ ...fm, engine: 'cells', stream: 'events' }).filter(([k]) => k !== 'parameters'));
      const prose = page.body.replace(/^\s+/, '');
      out.push({ path, data: writePiece({ frontmatter, text: cells, prose }) });
      continue;
    }
    if (!['play', 'setup', 'chain'].includes(String(fm.kind))) continue;
    const next = pageV10(fm);
    if (next) out.push({ path, data: writePage({ ...page, frontmatter: next }) });
  }
  return out;
}

/** A setup's `clock` as written (decision 080), or undefined where it can't be read: a leader is needed, followers it can't read are passed by. */
export function setupClockOf(v: unknown, linked: (text: string) => string | undefined): SetupClock | undefined {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return undefined;
  const o = v as Record<string, unknown>;
  const end = (x: unknown) => (x === COMPUTER ? COMPUTER : typeof x === 'string' ? linked(x) : undefined);
  const leader = end(o.leader);
  if (leader === undefined) return undefined;
  const followers = [...new Set((Array.isArray(o.followers) ? o.followers : []).map(end).filter((f): f is string => f !== undefined && f !== leader))];
  const tempo = typeof o.tempo === 'number' && o.tempo >= TEMPO_RANGE.lo && o.tempo <= TEMPO_RANGE.hi ? Math.round(o.tempo * 10) / 10 : undefined;
  return { leader, followers, ...(tempo !== undefined ? { tempo } : {}) };
}

/** A crossing's channel as written: 0 to 16, or a list of 1 to 16 (one is the bare number); undefined where it can't be read. */
export function crossingOf(v: unknown): number | readonly number[] | undefined {
  const ch = (x: unknown) => (typeof x === 'number' && Number.isInteger(x) && x >= 1 && x <= 16 ? x : undefined);
  if (v === 0) return 0;
  if (typeof v === 'number') return ch(v);
  if (!Array.isArray(v)) return undefined;
  const set = [...new Set(v.map(ch).filter((x): x is number => x !== undefined))].sort((a, b) => a - b);
  return set.length === 0 ? undefined : set.length === 1 ? set[0] : set;
}

/**
 * A setup's `patch` as written (decision 095): its crossings that can be read, each from and to an end once. An end is a
 * device, `COMPUTER` (`from` alone), or a page of cells (an instrument or a processor) the crossing passes notes into
 * (decision 133); a crossing with no channel passes each as played (0).
 */
export function setupPatchOf(v: unknown, linked: (text: string) => string | undefined): PatchRoute[] {
  const out: PatchRoute[] = [];
  for (const r of Array.isArray(v) ? v : []) {
    if (typeof r !== 'object' || r === null || Array.isArray(r)) continue;
    const o = r as Record<string, unknown>;
    const from = o.from === COMPUTER ? COMPUTER : typeof o.from === 'string' ? linked(o.from) : undefined;
    const to = typeof o.to === 'string' ? linked(o.to) : undefined;
    const channel = o.channel === undefined ? 0 : crossingOf(o.channel);
    if (from === undefined || to === undefined || channel === undefined || out.some((x) => x.from === from && x.to === to)) continue;
    out.push({ from, to, channel });
  }
  return out;
}

const WORD = /^[A-Za-z]\w*$/;

/**
 * A setup's `controls` as written (decision 129): those that can be read, a control turning one knob and a knob turned by
 * one control, the later of two passed by.
 */
export function setupControlsOf(v: unknown, linked: (text: string) => string | undefined): SetupControl[] {
  const out: SetupControl[] = [];
  for (const r of Array.isArray(v) ? v : []) {
    if (typeof r !== 'object' || r === null || Array.isArray(r)) continue;
    const o = r as Record<string, unknown>;
    const from = typeof o.from === 'string' ? linked(o.from) : undefined;
    // (a slot of the front panel in place of a knob: format 11)
    const slot = typeof o.slot === 'number' && Number.isInteger(o.slot) && o.slot >= 1 && o.slot <= SLOT_MOST ? o.slot : undefined;
    const to = slot !== undefined ? PANEL_TARGET : typeof o.to === 'string' ? linked(o.to) : undefined;
    const { channel, cc, voice } = o;
    const knob = slot !== undefined ? `slot${slot}` : o.knob;
    if (from === undefined || to === undefined) continue;
    if (typeof channel !== 'number' || !Number.isInteger(channel) || channel < 1 || channel > 16) continue;
    if (typeof cc !== 'number' || !Number.isInteger(cc) || cc < 0 || cc > 119) continue;
    if (typeof knob !== 'string' || !WORD.test(knob) || (voice !== undefined && (typeof voice !== 'string' || !WORD.test(voice)))) continue;
    const c: SetupControl = { from, channel, cc, to, ...(voice ? { voice } : {}), knob };
    if (out.some((x) => (x.from === from && x.channel === channel && x.cc === cc) || (controlTarget(x) === controlTarget(c) && x.knob === knob))) continue;
    out.push(c);
  }
  return out;
}

/** A setup's `absent` as written (decision 168): each a device, or a route by its ends and signal; one that can't be read passed by. */
export function setupAbsentOf(v: unknown, linked: (text: string) => string | undefined): SetupAbsence[] {
  const out: SetupAbsence[] = [];
  const end = (x: unknown) => (x === COMPUTER ? COMPUTER : typeof x === 'string' ? linked(x) : undefined);
  for (const a of Array.isArray(v) ? v : []) {
    if (typeof a !== 'object' || a === null || Array.isArray(a)) continue;
    const o = a as Record<string, unknown>;
    const device = typeof o.device === 'string' ? linked(o.device) : undefined;
    if (device !== undefined) {
      if (!out.some((x) => 'device' in x && x.device === device)) out.push({ device });
      continue;
    }
    // (a `cable` from version 15 on, decision 209)
    const said = o.cable ?? o.route;
    const r = typeof said === 'object' && said !== null && !Array.isArray(said) ? (said as Record<string, unknown>) : undefined;
    const from = end(r?.from);
    const to = end(r?.to);
    if (from === undefined || to === undefined || !(SIGNALS as readonly unknown[]).includes(r?.signal)) continue;
    const route = { from, to, signal: r!.signal as Signal };
    if (!out.some((x) => 'route' in x && x.route.from === from && x.route.to === to && x.route.signal === route.signal)) out.push({ route });
  }
  return out;
}

/** What of a page version 14's `changes` said, and how its paths stand in the page: a play's as they are, a mix's under `mix`. */
const CHANGED: Readonly<Record<string, string>> = { 'its stage': '', 'its mix': 'mix.' };

/** A setup's `changes` as versions 14 and 15 write them (decision 201): each a page, what of it, a path and its value; one that can't be read passed by. */
export function setupChangesOf(v: unknown, linked: (text: string) => string | undefined): SetupChange[] {
  const out: SetupChange[] = [];
  for (const a of Array.isArray(v) ? v : []) {
    if (typeof a !== 'object' || a === null || Array.isArray(a)) continue;
    const o = a as Record<string, unknown>;
    const page = typeof o.page === 'string' ? linked(o.page) : undefined;
    const under = typeof o.of === 'string' ? CHANGED[o.of] : undefined;
    if (page === undefined || under === undefined || typeof o.path !== 'string') continue;
    const path = under + o.path;
    if (out.some((x) => x.page === page && x.path === path)) continue;
    out.push({ page, path, ...('value' in o ? { value: o.value } : {}), ...('was' in o ? { was: o.was } : {}) });
  }
  return out;
}

/** The same as versions 14 and 15 write them: a bundle's mix has `tracks` and a `gain`, a play's neither. */
export const setupChangesYaml = (changes: readonly SetupChange[]): YamlValue[] =>
  changes.map((c) => {
    const mix = /^mix\.(tracks|gain)(\.|$)/.test(c.path);
    return {
      page: linkTo(c.page),
      of: mix ? 'its mix' : 'its stage',
      path: mix ? c.path.slice(4) : c.path,
      ...(c.value !== undefined ? { value: c.value as YamlValue } : {}),
      ...(c.was !== undefined ? { was: c.was as YamlValue } : {}),
    };
  });

/** A page's `set` read as changes (decision 210): `null` a value taken away; `was`, by the same addresses, what each was when kept. */
export function changesOfSet(set: unknown, was?: unknown): SetupChange[] {
  const before = new Map(setOf(was).set.map((s) => [valueAddress(s.page, s.at), s.value]));
  return setOf(set).set.map(({ page, at, value }) => {
    const b = before.get(valueAddress(page, at));
    return { page, path: at, ...(value !== null ? { value } : {}), ...(b !== undefined ? { was: b } : {}) };
  });
}

/** Changes as a page's `set`, and its `was` where any is known. */
export function setOfChanges(changes: readonly SetupChange[]): { readonly set: { [key: string]: YamlValue }; readonly was?: { [key: string]: YamlValue } } {
  const was = changes.filter((c) => c.was !== undefined);
  return {
    set: setYaml(changes.map((c) => ({ page: c.page, at: c.path, value: (c.value ?? null) as YamlValue }))),
    ...(was.length ? { was: setYaml(was.map((c) => ({ page: c.page, at: c.path, value: c.was as YamlValue }))) } : {}),
  };
}

/** A setup's `ranges` as written (decision 168, #234): a parameter's `min` and `max`, or two presets `between`; one that can't be read passed by. */
export function setupRangesOf(v: unknown, linked: (text: string) => string | undefined): SetupRange[] {
  const out: SetupRange[] = [];
  const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : undefined);
  for (const a of Array.isArray(v) ? v : []) {
    if (typeof a !== 'object' || a === null || Array.isArray(a)) continue;
    const o = a as Record<string, unknown>;
    const device = typeof o.device === 'string' ? linked(o.device) : undefined;
    const act: RangeAct = (RANGE_ACTS as readonly unknown[]).includes(o.act) ? (o.act as RangeAct) : 'warn';
    if (device === undefined) continue;
    const between = Array.isArray(o.between) && o.between.length === 2 ? o.between.map((x) => (typeof x === 'string' ? linked(x) : undefined)) : undefined;
    if (between?.[0] !== undefined && between[1] !== undefined) {
      if (!out.some((x) => x.device === device && x.between)) out.push({ device, between: [between[0], between[1]], act });
      continue;
    }
    const parameter = typeof o.parameter === 'string' && o.parameter ? o.parameter : undefined;
    let [min, max] = [num(o.min), num(o.max)];
    if (parameter === undefined || (min === undefined && max === undefined)) continue;
    if (min !== undefined && max !== undefined && min > max) [min, max] = [max, min];
    if (!out.some((x) => x.device === device && x.parameter === parameter)) out.push({ device, parameter, ...defined({ min, max }), act });
  }
  return out;
}

const isNote = (x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= 127;

/** A device page's `midi` as written (decision 106); undefined where nothing in it can be read. */
export function deviceMidiOf(v: unknown): DeviceMidi | undefined {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return undefined;
  const o = v as Record<string, unknown>;
  const drums: Record<number, number> = {};
  for (const d of Array.isArray(o.drums) ? o.drums : []) {
    const x = typeof d === 'object' && d !== null && !Array.isArray(d) ? (d as Record<string, unknown>) : {};
    if (isNote(x.gm) && isNote(x.note)) drums[x.gm] = x.note;
  }
  const bend = typeof o.bend === 'number' && Number.isInteger(o.bend) && o.bend >= 1 && o.bend <= 96 ? o.bend : undefined;
  const ch = (x: unknown) => typeof x === 'number' && Number.isInteger(x) && x >= 1 && x <= 16;
  const mpe = Array.isArray(o.mpe) && o.mpe.length === 2 && ch(o.mpe[0]) && ch(o.mpe[1]) && o.mpe[0] <= o.mpe[1] ? ([o.mpe[0], o.mpe[1]] as const) : undefined;
  const latency = typeof o.latency === 'number' && o.latency >= 0 && o.latency <= 1000 ? Math.round(o.latency) : undefined;
  const m: DeviceMidi = { ...(Object.keys(drums).length ? { drums } : {}), ...defined({ bend, mpe, latency }) };
  return Object.keys(m).length ? m : undefined;
}

/** A device's `midi` as its page writes it: undefined where it says nothing, so the key goes. */
export function deviceMidiYaml(m: DeviceMidi | undefined): { [key: string]: number | number[] | { gm: number; note: number }[] } | undefined {
  if (!m) return undefined;
  const out: { [key: string]: number | number[] | { gm: number; note: number }[] } = {};
  if (m.drums && Object.keys(m.drums).length) out.drums = Object.entries(m.drums).map(([gm, note]) => ({ gm: Number(gm), note }));
  if (m.bend !== undefined) out.bend = m.bend;
  if (m.mpe) out.mpe = [m.mpe[0], m.mpe[1]];
  if (m.latency !== undefined) out.latency = m.latency;
  return Object.keys(out).length ? out : undefined;
}
