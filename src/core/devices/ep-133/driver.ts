/**
 * Teenage Engineering EP-133 K.O. II. Facts: docs/devices.md. Its first read is the Universal Device Inquiry, which TE's
 * own tool sends and the device answers `F0 7E 33 06 02 00 20 76 20 00 01 00 00 00 00 00 F7` (yggi/ep133-sysex
 * `src/testing/fixtures.ts` @ ca8d819, a first-party trace on OS 2.5.1). Then, through ep133-sysex v0.3.0's safe tier and
 * nothing else (its `SAFETY.md`, decision 004): `GREET` (the OS version), `FILE_INIT`, `LIST` of `/sounds` by page,
 * `METADATA GET` of each slot (its name, rate and channels) and, when asked, a `STAT` of each slot's node and then its audio
 * by the package's `downloadSlot` (`GET_INIT`, `GET_DATA`; moved there from KO-Multitool, yggi/ep133-sysex#4), written as a
 * WAV by its `toWav`: the device's bytes under a RIFF header, nothing resampled.
 * Its ports' names lifted from yggi/KO-Multitool `src/lib/transport/midi.ts` @ 8b4b49e (`guessPort`).
 */

import { EP133_CLOCK, EP133_CLOCK_PARAMETERS } from './clock';
import { EP_133_JACKS } from './jacks';
import {
  audition,
  downloadSlot,
  enumerate,
  fileInit,
  filePlayback,
  formatBytes,
  greet,
  NATIVE_RATE,
  NODE,
  nodeId,
  parseDeviceInfo,
  parseStat,
  padLabel,
  padNode,
  padNum,
  readDeviceState,
  readMetadata,
  regionFor,
  stat,
  toWav,
  Session,
  type Group,
} from '@yggi/ep133-sysex';
import {
  emptyState,
  foldFirmware,
  identityFacts,
  INQUIRY,
  isIdentityReply,
  isSlot,
  MIDI_1_0,
  PROBED_ON_DEMAND,
  readIdentity,
  slotName,
  type DeviceState,
  type Driver,
  type Fact,
  type Firmware,
  type Hardware,
  type Held,
  type Link,
  type PadHeld,
  type PadsRead,
  pullSlots,
  slotPlacements,
  type ReadOptions,
  type SampleStore,
} from '../sdk';
import { EP133_GROUP_NOTES, EP133_GROUPS, EP133_PAD_OFFSETS, EP133_PADS } from './face';
import { EP_133_CONTROL } from './remote';
import { EP133_PARAMETERS } from './parameters';
import { EP_133_GRAPH } from './graph';
import { ep133Model } from './model';

/** TE's manufacturer id. */
const TE = [0x00, 0x20, 0x76];

/** A slot's address as the device shows it: `001` to `999`. */
export const ep133Slot = (node: number): string => slotName(EP_133_SAMPLES, node);

/** The protocol its link's session speaks: yggi/ep133-sysex's `Session`, the name the web opens it by. */
export const EP_133_PROTOCOL = 'ep133-sysex';

/** Its link's session, where the host opened one. */
const sessionOf = (link: Link): Session | undefined => (link.session instanceof Session ? link.session : undefined);

export async function readEp133(link: Link, options: ReadOptions = {}): Promise<DeviceState> {
  const reply = await link.request(INQUIRY, isIdentityReply, 1000);
  const id = reply ? readIdentity(reply) : null;
  if (!id) return { ...emptyState(), problems: ['no answer to the device inquiry within a second'] };
  const te = id.manufacturer.length === 3 && id.manufacturer.every((b, i) => b === TE[i]);
  if (!te) return { ...emptyState(), facts: identityFacts(id), problems: ['the device that answered is not Teenage Engineering'] };
  const session = sessionOf(link);
  if (!session) return { ...emptyState(), facts: identityFacts(id) };
  return readSounds(session, identityFacts(id), options);
}

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

