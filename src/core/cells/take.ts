/**
 * A take of a performance played live (#156, decision 116): the piece it began with and every move made as it played, each
 * by the player's frame it held from, so the same moves rendered headless on cells' own player give the same sound. A
 * knob turned in place is held from the frame the shell says; a piece loaded anew is heard from the second it says. Pure.
 */
import { createPlayer, DEFAULT_WINDOW, type PlayerOptions } from '@yggi/cells';

/** A move as it was made live: a knob by its cell, the piece written anew, or a played `free()` set (its tempo, in bpm). */
export type TakeMove =
  | { readonly frame: number; readonly cell: string; readonly value: number; readonly knob: string; readonly voicing: number }
  | { readonly frame: number; readonly load: string; readonly knob?: string; readonly value?: number; readonly voicing?: number }
  | { readonly frame: number; readonly free: number; readonly value: number; readonly tempo: true };

export interface Take {
  /** The piece it began with. */
  readonly text: string;
  readonly rate: number;
  /** The blocks the live player renders at a time (cells' `DEFAULT_CHUNK`). */
  readonly chunk: number;
  readonly moves: readonly TakeMove[];
}

/** cells' shell renders blocks of 512 frames, four render quanta (`DEFAULT_CHUNK` of `@yggi/cells/web`). */
export const LIVE_CHUNK = 512;

/**
 * The take's first `frames` frames rendered headless: the same player, window and blocks the shell runs, each move made
 * where it was made live (a knob before the block it holds from, a load before the block its second falls in).
 */
export function replayTake(
  take: Take,
  frames: number,
  options: Pick<PlayerOptions, 'compile' | 'sounds'> = {},
): { readonly channels: [Float32Array, Float32Array]; readonly problems: readonly string[] } {
  const player = createPlayer({ sampleRate: take.rate, window: DEFAULT_WINDOW, ...options });
  const problems: string[] = [];
  const first = player.load(take.text);
  if (!first.ok) return { channels: [new Float32Array(0), new Float32Array(0)], problems: first.diagnostics.map((d) => d.message) };
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);
  const moves = [...take.moves].sort((a, b) => a.frame - b.frame);
  let next = 0;
  while (player.position < frames) {
    const at = player.position;
    for (; next < moves.length && moves[next]!.frame < at + take.chunk; next++) {
      const m = moves[next]!;
      if ('load' in m) {
        const l = player.load(m.load, m.frame / take.rate);
        if (!l.ok) problems.push(`a load at frame ${m.frame} did not compile`);
      } else if ('free' in m) {
        if (!player.set(m.free, m.value, m.frame / take.rate)) problems.push(`free() ${m.free} was not set at frame ${m.frame}`);
      } else if (!player.knob(m.cell, m.value, m.frame / take.rate)) problems.push(`${m.cell} did not turn at frame ${m.frame}`);
    }
    const got = player.render(take.chunk);
    const n = Math.min(take.chunk, frames - at);
    left.set(got.mix[0].subarray(0, n), at);
    right.set((got.mix[1] ?? got.mix[0]).subarray(0, n), at);
  }
  return { channels: [left, right], problems };
}

/**
 * How far one recording is from another, as the loudest the difference gets against the loudest the reference gets,
 * in dB (−Infinity where they are equal): the measure #156 bounds at −60 dB.
 */
export function differenceDb(heard: readonly Float32Array[], reference: readonly Float32Array[]): number {
  let peak = 0;
  let diff = 0;
  for (let c = 0; c < reference.length; c++) {
    const r = reference[c]!;
    const h = heard[c] ?? heard[0]!;
    const n = Math.min(r.length, h.length);
    for (let i = 0; i < n; i++) {
      peak = Math.max(peak, Math.abs(r[i]!));
      diff = Math.max(diff, Math.abs(r[i]! - h[i]!));
    }
  }
  if (diff === 0) return -Infinity;
  return peak === 0 ? Infinity : 20 * Math.log10(diff / peak);
}

/** A take's moves told as lines for its page: when, which voice's knob, to what. */
export function movesTold(take: Take, names: (voicing: number) => string): string[] {
  return take.moves.map((m) => {
    const s = (m.frame / take.rate).toFixed(3);
    if ('free' in m) return `${s} s: the tempo to ${Math.round(m.value * 10) / 10} BPM`;
    const who = m.voicing !== undefined ? `${names(m.voicing)} ` : '';
    const what = m.knob !== undefined && m.value !== undefined ? `${m.knob} to ${Math.round(m.value * 100)} %` : 'the piece written anew';
    return `${s} s: ${who}${what}${'load' in m ? ' (loaded on its beat)' : ''}`;
  });
}
