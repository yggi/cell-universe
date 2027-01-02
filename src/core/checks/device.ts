/**
 * The device probe (decision 101): one device, known or not, evaluated by what it does when it is sent MIDI and
 * excited (a note on it, or a tone through it), captured as a profile, and verified against one. Its parts, each run
 * alone or with the others, each in its tier (decision 139): who it says it is (Device); which MIDI channels it sounds
 * on, or whether a tone passes through it, and where it is heard (Wire); which programs change its sound, and which CCs
 * do, each from one end to the other (Interplay). Only notes, program changes and CCs a sweep may send, and the
 * inquiry; the channel-mode, NRPN, RPN, data entry and bank select CCs never. Pure: steps out, observations in.
 */
import { Spectra } from '@yggi/cell-ui/dsp';
import { aRole, type Role } from '../devices/roles';
import { heard, peakDb } from '../setups/listen';
import type { Route } from '../format/library';
import type { ProbeTap } from './probe';
import { resultOf, TIERS, type CheckLine, type CheckMode, type CheckResult, type CheckTier } from './tiers';

/** How a role is probed: played by its own notes, or played through (decision 102). */
export const probedThrough = (role: Role): boolean => role === 'effect' || role === 'mixer';

export const DEVICE_PROBE_BOUNDS = {
  /** Programs tried at most: all of MIDI's. */
  programs: 128,
  /** ms a note is held, or a tone sounds, to excite it; a step's whole is this, its silence before, its ring and latency. */
  exciteMs: 250,
  /** The loudest a note is played and a tone sent. */
  velocity: 100,
  toneDb: -20,
  /** ms a whole probe takes at most. */
  totalMs: 300_000,
} as const;

/**
 * The CCs a sweep never sends: bank select (0, 32: only with a program change, as MIDI 1.0 pairs them), data entry (6,
 * 38) and NRPN and RPN (98 to 101), which reach a device's global settings, and the channel-mode messages (120 to 127:
 * Local Off, Omni, Mono and Poly), which some devices keep across a restart.
 */
export const NEVER_SWEPT: readonly number[] = [0, 6, 32, 38, 98, 99, 100, 101, 120, 121, 122, 123, 124, 125, 126, 127];
export const sweepable = (cc: number): boolean => Number.isInteger(cc) && cc >= 0 && cc <= 119 && !NEVER_SWEPT.includes(cc);
/** Every CC a sweep may send. */
export const SWEEPABLE: readonly number[] = Array.from({ length: 120 }, (_, i) => i).filter(sweepable);

/** The probe's parts (decision 139), each doing one thing, each in its tier. */
export type ProbePart = 'identity' | 'channel' | 'programs' | 'ccs';
export const PROBE_PARTS: readonly { readonly id: ProbePart; readonly tier: CheckTier; readonly label: string; readonly says: string }[] = [
  { id: 'identity', tier: 'device', label: 'Who it is', says: 'Asked who it is (the inquiry); its roles found from what it does and sends.' },
  { id: 'channel', tier: 'wire', label: 'Where it is heard', says: 'Played on each channel, or played through, and listened for on every input.' },
  { id: 'programs', tier: 'interplay', label: 'Programs', says: 'Each program switched to and played.' },
  { id: 'ccs', tier: 'interplay', label: 'CCs', says: 'Each CC swept from one end to the other, left at its middle.' },
];
const ALL_PARTS: readonly ProbePart[] = PROBE_PARTS.map((p) => p.id);
/** The parts a plan runs, in their order; all of them where it names none. */
export const probePartsOf = (p: Pick<DevicePlan, 'parts'>): readonly ProbePart[] => (p.parts ? ALL_PARTS.filter((x) => p.parts!.includes(x)) : ALL_PARTS);
/** The tiers some parts reach, in order. */
export const partTiers = (parts: readonly ProbePart[]): CheckTier[] => TIERS.map((t) => t.id).filter((t) => PROBE_PARTS.some((x) => x.tier === t && parts.includes(x.id)));

/** What to probe: its parts; the channels to find it on, or its one; how many programs from 0; which CCs; how it is excited. */
export interface DevicePlan {
  /** The parts run (decision 139); all where none are named. */
  readonly parts?: readonly ProbePart[];
  /** The role it is probed as (decision 102). */
  readonly as: Role;
  /** The channels it is played on to find where it sounds (1–16); its channel once found, for the rest. */
  readonly channels: readonly number[];
  readonly programs: number;
  readonly ccs: readonly number[];
  /** A note on the device itself, or a tone or another device's note through it. */
  readonly excite: 'note' | 'through';
  readonly key: number;
}

