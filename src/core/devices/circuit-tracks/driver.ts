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
import { CIRCUIT_TRACKS_JACKS, CIRCUIT_TRACKS_MIX, CIRCUIT_TRACKS_THROUGH } from './jacks';
import { foldFirmware, MIDI_1_0, PROBED_ON_DEMAND, type DeviceState, type Driver, type Firmware, type Hardware, type Held, type Link, type ReadOptions } from '../sdk';
import { CIRCUIT_TRACKS_STAGE } from './stage';
import { CIRCUIT_TRACKS_SAMPLES, readCircuitSamples } from './samples';
import { CIRCUIT_ENGINE, readPatchSysex } from '../../engines/circuit';
import { PROJECT_FORMAT, SAMPLE_RATE, isCircuitPatch } from '../../circuit/pack';
import { CIRCUIT_TRACKS_CONTROL } from './remote';
import { currentPatch, currentPatches } from './sysex';
import { CIRCUIT_TRACKS_TEMPLATES, NTS_1_TEMPLATE_PAGE, readTemplates } from './templates';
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
  const facts = templates.templates.length ? [{ label: 'MIDI templates', value: `${templates.templates.length} read` }] : [];
  if (templates.replies.length) held.push(heldTemplates(templates.replies));
  const patches = held.map((h) => ({ slot: h.slot, name: h.name }));
  if (!options.samples) return { facts, held, placements: patches, problems };
  const samples = await readCircuitSamples(link, options);
  return {
    facts: [...facts, ...samples.facts],
    held: [...held, ...samples.held],
    placements: [...patches, ...samples.placements],
    problems: [...problems, ...samples.problems],
  };
}

/** The MIDI templates as the device holds them: their replies, one after another, its slot `midi-templates`. */
export const heldTemplates = (replies: readonly Uint8Array[]): Held => {
  const bytes = new Uint8Array(replies.reduce((n, r) => n + r.length, 0));
  replies.reduce((at, r) => (bytes.set(r, at), at + r.length), 0);
  return { slot: 'midi-templates', name: 'MIDI templates', kind: 'data', format: 'syx', ext: 'syx', bytes };
};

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

/** What no firmware changes: its ports, its other ports, its jacks, its rate and its recovery (decision 077). */
export const CIRCUIT_TRACKS_HARDWARE: Hardware = {
  id: 'circuit-tracks',
  padGrid: CIRCUIT_TRACKS_PADS,
  name: 'Circuit Tracks',
  maker: 'Novation',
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
      { kind: 'pads', x: 16, y: 22, w: 68, h: 36, cols: 8, rows: 4, fill: '#2a2c31', lit: '#5ad1ff', tool: 'patches' },
      { kind: 'buttons', x: 88, y: 22, w: 9, h: 36, cols: 1, rows: 4 },
    ],
    seen: "drawn after Novation's pictures: eight macro knobs and the master filter over a grid of 32 pads",
  },
  through: CIRCUIT_TRACKS_THROUGH,
};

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
  seen: 'novationmusic.com, "Circuit Tracks 1.2 Firmware update"; its features Novation\'s Programmer\'s Reference Guide v3, read',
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
    // its mix of eight tracks (decision 142): a fact the roles read, nothing sent
    { id: 'mix', gives: { mix: CIRCUIT_TRACKS_MIX } },
    { id: 'stage', gives: { stage: CIRCUIT_TRACKS_STAGE } },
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
        // every patch page, loaded into a synth in a tap (decisions 130 and 146)
        tools: [{ id: 'patches', label: 'Patches', group: 'control', icon: 'import', roles: ['synthesizer'], hint: 'every patch page, loaded into a synth in a tap' }],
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
      gives: { tools: [{ id: 'patch-editor', label: 'Patch editor', group: 'edit', icon: 'edit', roles: ['synthesizer'], hint: 'the synth chosen, every parameter' }] },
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
      capability: { what: 'Packs sent', tier: 'replay', standing: 'planned', needs: ['midi'], via: "Components' traffic recorded and replayed", issue: '#5' },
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
          comes: 'from its SD card, imported',
          unread: ['its scenes and their chains', 'its arpeggiators and their settings', 'the project it plays now'],
        },
      },
    },
    // what it would do, as the guides document it, for the tests and the end-to-end runs (decision 112)
    { id: 'model', gives: { model: circuitTracksModel } },
  ],
};

export const CIRCUIT_TRACKS_DRIVER: Driver = foldFirmware(CIRCUIT_TRACKS_HARDWARE, CIRCUIT_TRACKS_STOCK);
