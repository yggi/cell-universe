/**
 * The MS-70CDR's model (decision 112): its one USB MIDI port, answering the community's identity request with its
 * version and its current program's request with bank select and a program change, recalling a patch by program change.
 * Its port's name is not known (cell-universe#207), so the model's is a stand-in, `MS-70CDR` unless given, which no
 * pattern of its driver fits: the generic driver finds it, as it would the pedal. Read, not run (cell-universe#60).
 */
import { parameterModel, type DeviceModel, type Driver } from '../sdk';
import { COMMUNITY } from './jacks';

/** Its model: its firmware `version` (four characters, `2.10` unless given) and its port's `port` name. */
export function ms70cdrModel(driver: Driver, options: Readonly<Record<string, unknown>> = {}): DeviceModel {
  const version = typeof options.version === 'string' ? options.version.padEnd(4).slice(0, 4) : '2.10';
  const name = typeof options.port === 'string' ? options.port : 'MS-70CDR';
  let program = typeof options.program === 'number' ? options.program : 0;
  const sysex = (b: ArrayLike<number>, ...head: number[]) => b[0] === 0xf0 && head.every((x, i) => b[i + 1] === x || x < 0);
  return parameterModel(driver, {
    ports: [{ id: 'usb', name, manufacturer: 'ZOOM Corporation', system: 'macos', spoken: true, seen: 'a stand-in: its port’s name not yet seen (cell-universe#207)' }],
    behaviours: [
      { what: 'The identity request answered as model 61 with its version in ASCII', seen: `${COMMUNITY}, "Identity Request"` },
      { what: 'The current program’s request answered by bank select 0 and a program change', seen: `${COMMUNITY}, "Request Current Program"` },
      { what: 'A patch recalled by program change 0–49', seen: `${COMMUNITY}, "Patch Select"` },
    ],
    unmodelled: ['its patches, their effects and editor mode: nothing of them is sent', 'its tuner (CC 74)', 'its audio: what its effects make of its inputs'],
    receive: (b) => {
      // the identity request, to it (00) or to all (7F)
      if (sysex(b, 0x7e, -1, 0x06, 0x01)) return [[0xf0, 0x7e, 0x00, 0x06, 0x02, 0x52, 0x61, 0x00, 0x00, 0x00, ...[...version].map((c) => c.charCodeAt(0)), 0xf7]];
      if (sysex(b, 0x52, 0x00, 0x61, 0x33))
        return [
          [0xb0, 0x00, 0x00],
          [0xb0, 0x20, 0x00],
          [0xc0, program],
        ];
      if ((b[0]! & 0xf0) === 0xc0 && b[1]! <= 49) program = b[1]!;
      return null;
    },
  });
}
