/**
 * protocell's inside as a stage (decision 196), from its manifest: its notes over USB and its bare pins into the channels
 * that have an instrument of cells of their own, up to four, mixed to one speaker. Which those are its `ch<n>.program`
 * controls say, so a channel that plays channel 1's isn't a part. Read in its firmware, not in its manifest, which
 * doesn't declare a stage yet: `yggi/microcell devices/protocell` @ cf20825, src/channels.h, src/audio.h and
 * README.md ("Four instruments at once"). Pure.
 */
import { outp, inp, streamKey, type DeviceStage } from '../sdk';
import { AS_CHANNEL_1, pinsOf, programControlsOf } from './inputs';
import type { Manifest } from './manifest';

/** The stage of a device that plays cells by channel; undefined where its manifest gives no channel an instrument. */
export function channelStage(m: Manifest): DeviceStage | undefined {
  const engine = m.engines.find((e) => e.id === 'cells');
  const programs = [...programControlsOf(m)].sort(([a], [b]) => a - b);
  if (!engine || programs[0]?.[0] !== 1) return undefined;
  const pins = pinsOf(m).map((p) => p.source.slice(4));
  return {
    sources: [
      { id: 'usb', label: 'USB MIDI', sub: 'its music port', streams: [streamKey('usb', inp('midi'))] },
      ...(pins.length ? [{ id: 'pins', label: `Pins ${pins[0]} to ${pins.at(-1)}`, sub: 'each on its channel' }] : []),
    ],
    parts: programs.map(([n, c]) => ({
      id: `ch${n}`,
      label: `Channel ${n}`,
      ...(n === 1 ? { note: 'and the rest' } : {}),
      from: ['usb', ...(pins.length ? ['pins'] : [])],
      channel: n,
      plays: {
        kind: 'own' as const,
        label: 'An instrument',
        sub: 'cells',
        program: { parameter: c.id, names: engine.factory, last: c.hi, ...(n === 1 ? {} : { none: AS_CHANNEL_1 }) },
      },
      // (CC 7 on channel 1 is the device's volume, on another's its own; neither read back)
      strips: [{ label: `Channel ${n}`, said: n === 1 ? 'full' : 'by CC 7' }],
    })),
    main: [{ id: 'output', label: 'Output', sub: 'volume, limiter', parameters: ['out.volume', 'out.gain'] }],
    to: [streamKey('speaker', outp('audio'))],
    seen: 'yggi/microcell devices/protocell @ cf20825: src/channels.h (up to four instruments, a channel without one playing channel 1’s), src/audio.h (mixed, then volume and limiter, mono), README.md; read, not run',
  };
}
