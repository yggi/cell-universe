/**
 * Zoom's original MultiStomp pedals (decision 126, cell-universe#207): a hardware family, `zoom-ms`, its models told
 * apart by their identity's model byte, the MS-70CDR the first with a driver. Zoom documents no MIDI on them, its USB
 * "Firmware update" alone; the community found MIDI there by experiment, accepted by the owner as the source decision
 * 004 asks for (decision 126). What is sent: the identity request, the current program's, the edit buffer's (in editor
 * mode, left after), and a program change, each as the community wrote it; no patch sent, edited or stored. Read, not
 * run (cell-universe#60).
 */
import {
  foldFirmware,
  hardwareOf,
  MIDI_1_0,
  PROBED_ON_DEMAND,
  namedIdentity,
  readIdentity,
  type DeviceParameter,
  type DeviceState,
  type Driver,
  type Firmware,
  type HardwareFamily,
  type Link,
} from '../sdk';
import { COMMUNITY, MANUAL, MS_70CDR_JACKS, WIKI } from './jacks';
import { ms70cdrModel } from './model';
import { msEffectName, readMsPatch, type MsPatch } from './patch';
import { currentProgramRequest, MS_70CDR_CONTROL, MS_PEDAL } from './remote';
import { MS_70CDR_STAGE } from './stage';

/** Zoom's manufacturer id (MIDI Association), and each original model's byte in its identity reply, by the community. */
export const ZOOM = 0x52;
export const ZOOM_MS_MODELS = { 'ms-50g': 0x58, 'ms-60b': 0x5f, 'ms-70cdr': 0x61 } as const;

/** The identity request as the community sent it (device id 00, not the all-call 7F) [g200kg, "Identity Request"]. */
export const MS_INQUIRY = Uint8Array.from([0xf0, 0x7e, 0x00, 0x06, 0x01, 0xf7]);

/** What the originals share: their maker, their USB and the way into firmware update mode, Zoom's updater as their way back. */
export const ZOOM_MS_FAMILY: HardwareFamily = {
  id: 'zoom-ms',
  label: 'Zoom MultiStomp',
  maker: 'Zoom',
  recovery: `Zoom's firmware updater, in firmware update mode: both cursor keys held while USB is plugged in (${MANUAL}, pp. 22-23); updating "will not erase saved patch memories"`,
  // its port's name is not known (cell-universe#207): found by its identity, on the generic driver's Read
  ports: [],
};

/** The MS-70CDR: two in, two out, L/MONO; 50 patch memories of up to six effects (p. 33). */
export const MS_70CDR_HARDWARE = hardwareOf(ZOOM_MS_FAMILY, {
  id: 'zoom-ms-70cdr',
  name: 'MS-70CDR',
  title: 'MS-70CDR',
  identity: { manufacturer: [ZOOM], family: ZOOM_MS_MODELS['ms-70cdr'], seen: `${COMMUNITY}, "Identity Request": F0 7E 00 06 02 52 61 00 00 00 <version, 4 ASCII> F7` },
  jacks: MS_70CDR_JACKS,
  // a stompbox standing up, drawn after the manual's pictures of its top (pp. 4-5): the display, three knobs over the
  // cursor keys, the footswitch below; the knobs and the footswitch open its remote control (decision 146)
  look: {
    aspect: 0.6,
    body: '#2b2d30',
    ink: '#5a5d63',
    parts: [
      { kind: 'screen', x: 14, y: 12, w: 72, h: 26 },
      { kind: 'knobs', x: 8, y: 46, w: 84, h: 22, count: 3, fill: '#8d9198', tool: 'remote' },
      { kind: 'buttons', x: 34, y: 76, w: 32, h: 22, cols: 2, rows: 2 },
      { kind: 'rect', x: 22, y: 112, w: 56, h: 44, fill: '#45484d', round: 6, tool: 'remote' },
    ],
    seen: "drawn after Zoom's pictures of its top in its manual (pp. 4-5): the display, three knobs, the cursor keys, the footswitch",
  },
  documents: [
    {
      id: 'operation-manual',
      title: 'MS-70CDR Operation Manual',
      kind: 'manual',
      url: 'https://zoomcorp.com/media/documents/MS-70CDR_operationManual_English.pdf',
      format: 'pdf',
      language: 'en',
      fetchable: false,
      seen: 'zoomcorp.com, 2026-12-12: served, its CORS header not checked',
    },
  ],
  support: 'https://zoomcorp.com/en/us/multi-effects/guitar-multi-effects/ms-70cdr/ms-70cdr-support/',
});

/** Its patch recalled by number: 0–49, each a patch memory it holds, what it sets unknown until read. */
export const MS_70CDR_PROGRAM: DeviceParameter = {
  id: 'patch',
  name: 'Patch',
  aspect: 'sound',
  domain: { kind: 'range', lo: 0, hi: 49 },
  address: { kind: 'program', part: MS_PEDAL.id },
  recalls: true,
  // a patch memory recalled; with auto-save on, as it is shipped (p. 10), every edit on the pedal is kept already
  loses: { says: 'Recalling a patch replaces the one the pedal plays. It saves each edit as it is made unless its auto-save was turned off (its manual, p. 10).' },
  seen: `${COMMUNITY}, "Patch Select": program change, pp the patch number 0-49; ${MANUAL}, p. 33: 50 patch memories`,
};

/** A version as its reply spells it, four ASCII characters (`2.10`); none where they aren't printable. */
const versionOf = (bytes: readonly number[]): string | undefined => (bytes.every((b) => b >= 0x20 && b < 0x7f) ? String.fromCharCode(...bytes).trim() : undefined);

