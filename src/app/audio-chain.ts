// Processors of audio played in order (decision 185 step 7, route A): each a processor of cells over a live input
// (`&in s=input(in)`, decision 180) on a shell of its own, what comes in played into the first, each into the next, the
// last into where it goes. A setup's main chain, a play's main chain and a part's own chain are each one. A part's own
// is behind its instrument, played on a shell of its own (`laneOf`), its start laid on the play's: what it plays is held
// back on a delay until it is heard with the rest, so the play keeps one clock.
import { compileSource } from '@yggi/cells';
import { controlsOf, type Control } from '@yggi/cells/edit';
import { isItem, type ItemPage, type StageValues } from '../core';
import { freeValuesOf } from '../core/perform/face';
import { takesInput, AUDIO_INPUT } from '../core/cells/audio';
import { instrumentText } from '../core/cells/through';
import { HANDS_RING, playLive, type LiveAsk, type LivePiece } from '../web/cells/live';
import { cells } from './cells.svelte';
import { pageNamed } from './remotes.svelte';
import { hardwareRouteOf, isDeviceStage, playHardware } from './hardware-stage';
import { setups } from './setups.svelte';

/** The audio routes a device's stage is sent and taken back by: the setup the app runs on's. */
const chainRoutes = () => setups.loadedPage()?.routes ?? [];

/** The most processors a chain holds. */
export const CHAIN_MOST = 3;
/** The longest a part's chain is held back to be heard with the rest, in seconds: a shell's start and its rings, and more. */
export const LANE_HOLD_MOST = 4;

/** A chain played: where what goes through it is played in, the seconds it adds, a control moved as it plays, and a stop. */
export interface PlayedChain {
  readonly head: AudioNode;
  readonly latency: number;
  /** Its `stage`th processor's control at `index` moved, from now, no compile (cells' decision 127); false where it can't be. */
  move(stage: number, index: number, value: number): Promise<boolean>;
  close(): void;
}

/** The play's chains as it plays, by where they are (`main`, `part:<id>`, `audio:<name>`): what moves their controls. */
const playing = new Map<string, PlayedChain['move']>();

/** A chain of the play that plays kept for its controls to be moved; a stop that lets it go. */
export function chainPlaying(where: string, move: PlayedChain['move']): () => void {
  playing.set(where, move);
  return () => void (playing.get(where) === move && playing.delete(where));
}

/** Whether a chain plays there now: its controls are moved on it rather than played again. */
export const chainPlays = (where: string): boolean => playing.has(where);

/** A control of a processor of audio on a chain of the play that plays moved, from now; false where none plays there. */
export const moveStage = (where: string, stage: number, index: number, value: number): Promise<boolean> => playing.get(where)?.(stage, index, value) ?? Promise.resolve(false);

/** A processor of audio's controls: its piece's `free()`s it plays. */
export const audioControls = (text: string): Control[] => controlsOf(compileSource(text), text).filter((c) => c.played);

/** A processor of events' controls, its page's piece read by cells (decision 188): none where it is an engine's or not cells'. */
export async function eventControls(name: string): Promise<Control[]> {
  const page = pageNamed(name);
  if (!page || !isItem(page) || !(page as ItemPage).cells) return [];
  const text = instrumentText(await cells.textOf(page as ItemPage));
  // (every one, not only those moved as it plays: a processor of events plays its piece anew with them)
  return text ? controlsOf(compileSource(text), text) : [];
}

/** A stage of a chain as it plays: a processor's piece of cells, or a device sent through and back (./hardware-stage.ts). */
export type ChainStage = { readonly text: string } | { readonly device: string };

/**
 * Each processor's piece over its live input, by page, in order, a device's stage among them where its setup's routes
 * reach it (`stages`; `texts` the pieces alone); why not where one is none.
 */
export async function chainTexts(names: readonly string[]): Promise<{ readonly texts: string[]; readonly stages: ChainStage[] } | { readonly why: string }> {
  const texts: string[] = [];
  const stages: ChainStage[] = [];
  for (const n of names.slice(0, CHAIN_MOST)) {
    if (isDeviceStage(n)) {
      const route = hardwareRouteOf(n, chainRoutes());
      if ('why' in route) return { why: `${pageNamed(n)!.title}: ${route.why}.` };
      stages.push({ device: n });
      continue;
    }
    const page = pageNamed(n);
    if (!page || !isItem(page)) return { why: `${n} is not in the library.` };
    const text = instrumentText(await cells.textOf(page as ItemPage));
    if (!text || !takesInput(text)) return { why: `${page.title} plays over no live input: a line like &in s=input(${AUDIO_INPUT}).` };
    texts.push(text);
    stages.push({ text });
  }
  return { texts, stages };
}

