/**
 * Novation Circuit Tracks. Facts: docs/devices.md. Its reads, all from Novation's Circuit Tracks Programmer's Reference
 * Guide v3 (read, not yet run here): the Current Patch Dump Request `F0 00 20 29 01 64 40 <0 synth 1 | 1 synth 2> F7`
 * (p. 14) is answered over USB with a 350-byte Replace Current Patch holding that synth's patch, and messages are at least
 * 20 ms apart. A patch's name is its first 16 bytes and its category byte 16 (pp. 13–15). The guide documents no identity
 * reply, so no Universal Device Inquiry is sent; the device is found by its port's name, the main port as Components picks
 * it (Ghillermo/CIRCUIT-HACKS-RC tools/sd_app.html:2654 @ a79a2df, read). Its MIDI templates are read as Circuit Hacks
 * reads them (`templates.ts`).
 */

import { CIRCUIT_TRACKS_SOUND_PARAMETERS } from './sound';
import { CIRCUIT_TRACKS_CLOCK, CIRCUIT_TRACKS_CLOCK_PARAMETERS } from './clock';
import { CIRCUIT_TRACKS_JACKS } from './jacks';
import {
  foldFirmware,
  hardwareOf,
  MIDI_1_0,
  PROBED_ON_DEMAND,
  releaseOf,
  type DeviceState,
  type Driver,
  type Firmware,
  type Hardware,
  type HardwareFamily,
  type Held,
  type Link,
  type ReadOptions,
} from '../sdk';
import { CIRCUIT_TRACKS_MODEL } from '../../circuit/family';
import { isPackSlot } from '../../circuit/usb';
import { HACKS_LINE, OWN_PATCHES, readHacks } from './hacks';
import { CIRCUIT_TRACKS_GRAPH } from './graph';
import { CIRCUIT_TRACKS_SAMPLES, readCircuitSamples } from './samples';
import { CIRCUIT_ENGINE, readPatchSysex } from '../../engines/circuit';
import { PROJECT_FORMAT, SAMPLE_RATE, isCircuitPatch } from '../../circuit/pack';
import { CIRCUIT_TRACKS_CONTROL } from './remote';
import { currentPatch, currentPatches } from './sysex';
import { CIRCUIT_TRACKS_TEMPLATES, joinReplies, NTS_1_TEMPLATE_PAGE, readTemplates } from './templates';
import { circuitTracksModel } from './model';
import { CIRCUIT_TRACKS_PADS } from './face';

/** Synth 1's and 2's current patches and the 8 MIDI templates (`templates.ts`); with `samples`, the loaded pack's samples too (`samples.ts`). */
export async function readCircuitTracks(link: Link, options: ReadOptions = {}): Promise<DeviceState> {
  const held: Held[] = [];
  const read = await currentPatches(link);
  const problems = [...read.problems];
  read.replies.forEach((reply, synth) => {
    if (!reply) return;
    const patch = readPatchSysex(reply);
    if ('problem' in patch) problems.push(`synth ${synth + 1}: ${patch.problem}`);
    else held.push(heldPatch(synth as 0 | 1, reply, patch.name, patch.category, patch.genre));
  });
  // its MIDI templates (Circuit Hacks' reading, as its samples are): all eight kept as the device sent them, told on Edit ›
  // MIDI › Templates (`CIRCUIT_TRACKS_TEMPLATES`); a fact says how many, never a list that grows the page
  const templates = await readTemplates(link);
  problems.push(...templates.problems);
  // Circuit Hacks' build, where it runs one that says so (decision 225); a stock unit says nothing to the question
  const firmware = await readHacks(link);
  const facts = [
    ...(firmware ? [{ label: 'Circuit Hacks', value: releaseOf(firmware)!.version }] : []),
    ...(templates.templates.length ? [{ label: 'MIDI templates', value: `${templates.templates.length} read` }] : []),
  ];
  if (templates.replies.length) held.push(heldTemplates(templates.replies));
  // (its packs are read on their own page, never here: what was kept of them stays said as it was)
  const patches = [...held.map((h) => ({ slot: h.slot, name: h.name })), ...(options.placed ?? []).filter((p) => isPackSlot(p.slot))];
  const runs = firmware ? { firmware } : {};
  if (!options.samples) return { facts, held, placements: patches, problems, ...runs };
  const samples = await readCircuitSamples(link, options);
  return {
    facts: [...facts, ...samples.facts],
    held: [...held, ...samples.held],
    placements: [...patches, ...samples.placements],
    problems: [...problems, ...samples.problems],
    ...runs,
  };
}

/** The MIDI templates as the device holds them: their replies, one after another, its slot `midi-templates`. */
export const heldTemplates = (replies: readonly Uint8Array[]): Held => ({
  slot: 'midi-templates',
  name: 'MIDI templates',
  kind: 'data',
  format: 'syx',
  ext: 'syx',
  bytes: joinReplies(replies),
});

