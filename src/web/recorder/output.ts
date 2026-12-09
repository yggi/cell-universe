// What the app plays recorded as it plays (#156, decision 116): the capture worklet joined to the app's own output, on
// its own context, so nothing is resampled or delayed; its blocks written by the background recorder's worker (decision
// 088) from a frame the caller names (a live piece's first), one stereo track in OPFS. The page never holds the audio.

import { longestSeconds, type WavFormat } from '../../core';
import type { BackgroundFile, FromBackground, ToBackground } from './background.worker';
import { BACKGROUND_DIR } from './background';
import workletUrl from './capture.worklet.ts?worker&url';

const loaded = new WeakMap<BaseAudioContext, Promise<void>>();

export interface OutputRecording {
  /** The context's frame its first frame is. */
  readonly start: number;
  /** Frames written so far, as the worker last said. */
  frames(): number;
  /** Stops once the context's frame `at` is written (now where left out), and the file once it is closed. */
  stop(at?: number): Promise<BackgroundFile>;
}

export async function recordOutput(o: {
  readonly context: AudioContext;
  readonly node: AudioNode;
  readonly format: WavFormat;
  /** What the file's name starts with. */
  readonly prefix: string;
  readonly onend?: (why: 'length' | 'error', message?: string) => void;
}): Promise<OutputRecording> {
  const { context } = o;
  let module = loaded.get(context);
  if (!module) loaded.set(context, (module = context.audioWorklet.addModule(workletUrl)));
  await module;
  const capture = new AudioWorkletNode(context, 'cell-universe-capture', { numberOfInputs: 1, numberOfOutputs: 0, channelCount: 2, channelCountMode: 'explicit' });
  const pipe = new MessageChannel();
  capture.port.postMessage({ audio: pipe.port1 }, [pipe.port1]);
  const worker = new Worker(new URL('./background.worker.ts', import.meta.url), { type: 'module' });
  const rate = context.sampleRate;
  let frames = 0;
  let began: () => void = () => {};
  const writing = new Promise<void>((res) => (began = res));
  let resolveDone: (f: BackgroundFile) => void = () => {};
  let rejectDone: (e: Error) => void = () => {};
  const done = new Promise<BackgroundFile>((res, rej) => ((resolveDone = res), (rejectDone = rej)));
  worker.onmessage = (e: MessageEvent<FromBackground>) => {
    const m = e.data;
    if (m.type === 'level') ((frames = m.frames), began());
    else if (m.type === 'done') {
      const f = m.files[0];
      if (f) resolveDone(f);
      else rejectDone(new Error('nothing was recorded'));
      if (m.why === 'length') o.onend?.('length');
    } else {
      rejectDone(new Error(m.message));
      o.onend?.('error', m.message);
    }
  };
  // (its first frame a little ahead of the capture's first block, so the file begins on it exactly)
  const start = Math.round(context.currentTime * rate) + 1024;
  const bits = o.format === 'float32' ? 32 : 24;
  const init: ToBackground = {
    type: 'init',
    audio: pipe.port2,
    rate,
    channels: 2,
    tracks: [{ name: 'output', channels: [0, 1] }],
    format: o.format,
    start,
    longest: longestSeconds(rate, 2, bits) * rate,
    dir: BACKGROUND_DIR,
    prefix: o.prefix,
  };
  worker.postMessage(init, [pipe.port2]);
  worker.onerror = (e) => rejectDone(new Error(e.message));
  o.node.connect(capture);
  // (a silent source beside it: an input with nothing sounding comes to a worklet with no channels, and its blocks
  // would stop, so a rest would be left out and the take's end never reached)
  const awake = context.createConstantSource();
  awake.offset.value = 0;
  awake.connect(capture);
  awake.start();
  let stopped: Promise<BackgroundFile> | null = null;
  // (returned once it writes, so what is started after it is in it from its first frame)
  const settled = await Promise.race([
    writing.then(() => true),
    new Promise<boolean>((res) => setTimeout(() => res(false), 2000)),
    done.then(
      () => false,
      () => false,
    ),
  ]);
  if (!settled) {
    awake.stop();
    o.node.disconnect(capture);
    worker.terminate();
    throw new Error('The output could not be recorded: its capture never began.');
  }
  return {
    start,
    frames: () => frames,
    stop(at) {
      if (stopped) return stopped;
      // (the worklet's blocks still on their way to `at` are written before the worker closes the file)
      worker.postMessage({ type: 'stop', ...(at !== undefined ? { at } : {}) } satisfies ToBackground);
      // (and stopped as it stands should the frame never come: a context suspended)
      const late = setTimeout(() => worker.postMessage({ type: 'stop' } satisfies ToBackground), 5000);
      stopped = done.finally(() => {
        clearTimeout(late);
        awake.stop();
        awake.disconnect();
        try {
          o.node.disconnect(capture);
        } catch {
          // already let go
        }
        capture.port.close();
        worker.terminate();
      });
      return stopped;
    },
  };
}
