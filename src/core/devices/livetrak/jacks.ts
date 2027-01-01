// The Zoom LiveTrak L6 and L6max's jacks (decision 054), as Zoom's operation manuals name them: their parts' names,
// "Using as an audio interface", "USB MIDI port overview", "MIDI OUT mode" and the specifications
// [zoomcorp.com/manuals/l6-en and l6max-en, read 2026-12-06]; read in docs, not yet seen on hardware. The two models
// differ in their channels (six, eight), their SUB OUT (the L6max's alone) and their USB audio (12 out, or the L6max's
// 14 or a stereo mix by its menu); the rest is one.
import { inp, jack, outp, type Jack, type JackStream, type Recorder, type Through, type TrackSpec } from '../sdk';

export type LiveTrakModel = 'L6' | 'L6max';

/** What differs between the two models, by their manuals. */
export interface LiveTrak {
  readonly model: LiveTrakModel;
  /** Its mono inputs (XLR/TRS combo), then its stereo inputs (two TS jacks each). */
  readonly mono: number;
  readonly stereo: number;
  /** Its USB audio's channels to the computer, in its multitrack mode (every channel, then the master). */
  readonly usbOut: number;
  /** The channels the computer's USB 1/2 and 3/4 feed, in place of their own inputs while their buttons are lit. */
  readonly usbFeeds: readonly [number, number];
  readonly subOut: boolean;
  /** Its scenes, A to its last, each recalled by a Program Change. */
  readonly scenes: number;
  readonly manual: string;
}

export const L6: LiveTrak = { model: 'L6', mono: 2, stereo: 4, usbOut: 12, usbFeeds: [5, 6], subOut: false, scenes: 3, manual: 'Zoom L6 operation manual' };
export const L6MAX: LiveTrak = { model: 'L6max', mono: 4, stereo: 4, usbOut: 14, usbFeeds: [7, 8], subOut: true, scenes: 4, manual: 'Zoom L6max operation manual' };

export const liveTrakChannels = (m: LiveTrak) => Array.from({ length: m.mono + m.stereo }, (_, i) => i + 1);

/** Where its channels are mixed to: the master, the two AUX sends, the monitor, and the L6max's SUB OUT. */
const buses = (m: LiveTrak) => ['master', 'aux-1', 'aux-2', 'monitor', ...(m.subOut ? ['sub-out'] : [])];

export function liveTrakJacks(m: LiveTrak): Jack[] {
  const M = m.manual;
  const midi = (d: 'in' | 'out', id?: string, label?: string): JackStream => ({ ...(d === 'in' ? inp('midi', 1, label) : outp('midi', 1, label)), ...(id ? { id } : {}) });
  // its three USB MIDI ports, by their macOS names: the jacks' interface, the mixer's control, and ZOOM L6 Editor's, which "Do not use"
  const ports = [
    midi('in', undefined, `${m.model} MIDI I/O Port`),
    midi('out', undefined, `${m.model} MIDI I/O Port`),
    midi('in', 'control', `${m.model} Mixer Control Port`),
    midi('out', 'control', `${m.model} Mixer Control Port`),
  ];
  const toComputer = (n: number) => outp('audio', n);
  return [
    ...liveTrakChannels(m).map((n): Jack => {
      if (n <= m.mono) return jack(`input-${n}`, `INPUT ${n}`, 'XLR/TRS combo', [inp('audio', 1)], `${M}, specifications: mic/line inputs, XLR/TRS combo`);
      const line = jack(`input-${n}`, `INPUT ${n} (L/R)`, '¼″ TS ×2', [inp('audio', 2)], `${M}, specifications: line inputs, stereo, TS phone jacks`);
      // the channels the computer's audio may take: while USB 1/2 (or 3/4) is lit, the jack is out and the computer's two channels in
      const feed = m.usbFeeds.indexOf(n);
      if (feed < 0) return line;
      const pair = feed ? '3/4' : '1/2';
      return {
        ...line,
        modes: [
          { id: 'input', label: `INPUT ${n} (L/R)`, streams: [inp('audio', 2)] },
          {
            id: `usb-${feed ? '3-4' : '1-2'}`,
            label: `USB ${pair} in its place`,
            streams: [],
            through: buses(m).map((to) => ({ from: 'usb.audio.in', to: `${to}.audio.out`, seen: `${M}: USB ${pair} lit, the computer's channels ${pair} to channel ${n}` })),
          },
        ],
        seen: `${line.seen}; "USB 1/2" and "USB 3/4" buttons`,
      };
    }),
    jack('aux-1', 'AUX SEND 1', '¼″ TRS', [outp('audio', 1)], `${M}, specifications: AUX SEND, mono`),
    jack('aux-2', 'AUX SEND 2', '¼″ TRS', [outp('audio', 1)], `${M}, specifications: AUX SEND, mono`),
    jack('master', 'MASTER L/R', '¼″ TRS ×2', [outp('audio', 2)], `${M}, specifications: MASTER, stereo, balanced TRS`),
    ...(m.subOut ? [jack('sub-out', 'SUB OUT', '¼″ TRS ×2', [outp('audio', 2)], `${M}, specifications: SUB-OUT, stereo`)] : []),
    jack('monitor', 'MONITOR', 'headphones', [outp('audio', 2)], `${M}, specifications: MONITOR, stereo`),
    jack('midi-in', 'MIDI IN', '3.5 mm TRS', [inp('midi')], `${M}: MIDI IN/OUT jacks, 3.5 mm TRS`),
    {
      id: 'midi-out',
      label: 'MIDI OUT',
      connector: '3.5 mm TRS',
      modes: [
        { id: 'out', label: 'Out', streams: [outp('midi')] },
        // "MIDI signals input through the MIDI IN are output as is"
        { id: 'thru', label: 'Thru', streams: [outp('midi')], through: [{ from: 'midi-in.midi.in', to: 'midi-out.midi.out', seen: `${M}: MIDI OUT mode, Thru` }] },
      ],
      seen: `${M}: MIDI OUT mode, Out or Thru`,
    },
    {
      id: 'usb',
      label: 'USB',
      connector: 'USB-C',
      usb: true,
      modes: [
        ...(m.model === 'L6max'
          ? [
              { id: 'interface', label: 'Audio interface, multitrack', streams: [toComputer(m.usbOut), inp('audio', 4), ...ports] },
              { id: 'stereo-mix', label: 'Audio interface, stereo mix', streams: [toComputer(2), inp('audio', 4), ...ports] },
            ]
          : [{ id: 'interface', label: 'Audio interface', streams: [toComputer(m.usbOut), inp('audio', 4), ...ports] }]),
        { id: 'files', label: 'File transfer', streams: [inp('storage'), outp('storage')] },
      ],
      seen: `${M}: "Using as an audio interface", ${m.usbOut} in and 4 out at 48 kHz; "USB MIDI port overview"; file transfer mode, the card reader "Mass storage class USB 2.0 High Speed"`,
    },
    jack('microsd', 'microSD', 'microSD card', [inp('storage'), outp('storage')], `${M}, specifications: recorder, microSDHC/SDXC`),
  ];
}

