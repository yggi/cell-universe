/**
 * What a LiveTrak answers on ZOOM L6 Editor's port (decision 227): who it is and its firmware, and the editor's dump of
 * its settings, asked as the editor was recorded asking: the identity request, then `F0 52 00 00 2B F7`, and each sound
 * pad's file by `46 02 <pad>`. Reads, each answered once; no heartbeat is kept, so the session it opens ends by itself.
 * Only the bytes a capture showed to follow a setting are read [philmillman/zoom-l6-companion `stateSnapshot.ts` @
 * d97fb14, MIT, its slots marked verified]: nearly all of the L6's, three of the L6max's and both CC maps. The rest of
 * the L6max's dump is known by its shape alone and left out. It holds no fader, mute, EQ or pan. Read, not run
 * (cell-universe#60).
 */
import { namedIdentity, readIdentity, type DeviceState, type Link, type ReadOptions } from '../sdk';
import type { LiveTrak } from './jacks';
import { LIVETRAK_MIXER, liveTrakMixer, type LiveTrakMixer } from './mixer';
import { AUXES, COMPANION, EFFECT_SETTINGS, PAD_NOT_MAPPED, PADS } from './settings';

/** The identity request as L6 Editor sends it (device id 00). */
export const LIVETRAK_INQUIRY = Uint8Array.from([0xf0, 0x7e, 0x00, 0x06, 0x01, 0xf7]);
const zoom = (...bytes: number[]) => Uint8Array.from([0xf0, 0x52, 0x00, 0x00, ...bytes, 0xf7]);
export const EDITOR_OPEN = zoom(0x2b);
export const padFileRequest = (pad: number) => zoom(0x46, 0x02, pad - 1);

const isZooms = (b: Uint8Array, ...then: number[]) => b[0] === 0xf0 && b[1] === 0x52 && b[2] === 0 && b[3] === 0 && then.every((x, i) => b[4 + i] === x);
const ZOOM = 0x52;
const isIdentity = (b: Uint8Array) => b[0] === 0xf0 && b[1] === 0x7e && b[3] === 0x06 && b[4] === 0x02;

/** A setting in the dump: where, how many bytes (7 bits each, the low first), and its value from theirs. */
interface Slot {
  readonly id: string;
  readonly at: number;
  readonly bytes?: 2;
  readonly value?: (raw: number, dump: ArrayLike<number>) => number;
}
interface Layout {
  /** The dump's first byte, which tells the models apart, and its length. */
  readonly first: number;
  readonly length: number;
  readonly map: number;
  readonly slots: readonly Slot[];
}

const LAYOUTS: Readonly<Record<LiveTrak['model'], Layout>> = {
  L6: {
    first: 0x03,
    length: 133,
    map: 21,
    slots: [
      { id: 'battery-type', at: 2 },
      { id: 'auto-power-off', at: 3 },
      { id: 'mixer-control-via-midi', at: 4 },
      { id: 'recorder-mode', at: 5 },
      ...PADS.map((n) => ({ id: `pad-${n}-mode`, at: 5 + n })),
      ...PADS.map((n) => ({ id: `pad-${n}-level`, at: 9 + n })),
      { id: 'midi-out-mode', at: 19 },
      { id: 'midi-channel', at: 20, value: (x) => x + 1 },
      // (a flag of its own says a pad has no note, its note then 0)
      ...PADS.map((n): Slot => ({ id: `pad-${n}-note`, at: 86 + n, value: (x, d) => (d[90 + n] === 1 ? PAD_NOT_MAPPED : x) })),
      ...EFFECT_SETTINGS.map((e, i): Slot => ({ id: e.id, at: 95 + 2 * i, bytes: 2 })),
      ...AUXES.flatMap((a) => Array.from({ length: 6 }, (_, i) => ({ id: `aux-${a}-point-${i + 1}`, at: 115 + 6 * (a - 1) + i }))),
    ],
  },
  L6max: {
    first: 0x2e,
    length: 176,
    map: 28,
    slots: [
      { id: 'usb-audio-mode', at: 6, value: (x) => 1 - x },
      { id: 'monitor-point', at: 150 },
      { id: 'sub-out-point', at: 151 },
    ],
  },
};

/** A dump read: its settings by parameter, and the CC each of the mixer's controls is mapped to now. */
export interface LiveTrakDump {
  readonly values: Readonly<Record<string, number>>;
  readonly ccs: readonly number[];
}

