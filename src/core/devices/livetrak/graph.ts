/**
 * The LiveTraks' insides as a graph (decision 207): each input a row of the mixer, its sends to the two AUX jacks, to the
 * internal effect and, on the L6max, to the SUB MIX, its four sound pads beside them, then the mix through its compressor
 * to MASTER and MONITOR. From Zoom's operation manuals (zoomcorp.com/manuals/l6max-en and l6-en, read 2026-12-23 and
 * 2027-01-01), not run. What a control holds is its parameter (`parameters.ts`), and what only a menu sets stands at the
 * place it changes, said and never turned (`settings.ts`, decision 227). Drawn as not known: where the L6's effect
 * comes back, and whether the pads join the master before COMP.
 */
import { effectNode, SOUND, type Column, type DeviceGraph, type GraphNode } from '../sdk';
import { L6MAX_PAGES, liveTrakChannels, type LiveTrak } from './jacks';
import { AUXES, EFFECT_SETTINGS, PADS } from './settings';

/** The pairs of the computer's channels a USB button puts in an input's place. */
const FEEDS = [
  { id: 'usb-1-2', label: 'USB 1/2', pair: '1-2' },
  { id: 'usb-3-4', label: 'USB 3/4', pair: '3-4' },
] as const;
const feedOf = (m: LiveTrak, n: number) => FEEDS[m.usbFeeds.indexOf(n)];

/** What its controls set of each channel. */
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

/** Its four sound pads: what each is set by on its menu, and the sound they make together, its level a knob on the unit alone. */
const pads = (m: LiveTrak): GraphNode => ({
  id: 'pads',
  title: 'Sound pads',
  role: 'instrument',
  columns: [
    { id: 'level', label: 'Level', is: 'level' },
    { id: 'mode', label: 'Plays', is: 'choice' },
    { id: 'note', label: 'Note', is: 'choice' },
    ...(m.model === 'L6max' ? [{ id: 'sync', label: 'Clock', is: 'switch' } as const] : []),
  ],
  rows: [
    ...PADS.map((n) => ({
      id: `pad-${n}`,
      label: `PAD ${n}`,
      of: 'out',
      cells: { level: `pad-${n}-level`, mode: `pad-${n}-mode`, note: `pad-${n}-note`, ...(m.model === 'L6max' ? { sync: `pad-${n}-clock-sync` } : {}) },
    })),
    { id: 'out', label: 'Sound pads', out: SOUND, says: 'by its level knob' },
  ],
  ...(m.model === 'L6max' ? { parameters: ['pad-clock-source'] } : {}),
});

/** The master bus, where the sound pads join what the mixer makes. */
const MASTER: GraphNode = {
  id: 'bus',
  title: 'Master bus',
  role: 'mixer',
  rows: [
    { id: 'mix', label: 'Main', in: SOUND },
    { id: 'pads', label: 'Sound pads', in: SOUND },
    { id: 'out', label: 'Master', out: SOUND },
  ],
};

/** Where MONITOR is taken: before the compressor, after it, or after the MASTER knob too. */
const MONITOR_POINT: GraphNode = {
  id: 'monitor-point',
  title: 'Monitor Point',
  role: 'router',
  parameters: ['monitor-point'],
  rows: [
    { id: 'before', label: 'Before COMP', in: SOUND },
    { id: 'after', label: 'After COMP', in: SOUND },
    { id: 'out', label: 'MONITOR', out: SOUND },
  ],
};
/** What SUB OUT carries: the SUB MIX, or the master, by its switch on the unit. */
const SUB_OUT: GraphNode = {
  id: 'sub-out',
  title: 'SUB OUT',
  role: 'router',
  parameters: ['sub-out-point'],
  rows: [
    { id: 'sub-mix', label: 'SUB MIX', in: SOUND },
    { id: 'master', label: 'MASTER, by its switch', in: SOUND },
    { id: 'out', label: 'SUB OUT', out: SOUND },
  ],
};