/**
 * How a slot's bytes are laid out, from its metadata (ep133-sysex docs/protocol/metadata-schemas.md @ v0.3.0, read): its
 * `channels` (1 or 2), checked against OS 2.5's `sample.end`, the slot's frames, so a size that holds `end` frames of the
 * other count is said, not guessed at; its `format`, `s16` the only one documented, any other refused. A stereo slot's
 * bytes are taken as interleaved left and right, as a WAV's are: nothing documents it (cell-universe#119).
 */
export function slotLayout(fields: Record<string, unknown> | null | undefined, size: number): { readonly channels: 1 | 2; readonly problem?: string } {
  const format = fields?.['format'];
  if (typeof format === 'string' && format !== 's16') return { channels: 1, problem: `its format is ${format}, not s16, so it is not read` };
  const said = num(fields?.['channels']);
  const end = num(fields?.['sample.end']);
  const bySize = end && end > 0 ? size / (2 * end) : undefined;
  const channels = said === 2 ? 2 : 1;
  if (said !== undefined && said !== 1 && said !== 2) return { channels, problem: `its metadata says ${said} channels; read as ${channels}` };
  if ((bySize === 1 || bySize === 2) && said !== undefined && bySize !== said)
    return { channels, problem: `its metadata says ${said} channel${said === 1 ? '' : 's'}, but its ${size} bytes hold its ${end} frames as ${bySize}; read as ${channels}` };
  if (said === undefined && (bySize === 1 || bySize === 2)) return { channels: bySize };
  return { channels };
}

interface Named {
  readonly node: number;
  readonly size: number;
  readonly name?: string;
  readonly crc?: string;
  readonly rate: number;
  readonly channels: number;
}

/**
 * Every sound in `/sounds`: a placement per slot (its address, the device's name for it) and, when `download` is asked,
 * each slot's audio as a WAV, unless the library kept it unchanged: the same checksum (the slot's `crc`) as when it was
 * kept, or, where either is unknown, the same name and the same length.
 */
