/**
 * The Circuit Tracks' model (decision 112): a patch per synth in working memory, answering the Current Patch Dump Request
 * and taking Replace Current Patch (Programmer's Reference Guide v3, pp. 13–14), a synth's patch following the CCs and
 * NRPNs the guide maps to its fields (pp. 5–8), its parameters (decision 074), a track chosen on it said as NC Editor's
 * script reads it, and notes on the synths' and drums' channels sounding on its outputs (User Guide, pp. 19 and 103).
 * Read in documents, not yet run against hardware (cell-universe#60).
 */
import { CIRCUIT_ENGINE, NOVATION, patchSysex, PATCH_BYTES } from '../../engines/circuit';
import { parameterModel, type DeviceModel, type Driver } from '../sdk';
import { initialPatch, patchFollower, renamedPatch, withField } from './editor';
import { CIRCUIT_DRUM_NOTES } from './face';
import { TRACK_ORDER } from './sysex';
import { CIRCUIT_TRACKS_MODEL } from '../../circuit/family';
import { crc32, fromNibbles, nibbles, pack7, unpack7 } from './files';
import { HACKS_QUERY } from './hacks';
import { decodeTemplate, defaultTemplateKnobs, templateReply, TEMPLATES, type MidiTemplate } from './templates';

const REFERENCE = "Novation, Circuit Tracks Programmer's Reference Guide v3";
const USER_GUIDE = 'Novation, Circuit Tracks User Guide v3';
const PORT = '"Circuit Tracks MIDI" on macOS, in namirsab/circuit-tracks-tools midi-monitor/sysexprojectsend.mmon @ f064cee';

const fromTracks = (b: ArrayLike<number>) => NOVATION.every((x, i) => b[i] === x);
const HACKS = 'Ghillermo/CIRCUIT-HACKS-RC tools/sd_app.html @ a8be982, its reading of the stock firmware';

/** What the model's file session did that the device would be hurt by: `40` with one open, `41` with none. */
export interface FileSessionLog {
  open: boolean;
  opened: number;
  misuse: string[];
}

/** A pack on the model's card: its whole name and its files, by type and slot (`3/7` its eighth project), each its name and bytes. */
export interface ModelPack {
  name: string;
  readonly files: Map<string, { file: string; bytes: Uint8Array }>;
}

/** Names the device gives a file it is sent, by type, until it is renamed. */
const UNNAMED: Readonly<Record<number, string>> = { 3: 'SESSION.ncs', 4: 'PATCHBANK.cpb', 5: 'PCM.wav', 6: 'FX.bin', 7: 'META.ncm' };

/**
 * The file protocol as Circuit Hacks reads the stock firmware (`circuit/files.ts`), over the packs of a card: a session,
 * the packs and a pack's files listed, a file's size and CRC-32, a file read and written in packets of 8,192 bytes, named
 * and erased. A list or a read with no session open is refused with code 1, an assumption: Circuit Hacks says only that a
 * closed session ignores `0B 01`. `faults` are answers it is made to give wrongly, by command: `resend` a packet asked for
 * again once, `crc` an end refused once, `full` every write from the nth refused.
 */
