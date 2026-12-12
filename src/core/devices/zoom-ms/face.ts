/**
 * The MS-70CDR's face, as data (decision 047). Its parts are as Zoom's Operation Manual names them (pp. 4-5): the
 * display, parameter knobs 1 to 3 (pressed: MENU, MEMORY, the next page), the up and down cursor keys (the effect's
 * type), the left and right ones (the effect shown) and the footswitch (the effect on or off; held, the tuner or tap
 * tempo) [read 2026-12-12; not compared with the unit]. None of them takes a message: the community's notes reach a
 * patch by program change and the tuner by CC 74 alone [g200kg/zoom-ms-utility midimessage.md], so the knobs, keys and
 * footswitch are drawn idle, and a patch's knob and the tuner's switch stand beside them. Its colours are the case's
 * dark grey, as it looks, not a vendor's value.
 */
import type { Panel } from '@yggi/webmidi/panels';
import type { DeviceFace } from '../sdk';

/** The pedal's two controls MIDI reaches: its patch memory (0-49) and the tuner (CC 74, on at 64 and above). */
export function ms70cdrPatchPanel(channel: number): Panel {
  return {
    id: 'ms-70cdr-patch',
    name: 'MS-70CDR',
    channel,
    children: [
      {
        group: 'patch',
        children: [
          { type: 'knob', id: 'patch', label: 'Patch', bind: [{ kind: 'program', range: [0, 49] }] },
          { type: 'switch', id: 'tuner', label: 'Tuner', bind: [{ kind: 'cc', number: 74 }] },
        ],
      },
    ],
  };
}

/** The face as the pedal stands: its display above, the three knobs, the cursor keys, the footswitch below. */
export function ms70cdrFace(channel: number): DeviceFace {
  return {
    choices: [{ id: 'patch', label: 'Patch', title: `Its patch memory and tuner, channel ${channel}` }],
    chosen: 'patch',
    columns: [1, 'auto'],
    areas: ['screen screen', 'knobs cursor', 'patch patch', 'foot foot'],
    cells: {
      screen: { kind: 'screen' },
      knobs: {
        kind: 'keys',
        keys: [
          { label: '1', legend: 'MENU' },
          { label: '2', legend: 'MEMORY' },
          { label: '3', legend: 'PAGE' },
        ],
        columns: 3,
      },
      cursor: { kind: 'keys', keys: [{ label: '▲' }, { label: '◀' }, { label: '▶' }, { label: '▼' }], columns: 2 },
      patch: { kind: 'part', part: 'patch' },
      foot: { kind: 'keys', keys: [{ label: 'ON/OFF', legend: 'held: TUNER · TAP' }], columns: 1, tall: true },
    },
    parts: { patch: ms70cdrPatchPanel(channel) },
    look: { face: '#2b2d30', key: '#45484d', ink: '#e8e9eb', line: '#5a5d63', accent: '#e05040' },
  };
}
