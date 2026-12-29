// Processors of audio played in order (decision 185 step 7, route A): each a processor of cells over a live input
// (`&in s=input(in)`, decision 180) on a shell of its own, what comes in played into the first, each into the next, the
// last into where it goes. A setup's main chain, a play's main chain and a part's own chain are each one. A part's own
// is behind its instrument, played on a shell of its own (`laneOf`), its start laid on the play's: what it plays is held
// back on a delay until it is heard with the rest, so the play keeps one clock.
import { SvelteMap } from 'svelte/reactivity';
import { CARD_SCALE, compileSource } from '@yggi/cells';
import { controlsOf, type Control } from '@yggi/cells/edit';
import { analyserTap, type Tap } from '@yggi/cell-ui/web';
import { CROSSOVER_FEATURE, bandGains, isItem, isSoundEngine, sameSplit, soundGroupOf, soundGroupOfPage, type ItemPage, type SoundGroup, type FeatureValues } from '../core';
import { LAYERS_DEEP } from '../core/format/play';
import { freeValuesOf } from '../core/perform/face';
import { takesInput, AUDIO_INPUT } from '../core/cells/audio';
import { isSequencer } from '../core/cells/sequencer';
import { instrumentText } from '../core/cells/through';
import { splitSound } from '../web/crossover';
import { HANDS_RING, playLive, type LiveAsk, type LivePiece } from '../web/cells/live';
import { cells } from './cells.svelte';
import { pageNamed } from './remotes.svelte';
import { hardwareRouteOf, isDeviceFeature, playHardware } from './hardware-stage';
import { setups } from './setups.svelte';

/** The audio routes a device's feature is sent and taken back by: the setup the app runs on's. */
const chainRoutes = () => setups.loadedPage()?.routes ?? [];

/** The most processors a chain holds. */
export const CHAIN_MOST = 3;
/** The longest a part's chain is held back to be heard with the rest, in seconds: a shell's start and its rings, and more. */
export const LANE_HOLD_MOST = 4;

/** A chain played: where what goes through it is played in, the seconds it adds, a control moved as it plays, and a stop. */
export interface PlayedChain {
  readonly head: AudioNode;
  readonly latency: number;
  /** Its `feature`th processor's control at `index` moved, from now, no compile (cells' decision 127); false where it can't be. */
  move(feature: number, index: number, value: number): Promise<boolean>;
  /** Its `feature`th's values set anew, from now: a processor's controls, a Crossover's edges, strips and parts' own; false where it is to be played again. */
  revalue(feature: number, values: FeatureValues | undefined): Promise<boolean>;
  /** What reaches its `feature`th, read as it plays: a Crossover's alone. */
  tap(feature: number): Tap | undefined;
  close(): void;
}

/** What moves a chain as it plays, and reads it. */
type ChainMoves = Pick<PlayedChain, 'move' | 'revalue' | 'tap'>;

/** The play's chains as it plays, by where they are (`main`, `part:<id>`, `audio:<name>`, `group:<name>`): what moves their controls. */
const playing = new SvelteMap<string, ChainMoves>();

/** A chain of the play that plays kept for its controls to be moved; a stop that lets it go. */
export function chainPlaying(where: string, chain: ChainMoves): () => void {
  playing.set(where, chain);
  return () => void (playing.get(where) === chain && playing.delete(where));
}

/** Whether a chain plays there now: its controls are moved on it rather than played again. */
export const chainPlays = (where: string): boolean => playing.has(where);

/** A control of a processor of audio on a chain of the play that plays moved, from now; false where none plays there. */
export const moveFeature = (where: string, feature: number, index: number, value: number): Promise<boolean> =>
  playing.get(where)?.move(feature, index, value) ?? Promise.resolve(false);

/** A feature of a chain of the play that plays set to other values, from now; false where it is to be played again. */
export const revalueFeature = (where: string, feature: number, values: FeatureValues | undefined): Promise<boolean> =>
  playing.get(where)?.revalue(feature, values) ?? Promise.resolve(false);

