/**
 * A set as a microcell brain saves it to its card (decision 171): one JSON file per set, `microcell-set` version 1, its
 * controls by manifest id in their own units and its eight tracks' steps and Euclid lanes, a step written only where it
 * differs from an empty one. Read here as its firmware writes it: yggi/microcell lib/microcell_core/src/microcell/brain/set.h
 * @ 23e9f43 (read, not yet run against a card from hardware). Reading is all this does: nothing is sent. Pure.
 */
import type { Manifest } from './manifest';
import { toWire } from './parameters';
import { valuesMessages } from './values';

export const SET_FORMAT = 'microcell-set';
export const SET_FORMAT_VERSION = 1;
export const SET_TRACKS = 8;
export const SET_STEPS = 32;
export const SET_LANES = 16;

/** A step as the set holds it; absent fields are an empty step's. */
export interface SetStep {
  readonly i: number;
  readonly on: boolean;
  /** Note and velocity pairs, lowest note first. */
  readonly notes: readonly (readonly [number, number])[];
  readonly pitch: number;
  readonly vel: number;
  readonly gate: number;
  readonly tie: number;
  readonly prob: number;
  /** Parameter locks, 0–127; null where the step has none. */
  readonly cutoff: number | null;
  readonly resonance: number | null;
  readonly fx: number | null;
  readonly ratchet: number;
}

/** A Euclid lane's settings as the set holds them. */
export interface SetLane {
  readonly i: number;
  readonly muted: boolean;
  readonly steps: number;
  readonly pulses: number;
  readonly rotation: number;
  readonly vel: number;
  readonly gate: number;
  readonly prob: number;
  readonly rate: number;
  readonly mutate: number;
  readonly arp: number;
  readonly notes: readonly number[];
  readonly flips: number;
}

export interface SetTrack {
  readonly steps: readonly SetStep[];
  readonly lanes: readonly SetLane[];
}

export interface MicrocellSet {
  readonly version: number;
  readonly device: string;
  readonly firmware: string;
  readonly name: string;
  /** The device's clock when saved, ISO 8601 without a zone. */
  readonly saved: string;
  readonly controls: Readonly<Record<string, number>>;
  readonly tracks: readonly SetTrack[];
}

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const int = (v: unknown, def: number, lo: number, hi: number): number => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? Math.round(v) : def);
const lock = (v: unknown): number | null => (typeof v === 'number' && v >= 0 && v <= 127 ? Math.round(v) : null);
const index = (v: unknown, count: number): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < count ? v : null);

function readStep(j: Json, i: number): SetStep {
  const notes = (Array.isArray(j.notes) ? j.notes : [])
    .filter((n): n is [number, number] => Array.isArray(n) && typeof n[0] === 'number' && typeof n[1] === 'number')
    .map(([n, v]) => [int(n, 0, 0, 127), int(v, 100, 1, 127)] as const)
    .slice(0, 16)
    .sort((a, b) => a[0] - b[0]);
  return {
    i,
    on: j.on === true,
    notes,
    pitch: int(j.pitch, 0, -64, 63),
    vel: int(j.vel, 100, 1, 127),
    gate: int(j.gate, 75, 5, 100),
    tie: int(j.tie, 1, 1, 32),
    prob: int(j.prob, 100, 0, 100),
    cutoff: lock(j.cutoff),
    resonance: lock(j.resonance),
    fx: lock(j.fx),
    ratchet: int(j.ratchet, 1, 1, 4),
  };
}

function readLane(j: Json, i: number): SetLane {
  const steps = int(j.steps, 16, 1, 32);
  return {
    i,
    muted: j.muted === true,
    steps,
    pulses: int(j.pulses, 0, 0, steps),
    rotation: int(j.rotation, 0, 0, steps - 1),
    vel: int(j.vel, 100, 1, 127),
    gate: int(j.gate, 100, 5, 800),
    prob: int(j.prob, 100, 0, 100),
    rate: int(j.rate, 0, 0, 127),
    mutate: int(j.mutate, 0, 0, 255),
    arp: int(j.arp, 0, 0, 127),
    notes: (Array.isArray(j.notes) ? j.notes : []).filter((n): n is number => typeof n === 'number' && n >= 0 && n <= 127),
    flips: int(j.flips, 0, 0, 0xffffffff),
  };
}

/** A set from its file's text; a problem where it is no set or one from a newer firmware. */
export function readMicrocellSet(text: string): { readonly set: MicrocellSet } | { readonly problem: string } {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return { problem: 'not JSON' };
  }
  if (!isObj(v) || v.format !== SET_FORMAT) return { problem: `not a ${SET_FORMAT}` };
  const version = typeof v.version === 'number' ? v.version : 0;
  if (version > SET_FORMAT_VERSION) return { problem: `a set from a newer firmware (version ${version})` };
  const controls: Record<string, number> = {};
  if (isObj(v.controls)) for (const [id, n] of Object.entries(v.controls)) if (typeof n === 'number' && Number.isFinite(n)) controls[id] = n;
  const tracks = Array.isArray(v.tracks) ? v.tracks : [];
  return {
    set: {
      version,
      device: str(v.device),
      firmware: str(v.firmware),
      name: str(v.name),
      saved: str(v.saved),
      controls,
      tracks: Array.from({ length: SET_TRACKS }, (_, t) => {
        const tr = isObj(tracks[t]) ? tracks[t] : {};
        const steps = (Array.isArray(tr.steps) ? tr.steps : []).filter(isObj).flatMap((j) => {
          const i = index(j.i, SET_STEPS);
          return i === null ? [] : [readStep(j, i)];
        });
        const lanes = (Array.isArray(tr.lanes) ? tr.lanes : []).filter(isObj).flatMap((j) => {
          const i = index(j.i, SET_LANES);
          return i === null ? [] : [readLane(j, i)];
        });
        return { steps, lanes };
      }),
    },
  };
}

/** What a set holds, in a line: its name, when it was saved, its tempo, the tracks that play something. */
export function microcellSetSummary(s: MicrocellSet): string {
  const playing = s.tracks.flatMap((t, i) => (t.steps.some((st) => st.on) || t.lanes.some((l) => !l.muted && l.pulses > 0) ? [i + 1] : []));
  const bpm = s.controls['clock.bpm'];
  return [
    s.name || 'untitled',
    s.saved && `saved ${s.saved.replace('T', ' ')}`,
    bpm !== undefined && `${bpm} BPM`,
    playing.length ? `tracks ${playing.join(', ')}` : 'no track plays',
  ]
    .filter(Boolean)
    .join(' · ');
}

/**
 * A set's controls as the messages that would set them on the device channel of the configuration port, for a panel
 * to take in (decision 021); ids the manifest lacks are left out and named. Steps and lanes travel by no message yet.
 */
export function microcellSetMessages(m: Manifest, s: MicrocellSet, channel = 1): { readonly messages: number[][]; readonly unknown: readonly string[] } {
  const values = new Map<number, number>();
  const unknown: string[] = [];
  for (const [id, v] of Object.entries(s.controls)) {
    const c = m.controls.find((x) => x.id === id);
    if (c?.nrpn === undefined) unknown.push(id);
    else values.set(c.nrpn, toWire(c, v));
  }
  const channels = Object.fromEntries([['device', channel], ...m.engines.map((e) => [e.id, channel])]);
  return { messages: valuesMessages(m, values, channels), unknown };
}