/** A synth's patch as something the device holds, to be kept: its slot `synth-1` or `synth-2`, its 350-byte message. */
export const heldPatch = (synth: 0 | 1, bytes: Uint8Array, name: string, category: number, genre?: number): Held => ({
  slot: `synth-${synth + 1}`,
  name: name || `Synth ${synth + 1}`,
  kind: 'instrument',
  engine: CIRCUIT_ENGINE,
  category,
  ...(genre !== undefined ? { genre } : {}),
  format: 'syx',
  ext: 'syx',
  bytes,
});

/**
 * What Novation's Circuits share as hardware (decision 225): their maker and their 32 pads; what their files and messages
 * share, and what each has of its own, is `circuit/family.ts`. The Circuit Tracks is the one with a driver.
 */
export const CIRCUIT_FAMILY: HardwareFamily = { id: 'circuit', label: 'Novation Circuit', maker: 'Novation', padGrid: CIRCUIT_TRACKS_PADS };

/** What no firmware changes: its ports, its other ports, its jacks, its rate and its recovery (decision 077). */
export const CIRCUIT_TRACKS_HARDWARE: Hardware = hardwareOf(CIRCUIT_FAMILY, {
  id: CIRCUIT_TRACKS_MODEL.id,
  name: CIRCUIT_TRACKS_MODEL.label,
  // its downloads by Novation, firmware and Components among them, seen 2026-12-07
  support: 'https://downloads.novationmusic.com/novation/circuit/circuit-tracks',
  documents: [
    {
      id: 'user-guide',
      title: 'Circuit Tracks User Guide',
      kind: 'manual',
      url: 'https://fael-downloads-prod.focusrite.com/customer/prod/downloads/circuit_tracks_user_guide_v3_en.pdf',
      format: 'pdf',
      version: 'v3, 2022-08-25',
      language: 'en',
      fetchable: false,
      seen: "Focusrite's downloads, 2026-12-07: its CORS header not sent on every answer",
    },
    {
      id: 'programmers-reference',
      title: "Circuit Tracks Programmer's Reference Guide",
      kind: 'midi',
      url: 'https://fael-downloads-prod.focusrite.com/customer/prod/downloads/circuit_tracks_programmer_s_reference_guide_v3.pdf',
      format: 'pdf',
      version: 'v3, 2022-10-19',
      language: 'en',
      fetchable: true,
      seen: "Focusrite's downloads, 2026-12-07: Access-Control-Allow-Origin: *",
    },
  ],
  // the latest release Novation announced; its downloads page serves no firmware file, Components installs it (seen 2026-12-08)
  releases: [
    {
      line: 'novation-circuit-tracks',
      version: '1.2',
      date: '2022-12',
      by: 'Novation Components, components.novationmusic.com',
      seen: 'novationmusic.com, "Circuit Tracks 1.2 Firmware update"; its downloads page, 2026-12-08: no firmware file listed',
    },
  ],
  sampleRate: SAMPLE_RATE,
  recovery: 'the previous pack kept as a backup by Components; a bootloader at power-on with Scales + Preset + Note',
  ports: [
    {
      pattern: /circuit\s*tracks/i,
      // its other ports (a DAW port, the DIN port, the bootloader's) are left out, as Components leaves them
      except: /MIDIIN|MIDIOUT|MIDI 2|MIDI 3|DAW|DIN|Bootloader/i,
      seen: '"Circuit Tracks MIDI" on macOS, in namirsab/circuit-tracks-tools midi-monitor/sysexprojectsend.mmon @ f064cee; the main port only, as in Ghillermo/CIRCUIT-HACKS-RC tools/sd_app.html:2654 @ a79a2df',
    },
  ],
  // its other ports, known as its so none is offered as a device of its own; nothing is sent to them
  siblings: [
    {
      role: 'other',
      label: 'its DAW, DIN and bootloader ports, left out as Components leaves them',
      ports: [{ pattern: /circuit\s*tracks/i, seen: 'any other port of its name' }],
    },
  ],
  jacks: CIRCUIT_TRACKS_JACKS,
  look: {
    aspect: 1.6,
    body: '#17181b',
    ink: '#6f747c',
    parts: [
      { kind: 'knobs', x: 16, y: 5, w: 68, h: 12, count: 8, tool: 'remote' },
      { kind: 'knobs', x: 86, y: 5, w: 10, h: 12, count: 1, fill: '#a7adb6' },
      { kind: 'buttons', x: 3, y: 22, w: 9, h: 36, cols: 1, rows: 4 },
      { kind: 'pads', x: 16, y: 22, w: 68, h: 36, cols: 8, rows: 4, fill: '#2a2c31', lit: '#5ad1ff' },
      { kind: 'buttons', x: 88, y: 22, w: 9, h: 36, cols: 1, rows: 4 },
    ],
    seen: "drawn after Novation's pictures: eight macro knobs and the master filter over a grid of 32 pads",
  },
});