export type DeviceStep =
  | { readonly kind: 'inquiry'; readonly says: string }
  | {
      readonly kind: 'excite';
      /** `channel:<n>`, `through`, `program:<p>`, `cc:<c>:<v>`. */
      readonly tag: string;
      /** The MIDI channel the note is played on, where the device's own note excites it. */
      readonly channel?: number;
      /** What is sent to the device first: a program change, a CC. */
      readonly first: readonly (readonly number[])[];
      readonly says: string;
    };

/** A problem with a plan, in words, or none. */
export function devicePlanProblem(p: DevicePlan): string | undefined {
  if (p.parts && !p.parts.length) return 'Choose a part to run.';
  if (!p.channels.length || p.channels.some((c) => !Number.isInteger(c) || c < 1 || c > 16)) return 'Channels are 1 to 16.';
  if (!Number.isInteger(p.programs) || p.programs < 0 || p.programs > DEVICE_PROBE_BOUNDS.programs) return `Programs are 0 to ${DEVICE_PROBE_BOUNDS.programs}.`;
  const bad = p.ccs.filter((c) => !sweepable(c));
  if (bad.length) return `CC ${bad.join(', ')} ${bad.length === 1 ? 'is' : 'are'} never swept: bank select, data entry, NRPN and RPN, and the channel modes.`;
  if (!Number.isInteger(p.key) || p.key < 0 || p.key > 127) return 'The note is 0 to 127.';
  return undefined;
}

/**
 * The first phase: who it is, where the identity part runs; then where it sounds, where the channel part runs: its own
 * note on each channel, or one tone or note through it. The programs part without the channel part plays it once on its
 * channel first, the sound its programs are heard against; the CCs part needs nothing before it.
 */
export function findSteps(p: DevicePlan): DeviceStep[] {
  const parts = probePartsOf(p);
  const out: DeviceStep[] = parts.includes('identity') ? [{ kind: 'inquiry', says: 'Asked who it is' }] : [];
  const channels = parts.includes('channel') ? p.channels : parts.includes('programs') && p.programs > 0 ? p.channels.slice(0, 1) : [];
  if (!channels.length) return out;
  if (p.excite === 'through') out.push({ kind: 'excite', tag: 'through', first: [], says: 'Played through it' });
  else for (const c of channels) out.push({ kind: 'excite', tag: `channel:${c}`, channel: c, first: [], says: `Played on channel ${c}` });
  return out;
}

/** How many times a plan plays the device at most, its parts' steps counted. */
export function planPlays(p: DevicePlan): number {
  const parts = probePartsOf(p);
  const finds = findSteps(p).filter((s) => s.kind === 'excite').length;
  return finds + (parts.includes('programs') ? p.programs : 0) + (parts.includes('ccs') ? p.ccs.length * 2 : 0);
}

const pc = (program: number, channel: number): number[] => [0xc0 | (channel - 1), program];
const cc = (n: number, value: number, channel: number): number[] => [0xb0 | (channel - 1), n, value];

/** The second phase, on the channel it sounds on: each program from 0. */
export function programSteps(p: DevicePlan, channel: number): DeviceStep[] {
  const note = p.excite === 'note' ? { channel } : {};
  return Array.from({ length: p.programs }, (_, i): DeviceStep => ({ kind: 'excite', tag: `program:${i}`, ...note, first: [pc(i, channel)], says: `Program ${i + 1}` }));
}

/**
 * The third: each CC at 0 and at 127, left at 64 after; on `program` where the programs were switched, so a CC is
 * not swept on a program that sounds nothing.
 */
export function ccSteps(p: DevicePlan, channel: number, program?: number): DeviceStep[] {
  const note = p.excite === 'note' ? { channel } : {};
  const out: DeviceStep[] = [];
  for (const c of p.ccs)
    for (const v of [0, 127])
      out.push({
        kind: 'excite',
        tag: `cc:${c}:${v}`,
        ...note,
        first: [...(program !== undefined && !out.length ? [pc(program, channel)] : []), cc(c, v, channel)],
        says: `CC ${c} at ${v}`,
      });
  return out;
}

