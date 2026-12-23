/**
 * The EP-133's model (decision 112), around ep133-sysex's captures: the identity inquiry and GREET answered with the
 * replies its `FakeDevice` replays (recorded from a unit, ep133-sysex src/testing/fixtures.ts @ v0.3.0), and its file
 * commands over the sounds and pads it is given, laid out as the protocol documents them: LIST, STAT, METADATA GET, GET
 * and PLAYBACK (ep133-sysex docs/protocol/commands.md @ v0.3.0), lifted from yggi/cell-universe
 * tools/ep-133/sounds-device.ts @ 0e5ac96 and ep133-sysex's FakeDevice @ v0.3.0. Its keys sound on its output as the guide maps them (14.2). Not yet run against hardware
 * (cell-universe#60).
 */
import { Cmd, FileOp, pack7, parseMessage } from '@yggi/ep133-sysex';
import { GREET_RESPONSE, STAT_PROJECT1_RESPONSE, UNIVERSAL_INQUIRY_RESPONSE } from '@yggi/ep133-sysex/testing';
import { parameterModel, type DeviceModel, type Driver } from '../sdk';

const PROTOCOL = 'ep133-sysex docs/protocol/commands.md @ v0.3.0';
const CAPTURED = 'ep133-sysex src/testing/fixtures.ts @ v0.3.0, recorded from a unit';
const GUIDE = "TE's EP-133 guide";

/** A sound in a slot: its node (1–999), its name, its PCM (s16 little-endian) and what its metadata says. */
export interface Ep133Sound {
  readonly node: number;
  readonly name: string;
  readonly pcm: Uint8Array | readonly number[];
  readonly crc?: number;
  /** Its channels, 1 by default. */
  readonly channels?: number;
  /** Its frames, as OS 2.5's `sample.end`. */
  readonly end?: number;
  /** `s16` by default. */
  readonly format?: string;
}

/** The project it is on (1–9) and what its pads play: by pad node (ep133-sysex's `padNode`), the slot, alone or with the pad's level and pan. */
export interface Ep133Pads {
  readonly project: number;
  readonly pads: Readonly<Record<number, number | { readonly slot: number; readonly level?: number; readonly pan?: number }>>;
}

const be16 = (n: number) => [(n >> 8) & 0xff, n & 0xff];
const be32 = (n: number) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

/** A captured reply given the request's id, as ep133-sysex's FakeDevice retargets it. */
const retarget = (reply: Uint8Array, id: number) => {
  const out = [...reply];
  out[6] = 0x20 | ((id >> 7) & 0x1f);
  out[7] = id & 0x7f;
  return out;
};

const reply = (id: number, raw: readonly number[]) => [0xf0, 0x00, 0x20, 0x76, 0x33, 0x40, 0x20 | ((id >> 7) & 0x1f), id & 0x7f, Cmd.FILE, 0, ...pack7(Uint8Array.from(raw)), 0xf7];

