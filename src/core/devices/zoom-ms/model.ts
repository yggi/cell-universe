/**
 * The MS-70CDR's model (decision 112): its one USB MIDI port, answering the community's identity request with its
 * version and its current program's request with bank select and a program change, recalling a patch by program change.
 * Its port is named as g200kg's editor looks for it, `ZOOM MS Series`, a name the family's models share, so no pattern of
 * its driver claims it: the generic driver finds it and its identity says which pedal it is. Its edit buffer answers
 * with the patch recalled. Read, not run (cell-universe#60).
 */
import { parameterModel, type DeviceModel, type Driver } from '../sdk';
import { COMMUNITY, WIKI } from './jacks';

/** A dump of a 2.x unit's current patch, "Empty", three effects in it [the wiki, "Unpacking Zoom Sysex"]. */
export const MS_70CDR_DUMP: readonly number[] = (
  'f052006128' +
  '0849000064000400080a50520042090000000000001100004050037800235010' +
  '006019000000000000007500004c011c00003300000000000000000000000100' +
  '0000000000000000000000000000000000000001000000000000000000000000' +
  '0000000000000001000000000000000000000000000000000800000040' +
  '0c0545006d7074792020200020 2000f7'
)
  .replace(/ /g, '')
  .match(/../g)!
  .map((h) => parseInt(h, 16));

/** Its model: its firmware `version` (four characters, `2.10` unless given) and its port's `port` name. */
export function ms70cdrModel(driver: Driver, options: Readonly<Record<string, unknown>> = {}): DeviceModel {
  const version = typeof options.version === 'string' ? options.version.padEnd(4).slice(0, 4) : '2.10';
  const name = typeof options.port === 'string' ? options.port : 'ZOOM MS Series';
  let program = typeof options.program === 'number' ? options.program : 0;
  // (each patch it was given by its number, the wiki's dump the rest)
  const patches = (options.patches ?? {}) as Readonly<Record<number, readonly number[]>>;
  const sysex = (b: ArrayLike<number>, ...head: number[]) => b[0] === 0xf0 && head.every((x, i) => b[i + 1] === x || x < 0);
  return parameterModel(driver, {
    ports: [
      {
        id: 'usb',
        name,
        manufacturer: 'ZOOM Corporation',
        system: 'macos',
        spoken: true,
        seen: 'g200kg/zoom-ms-utility index.html @ 5bf930c takes the ports whose name starts so; the port’s number and maker there not said',
      },
    ],
    behaviours: [
      { what: 'The identity request answered as model 61 with its version in ASCII', seen: `${COMMUNITY}, "Identity Request"` },
      { what: 'The current program’s request answered by bank select 0 and a program change', seen: `${COMMUNITY}, "Request Current Program"` },
      { what: 'The edit buffer’s request answered with the patch it is on, 146 bytes', seen: `${WIKI}, "GetCurrentPatch"; ${COMMUNITY}, "Request Patch"` },
      { what: 'A patch recalled by program change 0–49', seen: `${COMMUNITY}, "Patch Select"` },
    ],
    unmodelled: [
      'editor mode, which it takes and does nothing by: what the pedal sends of its own in it',
      'its patches edited, sent and stored: nothing of them is sent',
      'its tuner (CC 74)',
      'its audio: what its effects make of its inputs',
    ],
    receive: (b) => {
      // the identity request, to it (00) or to all (7F)
      if (sysex(b, 0x7e, -1, 0x06, 0x01)) return [[0xf0, 0x7e, 0x00, 0x06, 0x02, 0x52, 0x61, 0x00, 0x00, 0x00, ...[...version].map((c) => c.charCodeAt(0)), 0xf7]];
      if (sysex(b, 0x52, 0x00, 0x61, 0x33))
        return [
          [0xb0, 0x00, 0x00],
          [0xb0, 0x20, 0x00],
          [0xc0, program],
        ];
      if (sysex(b, 0x52, 0x00, 0x61, 0x29)) return [[...(patches[program] ?? MS_70CDR_DUMP)]];
      if ((b[0]! & 0xf0) === 0xc0 && b[1]! <= 49) program = b[1]!;
      return null;
    },
  });
}
