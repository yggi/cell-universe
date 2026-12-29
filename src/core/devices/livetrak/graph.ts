/**
 * The LiveTraks' insides as a graph (decision 207): each input a row of the mixer, its sends to the two AUX jacks, to the
 * internal effect and, on the L6max, to the SUB MIX, then the mix through its compressor to MASTER and MONITOR. From
 * Zoom's operation manuals (zoomcorp.com/manuals/l6max-en and l6-en, read 2026-12-23), not run. The L6max's controls are
 * its parameters (`parameters.ts`); the L6's have no map checked, so its graph says what each is and tells no value.
 * Not in it, as their manuals don't say enough: the sound pads (which notes play them is set in ZOOM L6 Editor) and
 * where the L6's effect comes back.
 */
import { effectNode, SOUND, type Column, type DeviceGraph, type GraphNode } from '../sdk';
import { L6MAX_PAGES, liveTrakChannels, type LiveTrak } from './jacks';

/** The pairs of the computer's channels a USB button puts in an input's place. */
const FEEDS = [
  { id: 'usb-1-2', label: 'USB 1/2', pair: '1-2' },
  { id: 'usb-3-4', label: 'USB 3/4', pair: '3-4' },
] as const;
const feedOf = (m: LiveTrak, n: number) => FEEDS[m.usbFeeds.indexOf(n)];

/** What the L6max's controls set of each channel. */
const STRIP: readonly Column[] = [
  { id: 'pan', label: 'Pan', is: 'pan' },
  { id: 'mute', label: 'Mute', is: 'switch' },
];
/** What a channel is set by before its strip: its EQ, and what its input takes. */
const INPUT: readonly Column[] = [
  { id: 'eq-hi', label: 'EQ hi', is: 'amount' },
  { id: 'eq-mid-freq', label: 'EQ mid freq', is: 'amount' },
  { id: 'eq-mid', label: 'EQ mid', is: 'amount' },
  { id: 'eq-lo', label: 'EQ lo', is: 'amount' },
  { id: 'mono', label: 'MONO x2', is: 'amount' },
  ...FEEDS.map(({ id, label }) => ({ id, label, is: 'amount' }) as const),
];

/** A channel's controls, by column: MONO x2 on the stereo inputs the computer never takes the place of. */
function cellsOf(m: LiveTrak, n: number, buses: readonly { readonly id: string }[]): Record<string, string> {
  const feed = feedOf(m, n);
  const each = ['level', 'pan', 'mute', ...buses.map((b) => b.id), 'eq-hi', 'eq-mid-freq', 'eq-mid', 'eq-lo', ...(n > m.mono && !feed ? ['mono'] : [])];
  return { ...Object.fromEntries(each.map((c) => [c, `${c}-${n}`])), ...(feed ? { [feed.id]: feed.id } : {}) };
}

/** An input's jack, or the computer's two USB channels in its place while its USB button is lit. */
const inputNode = (n: number, { id, label }: (typeof FEEDS)[number]): GraphNode => ({
  id: `ch-${n}-in`,
  title: `CH ${n} in`,
  role: 'router',
  parameters: [id],
  rows: [
    { id: 'jack', label: `INPUT ${n} (L/R)`, in: SOUND, when: { parameter: id, on: false } },
    { id: 'instead', label, in: SOUND, when: { parameter: id, on: true } },
    { id: 'out', label: `CH ${n}`, out: SOUND },
  ],
});

/** A model's graph; `controlled` where its driver names its controls as parameters. */
export function liveTrakGraph(m: LiveTrak, controlled: boolean): DeviceGraph {
  const channels = liveTrakChannels(m);
  const buses = [
    { id: 'aux-1', label: 'AUX 1', to: '#aux-1' },
    { id: 'aux-2', label: 'AUX 2', to: '#aux-2' },
    // (its SUB OUT switch, on the unit alone, sends the master there instead)
    ...(m.subOut ? [{ id: 'sub-mix', label: 'SUB MIX', to: '#sub-out' }] : []),
    { id: 'efx', label: 'EFX', to: 'efx' },
  ];
  const fed = (n: number) => (controlled ? feedOf(m, n) : undefined);
  return {
    seen: controlled
      ? `${L6MAX_PAGES}, "Signal flow" pp. 23-24: channels 1-8 by level and pan to MASTER L/R, their sends to AUX SEND 1 and 2, the internal effect and SUB-MIX, the compressor on the mix; Monitor Point, MONITOR the same mix; read, not run`
      : `${m.manual}, "Signal flow": channels 1-6, AUX 1 and 2, the internal effect, the master's COMP; MONITOR "the stereo sound mixed on the L6"; where the effect comes back not said in words; read, not run`,
    read: {
      ...Object.fromEntries(channels.map((n) => [`#input-${n}`, { seen: `${m.manual}: a channel's level, pan and sends` }])),
      // (AI Noise Reduction, one of its types, takes no send and acts on MASTER L/R alone, p. 63)
      ...(controlled
        ? {
            efx: {
              to: ['#master'],
              seen: `${L6MAX_PAGES}, "Signal flow" pp. 23-24 and "Using internal effects" pp. 52-53: each channel's EFX send to its internal effect, returned to MASTER L/R by EFX RTN; read, not run`,
            },
          }
        : {}),
    },
    nodes: [
      {
        id: 'mixer',
        title: 'Mixer',
        role: 'mixer',
        columns: [
          { id: 'level', label: 'Level', is: 'level' },
          ...(controlled ? STRIP : []),
          ...buses.map(({ id, label }) => ({ id, label, is: 'amount' }) as const),
          ...(controlled ? INPUT : []),
        ],
        rows: [
          ...channels.map((n) => ({ id: `ch-${n}`, label: `CH ${n}`, in: SOUND, ...(controlled ? { cells: cellsOf(m, n, buses) } : { says: 'by its LEVEL' }) })),
          { id: 'main', label: 'Main', out: SOUND },
          ...buses.map(({ id, label }) => ({ id, label, out: SOUND })),
          // (what comes back is in the mix alone, not in what is sent)
          ...(controlled ? [{ id: 'efx-return', label: 'EFX return', of: 'main', in: SOUND }] : []),
        ],
      },
      ...channels.flatMap((n) => {
        const feed = fed(n);
        return feed ? [inputNode(n, feed)] : [];
      }),
      controlled ? effectNode('efx', 'EFX', ['efx-type'], { type: 'efx-type' }) : effectNode('efx', 'EFX', [], { now: 'one of five, chosen on it' }),
      controlled
        ? effectNode('compressor', 'COMP', ['compressor'], { type: 'compressor', now: 'on MASTER' })
        : effectNode('compressor', 'COMP', [], { now: 'on MASTER', says: 'Its COMP button, on the device.' }),
    ],
    wires: [
      ...channels.flatMap((n) => {
        const feed = fed(n);
        return feed ? [`#input-${n} > ch-${n}-in/jack`, `#usb/usb/audio/${feed.pair} > ch-${n}-in/instead`, `ch-${n}-in/out > mixer/ch-${n}`] : [`#input-${n} > mixer/ch-${n}`];
      }),
      ...buses.map(({ id, to }) => `mixer/${id} > ${to}`),
      ...(controlled ? ['efx > mixer/efx-return'] : []),
      'mixer/main > compressor',
      'compressor > #master, #monitor',
    ],
  };
}
