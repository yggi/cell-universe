/**
 * The Circuit Tracks' model (decision 112): a patch per synth in working memory, answering the Current Patch Dump Request
 * and taking Replace Current Patch (Programmer's Reference Guide v3, pp. 13–14), a synth's patch following the CCs and
 * NRPNs the guide maps to its fields (pp. 5–8), its parameters (decision 074), a track chosen on it said as NC Editor's
 * script reads it, and notes on the synths' and drums' channels sounding on its outputs (User Guide, pp. 19 and 103).
 * Read in documents, not yet run against hardware (cell-universe#60).
 */
import { NOVATION, patchSysex, PATCH_BYTES } from '../../circuit/patch';
import type { Driver } from '../driver';
import { parameterModel, type DeviceModel } from '../model';
import { initialPatch, patchFollower, renamedPatch, withField } from './editor';
import { CIRCUIT_DRUM_NOTES } from './face';
import { TRACK_ORDER } from './sysex';

const REFERENCE = "Novation, Circuit Tracks Programmer's Reference Guide v3";
const USER_GUIDE = 'Novation, Circuit Tracks User Guide v3';
const PORT = '"Circuit Tracks MIDI" on macOS, in namirsab/circuit-tracks-tools midi-monitor/sysexprojectsend.mmon @ f064cee';

const fromTracks = (b: ArrayLike<number>) => NOVATION.every((x, i) => b[i] === x);

/** Its model, each synth holding `patches[i]`, else a patch of the guide's defaults named `patchNames[i]`. */
export function circuitTracksModel(driver: Driver, options: Readonly<Record<string, unknown>> = {}): DeviceModel {
  const names = (options.patchNames as readonly string[] | undefined) ?? [];
  const given = (options.patches as readonly Uint8Array[] | undefined) ?? [];
  const held = [0, 1].map((i) => given[i] ?? (names[i] ? renamedPatch(initialPatch(), names[i]!) : initialPatch()));
  const followers = [patchFollower(), patchFollower()];
  const receive = (b: ArrayLike<number>): (readonly number[])[] | null => {
    if (fromTracks(b)) {
      const synth = b[7];
      if (synth !== 0 && synth !== 1) return [];
      if (b[6] === 0x40) return [[...patchSysex(held[synth]!, synth)]];
      if (b[6] === 0x00 && b.length === 350) held[synth] = Uint8Array.from(Array.from(b).slice(9, 9 + PATCH_BYTES));
      return [];
    }
    // a synth's CC or NRPN on its channel moves its patch's field, as turning the knob does, and goes on to its parameters
    const channel = ((b[0] ?? 0) & 0x0f) + 1;
    const synth = ['synth1', 'synth2'].findIndex((p) => model.channels[p] === channel);
    if (synth >= 0) {
      const moved = followers[synth]!(b);
      if (moved) held[synth] = withField(held[synth]!, moved.field, moved.value);
    }
    return null;
  };
  const model: DeviceModel = parameterModel(driver, {
    ports: [{ id: 'main', name: 'Circuit Tracks MIDI', manufacturer: 'Focusrite A.E. Ltd', system: 'macos', spoken: true, seen: PORT }],
    behaviours: [
      { what: "Answers the Current Patch Dump Request with the synth's patch as a Replace Current Patch", seen: `${REFERENCE}, p. 14` },
      { what: "Replace Current Patch puts a patch in a synth's working memory, nothing in flash", seen: `${REFERENCE}, p. 13` },
      { what: "A synth's CCs and NRPNs move its patch's fields", seen: `${REFERENCE}, pp. 5–8` },
      { what: 'A program change on a synth recalls its patch, a drum or project parameter is set by its CC', seen: `${REFERENCE}, pp. 9–11 (decision 074)` },
      { what: 'A track chosen on its face says F0 00 20 29 01 64 04 03 <track> F7', seen: "NC Editor's TouchOSC script, read 2026-12-06; heard, not documented" },
      { what: "Notes on the synths' channels, and the drums' four keys on theirs, sound on its outputs and headphones", seen: `${USER_GUIDE}, pp. 19 and 103` },
    ],
    unmodelled: [
      'what a recalled patch slot holds: its patch is unknown until dumped again',
      'its clock in and out, and its sequencer',
      'its MIDI tracks, MIDI In and Thru',
      'its packs, projects and samples on the card',
    ],
    sounds: [
      { parts: ['synth1', 'synth2'], jacks: ['outputs', 'headphones'], seen: `${USER_GUIDE}, pp. 19 and 103` },
      { parts: ['drums'], notes: CIRCUIT_DRUM_NOTES, jacks: ['outputs', 'headphones'], seen: `${REFERENCE}, p. 11` },
    ],
    receive,
    operate: (op) => {
      if (op.kind !== 'track') return null;
      const at = (TRACK_ORDER as readonly string[]).indexOf(op.track);
      return at < 0 ? [] : [[...NOVATION, 0x04, 0x03, at, 0xf7]];
    },
  });
  return model;
}
