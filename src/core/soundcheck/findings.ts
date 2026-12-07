/**
 * What a soundcheck finds (decision 096): each note's measures held to the targets, a finding a line in words and a
 * verdict (`warn` red, `look` amber, decision 089), then the run's: how far to move the gain so its loudest note peaks
 * in the middle of the window, how its tuning stands, the worst silence and any hum. A finding says what to do where the
 * app can't do it; changing a device's level is the app's, by a parameter its driver declares, asked first. Pure.
 */
import { noteName } from '../midi/describe';
import type { NoteMeasure } from './measure';
import { DC_TOLD } from './measure';
import type { SoundcheckTargets } from './targets';

export type FindingKind = 'silent' | 'quiet' | 'hot' | 'clipping' | 'out-of-tune' | 'noisy' | 'hum' | 'dc';

export interface Finding {
  readonly kind: FindingKind;
  readonly verdict: 'warn' | 'look';
  readonly says: string;
}

const db = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB`;
const dbfs = (v: number) => (v === -Infinity ? 'silence' : `${v.toFixed(1)} dBFS`);

/** One note's findings against the targets; none when it is as the targets want it. */
export function findingsOf(m: NoteMeasure, t: SoundcheckTargets): Finding[] {
  const out: Finding[] = [];
  const add = (kind: FindingKind, verdict: Finding['verdict'], says: string) => out.push({ kind, verdict, says });
  if (!m.heard) {
    add('silent', 'warn', `Nothing heard: the loudest was ${dbfs(m.peakDb)} over a floor of ${dbfs(m.floorDb)}.`);
  } else if (m.clips > 0 || m.peakDb >= -0.1) {
    add('clipping', 'warn', `Clipping: ${m.clips ? `${m.clips} run${m.clips > 1 ? 's' : ''} at full scale` : `peaks at ${dbfs(m.peakDb)}`}.`);
  } else if (m.peakDb > t.peakHigh) {
    add('hot', 'look', `Hot: peaks at ${dbfs(m.peakDb)}, over ${dbfs(t.peakHigh)}.`);
  } else if (m.peakDb < t.peakLow) {
    add('quiet', 'look', `Quiet: peaks at ${dbfs(m.peakDb)}, under ${dbfs(t.peakLow)}.`);
  }
  if (m.cents !== undefined && Math.abs(m.cents) > t.cents)
    add('out-of-tune', 'look', `${Math.abs(m.cents).toFixed(0)} cents ${m.cents > 0 ? 'sharp' : 'flat'} of ${noteName(m.key)} (${m.pitchHz!.toFixed(1)} Hz).`);
  if (m.floorDb > t.floor) add('noisy', 'look', `A noisy floor: ${dbfs(m.floorDb)} between notes, over ${dbfs(t.floor)}.`);
  if (m.hum && m.hum.db >= t.hum) add('hum', 'look', `Hum at ${m.hum.hz} Hz, ${db(m.hum.db)} over the silence around it (${dbfs(m.hum.levelDb)}): a ground loop, most likely.`);
  if (m.heard && Math.abs(m.dc) >= DC_TOLD) add('dc', 'look', `A DC offset of ${(m.dc * 100).toFixed(1)} % of full scale.`);
  return out;
}

/** A run's findings as a whole. */
export interface RunSummary {
  /** Notes played, and heard. */
  readonly notes: number;
  readonly heard: number;
  /** The loudest peak heard, dBFS. */
  readonly peakDb: number;
  /** How far to move the gain so the loudest note peaks in the middle of the window, dB; 0 within it. */
  readonly gainDb: number;
  /** The tuning of the notes with a pitch: their mean and widest offsets, cents. */
  readonly cents?: { readonly mean: number; readonly widest: number; readonly notes: number };
  /** The loudest silence, dBFS RMS. */
  readonly floorDb: number;
  readonly hum?: NoteMeasure['hum'];
  /** The run's lines, most urgent first. */
  readonly says: readonly Finding[];
}

/** A run's summary: what the notes heard say together. */
export function summaryOf(ms: readonly NoteMeasure[], t: SoundcheckTargets): RunSummary {
  const heardOnes = ms.filter((m) => m.heard);
  const peakDb = Math.max(-Infinity, ...heardOnes.map((m) => m.peakDb));
  const middle = (t.peakLow + t.peakHigh) / 2;
  const clipped = heardOnes.some((m) => m.clips > 0 || m.peakDb >= -0.1);
  const gainDb = !heardOnes.length || (!clipped && peakDb >= t.peakLow && peakDb <= t.peakHigh) ? 0 : middle - peakDb;
  const pitched = heardOnes.filter((m) => m.cents !== undefined);
  const cents = pitched.length
    ? {
        mean: pitched.reduce((s, m) => s + m.cents!, 0) / pitched.length,
        widest: pitched.reduce((w, m) => (Math.abs(m.cents!) > Math.abs(w) ? m.cents! : w), 0),
        notes: pitched.length,
      }
    : undefined;
  const floorDb = Math.max(-Infinity, ...ms.map((m) => m.floorDb));
  const hum = ms.reduce<NoteMeasure['hum']>((h, m) => (m.hum && (!h || m.hum.db > h.db) ? m.hum : h), undefined);

  const says: Finding[] = [];
  const add = (kind: FindingKind, verdict: Finding['verdict'], line: string) => says.push({ kind, verdict, says: line });
  if (!heardOnes.length) add('silent', 'warn', `None of the ${ms.length} notes was heard: check the setup's path to this input first.`);
  else {
    if (heardOnes.length < ms.length)
      add(
        'silent',
        'warn',
        `${ms.length - heardOnes.length} of ${ms.length} notes not heard: ${ms
          .filter((m) => !m.heard)
          .map((m) => noteName(m.key))
          .join(', ')}.`,
      );
    if (clipped) add('clipping', 'warn', `Clipping: turn the gain down about ${db(-gainDb).replace('+', '')}, the device's level first, then the input's gain.`);
    else if (gainDb > 0) add('quiet', 'look', `The loudest note peaks at ${dbfs(peakDb)}: turn up about ${db(gainDb)}, the device's own level first, then the input's gain.`);
    else if (gainDb < 0) add('hot', 'look', `The loudest note peaks at ${dbfs(peakDb)}: turn down about ${db(-gainDb).replace('+', '')}.`);
  }
  if (cents) {
    const off = pitched.filter((m) => Math.abs(m.cents!) > t.cents);
    if (Math.abs(cents.mean) > t.cents)
      add('out-of-tune', 'look', `Tuned ${Math.abs(cents.mean).toFixed(0)} cents ${cents.mean > 0 ? 'sharp' : 'flat'} on average: its master tune, most likely.`);
    else if (off.length) add('out-of-tune', 'look', `${off.length} of ${pitched.length} notes out of tune, widest ${cents.widest.toFixed(0)} cents.`);
  }
  if (floorDb > t.floor) add('noisy', 'look', `The silence between notes reaches ${dbfs(floorDb)}, over ${dbfs(t.floor)}.`);
  if (hum && hum.db >= t.hum)
    add('hum', 'look', `Hum at ${hum.hz} Hz, ${db(hum.db)} over the silence: a ground loop, most likely; try another power outlet or a DI's ground lift.`);
  says.sort((a, b) => (a.verdict === b.verdict ? 0 : a.verdict === 'warn' ? -1 : 1));
  return { notes: ms.length, heard: heardOnes.length, peakDb, gainDb, ...(cents ? { cents } : {}), floorDb, ...(hum ? { hum } : {}), says };
}
