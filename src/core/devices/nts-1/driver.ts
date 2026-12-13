/**
 * The Korg NTS-1 digital kit mkII (decision 081): its hardware, found by its port's name, on Korg's stock line based on
 * MIDI 1.0 (decision 077), its own features read from Korg's MIDI implementation 1.00 (cell-universe#107): its keys and
 * every CC it documents as a remote control and parameters, and its identity reply's version read as the release it
 * runs, and the program it plays by its current program's dump request. Nothing else is sent: no NRPN, no SysEx but
 * the inquiry and that request, no write. Its port's name was seen on the owner's unit
 * on Chrome for Android (cell-universe#60).
 */
import { foldFirmware, INQUIRY, isIdentityReply, MIDI_1_0, PROBED_ON_DEMAND, namedIdentity, readIdentity, type DeviceState, type Firmware, type Hardware, type Link } from '../sdk';
import { NTS_1_CLOCK, NTS_1_CLOCK_PARAMETERS } from './clock';
import { NTS_1_JACKS, NTS_1_THROUGH } from './jacks';
import { NTS_1_MIDI, NTS_1_PARAMETERS } from './parameters';
import { NTS_1_CONTROL } from './remote';
import { decode7, isProgramDump, programRequest, readProgram } from './program';
import { NTS_1_PART } from './parameters';
import { nts1Model } from './model';

export const NTS_1_LINE = 'korg-nts-1-mk2';

/**
 * The release a reply's four version bytes name: minor (LSB, MSB) then major (LSB, MSB), as Korg lays them out (1-3), read
 * as `<major>.<minor>`, the way Korg's downloads name its System Updater ("1.3"); whether the unit says 1.3 as 1 and 3
 * is to be seen on one (cell-universe#60).
 */
export function ntsRelease(version: readonly number[]): string | undefined {
  if (version.length < 4) return undefined;
  const minor = version[0]! | (version[1]! << 7);
  const major = version[2]! | (version[3]! << 7);
  return `${NTS_1_LINE}@${major}.${minor}`;
}

/** Read: the Universal Device Inquiry, who it says it is, and the release its version bytes name. */
async function readNts(link: Link, channel: number = NTS_1_PART.channel): Promise<DeviceState> {
  const reply = await link.request(INQUIRY, isIdentityReply, 1000);
  const id = reply ? readIdentity(reply) : null;
  if (!id) return { facts: [{ label: 'Identity', value: 'no reply to the Universal Device Inquiry in a second' }], held: [], placements: [], problems: [] };
  const firmware = ntsRelease(id.version);
  // and the program it plays, by its name and units (1-4 (1)): a read, its dump never sent back
  const dump = await link.request(programRequest(channel), isProgramDump, 1000);
  const program = dump ? readProgram(decode7(dump.slice(7, -1))) : undefined;
  const facts = [
    ...namedIdentity(id),
    ...(program && !('problem' in program)
      ? [
          { label: 'Program', value: program.name || 'unnamed' },
          { label: 'Units', value: `${program.units.osc} · ${program.units.mod} · ${program.units.delay} · ${program.units.reverb}` },
        ]
      : []),
  ];
  const problems = !dump ? ['no program dump in answer to its request in a second'] : program && 'problem' in program ? [program.problem] : [];
  return { facts, held: [], placements: [], problems, ...(firmware ? { firmware } : {}) };
}