export async function readSounds(session: Session, facts: readonly Fact[], options: ReadOptions = {}): Promise<DeviceState> {
  const { signal, onProgress } = options;
  const out: Fact[] = [...facts];
  const problems: string[] = [];
  let firmware: string | undefined;
  const hello = await session.request((rid) => greet(rid));
  if (hello.parsed?.status === 0) {
    const info = parseDeviceInfo(hello.parsed.payload);
    if (info.product) out.push({ label: 'Product', value: info.product });
    if (info.osVersion) out.push({ label: 'OS', value: info.osVersion });
    // the OS it runs is its release on TE's stock line (decision 077): GREET's `os_version`, as ep133-sysex parses it
    if (info.osVersion && !/[\s@]/.test(info.osVersion)) firmware = `${EP_133_LINE}@${info.osVersion}`;
    // its serial number is left out, as ep133-sysex's reports leave it out (its SAFETY.md)
  }
  await session.request((rid) => fileInit(rid));
  onProgress?.({ phase: 'listing', done: 0, total: 1 });
  const listing = await enumerate(session, NODE.SOUNDS);
  onProgress?.({ phase: 'listing', done: 1, total: 1 });
  if (listing.stoppedBecause !== 'empty' && listing.stoppedBecause !== 'short-page')
    problems.push(`the listing of /sounds stopped (${listing.stoppedBecause}${listing.note ? `: ${listing.note}` : ''}), so it may be incomplete`);
  const entries = listing.entries.filter((e) => !e.isDir);
  out.push({ label: 'Sounds', value: `${entries.length} (${formatBytes(entries.reduce((a, e) => a + e.size, 0))})` });

  // with `only`, the slots asked for are named and pulled, and every other keeps its last placement
  const only = options.only ? new Set(options.only) : null;
  const toName = only ? entries.filter((e) => only.has(ep133Slot(e.node))) : entries;
  if (only) for (const slot of only) if (!entries.some((e) => ep133Slot(e.node) === slot)) problems.push(`slot ${slot} holds nothing`);
  const named: Named[] = [];
  const unread: string[] = [];
  for (const [i, e] of toName.entries()) {
    if (signal?.aborted) break;
    const md = await readMetadata(session, nodeId(e.node));
    const raw = md.fields?.['name'];
    const name = typeof raw === 'string' && raw.trim() ? raw.trim() : undefined;
    const rate = num(md.fields?.['samplerate']);
    const crc = md.fields?.['crc'];
    if (!md.fields) unread.push(ep133Slot(e.node));
    const layout = slotLayout(md.fields, e.size);
    if (layout.problem) problems.push(`slot ${ep133Slot(e.node)}: ${layout.problem}`);
    if (layout.problem?.includes('not read')) continue;
    named.push({
      node: e.node,
      size: e.size,
      ...(name ? { name } : {}),
      ...(typeof crc === 'number' || (typeof crc === 'string' && crc) ? { crc: String(crc) } : {}),
      rate: rate && Number.isInteger(rate) && rate > 0 ? rate : NATIVE_RATE,
      channels: layout.channels,
    });
    onProgress?.({ phase: 'naming', done: i + 1, total: toName.length, current: label(e.node, name) });
  }
  if (unread.length) problems.push(`no metadata for slot${unread.length === 1 ? '' : 's'} ${unread.join(', ')}`);

  const listed = named.map((s) => ({ ...s, slot: ep133Slot(s.node), frames: Math.floor(s.size / (2 * s.channels)), bits: 16 }));
  const pulled = options.download
    ? await pullSlots(listed, options, async (s) => {
        // a file is never opened without a clean STAT of its node first (ep133-sysex SAFETY.md, rule 2)
        const st = await session.request((rid) => stat(rid, nodeId(s.node)));
        const node = st.parsed?.status === 0 ? parseStat(st.parsed.payload) : null;
        if (!node || node.node !== s.node || node.isDir) return 'no clean STAT of its node, so it is not opened';
        const audio = await downloadSlot(session, s.node, signal ? { signal } : {});
        if (!audio.complete) return audio.note ?? 'not pulled whole';
        return {
          slot: s.slot,
          name: s.name ?? `Sound ${s.slot}`,
          kind: 'recording',
          audio: { rate: s.rate, channels: s.channels, bits: 16, frames: Math.floor(audio.bytes.length / (2 * s.channels)) },
          format: 'wav',
          ext: 'wav',
          bytes: toWav(audio.bytes, s.rate, s.channels),
        } satisfies Held;
      })
    : { held: [], problems: [] };
  const held = pulled.held;
  problems.push(...pulled.problems);
  if (signal?.aborted) problems.push(`stopped when asked: ${named.length} of ${toName.length} slots named, ${held.length} pulled`);

  const byNode = new Map(listed.map((s) => [s.node, s]));
  const placements = slotPlacements(
    entries.map((e) => byNode.get(e.node) ?? { slot: ep133Slot(e.node) }),
    options,
  );
  return { facts: out, held, placements, problems, ...(firmware ? { firmware } : {}) };
}

/**
 * A slot played on the device's own speaker (decision 047), by ep133-sysex's `audition`: a clean `STAT` of its node first
 * (its `SAFETY.md`, rule 2), then `PLAYBACK` START of the whole file, the region clamped inside it by `regionFor`
 * (PLAYBACK does not bounds-check, ep133-sysex `docs/firmware/read-path-audit.md` @ v0.3.0). Safe tier: nothing written.
 */
export async function auditionSlot(link: Link, slot: string): Promise<string | null> {
  const session = sessionOf(link);
  if (!session) return 'this connection does not speak the EP-133’s protocol';
  if (!isSlot(EP_133_SAMPLES, slot)) return `${slot} is not a slot (001–999)`;
  const node = Number(slot);
  const st = await session.request((rid) => stat(rid, nodeId(node)));
  const found = st.parsed?.status === 0 ? parseStat(st.parsed.payload) : null;
  if (!found || found.node !== node || found.isDir) return `slot ${slot}: no clean STAT of its node, so it is not played`;
  return (await audition(session, node, regionFor(found.size))) ? null : `slot ${slot}: the device refused to play it`;
}

/**
 * What `auditionSlot` started, stopped: PLAYBACK STOP of the same slot's node, action 2 (ep133-sysex
 * `docs/protocol/commands.md` @ v0.3.0, safe tier); no other node is named, since the docs say nothing of STOP's node.
 */