/** The program the CCs are swept on: the first switched to that sounded, else the first; none when none was switched. */
export function sweepProgram(observations: readonly DeviceObservation[]): number | undefined {
  const programs = observations.filter((x) => x.tag.startsWith('program:'));
  if (!programs.length) return undefined;
  const sounded = programs.find((x) => heardOn(x).length) ?? programs[0]!;
  return Number(sounded.tag.slice(8));
}

/** What a sweep leaves its CCs at: the middle, their values before unknown. */
export const closingCcs = (p: DevicePlan, channel: number): number[][] => p.ccs.map((c) => cc(c, 64, channel));

/** The octave bands a sound is told by, Hz. */
export const BANDS: readonly number[] = [63, 125, 250, 500, 1000, 2000, 4000, 8000];

/** A sound as the probe tells sounds apart: its peak and its level in each band, dBFS. */
export interface Sound {
  readonly peak: number;
  readonly bands: readonly number[];
}

/** The frames a sound's bands are read in: 43 ms at 48 kHz, half over one another. */
const FRAME = 2048;
/** A Hann window spreads a sine over its bins with one and a half times its power. */
const HANN_SPREAD = 1.5;

/**
 * A sound's level in each octave band, dBFS of a full-scale sine: the power of every bin from half an octave below to half
 * an octave above, over short windowed frames. One frequency read over the whole take would tell where a note began and
 * ended instead: a tone off that frequency cancels at some lengths and not at others, by 30 dB and more.
 */
function bandsOf(x: ArrayLike<number>, rate: number): number[] {
  const spectra = new Spectra(FRAME);
  const power = new Float64Array(FRAME / 2 + 1);
  const samples = Float32Array.from(x);
  let frames = 0;
  for (let at = 0; at === 0 || at + FRAME <= samples.length; at += FRAME / 2, frames++) {
    const { magnitudes } = spectra.read(samples.subarray(at, at + FRAME), rate);
    for (let k = 0; k < power.length; k++) power[k]! += magnitudes[k]! ** 2;
  }
  return BANDS.map((hz) => {
    if (hz >= rate / 2) return -Infinity;
    let sum = 0;
    const end = Math.min(power.length, (hz * Math.SQRT2 * FRAME) / rate);
    for (let k = Math.ceil((hz * Math.SQRT1_2 * FRAME) / rate); k < end; k++) sum += power[k]!;
    return sum > 0 ? 10 * Math.log10(sum / frames / HANN_SPREAD) : -Infinity;
  });
}

export function soundOf(x: ArrayLike<number>, rate: number): Sound {
  return { peak: peakDb(x), bands: bandsOf(x, rate) };
}

/** How far a sound's peak, or its bands on average, must move to count as changed, dB. */
export const CHANGED = { peak: 3, bands: 6 } as const;
/** A band below this counts as this, so silence in one band against silence in another is no change. */
const BAND_FLOOR = -90;
/** And a band this far under the loudest of both sounds' counts as this far under: down there is the click of a note's start and end, not its sound. */
const BAND_RANGE = 40;

/** How far apart two sounds are: their peaks, and their bands on average, dB. */
export function distance(a: Sound, b: Sound): { readonly peak: number; readonly bands: number } {
  const f = (v: number) => Math.max(BAND_FLOOR, v);
  const floor = Math.max(BAND_FLOOR, Math.max(...a.bands, ...b.bands) - BAND_RANGE);
  const bands = a.bands.reduce((t, v, i) => t + Math.abs(Math.max(floor, v) - Math.max(floor, b.bands[i] ?? -Infinity)), 0) / Math.max(1, a.bands.length);
  return { peak: Math.abs(f(a.peak) - f(b.peak)), bands };
}
export const changed = (a: Sound, b: Sound): boolean => {
  const d = distance(a, b);
  return d.peak >= CHANGED.peak || d.bands >= CHANGED.bands;
};

/** What one excitation was heard as on one tap: before it, its sound, and how long after the excitation it began, ms. */
export interface DeviceHeard {
  readonly tap: string;
  readonly before: number;
  readonly sound: Sound;
  readonly onsetMs?: number;
}

export interface DeviceObservation {
  readonly tag: string;
  readonly heard: readonly DeviceHeard[];
}

