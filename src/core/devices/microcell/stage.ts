/**
 * A microcell device's inside as a stage (decision 196), read from its manifest where its firmware declares one
 * (decision 199). A firmware from before that says only which channels have an instrument of cells of their own, by its
 * `ch<n>.program` controls: its stage is put together from those and from what was read in its source, `yggi/microcell
 * devices/protocell` @ cf20825, src/channels.h, src/audio.h and README.md ("Four instruments at once"). Pure.
 */
import { outp, inp, streamKey, type DeviceStage, type StageClock } from '../sdk';
import { AS_CHANNEL_1, pinsOf, programControlsOf } from './inputs';
import type { Manifest, ManifestStage } from './manifest';

/** The stage of a device: the one its manifest declares, else the one its channels' programs show; undefined where neither says. */
export const manifestStage = (m: Manifest): DeviceStage | undefined => {
  const stage = m.stage ? declaredStage(m, m.stage) : channelStage(m);
  const clock = clockOf(m);
  return stage && clock ? { ...stage, clock } : stage;
};

/** Its clock, where it has one a host can run: by the names microcell gives its controls. */
function clockOf(m: Manifest): StageClock | undefined {
  const has = (id: string) => m.controls.some((c) => c.id === id);
  if (!has('clock.play') || !has('clock.bpm')) return undefined;
  return {
    play: 'clock.play',
    ...(has('play.panic') ? { silence: 'play.panic' } : {}),
    ...(has('clock.source') ? { source: 'clock.source' } : {}),
    controls: [
      { parameter: 'clock.bpm', label: 'tempo' },
      ...(has('clock.source') ? [{ parameter: 'clock.source', label: 'clock from' }] : []),
      ...(has('clock.click') ? [{ parameter: 'clock.click', label: 'click' }] : []),
    ],
  };
}

function declaredStage(m: Manifest, s: ManifestStage): DeviceStage {
  return {
    sources: s.sources.map(({ stream, ...x }) => ({ ...x, ...(stream ? { streams: [stream] } : { channels: true as const }) })),
    parts: s.parts.map((p) => {
      const engine = m.engines.find((e) => e.id === p.engine);
      return {
        id: p.id,
        label: p.label,
        ...(p.note ? { note: p.note } : {}),
        from: p.from,
        channel: p.channel,
        plays: {
          kind: 'own' as const,
          label: 'An instrument',
          sub: p.engine,
          program: {
            parameter: p.program,
            names: engine?.factory ?? [],
            last: m.controls.find((c) => c.id === p.program)?.hi ?? 127,
            // (a channel without one plays channel 1’s: its first part)
            ...(p.none === undefined ? {} : { none: p.none, as: s.parts[0]!.id }),
          },
        },
        ...(p.processor
          ? {
              processor: {
                parameter: p.processor,
                none: 0,
                // (each named by its group in the manifest, its own label the channel: "Processor runs by")
                ...(p.processing?.length ? { controls: p.processing.map((id) => ({ parameter: id, label: wordOf(m, id) })) } : {}),
              },
            }
          : {}),
        strips: [{ label: p.label, ...(p.level ? { level: p.level } : {}), ...(p.pan ? { pan: p.pan } : {}) }],
      };
    }),
    main: s.main.map(({ controls, ...x }) => ({ ...x, parameters: controls })),
    to: s.to,
    seen: `its manifest's stage, ${m.label} ${m.version} (yggi/microcell docs/control-protocol.md, "The manifest"); read, not run`,
  };
}

const wordOf = (m: Manifest, id: string) => (m.controls.find((c) => c.id === id)?.group ?? id).replace(/^Processor /, '');

/** The stage of a device that plays cells by channel, its firmware from before manifests declared one; undefined where no channel has an instrument. */
function channelStage(m: Manifest): DeviceStage | undefined {
  const engine = m.engines.find((e) => e.id === 'cells');
  const programs = [...programControlsOf(m)].sort(([a], [b]) => a - b);
  if (!engine || programs[0]?.[0] !== 1) return undefined;
  const pins = pinsOf(m).map((p) => p.source.slice(4));
  return {
    sources: [
      { id: 'usb', label: 'USB MIDI', sub: 'its music port', streams: [streamKey('usb', inp('midi'))] },
      ...(pins.length ? [{ id: 'pins', label: `Pins ${pins[0]} to ${pins.at(-1)}`, sub: 'each on its channel', channels: true as const }] : []),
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
        program: { parameter: c.id, names: engine.factory, last: c.hi, ...(n === 1 ? {} : { none: AS_CHANNEL_1, as: 'ch1' }) },
      },
      // (CC 7 on channel 1 is the device's volume, on another's its own; neither read back)
      strips: [{ label: `Channel ${n}`, said: n === 1 ? 'full' : 'by CC 7' }],
    })),
    main: [{ id: 'output', label: 'Output', sub: 'volume, limiter', parameters: ['out.volume', 'out.gain'] }],
    to: [streamKey('speaker', outp('audio'))],
    seen: 'yggi/microcell devices/protocell @ cf20825: src/channels.h (up to four instruments, a channel without one playing channel 1’s), src/audio.h (mixed, then volume and limiter, mono), README.md; read, not run',
  };
}