/** Its model, holding `sounds` and, where given, `pads` on a project. */
export function ep133Model(driver: Driver, options: Readonly<Record<string, unknown>> = {}): DeviceModel {
  const sounds = ((options.sounds as readonly Ep133Sound[] | undefined) ?? []).map((s) => ({ ...s, pcm: Uint8Array.from(s.pcm) }));
  const pads = options.pads as Ep133Pads | undefined;
  let open: (typeof sounds)[number] | undefined;
  const file = (s: { node: number }) => ascii(`${String(s.node).padStart(3, '0')}.pcm`);
  const entry = (s: (typeof sounds)[number]) => [...be16(s.node), 0x1d, ...be32(s.pcm.length), ...file(s), 0];

  const answer = (p: Uint8Array): number[] | undefined => {
    const u16 = (i: number) => (p[i]! << 8) | p[i + 1]!;
    if (p[0] === FileOp.LIST) return [0, 0, ...(u16(1) === 0 ? sounds.flatMap(entry) : [])];
    if (p[0] === FileOp.STAT) {
      const s = sounds.find((x) => x.node === u16(1));
      return s ? [...be16(s.node), ...be16(1000), 0x1d, ...be32(s.pcm.length), ...file(s), 0] : undefined;
    }
    if (p[0] === FileOp.METADATA && p[1] === 0x02) {
      // without its page word the device answers `33 40` and no document
      if (p.length === 4) return [0x33, 0x40];
      const node = u16(2);
      let doc: string;
      if (pads && (node === 2000 || node >= 3000)) {
        const pad = pads.pads[node];
        const { slot, level = 100, pan = 0 } = typeof pad === 'object' ? pad : { slot: pad };
        doc =
          node === 2000
            ? `{"active":${3000 + (pads.project - 1) * 1000}}`
            : slot === undefined
              ? '{}'
              : `{"sym":${slot},"sound.playmode":"oneshot","sound.amplitude":${level},"sound.pan":${pan}}`;
      } else {
        const s = sounds.find((x) => x.node === node);
        doc = `{"channels":${s?.channels ?? 1},"samplerate":46875,"format":"${s?.format ?? 's16'}","name":${JSON.stringify(s?.name ?? '')}${s?.crc === undefined ? '' : `,"crc":${s.crc}`}${s?.end === undefined ? '' : `,"sample.start":0,"sample.end":${s.end}`}}`;
      }
      const body = ascii(`${doc}\0`);
      const page = u16(4);
      return [...be16(page), ...body.slice(page * 320, page * 320 + 320)];
    }
    if (p[0] === FileOp.GET && p[1] === 0x00) {
      const node = u16(2);
      open = sounds.find((x) => x.node === node);
      // a node that holds no sound reads as a directory: no bytes
      return open ? entry(open) : [...be16(node), 0x0e, ...be32(0), 0];
    }
    if (p[0] === FileOp.GET && p[1] === 0x01) {
      const page = u16(2);
      return [...be16(page), ...(open?.pcm.subarray(page * 320, page * 320 + 320) ?? [])];
    }
    // PLAYBACK START or STOP: answered with nothing, the sound on its speaker
    if (p[0] === FileOp.PLAY) return [];
    return undefined;
  };

  return parameterModel(driver, {
    ports: [
      {
        id: 'main',
        name: 'EP-133 KO II MIDI 1',
        manufacturer: 'teenage engineering',
        system: 'macos',
        spoken: true,
        seen: '"EP-133 KO II MIDI 1" on desktop, KO-Multitool @ 8b4b49e',
      },
    ],
    audio: [
      {
        label: 'EP-133 KO II',
        system: 'macos',
        inputs: 2,
        outputs: 2,
        seen: `${GUIDE}, what's new, os 2.5: stereo audio in and out over USB; its label assumed from its MIDI port's, not yet seen`,
      },
    ],
    behaviours: [
      { what: 'Answers the identity inquiry and GREET as a unit was recorded answering', seen: CAPTURED },
      { what: 'Lists /sounds, and answers STAT, METADATA GET by page and GET by page for each sound it holds', seen: PROTOCOL },
      { what: 'Answers METADATA GET for /projects with the project it is on, and for a pad with the slot it plays (`sym`), its level, its pan and how it plays', seen: PROTOCOL },
      { what: 'Takes PLAYBACK START and STOP', seen: PROTOCOL },
      { what: "Its keys on the basic channel, groups A–D's twelve pads each, sound on its output and over USB", seen: `${GUIDE}, 14.2 the MIDI note map; what's new, os 2.5` },
    ],
    unmodelled: [
      'what a PLAYBACK audition sounds: on its speaker, no jack',
      'its sequencer, clock and patterns',
      'its CCs and program changes: taken, nothing held of them',
      'writing, renaming and deleting sounds, and its projects beyond the pads',
    ],
    sounds: [{ parts: ['ep133'], notes: Array.from({ length: 48 }, (_, i) => 36 + i), jacks: ['output', 'usb'], seen: `${GUIDE}, 14.2` }],
    receive: (bytes) => {
      const m = parseMessage(Uint8Array.from(bytes));
      if (m.kind === 'universal') return [[...UNIVERSAL_INQUIRY_RESPONSE]];
      if (m.kind !== 'te') return null;
      if (m.cmd === Cmd.GREET) return [retarget(GREET_RESPONSE, m.requestId)];
      if (m.cmd !== Cmd.FILE) return [];
      const raw = answer(m.payload);
      if (raw) return [reply(m.requestId, raw)];
      // FILE_INIT and a STAT of no sound, as FakeDevice replays them
      if (m.payload[0] === FileOp.INIT || m.payload[0] === FileOp.STAT) return [retarget(STAT_PROJECT1_RESPONSE, m.requestId)];
      return [];
    },
  });
}
