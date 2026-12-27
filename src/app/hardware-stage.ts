// A device as a feature of audio (decision 185, the owner's ask of 2026-12-20): a pedal or a rack between two processors
// of a chain, its send played out of the audio interface this computer plays on, on the channels its setup's routes
// name, its return taken back from that interface's input (./../core/setups/sends.ts). What comes back late by its round
// trip is measured once as the feature starts, with a click, and the chain says so, so the other lanes wait for it as
// they wait for a processor of cells. Its program, where its values set one, is recalled as its driver says (decision
// 004: a patch number, never a patch written).
import { driverOf, programMessages, programsOf, sendReturnOf, type DevicePage, type Route, type FeatureValues } from '../core';
import { openInput } from '../web/local/audio';
import { devices } from './devices.svelte';
import { channelsSet } from './drivers/channels';
import { output } from './output.svelte';
import { pageNamed } from './remotes.svelte';

/** A device feature as a chain plays it: what its sound goes into, what comes back, how late. */
export interface PlayedHardware {
  /** Where the sound before it is played: out of the interface on the send's channels. */
  readonly head: AudioNode;
  /** Seconds from what goes out to what comes back, measured. */
  readonly latency: number;
  close(): void;
}

/** How long a click is listened for on its way back before the round trip is given up on. */
const ROUND_TRIP_MOST_MS = 1000;
/** A click back is what rises above this (linear, about -34 dBFS) over the quiet before it. */
const CLICK_BACK = 0.02;

/** Whether a page is a device a chain may send through: a device of the library, its audio in and out through a setup. */
export const isDeviceFeature = (name: string): boolean => pageNamed(name)?.kind === 'device';

/** Where a device feature goes and comes back from, through the setup's routes; why not. */
export function hardwareRouteOf(name: string, routes: readonly Route[]): ReturnType<typeof sendReturnOf> {
  const page = pageNamed(name) as DevicePage | undefined;
  if (!page) return { why: `${name} is not in the library.` };
  return sendReturnOf(routes, name, page.title, (n) => {
    const via = pageNamed(n);
    return via?.kind === 'device' && !!devices.audioFor(via as DevicePage)?.output && !!devices.audioFor(via as DevicePage)?.input;
  });
}

/** Its program recalled where its values set one (`program`, 0 and up), on the part its driver names, as the person allows. */
async function recallProgram(page: DevicePage, values: FeatureValues | undefined): Promise<void> {
  const program = values?.program;
  if (typeof program !== 'number' || !Number.isInteger(program)) return;
  const select = programsOf(driverOf(page.driver)?.parameters ?? [], channelsSet(page))[0];
  if (!select) return;
  const messages = programMessages(select, program);
  if (!(await devices.allows(page, messages, 'person', `${page.title}, a feature of the play, recalls its program ${program} as it starts.`))) return;
  for (const m of messages) devices.play(page, m, undefined, 'person', true);
}

/** The channels of one or two, from 1, as the indices of a node's channels. */
const at = (xs: readonly number[]) => [xs[0]! - 1, (xs[1] ?? xs[0]!) - 1] as const;

/**
 * A device feature played into `into` (what comes back is played there): sent out of the interface its routes name, which
 * this computer then plays on while the feature runs, taken back from its input, its round trip measured; why not.
 */
export async function playHardware(context: AudioContext, name: string, routes: readonly Route[], into: AudioNode, values?: FeatureValues): Promise<PlayedHardware> {
  const page = pageNamed(name) as DevicePage | undefined;
  const route = hardwareRouteOf(name, routes);
  if (!page || 'why' in route) throw new Error(`${page?.title ?? name} is passed by: ${'why' in route ? route.why : 'not in the library'}.`);
  const via = pageNamed(route.via) as DevicePage;
  const found = devices.audioFor(via)!;
  // (one context, one output: the play is heard on the interface the send goes out of, its first pair)
  const handed = output.held === null && output.label !== found.output!.label;
  if (handed) await output.hold(found.output!.label);
  const destination = context.destination;
  const most = Math.max(...route.out);
  if (destination.maxChannelCount < most) {
    if (handed) await output.hold(null);
    throw new Error(`${via.title} shows this browser ${destination.maxChannelCount} outputs, not the ${most} ${page.title}’s send needs.`);
  }
  destination.channelCount = Math.max(destination.channelCount, most);
  destination.channelCountMode = 'explicit';
  destination.channelInterpretation = 'discrete';
  const head = context.createGain();
  const split = context.createChannelSplitter(2);
  const merge = context.createChannelMerger(destination.channelCount);
  const [outL, outR] = at(route.out);
  head.connect(split);
  split.connect(merge, 0, outL);
  split.connect(merge, 1, outR);
  merge.connect(destination);
  // what comes back: the interface's input, its routed pair
  const inputId = (found.input as { id?: string } | undefined)?.id;
  const stream = await openInput({ ...(inputId ? { deviceId: inputId } : {}), channels: Math.max(...route.in) });
  const source = context.createMediaStreamSource(stream);
  const [inL, inR] = at(route.in);
  const back = context.createChannelSplitter(Math.max(...route.in));
  const pairBack = context.createChannelMerger(2);
  source.connect(back);
  back.connect(pairBack, inL, 0);
  back.connect(pairBack, inR, 1);
  const close = () => {
    head.disconnect();
    merge.disconnect();
    pairBack.disconnect();
    source.disconnect();
    stream.getTracks().forEach((t) => t.stop());
    if (handed && output.held === found.output!.label) void output.hold(null);
  };
  let latency: number;
  try {
    await recallProgram(page, values);
    latency = await roundTrip(context, head, pairBack);
  } catch (e) {
    close();
    throw e;
  }
  pairBack.connect(into);
  return { head, latency, close };
}

/**
 * A click sent out and listened for on its way back: the seconds between, read from where it lands in an analyser's
 * window at the second it is read (a render quantum or so off, as a meter's reading is).
 */
async function roundTrip(context: AudioContext, send: AudioNode, back: AudioNode): Promise<number> {
  const analyser = context.createAnalyser();
  analyser.fftSize = 32768;
  // (an analyser is read only where the graph pulls it: through a silent gain to the output)
  const hush = context.createGain();
  hush.gain.value = 0;
  back.connect(analyser);
  analyser.connect(hush);
  hush.connect(context.destination);
  const click = context.createBuffer(1, 64, context.sampleRate);
  click.getChannelData(0).fill(0.8, 0, 8);
  const shot = context.createBufferSource();
  shot.buffer = click;
  shot.connect(send);
  const sent = context.currentTime + 0.1;
  shot.start(sent);
  const frames = new Float32Array(analyser.fftSize);
  try {
    const until = performance.now() + ROUND_TRIP_MOST_MS + 100;
    while (performance.now() < until) {
      await new Promise((r) => setTimeout(r, 50));
      const now = context.currentTime;
      if (now < sent) continue;
      analyser.getFloatTimeDomainData(frames);
      const first = frames.findIndex((x) => Math.abs(x) > CLICK_BACK);
      if (first < 0) continue;
      const heard = now - (frames.length - first) / context.sampleRate;
      if (heard >= sent) return heard - sent;
    }
    throw new Error(`no click came back from it within ${ROUND_TRIP_MOST_MS} ms: is its return routed and its patch passing sound?`);
  } finally {
    shot.disconnect();
    back.disconnect(analyser);
    hush.disconnect();
  }
}