/** What passes it beside its mix, which its graph says (`graph.ts`): every channel to the computer, the MIDI jacks to and from their USB port; the computer's audio to the buses only by a channel's USB mode. */
export function liveTrakThrough(m: LiveTrak): Through[] {
  const M = m.manual;
  return [
    ...liveTrakChannels(m).map((n) => ({ from: `input-${n}.audio.in`, to: 'usb.audio.out', seen: `${M}: its channels and master recorded over USB` })),
    { from: 'midi-in.midi.in', to: 'usb.midi.out', seen: `${M}: the MIDI I/O port uses "the MIDI IN/OUT jacks as a USB MIDI interface"` },
    { from: 'usb.midi.in', to: 'midi-out.midi.out', seen: `${M}: the MIDI I/O port uses "the MIDI IN/OUT jacks as a USB MIDI interface"` },
  ];
}

/**
 * Its USB audio's channels to the computer as tracks (decision 088): each mono input its own, each stereo input a pair,
 * then the master's pair, as its manual lists them ("CH1 … CH8 L, CH8 R, MASTER L and MASTER R" on the L6max; the L6's
 * 12 by the same order) [read: Zoom's L6 and L6max operation manuals, "Using as an audio interface", 2026-12-06; not
 * yet seen on hardware]. Its stereo-mix mode sends 2, which are a plain stereo pair; any other count is not its.
 */
export function liveTrakTracks(m: LiveTrak, channels: number): TrackSpec[] | undefined {
  if (channels !== m.usbOut) return undefined;
  const out: TrackSpec[] = [];
  for (let i = 0; i < m.mono; i++) out.push({ name: `Input ${i + 1}`, channels: [i], jack: `input-${i + 1}` });
  for (let i = 0; i < m.stereo; i++) out.push({ name: `Input ${m.mono + i + 1}`, channels: [m.mono + 2 * i, m.mono + 2 * i + 1], jack: `input-${m.mono + i + 1}` });
  out.push({ name: 'Master', channels: [m.mono + 2 * m.stereo, m.mono + 2 * m.stereo + 1] });
  return out;
}

export const L6MAX_PAGES = 'Zoom L6max operation manual (Z2I-5717-01)';

/**
 * What a model records onto its microSD card (decision 142): every channel input and the master, started and stopped by
 * its record button, one track a channel and two for a stereo one, as 48 kHz 32-bit float WAV. Read, not run.
 */
export const liveTrakRecorder = (m: LiveTrak): Recorder => ({
  onto: 'microsd',
  tracks: m.usbOut,
  format: '48 kHz 32-bit float WAV, mono or stereo',
  seen:
    m.model === 'L6max'
      ? `${L6MAX_PAGES}, "Signal flow" p. 23, "Recording" p. 87 and specifications p. 156; read, not run`
      : `${m.manual} (Z2I-5357-01), "Signal flow" p. 21, recording p. 70 and specifications p. 108 ("Maximum simultaneous recording tracks 12"), read 2027-01-01; not run`,
});