/**
 * Novation's stock line, one release so far: 1.2, the latest Novation announced (novationmusic.com, "Circuit Tracks 1.2
 * Firmware update", 2022-12), assumed until a unit's is read or said (decision 077); every feature here read from the
 * Programmer's Reference Guide v3. 1.1.5's sample time and 1.2's mutes in scenes touch nothing this driver does, so the
 * releases before it are left out until something here differs by them.
 */
export const CIRCUIT_TRACKS_STOCK: Firmware = {
  id: 'novation-circuit-tracks@1.2',
  line: 'novation-circuit-tracks',
  version: '1.2',
  seen: 'novationmusic.com, "Circuit Tracks 1.2 Firmware update"; its layers Novation\'s Programmer\'s Reference Guide v3, read',
  base: MIDI_1_0,
  // the guide documents no identity reply, so no Universal Device Inquiry is sent
  removes: ['identity'],
  replaces: [
    // its own driver knows it: the device probe a tool on demand (decision 158)
    PROBED_ON_DEMAND,
    {
      id: 'notes',
      capability: {
        what: "Played live: the eight tracks' pads and macros as the face stands, the drums' and project's parameters (a remote control)",
        tier: 'spec',
        standing: 'done',
        needs: ['midi'],
        via: "the Programmer's Reference Guide, pp. 3–11 (decision 020)",
      },
      gives: {
        remoteControl: CIRCUIT_TRACKS_CONTROL,
        trigger: { channel: 10, note: 60, velocity: 100, seen: "Novation's Programmer's Reference Guide v3, p. 11: Drum 1 is note 60 on channel 10, its default" },
      },
    },
  ],
  adds: [
    // its inside, its mix of eight tracks and what its inputs reach read from it (decisions 196 and 198): nothing sent
    { id: 'inside', gives: { graph: CIRCUIT_TRACKS_GRAPH } },
    {
      id: 'packs',
      capability: { what: 'Packs read into the library', tier: 'read', standing: 'done', via: '.circuittrackspack files' },
      gives: {
        engines: [CIRCUIT_ENGINE],
        samples: CIRCUIT_TRACKS_SAMPLES,
      },
    },
    {
      id: 'packs-built',
      capability: { what: 'Packs composed and built', tier: 'read', standing: 'done', via: 'a file, sent with Novation Components (decision 009)', issue: '#4' },
      gives: {},
    },
    {
      id: 'patches-read',
      capability: { what: "Synth 1's and 2's current patches read", tier: 'read', standing: 'done', needs: ['midi'], via: "the Programmer's Reference Guide, p. 14" },
      gives: { read: readCircuitTracks, probe: async (link) => !!(await currentPatch(link, 0)) },
    },
    {
      id: 'patch-load',
      capability: {
        what: 'A patch loaded into synth 1 or 2 (working memory, no flash), what it held kept first, read back to check',
        tier: 'spec',
        standing: 'done',
        needs: ['midi'],
        via: "the Programmer's Reference Guide, pp. 13–14 (decision 045)",
        issue: '#5',
      },
      gives: {
        // a patch page loaded whole into a synth, as the working memory's Load does (decision 045, cell-universe#93)
        wholePresets: {
          fits: isCircuitPatch,
          parts: ['synth1', 'synth2'],
          says: 'the whole patch by Replace Current Patch, into working memory only; what the synth plays is read and kept as a snapshot first, and Undo loads it back',
        },
      },
    },
    {
      id: 'patch-edit',
      capability: {
        what: 'A patch edited, live on a synth or as a page',
        tier: 'spec',
        standing: 'done',
        needs: ['midi'],
        via: "the Programmer's Reference Guide, pp. 3–8 (decision 045)",
      },
      // its patch editor over the synth chosen, with the device or on what it was last heard playing (decision 146)
      gives: {
        tools: [{ id: 'patch-editor', label: 'Patch editor', group: 'edit', page: 'voices', icon: 'edit', roles: ['synthesizer'], hint: 'the synth chosen, every parameter' }],
      },
    },
    {
      id: 'templates-read',
      capability: {
        what: 'Its 8 MIDI templates read with every read, each knob what it sends',
        tier: 'read',
        standing: 'done',
        needs: ['midi'],
        via: 'the CC preset messages Components speaks, as Circuit Hacks reads them (Ghillermo/CIRCUIT-HACKS-RC @ a8be982)',
      },
      // its templates told, and one of its own for an NTS-1 brought to the library on the person's click
      gives: { templates: CIRCUIT_TRACKS_TEMPLATES, brings: [NTS_1_TEMPLATE_PAGE] },
    },
    {
      id: 'samples-read',
      capability: {
        what: "The loaded pack's samples listed and pulled over USB, a file session opened and closed around them",
        tier: 'read',
        standing: 'done',
        needs: ['midi'],
        via: 'the file protocol Components speaks, as Circuit Hacks reads it (Ghillermo/CIRCUIT-HACKS-RC @ a8be982), taken as its source by the owner (2026-12-12)',
        issue: '#5',
      },
      gives: {},
    },
    {
      id: 'packs-sent',
      capability: {
        what: 'Packs, projects, scenes, patterns, patches and samples taken from its packs and put in them, what is there kept first',
        tier: 'replay',
        standing: 'done',
        needs: ['midi'],
        via: 'the file protocol Components speaks, as Circuit Hacks writes it (Ghillermo/CIRCUIT-HACKS-RC @ a8be982), a project’s send the same bytes as Components’ recorded (namirsab/circuit-tracks-tools @ f064cee); not yet run on the owner’s unit (decision 225)',
        issue: '#5',
      },
      gives: {
        tools: [
          {
            id: 'packs',
            label: 'Packs',
            group: 'manage',
            icon: 'folder',
            roles: [],
            hint: 'its packs: projects, scenes, patterns, patches and samples, taken and put',
            online: true,
          },
        ],
      },
    },
    {
      id: 'templates-sent',
      capability: {
        what: 'A MIDI template put on it, the one there kept first',
        tier: 'replay',
        standing: 'done',
        needs: ['midi'],
        via: 'the CC preset messages, as Circuit Hacks writes them (Ghillermo/CIRCUIT-HACKS-RC @ a8be982; decision 225)',
      },
      gives: {},
    },
    // its clock (decision 080) and its synths', drums' and patch selects' parameters (decision 074), the guide's
    { id: 'clock', gives: { clock: CIRCUIT_TRACKS_CLOCK, parameters: CIRCUIT_TRACKS_CLOCK_PARAMETERS } },
    { id: 'sound', gives: { parameters: CIRCUIT_TRACKS_SOUND_PARAMETERS } },
    // its projects, their patterns read as Circuit Hacks reads a project's file (decision 163, `circuit/project.ts`)
    {
      id: 'sequencer',
      gives: {
        sequencer: {
          units: ['Project', 'Scene', 'Pattern'],
          format: PROJECT_FORMAT,
          seen: 'Ghillermo/CIRCUIT-HACKS-RC tools/sd_app.html @ a8be982, read (its patterns; not run on hardware)',
          comes: 'from its packs, taken on Manage › Packs, or from its SD card, imported',
          unread: ['its arpeggiators and their settings', 'the project it plays now'],
        },
      },
    },
    // what it would do, as the guides document it, for the tests and the end-to-end runs (decision 112)
    { id: 'model', gives: { model: circuitTracksModel } },
  ],
};