export async function silenceEp133(link: Link, slot: string): Promise<void> {
  const session = sessionOf(link);
  if (!session || !isSlot(EP_133_SAMPLES, slot)) return;
  await session.request((rid) => filePlayback(rid, nodeId(Number(slot)), 2));
}

/**
 * What each group's pads hold in the project the device is on (decision 070), through ep133-sysex v0.3.0's safe tier:
 * `/projects`' document for the active project (its `readDeviceState`), each pad's own document for the slot it plays
 * (`sym`), its level, its pan and how it plays (`sound.amplitude`, `sound.pan`, `sound.playmode`, ep133-sysex
 * docs/protocol/metadata-schemas.md @ v0.3.0, verified there on OS 2.5.1), then each slot's for its name; nothing written. By voice (`ep133:A` …), each pad's key in its
 * group's notes (TE's EP-133 guide, 14.2).
 */
export async function readEp133Pads(link: Link): Promise<PadsRead> {
  const session = sessionOf(link);
  if (!session) return { held: {}, problems: ['this connection does not speak the EP-133’s protocol'] };
  const state = await readDeviceState(session);
  if (!state.activeProject) return { held: {}, problems: [`the project it is on could not be read${state.note ? ` (${state.note})` : ''}`] };
  const problems: string[] = [];
  const read: Record<string, { readonly label: string; readonly fields: Record<string, unknown> | null; readonly slot: number | undefined }[]> = {};
  for (const g of EP133_GROUPS) {
    read[g] = [];
    for (let n = 1; n <= 12; n++) {
      const pad = padNum(n);
      const { fields } = await readMetadata(session, padNode(state.activeProject, g as Group, pad));
      read[g].push({ label: padLabel(pad), fields, slot: num(fields?.['sym']) });
    }
  }
  const slots = [...new Set(Object.values(read).flatMap((pads) => pads.flatMap((p) => (p.slot !== undefined ? [p.slot] : []))))];
  const names = new Map<number, string>();
  for (const slot of slots) {
    const md = await readMetadata(session, nodeId(slot));
    const raw = md.fields?.['name'];
    if (typeof raw === 'string' && raw.trim()) names.set(slot, raw.trim());
  }
  const held: Record<string, PadHeld[]> = {};
  for (const g of EP133_GROUPS) {
    const unread = read[g]!.filter((p) => !p.fields).map((p) => p.label);
    if (unread.length) problems.push(`group ${g}: no document for pad${unread.length === 1 ? '' : 's'} ${unread.join(', ')}`);
    held[`ep133:${g}`] = read[g]!.map((p) => {
      const level = num(p.fields?.['sound.amplitude']);
      const pan = num(p.fields?.['sound.pan']);
      const mode = p.fields?.['sound.playmode'];
      return {
        key: EP133_GROUP_NOTES[g] + EP133_PAD_OFFSETS[p.label]!,
        label: p.label,
        ...(p.slot !== undefined ? { slot: ep133Slot(p.slot) } : {}),
        ...(p.slot !== undefined && names.has(p.slot) ? { name: names.get(p.slot)! } : {}),
        // (a pad with no sound plays nothing, whatever its document sets)
        ...(p.slot !== undefined && level !== undefined ? { level } : {}),
        ...(p.slot !== undefined && pan !== undefined ? { pan } : {}),
        ...(p.slot !== undefined && typeof mode === 'string' ? { mode } : {}),
      };
    }).sort((a, b) => a.key - b.key);
  }
  return { held, problems, from: `project ${state.activeProject}` };
}

/** Its samples (decision 047): 999 slots, pulled over its link; sent with TE's own tool, until a write tier stands here. */
export const EP_133_SAMPLES: SampleStore = {
  slots: { first: 1, last: 999, digits: 3 },
  pull: { via: 'link', how: 'ep133-sysex v0.3.0: LIST, METADATA GET, STAT, GET', standing: 'done' },
  send: {
    via: 'vendor',
    how: 'TE’s EP Sample Tool in a browser, from a WAV saved for the EP-133 here; sent from here only once ep133-sysex’s write tier replays the Sample Tool’s traces (decision 004)',
    standing: 'done',
  },

  audition: auditionSlot,
  silence: silenceEp133,
};

