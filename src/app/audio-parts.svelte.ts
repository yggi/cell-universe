// A play's audio parts heard (decision 186's audio parts, played from decision 185's step 7): a recording decoded and laid
// on the play's start, or this computer's audio input as it comes; each through its strip (level, pan, muted where it is
// or another part is soloed) and its processors of audio (route A, ./audio-chain.ts), into the play's main chain; and the
// groups its parts are mixed in (decision 193 step 5), each its processors of audio and then its strip; and the effects
// its parts share by sends (decision 197), played the same way, what a part sends tapped past its strip and its processors.
import { isAudioFeature, mixEffectsOf, mixGroupsOf, sendsOf, silentIn, type AudioPart, type Performance } from '../core';
import type { MixEffect, MixGroup } from '../core/format/play';
import { openInput } from '../web/local/audio';
import { chainPlaying, chainTexts, playChain, playSends, playStrip, LANE_HOLD_MOST, type SendInto } from './audio-chain';
import { audioInput } from './audio-input.svelte';
import { fileOf } from './page-file';
import { pageNamed } from './remotes.svelte';

/** A meter's reading, a peak from 0 to 1 over its last tenth of a second. */
const peakOf = (a: AnalyserNode, buf: Float32Array<ArrayBuffer>): number => {
  a.getFloatTimeDomainData(buf);
  let m = 0;
  for (const x of buf) m = Math.max(m, Math.abs(x));
  return m;
};

/** How often an audio part's meters are read, ms, and over how many frames each reading looks back (170 ms at 48 kHz). */
const METER_MS = 100;
const METER_WINDOW = 8192;

/** Each audio part's levels, and each group's, as it plays, by its name (an effect's, `effect:<name>`): what comes in, what its chain plays out, and how late it is heard. */
class AudioMeters {
  of = $state<Record<string, { readonly input: number; readonly out: number; readonly latency: number }>>({});
}
export const audioMeters = new AudioMeters();

/** A play's audio parts started: laid on its start (the context's second its first frame is heard at), and a stop. */
export interface AudioParts {
  align(start: number): void;
  /** Its strips as the mix has them now, heard at once; false where one is silent that wasn't, or the other way: played again. */
  remix(p: Performance): boolean;
  close(): void;
}

/** Where a part's sound goes: the mixer, or the group it stands in, and the seconds that adds before the mixer. */
export interface MixInto {
  readonly head: AudioNode;
  readonly latency: number;
}

/** A group of parts as it plays: where its parts play into, and its strip moved as it does. */
export interface PlayedGroup extends MixInto {
  remix(p: Performance): void;
  close(): void;
}

/** How fast a strip moved as it plays gets there, s: no click, and heard at once. */
const STRIP_GLIDE = 0.015;

/** A meter over a node, silent into `into`: what it reads kept by `say` till it is stopped. */
function metered(context: AudioContext, nodes: readonly AudioNode[], into: AudioNode, say: (peaks: number[]) => void): () => void {
  // (pulled with the rest, silent: a meter off the way to the output is read as nothing in Chromium)
  const hush = context.createGain();
  hush.gain.value = 0;
  hush.connect(into);
  const meters = nodes.map((n) => {
    const m = context.createAnalyser();
    // (a window longer than a reading's interval, so no peak between two readings is missed)
    m.fftSize = METER_WINDOW;
    n.connect(m).connect(hush);
    return m;
  });
  const buf = new Float32Array(METER_WINDOW);
  const reading = setInterval(() => say(meters.map((m) => peakOf(m, buf))), METER_MS);
  return () => {
    clearInterval(reading);
    hush.disconnect();
  };
}

