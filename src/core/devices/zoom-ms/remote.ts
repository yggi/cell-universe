/**
 * The MS-70CDR's remote control (decision 020): a patch memory recalled by program change (0-49) and the tuner by CC 74,
 * as the community's notes send them [g200kg/zoom-ms-utility midimessage.md, read 2026-12-12], on channel 1, the only
 * one they name. Its effects' parameters reach the pedal by SysEx alone, in its editor mode (`50`, then `31`), which a
 * remote control does not send (decision 020); they wait for patch editing (cell-universe#60). Pure.
 */
import { channelsOf, type ControlPart, type ImpactClass, type Link, type NamedControl, type RemoteControl } from '../sdk';
import { ms70cdrFace, ms70cdrPatchPanel } from './face';
import { COMMUNITY, MANUAL } from './jacks';

const TUNER = 74;

/** Its one part: the channel its program changes go on, 1 as the community sent them (0xC0); no channel is documented. */
export const MS_PEDAL: ControlPart = { id: 'pedal', label: 'Pedal', channel: 1, channels: [1, 1], seen: `${COMMUNITY}, "Patch Select": [0xc0, pp]` };

/** A model's request of its current bank and program, answered by bank select and a program change [g200kg, "Request Current Program"]. */
export const currentProgramRequest = (model: number) => Uint8Array.from([0xf0, 0x52, 0x00, model, 0x33, 0xf7]);
const MS_70CDR = 0x61;

const channelOf = (given: Readonly<Record<string, unknown>>) => channelsOf(MS_70CDR_CONTROL, given)[MS_PEDAL.id]!;

export const MS_70CDR_CONTROL: RemoteControl = {
  parts: [MS_PEDAL],
  panel: (given) => ms70cdrPatchPanel(channelOf(given)),
  face: (given) => ms70cdrFace(channelOf(given)),
  // the patch it is on, by the current program's request: the program change it answers with moves the Patch knob
  async recall(link: Link, given) {
    const got = await link.request(currentProgramRequest(MS_70CDR), (b) => (b[0]! & 0xf0) === 0xc0, 1000);
    if (!got) return { messages: [], problems: ['no program change in answer to the current program’s request in a second'] };
    return { messages: [[0xc0 | (channelOf(given) - 1), got[1]!]], problems: [] };
  },
  programs: (given) => [{ id: 'patch', label: 'Patch', channel: channelOf(given), count: 50, note: `recalls patch memory 0-49 (${COMMUNITY}, "Patch Select")` }],
  controls(given): NamedControl[] {
    const channel = channelOf(given);
    return [
      { name: 'Patch', part: MS_PEDAL.label, channel, kind: 'program', source: 'driver' },
      { name: 'Tuner', part: MS_PEDAL.label, channel, kind: 'cc', number: TUNER, source: 'driver' },
    ];
  },
  impacts(given) {
    const status = 0xc0 | (channelOf(given) - 1);
    return [
      {
        id: 'ms-70cdr-patch',
        // a patch memory recalled; with auto-save on, as it is shipped (p. 10), every edit on the pedal is kept already
        impact: 'parameter',
        says: 'Recalling a patch replaces the one the pedal plays. It saves each edit as it is made unless its auto-save was turned off (its manual, p. 10).',
        matches: (d) => d.length === 2 && d[0] === status,
      } satisfies ImpactClass,
    ];
  },
  leftOut: [
    {
      what: 'Its effects’ parameters, on and off, and their types',
      why: 'reached by SysEx alone, in editor mode (F0 52 00 61 50 F7, then 31 per parameter); a remote control sends no SysEx (decision 020), and with auto-save on each edit is stored on the pedal (p. 10), a write (decision 004, cell-universe#60)',
    },
    { what: 'Tap tempo, the footswitch, MEMORY and MENU', why: 'no message reaches them in the community’s notes' },
  ],
  sources: [COMMUNITY, `${MANUAL}, pp. 4-5 and 10`],
};
