// Processors of audio played in order (decision 185 step 7, route A): each a processor of cells over a live input
// (`&in s=input(in)`, decision 180) on a shell of its own, what comes in played into the first, each into the next, the
// last into where it goes. A setup's main chain, a play's main chain and a part's own chain are each one. A part's own
// is behind its instrument, played on a shell of its own (`laneOf`), its start laid on the play's: what it plays is held
// back on a delay until it is heard with the rest, so the play keeps one clock.
import { isItem, type ItemPage } from '../core';
import { takesInput, AUDIO_INPUT } from '../core/cells/audio';
import { instrumentText } from '../core/cells/through';
import { HANDS_RING, playLive, type LiveAsk, type LivePiece } from '../web/cells/live';
import { cells } from './cells.svelte';
import { pageNamed } from './remotes.svelte';

/** The most processors a chain holds. */
export const CHAIN_MOST = 3;
/** The longest a part's chain is held back to be heard with the rest, in seconds: a shell's start and its rings, and more. */
export const LANE_HOLD_MOST = 4;

/** A chain played: where what goes through it is played in, the seconds it adds, and a stop. */
export interface PlayedChain {
  readonly head: AudioNode;
  readonly latency: number;
  close(): void;
}

/** Each processor's piece over its live input, by page, in order; why not where one is none. */
export async function chainTexts(names: readonly string[]): Promise<{ readonly texts: string[] } | { readonly why: string }> {
  const texts: string[] = [];
  for (const n of names.slice(0, CHAIN_MOST)) {
    const page = pageNamed(n);
    if (!page || !isItem(page)) return { why: `${n} is not in the library.` };
    const text = instrumentText(await cells.textOf(page as ItemPage));
    if (!text || !takesInput(text)) return { why: `${page.title} plays over no live input: a line like &in s=input(${AUDIO_INPUT}).` };
    texts.push(text);
  }
  return { texts };
}

/** Processors of audio played into `into`, the last first: the gain the first plays over is where its sound comes in. */
export async function playChain(context: AudioContext, texts: readonly string[], into: AudioNode, stopped: () => boolean = () => false): Promise<PlayedChain> {
  const pieces: LivePiece[] = [];
  const close = () => pieces.forEach((p) => p.close());
  let at: AudioNode = into;
  try {
    for (let i = texts.length - 1; i >= 0; i--) {
      if (stopped()) break;
      const piece = await playLive({ text: texts[i]!, pages: [], sounds: {}, context, destination: at, ring: HANDS_RING, voices: true, inputs: [AUDIO_INPUT] });
      pieces.push(piece);
      const gain = context.createGain();
      piece.connect(AUDIO_INPUT, gain);
      at = gain;
    }
  } catch (e) {
    close();
    throw e;
  }
  return { head: at, latency: pieces.reduce((a, p) => a + p.latency, 0), close };
}

/** A part with processors of audio, played on its own: its instrument's piece, its chain, held back to be heard with the rest. */
export interface Lane {
  /** The context's second its piece's first frame is heard at, out of its chain, before it is held back. */
  readonly heard: number;
  /** Lays it on the play's start: what its piece plays at a second is heard when the play's piece plays that second. */
  align(start: number): boolean;
  close(): void;
}

/**
 * A part's instrument and its processors of audio played into `into` (decision 185 step 7): silent till laid on the
 * play's start, then held back by as much as its own start came before it.
 */
export async function laneOf(ask: Omit<LiveAsk, 'destination'> & { readonly into: AudioNode; readonly audio: readonly string[] }): Promise<Lane> {
  const { context } = ask;
  const texts = await chainTexts(ask.audio);
  if ('why' in texts) throw new Error(texts.why);
  const gate = context.createGain();
  gate.gain.value = 0;
  const hold = context.createDelay(LANE_HOLD_MOST);
  hold.connect(gate);
  gate.connect(ask.into);
  const chain = await playChain(context, texts.texts, hold);
  let piece: LivePiece;
  try {
    piece = await playLive({ ...ask, destination: chain.head });
  } catch (e) {
    chain.close();
    throw e;
  }
  const heard = piece.start + chain.latency;
  return {
    heard,
    align(start) {
      const by = start - heard;
      // (it began after the play's piece: nothing to hold it back by; heard as it is, late)
      hold.delayTime.value = Math.max(0, Math.min(LANE_HOLD_MOST, by));
      gate.gain.setValueAtTime(1, Math.max(context.currentTime, start));
      return by >= 0 && by <= LANE_HOLD_MOST;
    },
    close() {
      piece.close();
      chain.close();
      gate.disconnect();
    },
  };
}