/** What comes out past a chain of processors of audio, metered under its place (`pastMeter`) till it is stopped: a part's own, the main chain's. */
export const pastMeter = (where: string): string => `past:${where}`;
export function meterPast(where: string, context: AudioContext, out: AudioNode, into: AudioNode): () => void {
  const at = pastMeter(where);
  const quiet = metered(context, [out], into, ([x]) => {
    audioMeters.of = { ...audioMeters.of, [at]: { input: x!, out: x!, latency: 0 } };
  });
  return () => {
    quiet();
    const { [at]: _, ...rest } = audioMeters.of;
    audioMeters.of = rest;
  };
}

/**
 * A group's mixer, its processors of audio, then its level and pan, into where the group goes (decision 193 step 5); an
 * effect the parts share the same, what they send it mixed as it comes in (decision 197).
 */
export async function startGroup(o: {
  readonly context: AudioContext;
  readonly group: MixGroup | MixEffect;
  readonly shared?: boolean;
  readonly into: MixInto;
  readonly warn: (words: string) => void;
}): Promise<PlayedGroup> {
  const { context, group } = o;
  const meter = o.shared ? `effect:${group.name}` : group.name;
  const level = context.createGain();
  const pan = context.createStereoPanner();
  // (its solo is its parts': they are silent, not it)
  const gainOf = (g: MixGroup | MixEffect) => (g.mute ? 0 : clamp(g.level ?? 1, 0, 1));
  level.gain.value = gainOf(group);
  pan.pan.value = clamp(group.pan ?? 0, -1, 1);
  level.connect(pan).connect(o.into.head);
  const at = group.audio.flatMap((a, n) => (isAudioFeature(a) ? [n] : []));
  const values = at.map((n) => group.audioValues?.[n]);
  const texts = await chainTexts(
    at.map((n) => group.audio[n]!),
    values,
  );
  if ('why' in texts) o.warn(`${group.name} is heard without its processors: ${texts.why}`);
  const chain = await playChain(context, 'why' in texts ? [] : texts.features, level, undefined, values);
  const head = context.createGain();
  head.connect(chain.head);
  const free = chainPlaying(`${o.shared ? 'effect' : 'group'}:${group.name}`, chain);
  const latency = chain.latency + o.into.latency;
  const quiet = metered(context, [head, pan], o.into.head, ([input, out]) => {
    audioMeters.of = { ...audioMeters.of, [meter]: { input: input!, out: out!, latency } };
  });
  return {
    head,
    latency,
    remix(p) {
      const g = (o.shared ? mixEffectsOf(p) : mixGroupsOf(p)).find((x) => x.name === group.name);
      if (!g) return;
      level.gain.setTargetAtTime(gainOf(g), context.currentTime, STRIP_GLIDE);
      pan.pan.setTargetAtTime(clamp(g.pan ?? 0, -1, 1), context.currentTime, STRIP_GLIDE);
    },
    close() {
      quiet();
      const { [meter]: _, ...rest } = audioMeters.of;
      audioMeters.of = rest;
      free();
      chain.close();
      head.disconnect();
      pan.disconnect();
    },
  };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Each audio part made ready, silent till laid on the play's start: why one isn't heard said by `warn`, the rest kept.
 * `from` is where in the play it starts (s), `loop` whether a recording comes round.
 */
export async function startAudioParts(o: {
  readonly context: AudioContext;
  /** Where each goes, by its name: the mixer, or its group. */
  readonly into: (name: string) => MixInto;
  /** The effects each sends to, by its name. */
  readonly sends?: (name: string) => readonly SendInto[];
  readonly parts: readonly AudioPart[];
  readonly performance: Performance;
  readonly from: number;
  readonly loop: boolean;
  readonly warn: (words: string) => void;
  readonly stopped: () => boolean;
}): Promise<AudioParts> {
  const { context } = o;
  const strips = o.performance.mix?.strips ?? [];
  const silent = new Map(o.parts.map((a) => [a.name, silentIn(o.performance, a.name)]));
  const moves: ((p: Performance) => void)[] = [];
  const closes: (() => void)[] = [];
  const aligns: ((start: number) => void)[] = [];
  for (const a of o.parts) {
    if (o.stopped()) break;
    const s = strips.find((x) => x.part === a.name);
    if (silent.get(a.name)) continue;
    try {
      const texts = await chainTexts(a.features, a.values);
      if ('why' in texts) throw new Error(texts.why);
      const gate = context.createGain();
      gate.gain.value = 0;
      const strip = playStrip(context, s);
      moves.push((p) => strip.move(p.mix?.strips.find((x) => x.part === a.name) ?? {}));
      const into = o.into(a.name);
      // (what comes in and what leaves its strip, past its chain, metered)
      const { out } = strip;
      // (a recording begun early enough for what its effects add, itself held back by as much; an input heard as it comes)
      const to = o.sends?.(a.name) ?? [];
      const lead = 'recording' in a.audio ? Math.max(into.latency, ...to.map((x) => x.latency)) : into.latency;
      const held = context.createDelay(LANE_HOLD_MOST);
      held.delayTime.value = lead - into.latency;
      // (joined up before its processors start: a player nothing pulls never says it plays)
      out.connect(held).connect(into.head);
      const chain = await playChain(context, texts.features, strip.head, o.stopped, a.values);
      gate.connect(chain.head);
      const sends = playSends(context, out, to);
      moves.push((p) => sends.move(Object.fromEntries(sendsOf(p, a.name).map((x) => [x.effect, x.amount]))));
      const latency = chain.latency + lead;
      const quiet = metered(context, [gate, out], into.head, ([input, played]) => {
        audioMeters.of = { ...audioMeters.of, [a.name]: { input: input!, out: played!, latency } };
      });
      const free = chainPlaying(`audio:${a.name}`, chain);
      aligns.push((start) => sends.open(start, lead));
      closes.push(() => {
        quiet();
        const { [a.name]: _, ...rest } = audioMeters.of;
        audioMeters.of = rest;
        sends.close();
        out.disconnect();
        held.disconnect();
        free();
        chain.close();
        gate.disconnect();
      });
      if ('recording' in a.audio) {
        const page = pageNamed(a.audio.recording);
        if (!page) throw new Error(`${a.audio.recording} is not in the library.`);
        const buffer = await context.decodeAudioData((await fileOf(page)).slice().buffer as ArrayBuffer);
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.loop = o.loop;
        source.connect(gate);
        closes.push(() => {
          try {
            source.stop();
          } catch {
            // (never started)
          }
          source.disconnect();
        });
        aligns.push((start) => {
          // (heard through its chain at the play's start: begun its chain's latency before it, or as far into it as it is late)
          const at = start - latency;
          const late = Math.max(0, context.currentTime - at);
          const played = o.from + late;
          if (!o.loop && played >= buffer.duration) return;
          source.start(Math.max(context.currentTime, at), o.loop ? played % buffer.duration : played);
          gate.gain.setValueAtTime(1, Math.max(context.currentTime, at));
        });
      } else if ('input' in a.audio) {
        const deviceId = await audioInput.deviceId();
        const stream = await openInput({ channels: Math.max(1, a.audio.input.length), ...(deviceId ? { deviceId } : {}) });
        void audioInput.list(); // (named once one is allowed)
        const source = context.createMediaStreamSource(stream);
        source.connect(gate);
        closes.push(() => {
          source.disconnect();
          stream.getTracks().forEach((t) => t.stop());
        });
        // (live as it comes: heard from the play's start)
        aligns.push((start) => gate.gain.setValueAtTime(1, Math.max(context.currentTime, start)));
      } else {
        throw new Error(`what comes after ${a.audio.after} is not played here yet.`);
      }
    } catch (e) {
      o.warn(`${a.name} is not heard: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return {
    align: (start) => aligns.forEach((f) => f(start)),
    remix(p) {
      if ([...silent].some(([name, was]) => silentIn(p, name) !== was)) return false;
      moves.forEach((f) => f(p));
      return true;
    },
    close: () => closes.splice(0).forEach((f) => f()),
  };
}