export const NTS_1_MK2_HARDWARE: Hardware = {
  id: 'nts-1-mk2',
  name: 'NTS-1 digital kit mkII',
  maker: 'Korg',
  // its downloads by Korg, seen 2026-12-07
  support: 'https://www.korg.com/us/support/download/product/0/933/',
  documents: [
    {
      id: 'owners-manual',
      title: "NTS-1 digital kit mkII Owner's Manual",
      kind: 'manual',
      url: 'https://cdn.korg.com/us/support/download/files/cdd95767f8eb5b8d86620fd8295efb86.pdf',
      listed: 'https://www.korg.com/us/support/download/manual/0/933/5214/',
      format: 'pdf',
      version: 'E2',
      language: 'en',
      midi: 'MIDI settings in its global parameters (MIDI Route, channel, clock)',
      fetchable: false,
      seen: "Korg's support page, 2026-12-07: no CORS header on the CDN",
    },
    {
      id: 'midi-implementation',
      title: 'NTS-1 digital kit mkII MIDI Implementation',
      kind: 'midi',
      url: 'https://cdn.korg.com/us/support/download/files/6b53e7d8bdd72501633c0b78749e04bb.txt',
      listed: 'https://www.korg.com/us/support/download/manual/0/933/5210/',
      format: 'txt',
      version: '1.00, 2024.03.18',
      language: 'en',
      fetchable: false,
      seen: "Korg's support page, 2026-12-07: no CORS header on the CDN",
    },
  ],
  // the release Korg's downloads offer, seen 2026-12-08: its System Updater, an app for Windows and macOS, no firmware file
  releases: [
    {
      line: NTS_1_LINE,
      version: '1.3',
      date: '2024-09-10',
      by: "Korg's NTS-1 mkII System Updater 1.3, for Windows or macOS",
      seen: 'Korg\'s downloads for the NTS-1 mkII, 2026-12-08: "System Updater 1.3", 2024.09.10, a ZIP for Windows and a DMG for macOS',
    },
  ],
  recovery: 'to be found before any write',
  jacks: NTS_1_JACKS,
  through: NTS_1_THROUGH,
  ports: [
    // two ports of its name on Android: its own keys' notes arrive on the second (the owner's unit, 2026-12-07), so it speaks by that one
    {
      pattern: /^NTS-1 digital\s+kit mkII$/i,
      system: 'android',
      nth: 1,
      alike: 2,
      seen: "the owner's unit on Chrome for Android, 2026-12-07: two ports named \"NTS-1 digital kit mkII\", its keys' notes arriving on the second (cell-universe#60); what the first is for not yet seen, and not documented: Korg's MIDI implementation 1.00 and Owner's Manual E2 name no second port (read 2026-12-07)",
    },
    {
      pattern: /^NTS-1 digital\s+kit mkII\b/i,
      seen: 'the owner\'s unit on Chrome for Android, 2026-12-07: "NTS-1 digital kit mkII" (cell-universe#60); other systems not yet seen',
    },
  ],
  look: {
    aspect: 2.2,
    body: '#202124',
    ink: '#8c9098',
    parts: [
      { kind: 'screen', x: 5, y: 6, w: 18, h: 12 },
      { kind: 'knobs', x: 27, y: 4, w: 44, h: 16, count: 3, fill: '#c8ccd2', tool: 'remote' },
      { kind: 'buttons', x: 74, y: 6, w: 22, h: 12, cols: 4, rows: 1 },
      { kind: 'keys', x: 5, y: 24, w: 90, h: 17, count: 9, tool: 'remote' },
    ],
    seen: "drawn after Korg's pictures: its screen, its knobs, its buttons and its keys' strip",
  },
};

/**
 * Korg's stock line, any release so far: what its MIDI implementation 1.00 documents. What a unit runs is read from its
 * identity reply on Read (`ntsRelease`).
 */
export const NTS_1_MK2_STOCK: Firmware = {
  id: `${NTS_1_LINE}@unread`,
  line: NTS_1_LINE,
  version: 'unread',
  seen: `${NTS_1_MIDI}, read 2026-12-08; the release a unit runs read from its identity reply`,
  base: MIDI_1_0,
  replaces: [
    // its own driver knows it: the device probe a tool on demand (decision 158)
    PROBED_ON_DEMAND,
    {
      id: 'identity',
      capability: {
        what: 'Asked who it is on Read, the release it runs read from its reply, and the program it plays by name',
        tier: 'read',
        standing: 'done',
        needs: ['midi'],
        via: `the Universal Device Inquiry, its reply's family 73 01, model 01 00 and version bytes (${NTS_1_MIDI}, 1-3); its current program's dump request (10), its reply's name and units (TABLE 2)`,
      },
      gives: { read: (link, options) => readNts(link, options?.channels?.[NTS_1_PART.id]), model: nts1Model },
    },
    {
      id: 'notes',
      capability: {
        what: 'Played live: its keys and every CC Korg documents, a tab per engine (a remote control), a voice for scores',
        tier: 'spec',
        standing: 'done',
        needs: ['midi'],
        via: `${NTS_1_MIDI}, 2-1: Note On and Off and its 30 controls by their CCs (the MSBs), received with "MIDI RX/short messages" on, its default (decision 020)`,
      },
      gives: { remoteControl: NTS_1_CONTROL },
    },
  ],
  adds: [
    { id: 'clock', gives: { clock: NTS_1_CLOCK, parameters: NTS_1_CLOCK_PARAMETERS } },
    {
      id: 'control-surface',
      capability: {
        what: 'Its engines’ parameters followed and set, each a parameter of its state',
        tier: 'spec',
        standing: 'done',
        needs: ['midi'],
        via: `${NTS_1_MIDI}, 1-1 and 2-1: the CCs it sends as it is played and takes (decision 074)`,
      },
      gives: { engines: ['logue'], parameters: NTS_1_PARAMETERS },
    },
  ],
};

export const NTS_1_MK2_DRIVER = foldFirmware(NTS_1_MK2_HARDWARE, NTS_1_MK2_STOCK);