/** What a probe found a device to be. */
export interface DeviceProfile {
  readonly device: string;
  /**
   * The role it was probed as, and the roles the probe found it in: passing sound, sending. Sounding on its notes makes
   * it an instrument, its channels say it; which one (a synthesizer, a sampler, an acoustic) the probe cannot hear.
   */
  readonly as: Role;
  readonly roles: readonly Role[];
  /** What it said it is, in its own words (the inquiry's reply, named), or nothing when it said nothing. */
  readonly identity?: readonly { readonly label: string; readonly value: string }[];
  /** The channels it sounded on, and the taps it was heard on. */
  readonly channels: readonly number[];
  readonly heardOn: readonly string[];
  /** Its sound as first heard, on the tap it was loudest on. */
  readonly sound?: Sound;
  /** A tone or note through it: the level it came out at against what went in, and how late, ms. */
  readonly through?: { readonly gainDb?: number; readonly latencyMs?: number };
  /**
   * How late its own notes sounded, ms, the middle of those heard on its loudest tap: a note sent to its sound arriving
   * here, the input's own latency in it. What its clock and notes are sent earlier by (`midi.latency`, decision 106).
   */
  readonly latencyMs?: number;
  readonly programs?: { readonly tried: number; readonly changed: readonly number[]; readonly silent: readonly number[] };
  readonly ccs?: { readonly tried: readonly number[]; readonly effective: readonly { readonly cc: number; readonly peak: number; readonly bands: number }[] };
  /** What it sent while it was probed, in a line. */
  readonly answers?: string;
}

const heardOn = (o: DeviceObservation): DeviceHeard[] => o.heard.filter((h) => heard(h.before, h.sound.peak));
/** The tap an observation was loudest on, of those it was heard on, else of `on`. */
function loudest(o: DeviceObservation | undefined, on?: string): DeviceHeard | undefined {
  if (!o) return undefined;
  if (on) return o.heard.find((h) => h.tap === on);
  return heardOn(o).sort((a, b) => b.sound.peak - a.sound.peak)[0];
}

/** The middle of a device's notes' onsets on a tap, ms, rounded; none where no note of its own was heard begin there. */
function noteLatency(finds: readonly DeviceObservation[], tap: string | undefined): number | undefined {
  if (!tap) return undefined;
  const ms = finds
    .filter((x) => x.tag.startsWith('channel:'))
    .flatMap((x) => heardOn(x).filter((h) => h.tap === tap && h.onsetMs !== undefined))
    .map((h) => h.onsetMs!)
    .sort((a, b) => a - b);
  if (!ms.length) return undefined;
  const mid = ms.length >> 1;
  return Math.round(ms.length % 2 ? ms[mid]! : (ms[mid - 1]! + ms[mid]!) / 2);
}

/** The channel the sweep plays on: the first it sounded on, else the first tried. */
export function soundingChannel(p: DevicePlan, observations: readonly DeviceObservation[]): number {
  const found = observations.find((o) => o.tag.startsWith('channel:') && heardOn(o).length);
  return found ? Number(found.tag.slice(8)) : p.channels[0]!;
}