/** What reaches a Crossover on a chain of the play that plays; undefined where none plays there. */
export const featureTap = (where: string, feature: number): Tap | undefined => playing.get(where)?.tap(feature);

/** A processor of audio's controls: its piece's `free()`s it plays. */
export const audioControls = (text: string): Control[] => controlsOf(compileSource(text), text).filter((c) => c.played);

/** A processor of events' controls, its page's piece read by cells (decision 188): none where it is an engine's or not cells'. */
export async function eventControls(name: string): Promise<Control[]> {
  const page = pageNamed(name);
  if (!page || !isItem(page) || !(page as ItemPage).cells) return [];
  const text = instrumentText(await cells.textOf(page as ItemPage));
  // (every one, not only those moved as it plays: a processor of events plays its piece anew with them)
  // (a sequencer's steps are no knobs: its own face draws them, decision 203)
  return text ? controlsOf(compileSource(text), text).filter((c) => c.scale !== 'text') : [];
}

/** A processor of events' piece where it is a sequencer: what its face draws its steps on; none of any other. */
export async function sequencerText(name: string): Promise<string | undefined> {
  const page = pageNamed(name);
  if (!page || !isItem(page) || !(page as ItemPage).cells) return undefined;
  const text = instrumentText(await cells.textOf(page as ItemPage));
  return text && isSequencer(text) ? text : undefined;
}

/**
 * A feature of a chain as it plays: a processor's piece of cells, a device sent through and back (./hardware-stage.ts), or a
 * Crossover, each of its parts' own features with it (decision 193 step 6).
 */
export type PlayedFeature = { readonly text: string } | { readonly device: string } | { readonly group: SoundGroup; readonly parts: readonly (readonly PlayedFeature[])[] };

/**
 * Each processor's piece over its live input, by page, in order, a device's feature among them where its setup's routes
 * reach it (`features`; `texts` the pieces alone); why not where one is none. A Crossover is read from its `values` here, a group's own
 * page linked from a chain as it stands there; `depth`, how many groups these are in.
 */
export async function chainTexts(
  names: readonly string[],
  values: readonly (FeatureValues | undefined)[] = [],
  depth = 0,
): Promise<{ readonly texts: string[]; readonly features: PlayedFeature[] } | { readonly why: string }> {
  const texts: string[] = [];
  const features: PlayedFeature[] = [];
  for (const [i, n] of names.slice(0, CHAIN_MOST).entries()) {
    const own = pageNamed(n);
    const linked = own && isItem(own) && isSoundEngine(own.engine) ? own : undefined;
    if (n === CROSSOVER_FEATURE || linked) {
      // (a page of a group may name itself, or one that names it)
      if (depth >= LAYERS_DEEP) return { why: `${linked?.title ?? 'A Crossover'} stands in more than ${LAYERS_DEEP} groups.` };
      const split = linked ? soundGroupOfPage(linked.engine, linked.meta) : soundGroupOf(values[i]);
      const parts: PlayedFeature[][] = [];
      for (const p of split.parts) {
        const inner = await chainTexts(p.features, p.values, depth + 1);
        if ('why' in inner) return inner;
        parts.push(inner.features);
      }
      features.push({ group: split, parts });
      continue;
    }
    if (isDeviceFeature(n)) {
      const route = hardwareRouteOf(n, chainRoutes());
      if ('why' in route) return { why: `${pageNamed(n)!.title}: ${route.why}.` };
      features.push({ device: n });
      continue;
    }
    const page = pageNamed(n);
    if (!page || !isItem(page)) return { why: `${n} is not in the library.` };
    const text = instrumentText(await cells.textOf(page as ItemPage));
    if (!text || !takesInput(text)) return { why: `${page.title} plays over no live input: a line like &in s=input(${AUDIO_INPUT}).` };
    texts.push(text);
    features.push({ text });
  }
  return { texts, features };
}