export function fileModel(product: number, packs: Map<number, ModelPack>, log: FileSessionLog, faults: { resend?: boolean; crc?: boolean; full?: number } = {}) {
  const head = [0xf0, 0x00, 0x20, 0x29, 0x01, product, 0x03];
  const say = (...body: number[]): number[] => [...head, ...body, 0xf7];
  const ok = (counter = 0) => [say(0x04, ...nibbles(counter))];
  const refused = (code: number, counter = 0) => [say(0x05, ...nibbles(counter), 0, 0, 0, code)];
  const ascii = (t: string) => [...t].map((c) => c.charCodeAt(0) & 0x7f);
  const textOf = (b: ArrayLike<number>, from: number) => String.fromCharCode(...Array.from(b).slice(from, -1));
  let writing: { key: string; pack: number; slot: number; type: number; bytes: number[]; size: number; next: number } | null = null;
  let begun = 0;
  return (b: ArrayLike<number>): (readonly number[])[] => {
    const cmd = b[7];
    if (cmd === 0x0b && b[8] === 1) return log.open ? ok() : [];
    if (cmd === 0x40) {
      if (log.open) log.misuse.push('40 with a session open');
      log.open = true;
      log.opened++;
      return ok();
    }
    if (cmd === 0x41) {
      if (!log.open) log.misuse.push('41 with no session open');
      log.open = false;
      return ok();
    }
    if (!log.open) return refused(1);
    // a read or a write names its file after a number of 8 nibbles, the others at once
    const counted = cmd === 0x01 || cmd === 0x02 || cmd === 0x03;
    const [type, p, slot] = counted ? [b[16]!, b[17]!, b[18]!] : [b[8]!, b[9]!, b[10]!];
    const pack = packs.get(p);
    const key = `${type}/${slot}`;
    if (cmd === 0x0b && type === 2) return [say(0x0b, 2, packs.size), ...[...packs].sort(([a], [z]) => a - z).map(([n, x]) => say(0x0c, 2, n, ...ascii(x.name)))];
    if (cmd === 0x0b) {
      const here = [...(pack?.files ?? [])].filter(([k]) => k.startsWith(`${type}/`)).map(([k, f]) => [Number(k.split('/')[1]), f] as const);
      return [say(0x0b, type, p, here.length & 127, here.length >> 7), ...here.sort(([a], [z]) => a - z).map(([n, f]) => say(0x0c, type, p, n, ...ascii(f.file)))];
    }
    const file = pack?.files.get(key);
    if (cmd === 0x0a || cmd === 0x0d) return file ? [say(cmd, type, p, slot, ...nibbles(cmd === 0x0a ? file.bytes.length : crc32(file.bytes)))] : refused(6);
    if (cmd === 0x01 && b[19] === 0x02) {
      if (!file) return [say(0x06, ...nibbles(0), type, p, slot)];
      const out = [say(0x01, ...nibbles(0), type, p, slot, 0x02, ...nibbles(file.bytes.length))];
      const n = Math.ceil(file.bytes.length / 0x2000);
      for (let k = 0; k < n; k++) out.push(say(0x02, ...nibbles(k + 1), type, p, slot, ...pack7(file.bytes.subarray(k * 0x2000, (k + 1) * 0x2000))));
      out.push(say(0x03, ...nibbles(n + 1), type, p, slot, ...nibbles(crc32(file.bytes))));
      return out;
    }
    if (cmd === 0x01 && b[19] === 0x01) {
      if (faults.full !== undefined && ++begun >= faults.full) return refused(7);
      // the file there is gone as another is begun
      pack?.files.delete(key);
      writing = { key, pack: p, slot, type, bytes: [], size: fromNibbles(b, 20), next: 1 };
      return ok();
    }
    if (cmd === 0x02) {
      if (!writing || writing.key !== key) return refused(3);
      const k = fromNibbles(b, 8);
      if (faults.resend && k === 2) {
        faults.resend = false;
        return refused(2, 0);
      }
      if (k !== writing.next && k !== 1) return refused(2, writing.next - 1);
      if (k === 1) writing = { ...writing, bytes: [], next: 1 };
      const d = unpack7(Array.from(b).slice(19, -1));
      // a packet of another size is dropped, and acknowledged all the same
      if (d.length === Math.min(0x2000, writing.size - writing.bytes.length)) for (const x of d) writing.bytes.push(x);
      writing.next++;
      return ok(k);
    }
    if (cmd === 0x03) {
      if (!writing) return refused(3);
      const bytes = Uint8Array.from(writing.bytes);
      if (faults.crc || crc32(bytes) !== fromNibbles(b, 19)) {
        faults.crc = false;
        return refused(4);
      }
      if (!packs.has(p)) packs.set(p, { name: `${String(p - 1).padStart(2, '0')}_PACK`, files: new Map() });
      packs.get(p)!.files.set(key, { file: `${String(slot).padStart(2, '0')}_${UNNAMED[type]}`, bytes });
      writing = null;
      return ok();
    }
    if (cmd === 0x07) {
      const name = textOf(b, type === 2 ? 10 : 11);
      if (name.length > 31) log.misuse.push(`a name of ${name.length} characters`);
      if (type === 2 && pack) pack.name = name;
      else if (type !== 2 && file) file.file = name;
      else return refused(6);
      return ok();
    }
    if (cmd === 0x08) return (type === 2 ? packs.delete(p) : !!pack?.files.delete(key)) ? ok() : refused(6);
    return refused(2);
  };
}

