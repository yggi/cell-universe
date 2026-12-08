/**
 * Whether the computer hears the interface it means to (decision 100): an input opened by an interface's label may be
 * something else. Chrome for Android, for one, hides which input it gives, and the tablet's microphone is always there.
 * Told by what the input gives (how many channels, against the counts its driver names tracks for), by what it holds
 * in silence (one signal copied to every channel is a microphone's or a stereo pair of one, not a mixer's channels),
 * and best by the probe: a device played and heard on one of its channels alone is heard on a line, not in the room,
 * since a microphone hears a sound on all its channels at once. Pure.
 */
import { peakDb } from '../setups/listen';
import type { RoutingMap } from './probe';
import { resultOf, type CheckLine, type CheckResult } from './tiers';

/** An input as opened: its device's page and title, the label it was opened as, the channels it gives, the counts its driver names tracks for. */
export interface OpenedInput {
  readonly device: string;
  readonly title: string;
  readonly label: string;
  readonly channels: number;
  /** The channel counts its driver knows its tracks at (the L6max's 14); none where any count will do. */
  readonly expected: readonly number[];
  /** Its tracks' tap ids (`<device>#<track>`), for what the probe heard on them. */
  readonly taps: readonly string[];
  /** Whether its channels held one signal in silence, and how loud that silence was, dBFS. */
  readonly copies?: boolean;
  readonly floorDb?: number;
}

/** How alike two channels may be, as a share of the louder's peak, and still be copies of one signal. */
const ALIKE = 1e-3;

/**
 * Whether every channel of some audio holds one signal: each sample of each channel within a thousandth of the first's
 * peak of the first channel's. Undefined with one channel, or with nothing to tell by (digital silence).
 */
export function copiesOf(channels: readonly Float32Array[]): boolean | undefined {
  if (channels.length < 2) return undefined;
  const first = channels[0]!;
  let peak = 0;
  for (let i = 0; i < first.length; i++) peak = Math.max(peak, Math.abs(first[i]!));
  if (peak === 0) return undefined;
  const near = peak * ALIKE;
  for (const c of channels.slice(1)) for (let i = 0; i < Math.min(c.length, first.length); i++) if (Math.abs(c[i]! - first[i]!) > near) return false;
  return true;
}

/** The loudest of some channels in silence, dBFS. */
export const floorOf = (channels: readonly Float32Array[]): number => Math.max(-Infinity, ...channels.map(peakDb));

/**
 * Each input said in words: the label it was opened as; a channel count its driver doesn't know, a warning; copies, to
 * look at; and from a probe's map, a source heard on one channel alone (clear: a line), or on every channel alike
 * (a warning: a microphone in the room). Untold until a probe, to look at.
 */
export function hearingLines(inputs: readonly OpenedInput[], map?: RoutingMap, title: (id: string) => string = (s) => s): CheckLine[] {
  const lines: CheckLine[] = [];
  for (const i of inputs) {
    const ch = `${i.channels} channel${i.channels === 1 ? '' : 's'}`;
    lines.push({
      verdict: 'clear',
      says: `${i.title} is opened as “${i.label}”, ${ch}${i.floorDb !== undefined && i.floorDb > -Infinity ? `, ${i.floorDb.toFixed(0)} dBFS in silence` : ''}.`,
    });
    if (i.expected.length && !i.expected.includes(i.channels))
      lines.push({
        verdict: 'warn',
        says: `${i.title} gives ${ch}; its USB audio gives ${i.expected.join(' or ')}: probably not it, but a microphone or the system's default input.`,
      });
    if (i.copies) lines.push({ verdict: 'look', says: `${i.title}'s channels hold one signal in silence: a microphone, or one input on every channel, not a mixer's channels.` });
    if (!map) continue;
    const by = Object.entries(map.heard).map(([source, taps]) => ({ source, on: taps.filter((t) => i.taps.includes(t)) }));
    const alone = by.find((b) => b.on.length >= 1 && b.on.length < i.taps.length && i.taps.length > 1);
    const everywhere = by.find((b) => i.taps.length > 1 && b.on.length === i.taps.length);
    if (alone)
      lines.push({
        verdict: 'clear',
        says: `${i.title} heard ${title(alone.source)} on ${alone.on.length === 1 ? 'one channel' : `${alone.on.length} channels`} alone: its own lines, not a microphone.`,
      });
    else if (everywhere) lines.push({ verdict: 'warn', says: `${i.title} heard ${title(everywhere.source)} on every channel alike: a microphone in the room, not the interface?` });
    else if (by.every((b) => !b.on.length))
      lines.push({ verdict: 'look', says: `${i.title} heard none of the devices played: not told apart from a microphone with the speakers down.` });
  }
  if (!map && inputs.some((i) => i.taps.length > 1)) lines.push({ verdict: 'look', says: 'Probe to be sure: a device heard on one channel alone is heard on a line.' });
  return lines;
}

/** The inputs heard, as the connection tier's evaluation of what this computer listens to. */
export const hearingChecked = (inputs: readonly OpenedInput[], map?: RoutingMap, title?: (id: string) => string): CheckResult =>
  resultOf('connection', 'evaluate', hearingLines(inputs, map, title));