/** What cells' sound card multiplies all it plays by (cells' `CARD_SCALE`): divided out of a processor, so one that does nothing is as loud as what goes in (#418). */
const CELLS_CARD_SCALE = CARD_SCALE;
/**
 * A processor's input is always stereo: cells takes an input's channels from its first frames, so one whose sound starts
 * later would be heard as mono, its right side dropped, and played 3 dB quieter than a stereo one.
 */
const STEREO: GainOptions = { channelCount: 2, channelCountMode: 'explicit' };

/** Processors of audio played into `into`, the last first: the gain the first plays over is where its sound comes in. */
export async function playChain(
  context: AudioContext,
  texts: readonly (string | PlayedFeature)[],
  into: AudioNode,
  stopped: () => boolean = () => false,
  /** Each processor's values where it is used (decision 186), by its place: set as it starts. */
  values: readonly (FeatureValues | undefined)[] = [],
): Promise<PlayedChain> {
  const pieces: { readonly latency: number; close(): void }[] = [];
  /** By place in the chain, first to last. */
  const at: (LivePiece | undefined)[] = [];
  const splits: (PlayedSplit | undefined)[] = [];
  /** Each piece's controls, read once, and where those moved stand. */
  const controls: Control[][] = [];
  const stand: Map<number, number>[] = [];
  const close = () => pieces.forEach((p) => p.close());
  let next: AudioNode = into;
  try {
    for (let i = texts.length - 1; i >= 0; i--) {
      if (stopped()) break;
      const feature = texts[i]!;
      if (typeof feature !== 'string' && 'device' in feature) {
        // a device: sent out of its interface and back (the owner's ask of 2026-12-20), its round trip its latency
        const played = await playHardware(context, feature.device, chainRoutes(), next, values[i]);
        pieces.push(played);
        next = played.head;
        continue;
      }
      if (typeof feature !== 'string' && 'group' in feature) {
        const played = await playSplit(context, feature, next, stopped);
        pieces.push(played);
        splits[i] = played;
        next = played.head;
        continue;
      }
      const text = typeof feature === 'string' ? feature : feature.text;
      const comesIn = new GainNode(context, STEREO);
      const goesOut = new GainNode(context, { gain: 1 / CELLS_CARD_SCALE });
      goesOut.connect(next);
      const piece = await playLive({ text, pages: [], sounds: {}, context, destination: goesOut, ring: HANDS_RING, voices: true, inputs: [AUDIO_INPUT] });
      pieces.push(piece);
      at[i] = piece;
      controls[i] = audioControls(text);
      stand[i] = new Map(freeValuesOf(controls[i]!, values[i]).map((m) => [m.index, m.value]));
      for (const [index, value] of stand[i]!) await piece.set(index, value);
      piece.connect(AUDIO_INPUT, comesIn);
      next = comesIn;
    }
  } catch (e) {
    close();
    throw e;
  }
  return {
    head: next,
    latency: pieces.reduce((a, p) => a + p.latency, 0),
    async move(feature, index, value) {
      stand[feature]?.set(index, value);
      return !!(await at[feature]?.set(index, value))?.ok;
    },
    async revalue(feature, now) {
      const split = splits[feature];
      if (split) return split.regroup(soundGroupOf(now));
      const piece = at[feature];
      if (!piece) return true; // (a device: its program is sent as it starts)
      const set = new Map(freeValuesOf(controls[feature]!, now).map((m) => [m.index, m.value]));
      const was = stand[feature]!;
      stand[feature] = set;
      // (only what moved, one no longer set back where its piece has it)
      const to = (m: ReadonlyMap<number, number>, c: Control) => m.get(c.index) ?? c.value;
      const moved = await Promise.all(controls[feature]!.filter((c) => to(was, c) !== to(set, c)).map((c) => piece.set(c.index, to(set, c))));
      return moved.every((m) => m.ok);
    },
    tap: (feature) => splits[feature]?.tap,
    close,
  };
}

