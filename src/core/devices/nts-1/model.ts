/**
 * The NTS-1 mkII's model (decision 112): what Korg's MIDI implementation 1.00 says it does, for the tests and the fakes.
 * It answers the Universal Device Inquiry as family 73 01, member 01 00 with its version, keeps the CCs it is sent on its
 * channel as its program's knobs and types, and answers its current program's dump request (`10`) with the program
 * dump (`40`) TABLE 2 lays out, in 7-bit data (NOTE 1). Its one port is a stand-in for macOS, the name Android gave the
 * owner's unit (cell-universe#60). Read, not run.
 */
import { parameterModel, type DeviceModel, type Driver } from '../sdk';
import { NTS_1_MIDI, NTS_1_PART, NTS_1_TYPES } from './parameters';
import { CHOICE_AT, encode7, KNOB_AT, PROGRAM_BYTES, UNIT_AT } from './program';

/** The choice a value falls in: the last whose span starts at or below it. */
const spanOf = (from: readonly number[], v: number) => from.reduce((at, f, i) => (f <= v ? i : at), 0);

const ascii = (b: Uint8Array, at: number, n: number, text: string) => [...text.slice(0, n)].forEach((c, i) => (b[at + i] = c.charCodeAt(0)));

/** Its model: its `channel` (1 unless given), its `version` as `[major, minor]` (1.3 unless given), its program's `name`,
 * and the user `units` it plays by engine (`{ delay: 'Mine' }`), until a type is sent for one. */
export function nts1Model(driver: Driver, options: Readonly<Record<string, unknown>> = {}): DeviceModel {
  const channel = typeof options.channel === 'number' ? options.channel : NTS_1_PART.channel;
  const [major, minor] = Array.isArray(options.version) ? (options.version as number[]) : [1, 3];
  const name = typeof options.name === 'string' ? options.name : 'Init Program';
  // the program's knobs and types, by CC, as sent: each knob centred and each type at its first until then
  const cc = new Map<number, number>([
    ...KNOB_AT.map(([, n]) => [n, 64] as const),
    ...UNIT_AT.map((u) => [u.cc, u.types.from[1]!] as const),
    ...CHOICE_AT.map((c) => [c.cc, 0] as const),
  ]);
  const units = new Map<number | undefined, string>(
    Object.entries((options.units as Record<string, string> | undefined) ?? {}).map(([engine, unit]) => [UNIT_AT.find((u) => u.types === NTS_1_TYPES[engine as 'osc'])?.cc, unit]),
  );
  const program = (): Uint8Array => {
    const b = new Uint8Array(PROGRAM_BYTES);
    ascii(b, 0, 4, 'PROG');
    ascii(b, 12, 16, name);
    for (const [at, n] of KNOB_AT) {
      const v = cc.get(n)! << 3;
      b[at] = v >> 8;
      b[at + 1] = v & 0xff;
    }
    for (const u of UNIT_AT) {
      const v = cc.get(u.cc)!;
      const i = spanOf(u.types.from, v);
      ascii(b, u.at, 20, units.get(u.cc) ?? u.types.names[i]!);
    }
    for (const c of CHOICE_AT) b[c.at] = spanOf(c.types.from, cc.get(c.cc)!);
    ascii(b, 501, 4, 'PRED');
    return b;
  };
  const g = channel - 1;
  return parameterModel(driver, {
    channels: { [NTS_1_PART.id]: channel },
    ports: [
      {
        id: 'usb',
        name: 'NTS-1 digital kit mkII',
        manufacturer: 'KORG INC.',
        system: 'macos',
        spoken: true,
        seen: 'a stand-in: the name Android gave the owner’s unit (cell-universe#60)',
      },
    ],
    behaviours: [
      { what: 'The Universal Device Inquiry answered as family 73 01, member 01 00, with its version', seen: `${NTS_1_MIDI}, 1-3` },
      { what: 'Its CCs on its channel kept as its program’s knobs and types', seen: `${NTS_1_MIDI}, 2-1` },
      { what: 'Its current program’s dump request answered by its program dump in 7-bit data', seen: `${NTS_1_MIDI}, 1-4 (1) and (3), NOTE 1, TABLE 2` },
    ],
    unmodelled: ['its sound', 'its user units and slots', 'its global dump', 'a program sent to it: nothing here sends one', 'NRPN'],
    receive: (b) => {
      if (b[0] === 0xf0 && b[1] === 0x7e && b[3] === 0x06 && b[4] === 0x01)
        return [[0xf0, 0x7e, g, 0x06, 0x02, 0x42, 0x73, 0x01, 0x01, 0x00, minor! & 0x7f, minor! >> 7, major! & 0x7f, major! >> 7, 0xf7]];
      if (b[0] === 0xf0 && b[1] === 0x42 && b[2] === (0x30 | g) && b[3] === 0x00 && b[4] === 0x01 && b[5] === 0x73 && b[6] === 0x10)
        return [[0xf0, 0x42, 0x30 | g, 0x00, 0x01, 0x73, 0x40, ...encode7(program()), 0xf7]];
      if (b[0] === (0xb0 | g) && cc.has(b[1]!)) {
        cc.set(b[1]!, b[2]!);
        units.delete(b[1]!);
      }
      return null;
    },
  });
}
