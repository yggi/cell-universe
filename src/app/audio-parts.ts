// A play's audio parts heard (decision 186's audio parts, played from decision 185's step 7): a recording decoded and laid
// on the play's start, or this computer's audio input as it comes; each through its strip (level, pan, muted where it is
// or another part is soloed) and its processors of audio (route A, ./audio-chain.ts), into the play's main chain.
import type { AudioPart, Performance } from '../core';
import { openInput } from '../web/local/audio';
import { chainPlaying, chainTexts, playChain } from './audio-chain';
import { audioInput } from './audio-input.svelte';
import { fileOf } from './page-file';
import { pageNamed } from './remotes.svelte';

/** A play's audio parts started: laid on its start (the context's second its first frame is heard at), and a stop. */
export interface AudioParts {
  align(start: number): void;
  close(): void;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Each audio part made ready, silent till laid on the play's start: why one isn't heard said by `warn`, the rest kept.
 * `from` is where in the play it starts (s), `loop` whether a recording comes round.
 */
export async function startAudioParts(o: {
  readonly context: AudioContext;
  readonly into: AudioNode;
  readonly parts: readonly AudioPart[];
  readonly performance: Performance;
  readonly from: number;
  readonly loop: boolean;
  readonly warn: (words: string) => void;
  readonly stopped: () => boolean;
}): Promise<AudioParts> {
  const { context } = o;
  const strips = o.performance.mix?.strips ?? [];
  const soloed = strips.some((s) => s.solo);
  const closes: (() => void)[] = [];
  const aligns: ((start: number) => void)[] = [];
  for (const a of o.parts) {
    if (o.stopped()) break;
    const s = strips.find((x) => x.part === a.name);
    if (s?.mute || (soloed && !s?.solo)) continue;
    try {
      const texts = await chainTexts(a.stages);
      if ('why' in texts) throw new Error(texts.why);
      const gate = context.createGain();
      gate.gain.value = 0;
      const level = context.createGain();
      level.gain.value = clamp(s?.level ?? 1, 0, 1);
      const pan = context.createStereoPanner();
      pan.pan.value = clamp(s?.pan ?? 0, -1, 1);
      gate.connect(level).connect(pan);
      const chain = await playChain(context, texts.texts, o.into, o.stopped, a.values);
      pan.connect(chain.head);
      const free = chainPlaying(`audio:${a.name}`, chain.move);
      closes.push(() => {
        free();
        chain.close();
        pan.disconnect();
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
          const at = start - chain.latency;
          const late = Math.max(0, context.currentTime - at);
          const into = o.from + late;
          if (!o.loop && into >= buffer.duration) return;
          source.start(Math.max(context.currentTime, at), o.loop ? into % buffer.duration : into);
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
    close: () => closes.splice(0).forEach((f) => f()),
  };
}