/** A Crossover as it plays: its sound split, each part through its chain, held back to the slowest, onto its Mixer. */
interface PlayedSplit {
  readonly head: AudioNode;
  readonly latency: number;
  readonly tap: Tap;
  /** Its edges, its strips and its parts' processors' values moved; false where it is another group, to be played again. */
  regroup(g: SoundGroup): Promise<boolean>;
  close(): void;
}

/** How fast a part's strip gets where it is moved, s. */
const STRIP_GLIDE = 0.015;

async function playSplit(context: AudioContext, feature: Extract<PlayedFeature, { group: SoundGroup }>, into: AudioNode, stopped: () => boolean): Promise<PlayedSplit> {
  let group = feature.group;
  const split = splitSound(context, group.by, group.at, group.parts.length);
  const strips = group.parts.map(() => ({ hold: context.createDelay(LANE_HOLD_MOST), level: context.createGain(), pan: context.createStereoPanner() }));
  // (stereo in, whatever a part's processors leave: a mono sound panned to the middle would lose 3 dB)
  for (const { pan } of strips) ((pan.channelCount = 2), (pan.channelCountMode = 'explicit'));
  const chains: PlayedChain[] = [];
  const tap = analyserTap(split.head);
  const close = () => {
    tap.stop();
    chains.forEach((c) => c.close());
    split.close();
    strips.forEach((s) => s.pan.disconnect());
  };
  try {
    for (const [i, s] of strips.entries()) {
      s.level.gain.value = bandGains(group)[i]!;
      s.pan.pan.value = group.parts[i]!.pan ?? 0;
      s.hold.connect(s.level).connect(s.pan).connect(into);
      const chain = await playChain(context, feature.parts[i]!, s.hold, stopped, group.parts[i]!.values);
      chains.push(chain);
    }
  } catch (e) {
    close();
    throw e;
  }
  const latency = Math.max(...chains.map((c) => c.latency));
  chains.forEach((c, i) => {
    // (heard together: a part with fewer processors waits for the one with the most)
    strips[i]!.hold.delayTime.value = Math.min(LANE_HOLD_MOST, latency - c.latency);
    split.outs[i]!.connect(c.head);
  });
  return {
    head: split.head,
    latency,
    tap,
    async regroup(g) {
      if (!sameSplit(group, g)) return false;
      const was = group;
      group = g;
      split.move(g.at);
      const gains = bandGains(g);
      strips.forEach((s, i) => {
        s.level.gain.setTargetAtTime(gains[i]!, context.currentTime, STRIP_GLIDE);
        s.pan.pan.setTargetAtTime(g.parts[i]!.pan ?? 0, context.currentTime, STRIP_GLIDE);
      });
      const moved = await Promise.all(
        g.parts.flatMap((p, i) =>
          p.features.map((_, n) => (JSON.stringify(p.values?.[n]) === JSON.stringify(was.parts[i]!.values?.[n]) ? Promise.resolve(true) : chains[i]!.revalue(n, p.values?.[n]))),
        ),
      );
      return moved.every(Boolean);
    },
    close,
  };
}

/** An effect a part sends to (decision 197): where it plays in, and the seconds what it plays adds before the mixer. */
export interface SendInto {
  readonly name: string;
  readonly head: AudioNode;
  readonly latency: number;
  readonly amount: number;
}

/** A part's sends as it plays: opened at a second, moved, taken off. */
export interface PlayedSends {
  /** Each opened from `start`, what it takes held back by `early` less what its effect adds, so both are heard together. */
  open(start: number, early: number): void;
  /** What each effect gets now, by its name; one not named, none. */
  move(amounts: Readonly<Record<string, number>>): void;
  close(): void;
}