/** The observations so far as a profile; `toneDb` the level a tone went in at, where it went through. */
export function deviceProfileOf(o: {
  readonly device: string;
  readonly plan: DevicePlan;
  readonly observations: readonly DeviceObservation[];
  readonly identity?: DeviceProfile['identity'];
  readonly answers?: string;
  /** Whether it sent anything while probed: a control. */
  readonly sent?: boolean;
  readonly inDb?: number;
}): DeviceProfile {
  const finds = o.observations.filter((x) => x.tag.startsWith('channel:') || x.tag === 'through');
  const channels = finds.filter((x) => x.tag.startsWith('channel:') && heardOn(x).length).map((x) => Number(x.tag.slice(8)));
  const taps = [...new Set(finds.flatMap((x) => heardOn(x).map((h) => h.tap)))];
  const base = finds.find((x) => heardOn(x).length);
  const main = loudest(base);
  const tap = main?.tap;
  const through = o.observations.find((x) => x.tag === 'through');
  const t = through && tap ? loudest(through, tap) : undefined;

  const programs = o.observations.filter((x) => x.tag.startsWith('program:'));
  const ccTags = o.observations.filter((x) => x.tag.startsWith('cc:'));
  const ccsTried = [...new Set(ccTags.map((x) => Number(x.tag.split(':')[1])))];
  const effective: { cc: number; peak: number; bands: number }[] = [];
  for (const c of ccsTried) {
    const lo = loudest(
      o.observations.find((x) => x.tag === `cc:${c}:0`),
      tap,
    );
    const hi = loudest(
      o.observations.find((x) => x.tag === `cc:${c}:127`),
      tap,
    );
    if (lo && hi && changed(lo.sound, hi.sound)) effective.push({ cc: c, ...distance(lo.sound, hi.sound) });
  }
  return {
    device: o.device,
    as: o.plan.as,
    roles: [...(t && heard(t.before, t.sound.peak) ? (['effect'] as const) : []), ...(o.sent ? (['control'] as const) : [])],
    ...(o.identity ? { identity: o.identity } : {}),
    channels,
    heardOn: taps,
    ...(main ? { sound: main.sound } : {}),
    ...((l) => (l !== undefined ? { latencyMs: l } : {}))(noteLatency(finds, tap)),
    ...(t && heard(t.before, t.sound.peak)
      ? {
          through: {
            ...(o.inDb !== undefined ? { gainDb: Math.round((t.sound.peak - o.inDb) * 10) / 10 } : {}),
            ...(t.onsetMs !== undefined ? { latencyMs: Math.round(t.onsetMs) } : {}),
          },
        }
      : {}),
    ...(programs.length && main
      ? {
          programs: {
            tried: programs.length,
            changed: programs.filter((x) => ((s) => s && heard(s.before, s.sound.peak) && changed(s.sound, main.sound))(loudest(x, tap))).map((x) => Number(x.tag.slice(8))),
            silent: programs.filter((x) => ((s) => !s || !heard(s.before, s.sound.peak))(loudest(x, tap))).map((x) => Number(x.tag.slice(8))),
          },
        }
      : {}),
    ...(ccsTried.length ? { ccs: { tried: ccsTried, effective } } : {}),
    ...(o.answers ? { answers: o.answers } : {}),
  };
}

const list = (ns: readonly number[], word: (n: number) => string): string =>
  ns.length > 12 ? `${ns.slice(0, 12).map(word).join(', ')} and ${ns.length - 12} more` : ns.map(word).join(', ');

/** A line of a profile's, and the tier it says something of (decision 139). */
export type TieredLine = CheckLine & { readonly tier: CheckTier };

/** A profile in words, each line in its tier: of the parts run, the lines each says. */
export function deviceLines(p: DeviceProfile, o: { readonly title: string; readonly tapWords: (tap: string) => string }, parts: readonly ProbePart[] = ALL_PARTS): TieredLine[] {
  const lines: TieredLine[] = [];
  const at = (tier: CheckTier, l: CheckLine) => lines.push({ tier, ...l });
  if (parts.includes('identity')) {
    const id = p.identity?.filter((f) => f.label === 'Maker' || f.label === 'Product').map((f) => f.value);
    at(
      'device',
      id?.length ? { verdict: 'clear', says: `${o.title} says it is ${id.join(', ')}.` } : { verdict: 'look', says: `${o.title} did not say who it is: no reply to the inquiry.` },
    );
    const found = [...(p.channels.length && !probedThrough(p.as) ? ['an instrument'] : []), ...p.roles.map(aRole)];
    if (found.length) at('device', { verdict: 'clear', says: `Found to be ${found.join(' and ')}.` });
    if (p.as === 'visual') at('device', { verdict: 'look', says: `This computer cannot see ${o.title}'s light: watch it as it runs.` });
    if (p.answers) at('device', { verdict: 'clear', says: p.answers });
  }
  if (parts.includes('channel')) {
    if (!p.heardOn.length) at('wire', { verdict: 'warn', says: `${o.title} was heard nowhere: is its output routed to an input this computer hears, and turned up?` });
    else
      at('wire', {
        verdict: 'clear',
        says: `${o.title} ${probedThrough(p.as) ? 'passes sound' : `sounds on channel${p.channels.length === 1 ? '' : 's'} ${p.channels.join(', ')}`}, heard on ${p.heardOn.map(o.tapWords).join(', ')}.`,
      });
  }
  if (p.latencyMs !== undefined && !probedThrough(p.as))
    at('interplay', { verdict: 'clear', says: `Its notes sounded ${p.latencyMs} ms after they were sent, this input’s own latency in it.` });
  if (p.through)
    at('interplay', {
      verdict: 'clear',
      says: `Through it: ${p.through.gainDb !== undefined ? `${p.through.gainDb > 0 ? '+' : ''}${p.through.gainDb.toFixed(1)} dB` : 'heard'}${p.through.latencyMs !== undefined ? `, ${p.through.latencyMs} ms late` : ''}.`,
    });
  if (p.programs && parts.includes('programs')) {
    const { tried, changed: ch, silent } = p.programs;
    at(
      'interplay',
      ch.length
        ? { verdict: 'clear', says: `${ch.length} of ${tried} programs change its sound: ${list(ch, (n) => String(n + 1))}.` }
        : { verdict: 'look', says: `None of ${tried} programs changed its sound: it takes none on this channel, or they all sound alike.` },
    );
    if (silent.length)
      at('interplay', { verdict: 'look', says: `${silent.length} program${silent.length === 1 ? '' : 's'} sounded nothing: ${list(silent, (n) => String(n + 1))}.` });
  }
  if (p.ccs && parts.includes('ccs')) {
    const e = p.ccs.effective;
    at(
      'interplay',
      e.length
        ? {
            verdict: 'clear',
            says: `${e.length} of ${p.ccs.tried.length} CCs change its sound: ${list(
              e.map((x) => x.cc),
              (n) => `CC ${n}`,
            )}.`,
          }
        : { verdict: 'look', says: `None of ${p.ccs.tried.length} CCs changed its sound.` },
    );
    at('interplay', { verdict: 'look', says: `Each CC swept was left at 64: its value before is not known.` });
  }
  return lines;
}

