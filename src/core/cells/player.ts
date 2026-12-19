/**
 * Cells for every score (decision 187): a MIDI score's own cells player, its text cells' import of its notes (`cellsFromMidi`,
 * a line a part), its tempo and swing `free()`s on its bar, each part's voice taken `from` an instrument so the score
 * plays live from its text (decision 154) as a score of cells does; the empty score, a bar and its tempo with nothing
 * on it; and a click on the bar's beats. Where the import doesn't give back every note where it was (a note moved onto
 * the grid, one dropped), there is no player, and the score plays from its notes, saying so. Pure.
 */
import { cellsFromMidi } from '@yggi/cells';
import type { Smf } from '@yggi/cells/midi';
import type { MidiFile } from '../midi/smf';
import { scorePartsOf } from '../midi/parts';
import { CELLS_KIT } from './through';

/** A part's line in the player's text, by its place among the score's parts: `&part0`, its voice `&part0Voice`. */
export const playerLine = (at: number): string => `part${at}`;

/** The instruments a player's voices are first taken from, before a part is put on one (each written anew as it is). */
export const PLAYER_VOICE = 'zell_lead';
/** The kit a click's tick is taken from. */
export const CLICK_KIT = 'drumkit';

/** The swing a player's bar offers: its eighths' second, straight to a triplet's and past. */
export const SWING_FREE = { lo: 0.5, hi: 0.75 } as const;
/** The tempo the empty score's bar offers, in quarter notes a minute. */
export const EMPTY_TEMPO = { bpm: 120, lo: 40, hi: 240 } as const;

/** A score's cells player: its text, and the voices each part is, by part id (`track:channel`). */
export interface CellsPlayer {
  readonly text: string;
  readonly voices: ReadonlyMap<string, readonly string[]>;
}

/** The score as cells reads a MIDI file: a track a part, named by its place, so the import names its lines by it. */
function smfOf(file: MidiFile): Smf {
  const parts = scorePartsOf(file);
  return {
    format: 1,
    ppq: file.ppq,
    tracks: parts.map((p, at) => ({
      name: playerLine(at),
      notes: file.notes
        .filter((n) => n.track === p.track && n.channel === p.channel)
        .map((n) => ({ channel: n.channel + 1, key: n.key, velocity: n.velocity, tick: n.tick, end: n.tick + n.ticks })),
      bends: [],
      programs: [],
    })),
    tempos: file.tempos.map((t) => ({ tick: t.tick, micros: t.micros })),
    meters: file.meters.map((m) => ({ tick: m.tick, num: m.numerator, den: m.denominator })),
  };
}

/**
 * A MIDI score's cells player, or why there is none: cells' import of its parts, a line each, every note where it was;
 * its bar's swing a `free()` beside its tempo; each melodic part's voice line one taken `from` an instrument (a part of
 * drums its drums from cells' General MIDI kit), so a part is put on an instrument by writing that line anew (`textPiece`).
 */