const command = (...bytes: number[]) => Uint8Array.from([0xf0, 0x52, 0x00, ZOOM_MS_MODELS['ms-70cdr'], ...bytes, 0xf7]);
/** Editor mode on and off, and the edit buffer asked for between them: a read, nothing of its memory touched [g200kg, "Request Patch"; the wiki, "GetCurrentPatch"]. */
export const MS_70CDR_PATCH_READ = { on: command(0x50), request: command(0x29), off: command(0x51) } as const;

/** The patch it plays now, as its edit buffer holds it; editor mode always left after (decision 126). */
export async function readMs70cdrPatch(link: Link): Promise<MsPatch | { readonly problem: string }> {
  link.send(MS_70CDR_PATCH_READ.on);
  try {
    const dump = await link.request(MS_70CDR_PATCH_READ.request, (b) => b[0] === 0xf0 && b[1] === 0x52 && b[4] === 0x28, 1000);
    return dump ? readMsPatch(dump, ZOOM_MS_MODELS['ms-70cdr']) : { problem: 'no patch in answer to the edit buffer’s request in a second' };
  } finally {
    link.send(MS_70CDR_PATCH_READ.off);
  }
}

/** Its read: who it is, by the community's identity request, the program it is on, by its current program's, and the patch it plays, by its edit buffer's. */
export async function readMs70cdr(link: Link): Promise<DeviceState> {
  const problems: string[] = [];
  const reply = await link.request(MS_INQUIRY, (b) => b[0] === 0xf0 && b[1] === 0x7e && b[3] === 0x06 && b[4] === 0x02, 1000);
  const id = reply ? readIdentity(reply) : null;
  if (!id) problems.push('no reply to the identity request in a second');
  const version = id ? versionOf(id.version) : undefined;
  const program = await link.request(currentProgramRequest(ZOOM_MS_MODELS['ms-70cdr']), (b) => (b[0]! & 0xf0) === 0xc0, 1000);
  if (!program) problems.push('no program change in answer to the current program’s request in a second');
  // (only from what answered as this pedal: another has another model byte, and its own patch)
  const patch = id ? await readMs70cdrPatch(link) : undefined;
  if (patch && 'problem' in patch) problems.push(patch.problem);
  const read = patch && 'slots' in patch ? patch : undefined;
  return {
    facts: [
      ...(id ? namedIdentity(id) : []),
      ...(version ? [{ label: 'Firmware', value: version }] : []),
      ...(program ? [{ label: 'Patch', value: String(program[1]) }] : []),
      ...(read ? [{ label: 'Its name', value: read.name }] : []),
      ...(read ? [{ label: 'Effects', value: read.slots.map((s) => `${msEffectName(s)}${s.on ? '' : ' (off)'}`).join(', ') }] : []),
    ],
    held: [],
    placements: [],
    problems,
    ...(version ? { firmware: `${MS_70CDR_LINE}@${version}` } : {}),
    ...(id ? { identity: id } : {}),
  };
}

export const MS_70CDR_LINE = 'zoom-ms-70cdr';

/**
 * Zoom's stock line for the MS-70CDR, its version read from a unit (1.00 on g200kg's, 2.10 on shooking's and Zoom's
 * latest, decision 126): what the community's notes let be asked and played, each a read or a recall, nothing it keeps
 * written. MIDI 1.0's notes are taken away: it plays none.
 */
export const MS_70CDR_STOCK: Firmware = {
  id: `${MS_70CDR_LINE}@unread`,
  line: MS_70CDR_LINE,
  version: 'unread',
  seen: `${COMMUNITY}; shooking/ZoomPedalFun wiki "De re MS 70 CDR"; the release a unit runs read by its identity`,
  base: MIDI_1_0,
  removes: ['notes'],
  replaces: [
    // its own driver knows it: the device probe a tool on demand (decision 158)
    PROBED_ON_DEMAND,
    {
      id: 'identity',
      capability: {
        what: 'Found and identified, its firmware, the patch it is on and that patch’s effects read',
        tier: 'read',
        standing: 'done',
        needs: ['midi'],
        via: `the identity request, the current program's (F0 52 00 61 33 F7) and the edit buffer's (29, in editor mode: 50 before, 51 after), as ${COMMUNITY} and ${WIKI} send them`,
      },
      gives: { read: readMs70cdr, probe: async (link) => !!(await link.request(MS_INQUIRY, (b) => b[0] === 0xf0 && b[1] === 0x7e && b[4] === 0x02, 1000)) },
    },
  ],
  adds: [
    {
      id: 'patch-select',
      capability: {
        what: 'A patch memory recalled, 0 to 49, and the tuner turned on and off, from a remote control and its face',
        tier: 'spec',
        standing: 'done',
        needs: ['midi'],
        via: `Program Change on channel 1 and CC 74, as ${COMMUNITY} sends them: a recall, nothing written (decision 004 by the community's notes, decision 126)`,
      },
      gives: { parts: [MS_PEDAL], parameters: [MS_70CDR_PROGRAM], model: ms70cdrModel, remoteControl: MS_70CDR_CONTROL },
    },
    {
      id: 'inside',
      gives: { stage: MS_70CDR_STAGE },
    },
    {
      id: 'patch-edit',
      capability: {
        what: 'Patches edited, sent and stored',
        tier: 'replay',
        standing: 'planned',
        needs: ['midi'],
        via: `editor mode (50, 51), the edit buffer sent (28), a parameter (31) and a store (32) by ${COMMUNITY}; each after reading what it overwrites, run first on the owner's unit (decision 126)`,
        issue: '#60',
      },
      gives: {},
    },
  ],
};

export const MS_70CDR_DRIVER: Driver = foldFirmware(MS_70CDR_HARDWARE, MS_70CDR_STOCK);
