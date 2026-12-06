// An audio input opened for recording (decision 024): the browser's processing off (no echo cancelling, noise
// suppression or gain control), an AudioContext at the rate chosen, the capture worklet joined to the recorder worker
// by a port of their own, and a tap the meter pulls from (cell-ui's, decision 004). The page sends settings and gets the
// state; the audio never passes through it.

import { analyserTap, type Tap } from '@yggi/cell-ui/web';
import type { TakeSettings, WavFormat } from '../../core';
import workletUrl from './capture.worklet.ts?worker&url';
import { micState, MicRefused, refusalOf } from './refused';
import { TAKES_DIR, type FromRecorder, type TakeFile, type ToRecorder } from './messages';

export interface Capture {
  readonly tap: Tap;
  readonly rate: number;
  readonly channels: number;
  readonly label: string;
  /** The context the input is read in, and the monitor plays from, so the app can choose where that goes. */
  readonly context: AudioContext;
  set(settings: TakeSettings): void;
  /** Arm or disarm; `direct`, a take starts now whatever the trigger and runs until disarmed. */
  arm(armed: boolean, format: WavFormat, arming: number, direct?: boolean): void;
  /** The input heard on the output at `volume` (0 to 1), or not: through the audio graph, never the page. */
  monitor(on: boolean, volume: number): void;
  stop(): void;
}

export interface CaptureOptions {
  readonly deviceId?: string;
  /** 44 100, 48 000 or 96 000; the device's own when the browser cannot open that rate. */
  readonly rate?: number;
  readonly channels?: number;
  readonly settings: TakeSettings;
  readonly onstate: (m: Extract<FromRecorder, { type: 'state' }>) => void;
  readonly ontake: (take: TakeFile) => void;
  readonly onerror: (message: string) => void;
}

export async function openCapture(o: CaptureOptions): Promise<Capture> {
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        channelCount: o.channels ?? 2,
        ...(o.deviceId ? { deviceId: { exact: o.deviceId } } : {}),
      },
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'NotAllowedError') throw new MicRefused(refusalOf(error.message, await micState()), location.host);
    throw error;
  }
  // what is opened so far, let go again when a later step fails: the microphone, its context, the worker
  let context: AudioContext | undefined;
  let worker: Worker | undefined;
  try {
    return await opened(
      o,
      stream,
      (c) => (context = c),
      (w) => (worker = w),
    );
  } catch (error) {
    worker?.terminate();
    for (const t of stream.getTracks()) t.stop();
    void context?.close();
    throw error;
  }
}

async function opened(o: CaptureOptions, stream: MediaStream, made: (c: AudioContext) => void, hired: (w: Worker) => void): Promise<Capture> {
  const context = new AudioContext(o.rate ? { sampleRate: o.rate } : {});
  made(context);
  const source = context.createMediaStreamSource(stream);
  const channels = Math.max(1, Math.min(o.channels ?? 2, stream.getAudioTracks()[0]?.getSettings().channelCount ?? 1));
  await context.audioWorklet.addModule(workletUrl);
  const node = new AudioWorkletNode(context, 'cell-universe-capture', { numberOfInputs: 1, numberOfOutputs: 0, channelCount: channels, channelCountMode: 'explicit' });
  const worker = new Worker(new URL('./recorder.worker.ts', import.meta.url), { type: 'module' });
  hired(worker);
  const pipe = new MessageChannel();
  node.port.postMessage({ audio: pipe.port1 }, [pipe.port1]);
  const send = (m: ToRecorder, transfer: Transferable[] = []) => worker.postMessage(m, transfer);
  send({ type: 'init', audio: pipe.port2, rate: context.sampleRate, channels, settings: o.settings }, [pipe.port2]);
  worker.onmessage = (e: MessageEvent<FromRecorder>) => {
    const m = e.data;
    if (m.type === 'state') o.onstate(m);
    else if (m.type === 'take') o.ontake(m.take);
    else o.onerror(m.message);
  };
  worker.onerror = (e) => o.onerror(e.message);
  source.connect(node);
  const tap = analyserTap(source, channels);
  // Monitoring: the input to the output through a gain, silent until asked (headphones: a speaker feeds back).
  const monitor = context.createGain();
  monitor.gain.value = 0;
  source.connect(monitor).connect(context.destination);
  await context.resume();
  return {
    tap,
    rate: context.sampleRate,
    channels,
    label: stream.getAudioTracks()[0]?.label ?? 'input',
    context,
    set: (settings) => send({ type: 'settings', settings }),
    arm: (armed, format, arming, direct = false) => send({ type: 'arm', armed, format, arming, direct }),
    monitor(on, volume) {
      // a short glide, so switching it makes no click
      monitor.gain.setTargetAtTime(on ? volume : 0, context.currentTime, 0.015);
    },
    stop() {
      send({ type: 'stop' });
      tap.stop();
      monitor.disconnect();
      source.disconnect();
      for (const t of stream.getTracks()) t.stop();
      void context.close();
    },
  };
}

/** A take's file from OPFS, its header's count made right from its size (a crashed tab's take has 0), and its path. */
export async function readTake(path: string): Promise<Uint8Array> {
  const [dir, name] = path.split('/') as [string, string];
  const file = await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle(dir)).getFileHandle(name)).getFile();
  const bytes = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(bytes.buffer);
  if (bytes.length >= 44 && view.getUint32(40, true) !== bytes.length - 44) {
    view.setUint32(4, bytes.length - 8, true);
    view.setUint32(40, bytes.length - 44, true);
  }
  return bytes;
}

/** Takes left in OPFS: saved ones are removed, so these are unsaved, or a crashed tab's. */
export async function leftTakes(): Promise<string[]> {
  try {
    const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(TAKES_DIR);
    const out: string[] = [];
    for await (const name of (dir as unknown as { keys(): AsyncIterable<string> }).keys()) if (name.endsWith('.wav')) out.push(`${TAKES_DIR}/${name}`);
    return out.sort();
  } catch {
    return [];
  }
}

export async function dropTake(path: string): Promise<void> {
  const [dir, name] = path.split('/') as [string, string];
  await (await (await navigator.storage.getDirectory()).getDirectoryHandle(dir)).removeEntry(name);
}
