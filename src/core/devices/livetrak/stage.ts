/**
 * The LiveTraks' insides as a stage (decision 196): each input a channel strip, its sends to the two AUX jacks, to the
 * internal effect and, on the L6max, to the SUB MIX, then the mix through its compressor to MASTER and MONITOR. From
 * Zoom's operation manuals (zoomcorp.com/manuals/l6max-en and l6-en, read 2026-12-23), not run. The L6max's controls are
 * its parameters (`parameters.ts`); the L6's have no map checked, so its stage draws what each is and tells no value.
 * Not drawn, as their manuals don't say enough: the sound pads (which notes play them is set in ZOOM L6 Editor) and
 * where the L6's effect comes back.
 */
import { inp, outp, streamKey, type DeviceStage, type StagePart, type StageSend } from '../sdk';
import { L6MAX_PAGES, liveTrakChannels, type LiveTrak } from './jacks';

const jackOut = (jack: string, channels = 2) => streamKey(jack, outp('audio', channels));

/** What a channel is set by before its strip: its EQ, and what its input takes. */
function controlsOf(m: LiveTrak, n: number) {
  const feed = m.usbFeeds.indexOf(n);
  return [
    { parameter: `eq-hi-${n}`, label: 'EQ hi' },
    { parameter: `eq-mid-freq-${n}`, label: 'EQ mid freq' },
    { parameter: `eq-mid-${n}`, label: 'EQ mid' },
    { parameter: `eq-lo-${n}`, label: 'EQ lo' },
    ...(n > m.mono && feed < 0 ? [{ parameter: `mono-${n}`, label: 'MONO x2' }] : []),
    ...(feed < 0 ? [] : [{ parameter: feed ? 'usb-3-4' : 'usb-1-2', label: feed ? 'USB 3/4' : 'USB 1/2' }]),
  ];
}

/** A channel: its input's jack, or the computer's two USB channels in its place while its USB button is lit. */
function channelOf(m: LiveTrak, n: number, controlled: boolean): StagePart {
  const feed = m.usbFeeds.indexOf(n);
  const buses = ['aux-1', 'aux-2', 'efx', ...(m.subOut ? ['sub-mix'] : [])];
  return {
    id: `ch-${n}`,
    label: `CH ${n}`,
    from: [],
    plays: {
      kind: 'input',
      stream: streamKey(`input-${n}`, inp('audio', n <= m.mono ? 1 : 2)),
      seen: `${m.manual}: a channel's level, pan and sends`,
      ...(controlled && feed >= 0
        ? { instead: { parameter: feed ? 'usb-3-4' : 'usb-1-2', stream: streamKey('usb', inp('audio', 4)), channel: feed ? 3 : 1, label: feed ? 'USB 3/4' : 'USB 1/2' } }
        : {}),
      ...(controlled ? { controls: controlsOf(m, n) } : {}),
    },
    strips: [
      controlled
        ? { label: `CH ${n}`, level: `level-${n}`, pan: `pan-${n}`, mute: `mute-${n}`, sends: Object.fromEntries(buses.map((b) => [b, `${b}-${n}`])) }
        : { label: `CH ${n}`, said: 'by its LEVEL' },
    ],
  };
}

/** A model's stage; `controlled` where its driver names its controls as parameters. */
export function liveTrakStage(m: LiveTrak, controlled: boolean): DeviceStage {
  const sends: StageSend[] = [
    { id: 'aux-1', label: 'AUX 1', to: [jackOut('aux-1', 1)] },
    { id: 'aux-2', label: 'AUX 2', to: [jackOut('aux-2', 1)] },
    // (its SUB OUT switch, on the unit alone, sends the master there instead)
    ...(m.subOut ? [{ id: 'sub-mix', label: 'SUB MIX', to: [jackOut('sub-out')] }] : []),
    controlled
      ? {
          id: 'efx',
          label: 'EFX',
          type: 'efx-type',
          parameters: ['efx-type'],
          returns: [jackOut('master')],
          // (AI Noise Reduction, one of its types, takes no send and acts on MASTER L/R alone, p. 63)
          seen: `${L6MAX_PAGES}, "Signal flow" pp. 23-24 and "Using internal effects" pp. 52-53: each channel's EFX send to its internal effect, returned to MASTER L/R by EFX RTN; read, not run`,
        }
      : { id: 'efx', label: 'EFX', sub: 'one of five, chosen on it' },
  ];
  return {
    sources: [],
    parts: liveTrakChannels(m).map((n) => channelOf(m, n, controlled)),
    sends,
    main: [
      {
        id: 'compressor',
        label: 'COMP',
        sub: 'on MASTER',
        ...(controlled ? { type: 'compressor', parameters: ['compressor'] } : { says: 'Its COMP button, on the device.' }),
      },
    ],
    to: [jackOut('master'), jackOut('monitor')],
    seen: controlled
      ? `${L6MAX_PAGES}, "Signal flow" pp. 23-24: channels 1-8 by level and pan to MASTER L/R, their sends to AUX SEND 1 and 2, the internal effect and SUB-MIX, the compressor on the mix; Monitor Point, MONITOR the same mix; read, not run`
      : `${m.manual}, "Signal flow": channels 1-6, AUX 1 and 2, the internal effect, the master's COMP; MONITOR "the stereo sound mixed on the L6"; where the effect comes back not said in words; read, not run`,
  };
}
