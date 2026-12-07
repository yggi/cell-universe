// An audio input opened for recording (decisions 024 and 088): any device's, at as many channels as it gives up to
// those asked, the browser's processing off, in an AudioContext of its own at the rate chosen, and the capture worklet
// handing its blocks, each stamped with its frame, to a port a worker takes. The take recorder and the background
// recorder both open their inputs here; several may be open at once, one context each.

import { openInput } from '../local/audio';
import workletUrl from './capture.worklet.ts?worker&url';
import { micState, MicRefused, refusalOf } from './refused';

export interface RecordInput {
  readonly context: AudioContext;
  readonly source: MediaStreamAudioSourceNode;
  readonly channels: number;
  readonly label: string;
  readonly deviceId?: string;
  /** The port the worklet's blocks (`Block`) arrive on: transferred to the worker that writes them. */
  readonly audio: MessagePort;
  close(): void;
}

export interface InputOptions {
  readonly deviceId?: string;
  /** 44 100, 48 000 or 96 000; the device's own when the browser cannot open that rate. */
  readonly rate?: number;
  /** The most channels wanted: fewer where the device gives fewer. */
  readonly channels?: number;
}

/** How many channels a stream gives, as many as asked at most; one where the browser does not say. */
export const channelsOf = (stream: MediaStream, asked: number): number => Math.max(1, Math.min(asked, stream.getAudioTracks()[0]?.getSettings().channelCount ?? 1));

export async function openRecordInput(o: InputOptions = {}): Promise<RecordInput> {
  const asked = o.channels ?? 2;
  let stream: MediaStream;
  try {
    stream = await openInput({ channels: asked, ...(o.deviceId ? { deviceId: o.deviceId } : {}) });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'NotAllowedError') throw new MicRefused(refusalOf(error.message, await micState()), location.host);
    throw error;
  }
  let context: AudioContext | undefined;
  try {
    context = new AudioContext(o.rate ? { sampleRate: o.rate } : {});
    const source = context.createMediaStreamSource(stream);
    const channels = channelsOf(stream, asked);
    await context.audioWorklet.addModule(workletUrl);
    const node = new AudioWorkletNode(context, 'cell-universe-capture', { numberOfInputs: 1, numberOfOutputs: 0, channelCount: channels, channelCountMode: 'explicit' });
    const pipe = new MessageChannel();
    node.port.postMessage({ audio: pipe.port1 }, [pipe.port1]);
    source.connect(node);
    const ctx = context;
    const track = stream.getAudioTracks()[0];
    const deviceId = track?.getSettings().deviceId ?? o.deviceId;
    return {
      context: ctx,
      source,
      channels,
      label: track?.label ?? 'input',
      ...(deviceId ? { deviceId } : {}),
      audio: pipe.port2,
      close() {
        node.disconnect();
        source.disconnect();
        for (const t of stream.getTracks()) t.stop();
        void ctx.close();
      },
    };
  } catch (error) {
    for (const t of stream.getTracks()) t.stop();
    void context?.close();
    throw error;
  }
}