/** Processors of audio played into `into`, the last first: the gain the first plays over is where its sound comes in. */
export async function playChain(
  context: AudioContext,
  texts: readonly (string | ChainStage)[],
  into: AudioNode,
  stopped: () => boolean = () => false,
  /** Each processor's values where it is used (decision 186), by its place: set as it starts. */
  values: readonly (StageValues | undefined)[] = [],
): Promise<PlayedChain> {
  const pieces: { readonly latency: number; close(): void }[] = [];
  /** By place in the chain, first to last. */
  const at: (LivePiece | undefined)[] = [];
  const close = () => pieces.forEach((p) => p.close());
  let next: AudioNode = into;
  try {
    for (let i = texts.length - 1; i >= 0; i--) {
      if (stopped()) break;
      const stage = texts[i]!;
      if (typeof stage !== 'string' && 'device' in stage) {
        // a device: sent out of its interface and back (the owner's ask of 2026-12-20), its round trip its latency
        const played = await playHardware(context, stage.device, chainRoutes(), next, values[i]);
        pieces.push(played);
        next = played.head;
        continue;
      }
      const text = typeof stage === 'string' ? stage : stage.text;
      const piece = await playLive({ text, pages: [], sounds: {}, context, destination: next, ring: HANDS_RING, voices: true, inputs: [AUDIO_INPUT] });
      pieces.push(piece);
      at[i] = piece;
      for (const m of freeValuesOf(audioControls(text), values[i])) await piece.set(m.index, m.value);
      const gain = context.createGain();
      piece.connect(AUDIO_INPUT, gain);
      next = gain;
    }
  } catch (e) {
    close();
    throw e;
  }
  return {
    head: next,
    latency: pieces.reduce((a, p) => a + p.latency, 0),
    move: async (stage, index, value) => !!(await at[stage]?.set(index, value))?.ok,
    close,
  };
}

/** A part with processors of audio, played on its own: its instrument's piece, its chain, held back to be heard with the rest. */
export interface Lane {
  /** The context's second its piece's first frame is heard at, out of its chain, before it is held back. */
  readonly heard: number;
  /** Its instruments' piece, moved and loaded as the play's own is. */
  readonly piece: LivePiece;
  /** Lays it on the play's start: what its piece plays at a second is heard when the play's piece plays that second. */
  align(start: number): boolean;
  move: PlayedChain['move'];
  close(): void;
}

/**
 * A part's instrument and its processors of audio played into `into` (decision 185 step 7): silent till laid on the
 * play's start, then held back by as much as its own start came before it.
 */
export async function laneOf(
  ask: Omit<LiveAsk, 'destination'> & {
    readonly into: AudioNode;
    readonly audio: readonly string[];
    readonly values?: readonly (StageValues | undefined)[];
    /** The seconds what it plays into adds before the mixer (its group's processors, decision 193): held back by as much less. */
    readonly after?: number;
  },
): Promise<Lane> {
  const { context } = ask;
  const texts = await chainTexts(ask.audio);
  if ('why' in texts) throw new Error(texts.why);
  const gate = context.createGain();
  gate.gain.value = 0;
  const hold = context.createDelay(LANE_HOLD_MOST);
  hold.connect(gate);
  gate.connect(ask.into);
  const chain = await playChain(context, texts.stages, hold, undefined, ask.values);
  let piece: LivePiece;
  try {
    piece = await playLive({ ...ask, destination: chain.head });
  } catch (e) {
    chain.close();
    throw e;
  }
  const heard = piece.start + chain.latency + (ask.after ?? 0);
  return {
    heard,
    piece,
    align(start) {
      const by = start - heard;
      // (it began after the play's piece: nothing to hold it back by; heard as it is, late)
      hold.delayTime.value = Math.max(0, Math.min(LANE_HOLD_MOST, by));
      gate.gain.setValueAtTime(1, Math.max(context.currentTime, start));
      return by >= 0 && by <= LANE_HOLD_MOST;
    },
    move: chain.move,
    close() {
      piece.close();
      chain.close();
      gate.disconnect();
    },
  };
}
