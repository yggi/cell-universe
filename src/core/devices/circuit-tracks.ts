/**
 * Novation Circuit Tracks. Facts: docs/devices.md. Its reads, all from Novation's Circuit Tracks Programmer's Reference
 * Guide v3 (read, not yet run here): the Current Patch Dump Request `F0 00 20 29 01 64 40 <0 synth 1 | 1 synth 2> F7`
 * (p. 14) is answered over USB with a 350-byte Replace Current Patch holding that synth's patch, and messages are at least
 * 20 ms apart. A patch's name is its first 16 bytes and its category byte 16 (pp. 13–15). The guide documents no identity
 * reply, so no Universal Device Inquiry is sent; the device is found by its port's name, the main port as Components picks
 * it (Ghillermo/CIRCUIT-HACKS-RC tools/sd_app.html:2654 @ a79a2df, read).
 */

import type { Driver, DeviceState, Held, Link } from './driver';
import { readPatchSysex } from '../circuit/patch';
import { CIRCUIT_TRACKS_CONTROL } from './circuit-tracks-control';

const dumpRequest = (synth: 0 | 1) => Uint8Array.from([0xf0, 0x00, 0x20, 0x29, 0x01, 0x64, 0x40, synth, 0xf7]);
const isCurrentPatch = (synth: 0 | 1) => (b: Uint8Array) => b.length === 350 && b[5] === 0x64 && b[6] === 0x00 && b[7] === synth;

export async function readCircuitTracks(link: Link): Promise<DeviceState> {
  const held: Held[] = [];
  const problems: string[] = [];
  for (const synth of [0, 1] as const) {
    if (synth) await link.pause(20);
    const reply = await link.request(dumpRequest(synth), isCurrentPatch(synth), 1000);
    if (!reply) {
      problems.push(`synth ${synth + 1}: no patch came back within a second`);
      continue;
    }
    const patch = readPatchSysex(reply);
    if ('problem' in patch) problems.push(`synth ${synth + 1}: ${patch.problem}`);
    else
      held.push({
        slot: `synth-${synth + 1}`,
        name: patch.name || `Synth ${synth + 1}`,
        kind: 'instrument',
        engine: 'circuit',
        category: patch.category,
        format: 'syx',
        ext: 'syx',
        bytes: reply,
      });
  }
  return { facts: [], held, placements: held.map((h) => ({ slot: h.slot, name: h.name })), problems };
}

export const CIRCUIT_TRACKS_DRIVER: Driver = {
  id: 'circuit-tracks',
  name: 'Circuit Tracks',
  maker: 'Novation',
  engines: ['circuit'],
  sampleRate: 48000,
  recovery: 'the previous pack kept as a backup by Components; a bootloader at power-on with Scales + Preset + Note',
  ports: [
    {
      pattern: /circuit\s*tracks/i,
      // its other ports (a DAW port, the DIN port, the bootloader's) are left out, as Components leaves them
      except: /MIDIIN|MIDIOUT|MIDI 2|MIDI 3|DAW|DIN|Bootloader/i,
      seen: '"Circuit Tracks MIDI" on macOS, in namirsab/circuit-tracks-tools midi-monitor/sysexprojectsend.mmon @ f064cee; the main port only, as in Ghillermo/CIRCUIT-HACKS-RC tools/sd_app.html:2654 @ a79a2df',
    },
  ],
  read: readCircuitTracks,
  remoteControl: CIRCUIT_TRACKS_CONTROL,
  capabilities: [
    { what: 'Packs read into the library', tier: 'read', standing: 'done', via: '.circuittrackspack files' },
    { what: 'Packs composed and built', tier: 'read', standing: 'done', via: 'a file, sent with Novation Components (decision 009)', issue: '#4' },
    { what: "Synth 1's and 2's current patches read", tier: 'read', standing: 'done', via: "the Programmer's Reference Guide, p. 14" },
    {
      what: "Played live: the synths' notes and macros, the drums' notes (a remote control)",
      tier: 'spec',
      standing: 'done',
      via: "the Programmer's Reference Guide, pp. 3–11 (decision 020)",
    },
    { what: 'A patch sent to synth 1 or 2 (RAM)', tier: 'spec', standing: 'next', via: "the Programmer's Reference Guide, p. 13", issue: '#5' },
    { what: "The pack's slots listed", tier: 'replay', standing: 'planned', via: "Components' file session, as namirsab recorded it" },
    { what: 'Packs sent', tier: 'replay', standing: 'planned', via: "Components' traffic recorded and replayed", issue: '#5' },
  ],
};