/** Tiered lines as a result a tier, for the tiers given, in order; a tier with no line says nothing. */
export function tieredResults(lines: readonly TieredLine[], mode: CheckMode, tiers: readonly CheckTier[]): CheckResult[] {
  return tiers.flatMap((t) => {
    const of = lines.filter((l) => l.tier === t).map(({ verdict, says }): CheckLine => ({ verdict, says }));
    return of.length ? [resultOf(t, mode, of)] : [];
  });
}

/** A profile evaluated, a result for each tier its parts reach. */
export const deviceEvaluated = (p: DeviceProfile, o: Parameters<typeof deviceLines>[1], parts: readonly ProbePart[] = ALL_PARTS): CheckResult[] =>
  tieredResults(deviceLines(p, o, parts), 'evaluate', partTiers(parts));

/** A verify's plan from a profile kept: its channel, three programs and three CCs it found, each from the start of its list. */
export function verifyPlan(was: DeviceProfile, plan: Pick<DevicePlan, 'excite' | 'key' | 'parts'>): DevicePlan {
  return {
    as: was.as,
    channels: was.channels.length ? [was.channels[0]!] : [1],
    programs: was.programs?.changed.length ? Math.min(DEVICE_PROBE_BOUNDS.programs, Math.max(...was.programs.changed.slice(0, 3)) + 1) : 0,
    ccs: (was.ccs?.effective ?? []).slice(0, 3).map((x) => x.cc),
    ...plan,
  };
}

/**
 * A profile now against one kept, a result for each tier the parts run reach: the same device (Device), heard where it
 * was (Wire), through it as it was, its programs and CCs doing what they did (Interplay).
 */