/** A model's graph. */
export function liveTrakGraph(m: LiveTrak): DeviceGraph {
  const channels = liveTrakChannels(m);
  const max = m.model === 'L6max';
  const buses = [
    { id: 'aux-1', label: 'AUX 1', to: '#aux-1' },
    { id: 'aux-2', label: 'AUX 2', to: '#aux-2' },
    ...(m.subOut ? [{ id: 'sub-mix', label: 'SUB MIX', to: 'sub-out/sub-mix' }] : []),
    { id: 'efx', label: 'EFX', to: 'efx' },
  ];
  return {
    seen: max
      ? `${L6MAX_PAGES}, "Signal flow" pp. 23-24: channels 1-8 by level and pan to MASTER L/R, their sends to AUX SEND 1 and 2, the internal effect and SUB-MIX, the compressor on the mix; Monitor Point and Sub-Out Point pp. 64-67; read, not run`
      : `${m.manual} (Z2I-5357-01), "Signal flow" pp. 21-23: channels 1-6, AUX 1 and 2, the internal effect, the master's COMP; MONITOR "the stereo sound mixed on the L6"; where the effect comes back not said in words; read, not run`,
    read: {
      ...Object.fromEntries(channels.map((n) => [`#input-${n}`, { seen: `${m.manual}: a channel's level, pan and sends` }])),
      // (AI Noise Reduction, one of its types, takes no send and acts on MASTER L/R alone, p. 63)
      ...(max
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
        columns: [{ id: 'level', label: 'Level', is: 'level' }, ...STRIP, ...buses.map(({ id, label }) => ({ id, label, is: 'amount' }) as const), ...INPUT],
        rows: [
          // (where each AUX send is taken, before its fader or after)
          ...channels.map((n) => ({ id: `ch-${n}`, label: `CH ${n}`, in: SOUND, cells: cellsOf(m, n, buses), parameters: AUXES.map((a) => `aux-${a}-point-${n}`) })),
          { id: 'main', label: 'Main', out: SOUND },
          ...buses.map(({ id, label }) => ({ id, label, out: SOUND })),
          // (what comes back is in the mix alone, not in what is sent)
          { id: 'efx-return', label: 'EFX return', of: 'main', in: SOUND },
        ],
      },
      ...channels.flatMap((n) => {
        const feed = feedOf(m, n);
        return feed ? [inputNode(n, feed)] : [];
      }),
      pads(m),
      MASTER,
      effectNode('efx', 'EFX', ['efx-type', ...EFFECT_SETTINGS.map((e) => e.id)], { type: 'efx-type' }),
      effectNode('compressor', 'COMP', ['compressor'], { type: 'compressor', now: 'on MASTER' }),
      ...(max ? [MONITOR_POINT, SUB_OUT] : []),
    ],
    wires: [
      ...channels.flatMap((n) => {
        const feed = feedOf(m, n);
        return feed ? [`#input-${n} > ch-${n}-in/jack`, `#usb/usb/audio/${feed.pair} > ch-${n}-in/instead`, `ch-${n}-in/out > mixer/ch-${n}`] : [`#input-${n} > mixer/ch-${n}`];
      }),
      ...buses.map(({ id, to }) => `mixer/${id} > ${to}`),
      max ? 'efx > mixer/efx-return' : { wire: 'efx > mixer/efx-return', unsure: 'where the L6’s effect comes back is not said in words in its manual' },
      'mixer/main > bus/mix',
      { wire: 'pads/out > bus/pads', unsure: 'whether the sound pads join the master before COMP or after is drawn in its manual, not said' },
      ...(max
        ? ['bus/out > compressor, monitor-point/before', 'compressor > #master, monitor-point/after, sub-out/master', 'monitor-point/out > #monitor', 'sub-out/out > #sub-out']
        : ['bus/out > compressor', 'compressor > #master, #monitor']),
    ],
  };
}