/** The dump's bytes after its command as a model's settings; a string where it is another's or cut short. */
export function readLiveTrakDump(mix: LiveTrakMixer, body: ArrayLike<number>): LiveTrakDump | string {
  const l = LAYOUTS[mix.model.model];
  if (body[0] !== l.first) return `its settings came in a layout that isn't the ${mix.model.model}'s (${body[0]?.toString(16) ?? 'empty'}), so none were read`;
  if (body.length !== l.length) return `its settings came as ${body.length} bytes where the ${mix.model.model}'s are ${l.length}, so none were read`;
  const values: Record<string, number> = {};
  for (const s of l.slots) {
    const raw = s.bytes === 2 ? body[s.at]! | (body[s.at + 1]! << 7) : body[s.at]!;
    values[s.id] = s.value?.(raw, body) ?? raw;
  }
  return { values, ccs: Array.from({ length: mix.controls.length }, (_, i) => body[l.map + i]!) };
}

/** A sound pad's file from the reply's bytes after its pad: a header, a length, then UTF-16 text packed eight bits in seven; none where it has none. */
export function padFile(b: ArrayLike<number>): string | undefined {
  if (b.length < 4 || (b[0] === 0x7f && b[1] === 0x7f)) return undefined;
  const packed = Array.from(b).slice(4, 4 + (b[2]! | (b[3]! << 7)));
  // (which bit of a group's first byte is whose is not known: only names of plain letters were seen, where each is 0)
  const bytes = packed.flatMap((x, i) => (i % 8 ? [x | (((packed[i - (i % 8)]! >> ((i % 8) - 1)) & 1) << 7)] : []));
  let name = '';
  for (let i = 0; i + 1 < bytes.length; i += 2) name += String.fromCharCode(bytes[i]! | (bytes[i + 1]! << 8));
  return name.replace(/\0+$/, '') || undefined;
}

/** What is mapped off the default, by name, in words; none where all of it is the default. */
function remapped(mix: LiveTrakMixer, ccs: readonly number[]): string | undefined {
  const off = mix.controls.filter((c, i) => ccs[i] !== c.cc);
  if (!off.length) return undefined;
  const first = off.slice(0, 3).map((c) => `${c.name} on CC ${ccs[mix.controls.indexOf(c)]}, by default ${c.cc}`);
  return `${off.length} of its controls are mapped off the default in ZOOM L6 Editor (${first.join('; ')}${off.length > 3 ? '…' : ''}): those are not followed or set rightly here until the default map is restored`;
}

const isVersion = (v: readonly number[]) => v.every((x) => x >= 0x20 && x < 0x7f);

/** A model's read, over L6 Editor's port. */
export const readLiveTrak =
  (m: LiveTrak) =>
  async (link: Link, options: ReadOptions = {}): Promise<DeviceState> => {
    const mix = liveTrakMixer(m);
    const nothing = { held: [], placements: [] };
    const reply = await link.request(LIVETRAK_INQUIRY, isIdentity, 2000);
    const id = reply ? readIdentity(reply) : null;
    // nothing more is asked of what doesn't answer as Zoom's
    if (!id || id.manufacturer[0] !== ZOOM)
      return {
        ...nothing,
        facts: [],
        problems: [id ? 'what answered on its editor port is not Zoom’s' : 'no reply to the identity request in two seconds; is ZOOM L6 Editor open?'],
      };
    const problems: string[] = [];
    const version = isVersion(id.version) ? String.fromCharCode(...id.version).trim() : undefined;
    const answer = await link.request(EDITOR_OPEN, (b) => isZooms(b, 0x2a), 2000);
    const dump = answer ? readLiveTrakDump(mix, answer.subarray(5, -1)) : 'no settings in answer to the editor’s request in two seconds';
    const facts = [...namedIdentity(id), ...(version ? [{ label: 'Firmware', value: version }] : [])];
    if (typeof dump === 'string') problems.push(dump);
    else {
      const off = remapped(mix, dump.ccs);
      facts.push({ label: 'CC map', value: off ? 'changed in ZOOM L6 Editor' : 'the default' });
      if (off) problems.push(off);
      const [channel, here] = [dump.values['midi-channel'], options.channels?.[LIVETRAK_MIXER.id]];
      if (channel !== undefined && here !== undefined && channel !== here)
        problems.push(`its mixer is on MIDI channel ${channel}, and ${here} is set here: nothing it sends is followed until they agree`);
      for (const n of PADS) {
        const b = await link.request(padFileRequest(n), (x) => isZooms(x, 0x45, 0x02, n - 1), 1000);
        if (b) facts.push({ label: `Sound pad ${n}`, value: padFile(b.subarray(7, -1)) ?? 'no file' });
        else problems.push(`no answer to what sound pad ${n} holds in a second`);
      }
    }
    return {
      ...nothing,
      facts,
      problems,
      ...(version ? { firmware: `zoom-livetrak-${m.model.toLowerCase()}@${version}` } : {}),
      identity: id,
      ...(typeof dump === 'string' ? {} : { values: dump.values }),
    };
  };

export const DUMP_SEEN = `the identity request, L6 Editor's open (F0 52 00 00 2B F7) and 46 02 <pad>, as the editor was recorded sending them (${COMPANION})`;