/** TE's stock line for the EP-133 (decision 077). */
export const EP_133_LINE = 'te-ep-133';

const label = (node: number, name?: string) => `${ep133Slot(node)}${name ? ` ${name}` : ''}`;

/** What no firmware changes: its ports, its audio's, its jacks, its rate and its recovery (decision 077). */
export const EP_133_HARDWARE: Hardware = {
  id: 'ep-133',
  padGrid: EP133_PADS,
  name: 'EP-133 K.O. II',
  maker: 'Teenage Engineering',
  // its downloads by TE, the OS and its updater among them, seen 2026-12-07
  support: 'https://teenage.engineering/downloads/ep-133',
  documents: [
    {
      id: 'guide',
      title: 'EP-133 K.O. II guide',
      kind: 'guide',
      url: 'https://teenage.engineering/guides/ep-133',
      format: 'html',
      version: '2.5',
      language: 'en',
      fetchable: false,
      seen: 'teenage.engineering, 2026-12-07: a web page, no PDF served, no CORS header',
    },
  ],
  // the latest OS TE's downloads page announces, seen 2026-12-08: no file served, its web updater installs it
  releases: [
    {
      line: 'te-ep-133',
      version: '2.5.1',
      notes: 'https://teenage.engineering/downloads/ep-133',
      by: 'TE’s web updater, teenage.engineering/apps/update',
      seen: "TE's downloads page for the EP-133, 2026-12-08: its release notes list OS 2.5.1 last; no file served",
    },
  ],
  sampleRate: NATIVE_RATE,
  recovery: "TE's web firmware updater (to be checked)",
  ports: [
    { pattern: /ep[-\s]?133/i, seen: '"EP-133 KO II MIDI 1" on desktop, KO-Multitool @ 8b4b49e' },
    { pattern: /k\.?o\.?\s*(ii|2)/i, seen: 'KO-Multitool @ 8b4b49e' },
    { pattern: /teenage/i, seen: "the port's manufacturer, KO-Multitool @ 8b4b49e" },
  ],
  // USB audio since OS 2.5, stereo in and out to any class-compliant host (TE's guide, teenage.engineering/guides/ep-133/whats-new,
  // read 2026-12-06); the name a host gives it is not stated there, so these are its MIDI port's, not yet seen as audio.
  audio: [
    { pattern: /ep[-\s]?133/i, seen: "its MIDI port's name, assumed for its audio ports; not yet seen" },
    { pattern: /k\.?o\.?\s*(ii|2)/i, seen: "its MIDI port's name, assumed for its audio ports; not yet seen" },
  ],
  jacks: EP_133_JACKS,
  look: {
    aspect: 1.15,
    body: '#d4d5d0',
    ink: '#4a4d52',
    parts: [
      { kind: 'rect', x: 6, y: 6, w: 22, h: 22, fill: '#b9bab4', round: 11 },
      { kind: 'screen', x: 34, y: 8, w: 30, h: 14 },
      { kind: 'knobs', x: 68, y: 6, w: 26, h: 16, count: 2, bind: ['fx-x', 'fx-y'], fill: '#e7e8e3' },
      { kind: 'buttons', x: 6, y: 34, w: 22, h: 46, cols: 2, rows: 4, fill: '#bfc0ba' },
      { kind: 'pads', x: 34, y: 34, w: 60, h: 46, cols: 3, rows: 4, fill: '#ecece8', lit: '#ff6a00', tool: 'remote' },
    ],
    seen: "drawn after Teenage Engineering's pictures: its speaker, its screen, knobs X and Y, and its twelve pads",
  },
};

/**
 * TE's stock line, one release so far, any version: what the driver does, read from TE's EP-133 guide and ep133-sysex
 * v0.3.0, the USB audio from OS 2.5 on. What a unit runs is read by GREET on Read (`firmware` in its state).
 */