export function deviceVerified(was: DeviceProfile, now: DeviceProfile, o: Parameters<typeof deviceLines>[1], parts: readonly ProbePart[] = ALL_PARTS): CheckResult[] {
  const lines: TieredLine[] = [];
  const at = (tier: CheckTier, l: CheckLine) => lines.push({ tier, ...l });
  const said = (p: DeviceProfile) => JSON.stringify(p.identity ?? null);
  if (parts.includes('identity')) {
    if (said(was) !== said(now)) at('device', { verdict: 'warn', says: `${o.title} says it is someone else now: another unit, or another firmware.` });
    else if (was.identity) at('device', { verdict: 'clear', says: `${o.title} says it is who it was.` });
    else at('device', { verdict: 'look', says: `${o.title} said nothing to the inquiry, as before.` });
  }
  if (parts.includes('channel')) {
    const gone = was.heardOn.filter((t) => !now.heardOn.includes(t));
    if (!now.heardOn.length) at('wire', { verdict: 'warn', says: `${o.title} is heard nowhere; it was on ${was.heardOn.map(o.tapWords).join(', ')}.` });
    else if (gone.length) at('wire', { verdict: 'warn', says: `${o.title} is no longer heard on ${gone.map(o.tapWords).join(', ')}.` });
    else at('wire', { verdict: 'clear', says: `${o.title} is heard where it was.` });
    if (was.channels.length && now.channels.length && was.channels[0] !== now.channels[0])
      at('wire', { verdict: 'warn', says: `${o.title} sounds on channel ${now.channels[0]}; it was on ${was.channels[0]}.` });
  }
  if (was.through?.gainDb !== undefined && now.through?.gainDb !== undefined && Math.abs(was.through.gainDb - now.through.gainDb) >= CHANGED.peak)
    at('interplay', { verdict: 'look', says: `Through it is ${(now.through.gainDb - was.through.gainDb).toFixed(1)} dB from what it was: a knob moved?` });
  const pIn = parts.includes('programs') ? (was.programs?.changed.filter((n) => n < (now.programs?.tried ?? 0)) ?? []) : [];
  const pLost = pIn.filter((n) => !now.programs?.changed.includes(n));
  if (pIn.length)
    at(
      'interplay',
      pLost.length
        ? { verdict: 'warn', says: `Program ${list(pLost, (n) => String(n + 1))} no longer changes its sound.` }
        : { verdict: 'clear', says: `Its programs change its sound as they did.` },
    );
  const cIn = parts.includes('ccs') ? (was.ccs?.effective ?? []).map((x) => x.cc).filter((c) => now.ccs?.tried.includes(c)) : [];
  const cLost = cIn.filter((c) => !now.ccs?.effective.some((x) => x.cc === c));
  if (cIn.length)
    at(
      'interplay',
      cLost.length
        ? { verdict: 'warn', says: `${list(cLost, (n) => `CC ${n}`)} no longer change${cLost.length === 1 ? 's' : ''} its sound.` }
        : { verdict: 'clear', says: `Its CCs change its sound as they did.` },
    );
  return tieredResults(lines, 'verify', partTiers(parts));
}

/**
 * What a capture keeps (decision 139): a device's profile is what its parts captured, so a run of some parts replaces
 * what those parts found on the profile kept and leaves the rest; the roles found are added to those kept.
 */
export function profileOfParts(was: DeviceProfile | undefined, now: DeviceProfile, parts: readonly ProbePart[]): DeviceProfile {
  if (!was || ALL_PARTS.every((x) => parts.includes(x))) return now;
  const take = <K extends keyof DeviceProfile>(part: ProbePart, keys: readonly K[]) =>
    Object.fromEntries(keys.flatMap((k) => ((parts.includes(part) ? now : was)[k] !== undefined ? [[k, (parts.includes(part) ? now : was)[k]]] : [])));
  return {
    ...take('identity', ['identity', 'answers']),
    ...take('channel', ['sound', 'through', 'latencyMs']),
    ...take('programs', ['programs']),
    ...take('ccs', ['ccs']),
    device: now.device,
    as: now.as,
    roles: [...new Set([...was.roles, ...now.roles])],
    channels: parts.includes('channel') ? now.channels : was.channels,
    heardOn: parts.includes('channel') ? now.heardOn : was.heardOn,
  } as DeviceProfile;
}

/**
 * The audio routes a device's profile shows (decision 109): its sound heard on an input's tracks, a cable from it into
 * that input at the jack the track carries, unless the setup has one already. Nothing from an input that heard it on
 * more than two tracks, or on all of them, as a microphone does, nor from a device's own USB audio of itself; one
 * route an input, at the first jack it was heard at.
 */
export function profileRoutes(p: DeviceProfile, taps: readonly ProbeTap[], has: readonly Pick<Route, 'from' | 'to' | 'signal'>[]): Route[] {
  const out: Route[] = [];
  const heardTaps = p.heardOn.map((id) => taps.find((t) => t.id === id)).filter((t): t is ProbeTap => !!t);
  for (const input of [...new Set(heardTaps.map((t) => t.device))]) {
    if (input === p.device) continue;
    const on = heardTaps.filter((t) => t.device === input);
    const all = taps.filter((t) => t.device === input);
    if (on.length > 2 || (all.length > 1 && on.length === all.length)) continue;
    if (has.some((r) => r.from === p.device && r.to === input && r.signal === 'audio')) continue;
    const jack = on.find((t) => t.jack)?.jack;
    out.push({ from: p.device, to: input, signal: 'audio', ...(jack ? { in: jack } : {}) });
  }
  return out;
}