export function cellsPlayerOf(file: MidiFile, title: string): CellsPlayer | { readonly why: string } {
  const parts = scorePartsOf(file);
  if (!parts.length) return { why: 'it has no notes' };
  if (file.tempos.length > 1) return { why: 'its tempo changes as it plays' };
  let im: ReturnType<typeof cellsFromMidi>;
  try {
    im = cellsFromMidi(smfOf(file), title, { free: true, split: 'tracks' });
  } catch (e) {
    return { why: `cells can't read it: ${e instanceof Error ? e.message : String(e)}` };
  }
  if (im.moved || im.dropped || im.notes !== file.notes.length)
    return { why: `cells' import moves ${im.moved} of its notes onto its grid and leaves out ${im.dropped + Math.max(0, file.notes.length - im.notes - im.dropped)}` };
  const lines = im.source.split('\n');
  const voices = new Map<string, string[]>();
  const drums: string[] = [];
  const out: string[] = [];
  for (const line of lines) {
    const bar = /^&bar (.*step=free\([^)]*\).*)$/.exec(line);
    if (bar) {
      out.push(`&bar ${bar[1]} swing=8n:free(.5, ${SWING_FREE.lo}..${SWING_FREE.hi})`);
      continue;
    }
    const voice = /^&(part(\d+)\w*Voice) .*?(loop=\S+)/.exec(line);
    if (voice) {
      const part = parts[Number(voice[2])];
      if (part) voices.set(part.id, [...(voices.get(part.id) ?? []), voice[1]!]);
      out.push(`&${voice[1]} ${voice[3]} from ${PLAYER_VOICE}`);
      continue;
    }
    // (a drum: a voice of the General MIDI kit by its name, as cells' import names them; gathered onto one line from it)
    const drum = /^&([a-z]\w*) note=\d+ /.exec(line);
    if (drum) {
      drums.push(drum[1]!);
      continue;
    }
    if (line.startsWith('&out') && drums.length) out.push(`${drums.map((d) => `&${d}`).join(', ')} from ${CELLS_KIT}`);
    out.push(line);
  }
  // (a part of drums is the kit's voices its line strikes)
  for (const [at, p] of parts.entries()) {
    if (!p.drums) continue;
    const line = lines.find((l) => l.startsWith(`&${playerLine(at)} `)) ?? '';
    const struck = drums.filter((d) => new RegExp(`&${d}\\b`).test(line));
    if (struck.length) voices.set(p.id, struck);
  }
  for (const p of parts) if (!voices.has(p.id)) return { why: `cells' import gives ${p.label} no voice of its own` };
  return { text: out.join('\n'), voices };
}

/** The empty score (decision 187): a bar in its meter and its tempo, free, with nothing on it; what an instrument's page starts from. */
export const emptyScoreText = (meter = '4/4', bpm: number = EMPTY_TEMPO.bpm): string =>
  `&bar meter("${meter}") step=free(${Math.round(bpm)}bpm, ${EMPTY_TEMPO.lo}..${EMPTY_TEMPO.hi}) swing=8n:free(.5, ${SWING_FREE.lo}..${SWING_FREE.hi})`;

/** The beats of a meter, each a step of its bar: a bar of 6/8 two beats of a dotted quarter, 4/4 four quarters. */
export function beatsOf(meter: string): { readonly beats: number; readonly step: string } {
  const [n = 4, d = 4] = meter.split('/').map(Number);
  // (a compound meter, 6/8 or 9/8 or 12/8, counts its beats in threes of its unit)
  if (d === 8 && n % 3 === 0 && n > 3) return { beats: n / 3, step: '4n.' };
  return { beats: n, step: `${d}n` };
}

/**
 * A click on a score's beats (decision 187): its downbeat louder, a line of its own on the kit's tick, mixed into its
 * text's `&out` (the out the empty score has none of, written); the meter its bar's.
 */
export function withClick(text: string, meter = '4/4', level = 0.3): string {
  const { beats, step } = beatsOf(meter);
  const out = text.split('\n');
  const click = `&clickBeats * &clickTick * ${level}`;
  const accents = [1, ...Array.from({ length: beats - 1 }, () => 0.5)].join(' ');
  const lines = [`&clickBeats map=amp step=${step} ${accents}`, `&clickTick=tick from ${CLICK_KIT}`];
  const at = out.findIndex((l) => /^&out\b.*\[/.test(l));
  if (at < 0) return [...out, ...lines, `&out map=sample [${click}]`].join('\n');
  out.splice(at, 0, ...lines);
  out[at + 2] = out[at + 2]!.replace('[', `[${click}, `);
  return out.join('\n');
}

/** Whether a text offers its swing as a `free()` on its bar's eighths, as a player and the empty score do. */
export const SWUNG = /swing=8n:free\(/;

/** A player's swing set: its bar's swing `free()`'s value, its range kept. */
export const withSwing = (text: string, swing: number): string =>
  text.replace(/swing=8n:free\([^,]*,/, `swing=8n:free(${Math.round(Math.max(SWING_FREE.lo, Math.min(SWING_FREE.hi, swing)) * 100) / 100},`);