export const EP_133_STOCK: Firmware = {
  id: `${EP_133_LINE}@unread`,
  line: EP_133_LINE,
  version: 'unread',
  seen: "TE's EP-133 guide and ep133-sysex v0.3.0; the release a unit runs not yet read",
  base: MIDI_1_0,
  replaces: [
    // its own driver knows it: the device probe a tool on demand (decision 158)
    PROBED_ON_DEMAND,
    {
      id: 'identity',
      capability: { what: 'Found and identified', tier: 'read', standing: 'done', needs: ['midi'], via: 'the Universal Device Inquiry, as TE’s tool sends it' },
      gives: { protocol: EP_133_PROTOCOL, read: readEp133, probe: async (link) => !!(await link.request(INQUIRY, isIdentityReply, 1000)) },
    },
    {
      id: 'notes',
      capability: {
        what: "Played live: the pads' notes, vibrato and sustain (a remote control)",
        tier: 'spec',
        standing: 'done',
        needs: ['midi'],
        via: "TE's EP-133 guide, 14.1, 14.2 and 14.5 (decision 020)",
      },
      gives: {
        remoteControl: EP_133_CONTROL,
        // group A's first pad on the basic channel, 1 by default (TE's EP-133 guide, 14.1 and 14.2); what it plays is the project's
        trigger: { channel: 1, note: 36, velocity: 100, seen: "TE's EP-133 guide, 14.2 the MIDI note map: notes 36–47 group A on the basic channel, 1 by default" },
      },
    },
  ],
  adds: [
    // its inside (decision 196), its input's way through its effects among it (decision 142): nothing sent
    { id: 'inside', gives: { graph: EP_133_GRAPH } },
    {
      id: 'samples',
      capability: {
        what: 'Samples listed, and pulled into the library',
        tier: 'read',
        standing: 'done',
        needs: ['midi'],
        via: 'ep133-sysex v0.3.0: LIST, METADATA GET, STAT, GET',
        issue: '#3',
      },
      gives: { samples: EP_133_SAMPLES },
    },
    {
      id: 'slot-heard',
      capability: { what: 'A slot heard on its own speaker', tier: 'read', standing: 'done', needs: ['midi'], via: 'ep133-sysex v0.3.0: STAT, PLAYBACK (its audition)' },
      gives: {},
    },
    {
      id: 'slot-pulled',
      capability: {
        what: 'One slot pulled, the rest left as they were',
        tier: 'read',
        standing: 'done',
        needs: ['midi'],
        via: 'the same reads, named and pulled for that slot alone',
      },
      gives: {},
    },
    {
      id: 'usb-audio',
      capability: {
        what: 'An audio interface: stereo in and out over USB, from OS 2.5',
        tier: 'read',
        standing: 'done',
        needs: ['audio-in'],
        via: "class-compliant USB audio, TE's guide (what's new, OS 2.5); played to and recorded from as a soundcard (decision 046)",
      },
      gives: {},
    },
    {
      id: 'pads',
      capability: {
        what: 'What each pad of the project it is on plays',
        tier: 'read',
        standing: 'done',
        needs: ['midi'],
        via: 'ep133-sysex v0.3.0: METADATA GET of /projects, each pad and its slot (decision 070)',
      },
      gives: { pads: readEp133Pads },
    },
    { id: 'backup', capability: { what: 'A backup of projects', tier: 'read', standing: 'planned', needs: ['midi'], via: 'ep133-sysex at a tag' }, gives: {} },
    {
      id: 'samples-sent',
      capability: { what: 'Samples sent', tier: 'replay', standing: 'planned', needs: ['midi'], via: "TE's Sample Tool's traffic, ep133-sysex's write tier" },
      gives: {},
    },
    // its knobs X and Y (decision 074) and its clock (decision 080), TE's guide's
    { id: 'knobs', gives: { parameters: EP133_PARAMETERS } },
    { id: 'clock', gives: { clock: EP133_CLOCK, parameters: EP133_CLOCK_PARAMETERS } },
    // what it would do, around ep133-sysex's captures, for the tests and the end-to-end runs (decision 112)
    { id: 'model', gives: { model: ep133Model } },
  ],
};

export const EP_133_DRIVER: Driver = foldFirmware(EP_133_HARDWARE, EP_133_STOCK);