const HACKS_SOURCE = 'Ghillermo/CIRCUIT-HACKS-RC tools/sd_app.html @ a8be982 (MIT), read';

/**
 * Circuit Hacks' line (decision 225): a mod of the stock firmware, so a delta on it, its release read from a unit as it
 * is asked (`hacks.ts`). None of its releases is named here, for none changes what this driver does.
 */
export const CIRCUIT_HACKS: Firmware = {
  id: `${HACKS_LINE}@unread`,
  line: HACKS_LINE,
  version: 'unread',
  seen: HACKS_SOURCE,
  base: CIRCUIT_TRACKS_STOCK,
  adds: [
    {
      id: OWN_PATCHES,
      capability: {
        what: 'The own-synth patches MIDI 1 and 2 play, taken from a pack and put in one, beside its synths’ patches',
        tier: 'replay',
        standing: 'done',
        needs: ['midi'],
        via: `the padding of its patch banks, over the stock file protocol (${HACKS_SOURCE}; decision 225)`,
        issue: '#5',
      },
      gives: {},
    },
    {
      id: 'longer-projects',
      capability: {
        what: 'Its longer projects taken and put whole, their extra lanes kept as a pattern or a scene is put in one',
        tier: 'replay',
        standing: 'done',
        needs: ['midi'],
        via: `the lanes it keeps after a project’s own bytes (${HACKS_SOURCE}; decision 225)`,
        issue: '#5',
      },
      gives: {},
    },
  ],
};

/** The Circuit Tracks on its stock line, and on Circuit Hacks' where a unit's page says it runs that. */
export const CIRCUIT_TRACKS_DRIVER: Driver = {
  ...foldFirmware(CIRCUIT_TRACKS_HARDWARE, CIRCUIT_TRACKS_STOCK),
  lines: { [HACKS_LINE]: foldFirmware(CIRCUIT_TRACKS_HARDWARE, CIRCUIT_HACKS) },
};
