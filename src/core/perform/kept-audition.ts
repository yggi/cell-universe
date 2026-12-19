/**
 * An audition kept (decision 184, #350 step 8, #339's step 8): what plays on an instrument now, written as a play. Its
 * lead score's parts on the instrument (none where it is played along), this computer's keys a live part into the same
 * instrument, and an accompaniment's parts with the score they are of on their own voice. Kept in a setup, the keys'
 * part joins the setup's live parts, so the instrument is played from the keys while the app runs on it, and the play
 * names the setup it goes with. Pure.
 */
import type { PlayChain, PlayPart } from '../format/play';
import { chainOfVoicing, type Performance, type Voicing } from './performance';

/** A play's tag where it starts as the person runs the app on its setup: an audition kept in the setup. */
export const WITH_SETUP_TAG = 'with-setup';

/** The keys' part's name in a kept audition's mix. */
export const KEYS_PART = 'Keys';

export interface AuditionNow {
  /** The lead score's parts, each on the instrument; none where the lead is left to a hand (played along). */
  readonly lead: readonly Voicing[];
  /** The instrument the keys play: its voicing's target, knobs and choices; a device's channel where its voice has one. */
  readonly keys: Voicing;
  readonly channel?: number;
  /** An accompaniment: its score's page, its parts (`track:channel`, the score's own), the voice they play on. */
  readonly backing?: { readonly score: string; readonly parts: readonly string[]; readonly to: string };
  readonly transpose: number;
  readonly loop: boolean;
  /** The setup it is kept with, by page. */
  readonly setup?: string;
}

/** The keys' live part: from this computer into the instrument, on its channel where it is a device's voice. */
export function keysPart(a: Pick<AuditionNow, 'keys' | 'channel'>): PlayPart {
  const c = chainOfVoicing({ ...a.keys, part: '' });
  const chain: PlayChain = a.channel ? { ...c, instrument: { ...c.instrument!, channel: a.channel } } : c;
  return { from: 'computer', name: KEYS_PART, chain };
}

/** A running audition as a play: its lead's voices, then its accompaniment's parts and the keys' live part. */
export function auditionPlay(a: AuditionNow): Performance {
  const backing: PlayPart[] = (a.backing?.parts ?? []).map((part) => ({ part, score: a.backing!.score, chain: chainOfVoicing({ part, to: a.backing!.to }) }));
  return {
    voicings: [...a.lead],
    transpose: a.transpose,
    tempo: 1,
    swing: 0.5,
    loop: a.loop,
    ...(a.setup ? { setup: a.setup } : {}),
    others: [...backing, keysPart(a)],
  };
}

/** Where a live part plays into: its instrument's page and voice, or its layers'. */
const ends = (c: PlayChain | undefined): unknown => (c?.instrument ? [c.instrument.to, c.instrument.voice ?? ''] : (c?.layers ?? []).map(ends));
const into = (p: PlayPart): string => JSON.stringify(ends(p.chain));

/** A setup's live parts with one more: one from the same source into the same instrument replaced by it, else it added. */
export function withLivePart(parts: readonly PlayPart[], part: PlayPart): PlayPart[] {
  const same = (p: PlayPart) => p.from === part.from && into(p) === into(part);
  return parts.some(same) ? parts.map((p) => (same(p) ? part : p)) : [...parts, part];
}