/** Packs as a run hands them over JSON, by number: each its name and its files, `3/7` to `{file, bytes}`. */
type GivenPacks = Readonly<Record<string, { name: string; files: Readonly<Record<string, { file: string; bytes: ArrayLike<number> }>> }>>;

/** Its model, each synth holding `patches[i]`, else a patch of the guide's defaults named `patchNames[i]`. */
export function circuitTracksModel(driver: Driver, options: Readonly<Record<string, unknown>> = {}): DeviceModel {
  const names = (options.patchNames as readonly string[] | undefined) ?? [];
  const given = (options.patches as readonly Uint8Array[] | undefined) ?? [];
  const held = [0, 1].map((i) => given[i] ?? (names[i] ? renamedPatch(initialPatch(), names[i]!) : initialPatch()));
  const followers = [patchFollower(), patchFollower()];
  // its loaded pack (decision 047): `pack` its number, `samples` its sample files by slot 0–63
  const pack = typeof options.pack === 'number' ? options.pack : 0;
  // (bytes as an array too, as an end-to-end run hands them over JSON); `packs` its card's packs, changed as it is written to
  const given0 = (options.samples as Readonly<Record<string, { file: string; bytes: ArrayLike<number> }>> | undefined) ?? {};
  const card =
    options.packs instanceof Map
      ? (options.packs as Map<number, ModelPack>)
      : new Map(
          Object.entries((options.packs as GivenPacks | undefined) ?? {}).map(([n, p]): [number, ModelPack] => [
            Number(n),
            { name: p.name, files: new Map(Object.entries(p.files).map(([k, f]) => [k, { file: f.file, bytes: Uint8Array.from(f.bytes) }])) },
          ]),
        );
  if (!card.has(pack))
    card.set(pack, {
      name: typeof options.packName === 'string' ? options.packName : `Pack ${pack + 1}`,
      files: new Map(Object.entries(given0).map(([k, v]) => [`5/${k}`, { file: v.file, bytes: Uint8Array.from(v.bytes) }])),
    });
  const sessions = (options.fileSession as FileSessionLog | undefined) ?? { open: false, opened: 0, misuse: [] };
  const files = fileModel(CIRCUIT_TRACKS_MODEL.product, card, sessions, options.fileFaults as { resend?: boolean; crc?: boolean; full?: number } | undefined);
  // the mod it runs, by its build's marker (`hacks.ts`); none: stock, which says nothing to the question
  const hacks = typeof options.hacks === 'string' ? options.hacks : undefined;
  // its MIDI templates: `templates` each one's name and knobs, else the stock's knobs with no name
  const templates = [...((options.templates as readonly Pick<MidiTemplate, 'name' | 'knobs'>[] | undefined) ?? [])];
  const receive = (b: ArrayLike<number>): (readonly number[])[] | null => {
    if (fromTracks(b) && b[6] === 0x03) return files(b);
    if (fromTracks(b) && b[6] === 0x07 && b[7] === 0 && b[8] === 0x40 && b[9] === 0x42) {
      const n = b[10]!;
      return n < TEMPLATES ? [templateReply(n, templates[n] ?? { name: '', knobs: defaultTemplateKnobs() })] : [[...NOVATION, 0x07, 0x00, 0x20, 0x42, n, 0xf7]];
    }
    if (fromTracks(b) && b[6] === 0x07 && b[7] === 0 && b[8] === 0x45 && b[9] === 0x42) {
      const n = b[10]!;
      const read = decodeTemplate(Uint8Array.from([...NOVATION, 0x07, 0, 0x10, 0x42, n, ...Array.from(b).slice(11)]));
      const takes = n < TEMPLATES && !('problem' in read);
      if (takes) templates[n] = read;
      return [[...NOVATION, 0x07, 0x00, takes ? 0x15 : 0x25, 0x42, n, 0xf7]];
    }
    if (hacks && HACKS_QUERY.every((x, i) => b[i] === x)) return [[0xf0, 0x7d, 0x43, 0x54, 0x40, 0x23, 1, ...[...hacks.padEnd(6)].slice(0, 6).map((c) => c.charCodeAt(0)), 0xf7]];
    if (fromTracks(b) && b[6] === 0x49) return [[...NOVATION, 0x09, 0, 1, 2, 3, 9, ...new Array(10).fill(0), pack, 0xf7]];
    if (fromTracks(b)) {
      const synth = b[7];
      if (synth !== 0 && synth !== 1) return [];
      if (b[6] === 0x40) return [[...patchSysex(held[synth]!, synth)]];
      if (b[6] === 0x00 && b.length === 350) held[synth] = Uint8Array.from(Array.from(b).slice(9, 9 + PATCH_BYTES));
      return [];
    }
    // a synth's CC or NRPN on its channel moves its patch's field, as turning the knob does, and goes on to its parameters
    const channel = ((b[0] ?? 0) & 0x0f) + 1;
    const synth = ['synth1', 'synth2'].findIndex((p) => model.channels[p] === channel);
    if (synth >= 0) {
      const moved = followers[synth]!(b);
      if (moved) held[synth] = withField(held[synth]!, moved.field, moved.value);
    }
    return null;
  };
  const model: DeviceModel = parameterModel(driver, {
    ports: [{ id: 'main', name: 'Circuit Tracks MIDI', manufacturer: 'Focusrite A.E. Ltd', system: 'macos', spoken: true, seen: PORT }],
    behaviours: [
      { what: "Answers the Current Patch Dump Request with the synth's patch as a Replace Current Patch", seen: `${REFERENCE}, p. 14` },
      { what: "Replace Current Patch puts a patch in a synth's working memory, nothing in flash", seen: `${REFERENCE}, p. 13` },
      { what: "A synth's CCs and NRPNs move its patch's fields", seen: `${REFERENCE}, pp. 5–8` },
      { what: 'A program change on a synth recalls its patch, a drum or project parameter is set by its CC', seen: `${REFERENCE}, pp. 9–11 (decision 074)` },
      { what: 'A track chosen on its face says F0 00 20 29 01 64 04 03 <track> F7', seen: "NC Editor's TouchOSC script, read 2026-12-06; heard, not documented" },
      { what: "Notes on the synths' channels, and the drums' four keys on theirs, sound on its outputs and headphones", seen: `${USER_GUIDE}, pp. 19 and 103` },
      { what: "Answers F0 00 20 29 01 64 49 F7 with its tracks' channels and, last, the loaded pack", seen: HACKS },
      { what: 'Answers F0 00 20 29 01 64 07 00 40 42 <n> F7 with MIDI template n, its name and knobs, or 20 where there is no such template', seen: HACKS },
      { what: 'Takes F0 00 20 29 01 64 07 00 45 42 <n> … F7 as MIDI template n, answering 15, or 25 where it takes none', seen: HACKS },
      {
        what: "A file session opened and closed; the packs and their files listed, each file's size and CRC-32 given, read and written in packets, named and erased",
        seen: HACKS,
      },
      { what: 'Running Circuit Hacks, says its build to F0 7D 43 54 00 23 … F7; stock says nothing', seen: HACKS },
    ],
    unmodelled: [
      'what a recalled patch slot holds: its patch is unknown until dumped again',
      'its clock in and out, and its sequencer',
      'its MIDI tracks, MIDI In and Thru',
      'its card filling up, and the loaded pack loaded again as a session closes',
      'a file session stopping its transport and locking its panel',
    ],
    sounds: [
      { parts: ['synth1', 'synth2'], jacks: ['outputs', 'headphones'], seen: `${USER_GUIDE}, pp. 19 and 103` },
      { parts: ['drums'], notes: CIRCUIT_DRUM_NOTES, jacks: ['outputs', 'headphones'], seen: `${REFERENCE}, p. 11` },
    ],
    receive,
    // each synth plays the Circuit engine, its patch the working memory it holds (decision 155); the drums play samples
    voice: (part) => {
      const synth = ['synth1', 'synth2'].indexOf(part);
      return synth < 0 ? undefined : { engine: CIRCUIT_ENGINE, patch: held[synth]!.slice() };
    },
    operate: (op) => {
      if (op.kind !== 'track') return null;
      const at = (TRACK_ORDER as readonly string[]).indexOf(op.track);
      return at < 0 ? [] : [[...NOVATION, 0x04, 0x03, at, 0xf7]];
    },
  });
  return model;
}
