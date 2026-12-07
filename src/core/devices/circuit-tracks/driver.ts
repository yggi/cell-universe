/**
 * Novation Circuit Tracks. Facts: docs/devices.md. Its reads, all from Novation's Circuit Tracks Programmer's Reference
 * Guide v3 (read, not yet run here): the Current Patch Dump Request `F0 00 20 29 01 64 40 <0 synth 1 | 1 synth 2> F7`
 * (p. 14) is answered over USB with a 350-byte Replace Current Patch holding that synth's patch, and messages are at least
 * 20 ms apart. A patch's name is its first 16 bytes and its category byte 16 (pp. 13–15). The guide documents no identity
 * reply, so no Universal Device Inquiry is sent; the device is found by its port's name, the main port as Components picks
 * it (Ghillermo/CIRCUIT-HACKS-RC tools/sd_app.html:2654 @ a79a2df, read).
 */

import { CIRCUIT_TRACKS_SOUND_PARAMETERS } from './sound';
import { CIRCUIT_TRACKS_CLOCK, CIRCUIT_TRACKS_CLOCK_PARAMETERS } from './clock';
import { CIRCUIT_TRACKS_JACKS, CIRCUIT_TRACKS_THROUGH } from './jacks';
import type { Driver, DeviceState, Held, Link } from '../driver';
import { readPatchSysex } from '../../circuit/patch';
import { CIRCUIT_ENGINE, SAMPLE_RATE, isCircuitPatch } from '../../circuit/pack';
import { CIRCUIT_TRACKS_CONTROL } from './remote';
import { currentPatch, currentPatches } from './sysex';

export async function readCircuitTracks(link: Link): Promise<DeviceState> {
  const held: Held[] = [];
  const read = await currentPatches(link);
  const problems = [...read.problems];
  read.replies.forEach((reply, synth) => {
    if (!reply) return;
    const patch = readPatchSysex(reply);
    if ('problem' in patch) problems.push(`synth ${synth + 1}: ${patch.problem}`);
    else held.push(heldPatch(synth as 0 | 1, reply, patch.name, patch.category));
  });
  return { facts: [], held, placements: held.map((h) => ({ slot: h.slot, name: h.name })), problems };
}

/** A synth's patch as something the device holds, to be kept: its slot `synth-1` or `synth-2`, its 350-byte message. */
export const heldPatch = (synth: 0 | 1, bytes: Uint8Array, name: string, category: number): Held => ({
  slot: `synth-${synth + 1}`,
  name: name || `Synth ${synth + 1}`,
  kind: 'instrument',
  engine: CIRCUIT_ENGINE,
  category,
  format: 'syx',
  ext: 'syx',
  bytes,
});

export const CIRCUIT_TRACKS_DRIVER: Driver = {
  id: 'circuit-tracks',
  name: 'Circuit Tracks',
  maker: 'Novation',
  engines: ['circuit'],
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
  read: readCircuitTracks,
  jacks: CIRCUIT_TRACKS_JACKS,
  through: CIRCUIT_TRACKS_THROUGH,
  parameters: [...CIRCUIT_TRACKS_CLOCK_PARAMETERS, ...CIRCUIT_TRACKS_SOUND_PARAMETERS],
  // a patch page loaded whole into a synth, as the working memory's Load does (decision 045, cell-universe#93)
  wholePresets: {
    fits: isCircuitPatch,
    parts: ['synth1', 'synth2'],
    says: 'the whole patch by Replace Current Patch, into working memory only; what the synth plays is read and kept as a snapshot first, and Undo loads it back',
  },
  clock: CIRCUIT_TRACKS_CLOCK,
  probe: async (link) => !!(await currentPatch(link, 0)),
  trigger: { channel: 10, note: 60, velocity: 100, seen: "Novation's Programmer's Reference Guide v3, p. 11: Drum 1 is note 60 on channel 10, its default" },
  remoteControl: CIRCUIT_TRACKS_CONTROL,
  samples: {
    slots: { first: 1, last: 64, digits: 2 },
    pull: { via: 'file', how: 'a .circuittrackspack read into the library, its 64 samples each a recording (decision 009)', standing: 'done' },
    send: { via: 'file', how: 'a pack composed here, every sample rendered at 48 kHz, sent with Novation Components (decision 009)', standing: 'done' },
  },
  capabilities: [
    { what: 'Packs read into the library', tier: 'read', standing: 'done', via: '.circuittrackspack files' },
    { what: 'Packs composed and built', tier: 'read', standing: 'done', via: 'a file, sent with Novation Components (decision 009)', issue: '#4' },
    { what: "Synth 1's and 2's current patches read", tier: 'read', standing: 'done', via: "the Programmer's Reference Guide, p. 14" },
    {
      what: "Played live: the eight tracks' pads and macros as the face stands, the drums' and project's parameters (a remote control)",
      tier: 'spec',
      standing: 'done',
      via: "the Programmer's Reference Guide, pp. 3–11 (decision 020)",
    },
    {
      what: 'A patch loaded into synth 1 or 2 (working memory, no flash), what it held kept first, read back to check',
      tier: 'spec',
      standing: 'done',
      via: "the Programmer's Reference Guide, pp. 13–14 (decision 045)",
      issue: '#5',
    },
    { what: 'A patch edited, live on a synth or as a page', tier: 'spec', standing: 'done', via: "the Programmer's Reference Guide, pp. 3–8 (decision 045)" },
    { what: "The pack's slots listed", tier: 'replay', standing: 'planned', via: "Components' file session, as namirsab recorded it" },
    { what: 'Packs sent', tier: 'replay', standing: 'planned', via: "Components' traffic recorded and replayed", issue: '#5' },
  ],
};