/** What a node plays sent on to effects as well, each its amount: silent till opened. */
export function playSends(context: AudioContext, from: AudioNode, sends: readonly SendInto[]): PlayedSends {
  const taps = sends.map(({ name, head, latency, amount }) => {
    const hold = context.createDelay(LANE_HOLD_MOST);
    const gate = context.createGain();
    gate.gain.value = 0;
    const level = context.createGain();
    level.gain.value = amount;
    from.connect(hold).connect(gate).connect(level).connect(head);
    return { name, latency, hold, gate, level };
  });
  return {
    open(start, early) {
      for (const t of taps) {
        t.hold.delayTime.value = Math.max(0, Math.min(LANE_HOLD_MOST, early - t.latency));
        t.gate.gain.setValueAtTime(1, Math.max(context.currentTime, start - t.latency));
      }
    },
    move(amounts) {
      for (const t of taps) t.level.gain.setTargetAtTime(amounts[t.name] ?? 0, context.currentTime, STRIP_GLIDE);
    },
    close: () => taps.forEach((t) => (from.disconnect(t.hold), t.level.disconnect())),
  };
}

/** Where a part stands in the mix: 0 to 1, silent where it isn't heard, and -1 left to 1 right. */
export interface StripAt {
  readonly level?: number;
  readonly pan?: number;
}
/** A strip as it plays: what plays into it, what comes out, and it moved. */
export interface PlayedStrip {
  readonly head: AudioNode;
  readonly out: AudioNode;
  /** Its level now, for what its part's meter reads before it. */
  readonly level: number;
  move(to: StripAt): void;
}

/** A part's level and pan past its processors (#416), as a group's are: turned down, its Compressor hears it as loud as before. */
export function playStrip(context: AudioContext, at: StripAt = {}): PlayedStrip {
  const gain = context.createGain();
  const pan = context.createStereoPanner();
  gain.connect(pan);
  const levelOf = (x: StripAt) => Math.max(0, Math.min(1, x.level ?? 1));
  const panOf = (x: StripAt) => Math.max(-1, Math.min(1, x.pan ?? 0));
  let level = levelOf(at);
  gain.gain.value = level;
  pan.pan.value = panOf(at);
  return {
    head: gain,
    out: pan,
    get level() {
      return level;
    },
    move(to) {
      level = levelOf(to);
      gain.gain.setTargetAtTime(level, context.currentTime, STRIP_GLIDE);
      pan.pan.setTargetAtTime(panOf(to), context.currentTime, STRIP_GLIDE);
    },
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
  /** What it sends to the effects it shares (decision 197). */
  readonly sends: PlayedSends;
  readonly chain: PlayedChain;
  /** Its strip, past its processors (#416), and it moved as it plays. */
  readonly strip: PlayedStrip;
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
    readonly values?: readonly (FeatureValues | undefined)[];
    /** The seconds what it plays into adds before the mixer (its group's processors, decision 193): held back by as much less. */
    readonly after?: number;
    /** Its level and pan, past its processors. */
    readonly strip?: StripAt;
    /** The effects it sends to, tapped past its strip. */
    readonly sends?: readonly SendInto[];
  },
): Promise<Lane> {
  const { context } = ask;
  const texts = await chainTexts(ask.audio, ask.values);
  if ('why' in texts) throw new Error(texts.why);
  const gate = context.createGain();
  gate.gain.value = 0;
  const hold = context.createDelay(LANE_HOLD_MOST);
  hold.connect(gate);
  gate.connect(ask.into);
  const strip = playStrip(context, ask.strip);
  strip.out.connect(hold);
  const chain = await playChain(context, texts.features, strip.head, undefined, ask.values);
  const sends = playSends(context, strip.out, ask.sends ?? []);
  let piece: LivePiece;
  try {
    piece = await playLive({ ...ask, destination: chain.head });
  } catch (e) {
    sends.close();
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
      sends.open(start, by + (ask.after ?? 0));
      return by >= 0 && by <= LANE_HOLD_MOST;
    },
    chain,
    sends,
    strip,
    close() {
      piece.close();
      sends.close();
      chain.close();
      gate.disconnect();
    },
  };
}
