/**
 * A microcell device's slots of cells pieces, as its model answers for them (decisions 112 and 192): the transfer, list,
 * read and erase of yggi/microcell `lib/microcell_core/src/microcell/cells/library.h`, held to its own conversation
 * (`fixtures/microcell/cells-transcript.txt`). What it can play is judged from the bytecode's header and its count of
 * voices, not by building it; a program is ready as soon as it is chosen, unless `building` says how often it isn't.
 */
import { coreHeader, decodeCore, encodeCore } from '../sdk';
import { BY_CC, PIECE, PIECE_CHUNK, pieceHash } from './cells';
import type { ManifestCells } from './manifest';
import { playNumber, readPlay } from './plays';
import { EMPTY_SEQUENCER_CORE } from './sequencer';
import { rd14, u14 } from './protocol';
import { frame, pack7, rd21, rd32, u21, u32, unpack7 } from './update';

const LARGEST = 16 * 1024;
const LIST_BYTES = 248;

export interface CellsLibrary {
  /** An answer to one of its commands, or null for any other message. */
  readonly receive: (b: ArrayLike<number>) => number[][] | null;
  /** The slots it holds, by program: their names. */
  readonly names: () => Readonly<Record<number, string>>;
}

export function cellsLibrary(
  takes: ManifestCells,
  factory: readonly string[],
  knobs: {
    readonly nrpn: number;
    readonly valueOf: (nrpn: number) => number | undefined;
    readonly programOf?: (channel: number) => number | undefined;
    /** The whole play chosen, 0 for none; ended by a program chosen. */
    readonly play?: () => number;
    readonly endPlay?: () => void;
    /** Whether its clock was started. */
    readonly runs?: () => boolean;
  },
  options: Readonly<Record<string, unknown>>,
): CellsLibrary {
  const free = typeof options.free === 'number' ? options.free : 800000;
  const drop = typeof options.dropPiece === 'number' ? options.dropPiece : 0;
  const slots = new Map<number, { name: string; code: number[] }>();
  // its processors' slots past them, where it has some: its own Sequencer to read, one a channel to write
  const own = takes.processors;
  if (own) slots.set(own.own + 1, { name: 'Sequencer', code: [...encodeCore(EMPTY_SEQUENCER_CORE)] });
  // its clock, a sixteenth on each time it is asked, once `clock` says it runs
  let ticks = 0;
  let receiving: { slot: number; size: number; hash: number; name: string; code: number[]; next: number } | null = null;
  let bank = 0;
  let program = 0;
  let control: number | undefined;
  let parts = 0;
  let building = 0;
  const dictionary = parseInt(takes.dictionary, 16);
  const text = (s: string) => [...[...s].map((c) => c.charCodeAt(0) & 0x7f), 0];
  const say = (cmd: number, ...p: number[]) => [Array.from(frame(cmd, p))];
  const ack = (cmd: number) => say(PIECE.ACK, cmd);
  const nak = (cmd: number, reason: number, ...more: number[]) => say(PIECE.NAK, cmd, reason, ...more);

  /** Why its firmware would not play it, or null. */
  const unplayable = (code: readonly number[]): string | null => {
    const bytes = Uint8Array.from(code);
    try {
      if (String.fromCharCode(...bytes.subarray(0, 4)) !== 'CELB') return 'bytecode: no CELB at its start';
      const h = coreHeader(bytes);
      if (h.version !== takes.bytecode) return `bytecode: version ${h.version}, this reader reads ${takes.bytecode}`;
      if (h.dictionary !== dictionary) return "bytecode: its dictionary is another cells version's than this reader's";
      const voices = decodeCore(bytes)
        .split('\n')
        .filter((l) => /^&\w+ .*\bnote=\d+/.test(l)).length;
      return voices > takes.voices ? `${voices} voices, and at most ${takes.voices} are played` : null;
    } catch (e) {
      return `bytecode: ${e instanceof Error ? e.message : String(e)}`;
    }
  };
  /** Why it would not play a whole play, or null: every instrument in it looked at. */
  const unplayablePlay = (code: readonly number[]): string | null => {
    const play = readPlay(Uint8Array.from(code));
    if ('problem' in play) return play.problem;
    if (play.parts.length > takes.wholes!.parts) return `it has ${play.parts.length} parts, and ${takes.wholes!.parts} play at once`;
    for (const p of play.parts) {
      const why = unplayable([...p.code]);
      if (why) return `${p.name}: ${why}`;
    }
    return null;
  };
  /** The knobs of a piece, as its text writes them. */
  const knobsOf = (code: readonly number[]): { name: string; value: number }[] => {
    const lines = decodeCore(Uint8Array.from(code)).split('\n');
    return coreHeader(Uint8Array.from(code)).parameters.flatMap((p) => {
      const written = lines.map((l) => new RegExp(`^&${p.name} (\\d*\\.?\\d+)$`).exec(l)?.[1]).find((x) => x !== undefined);
      return written === undefined ? [] : [{ name: p.name, value: Math.round(Number(written) * 16383) }];
    });
  };

  const receive = (b: ArrayLike<number>): number[][] | null => {
    // a program of its bank chosen, a slot's or its own; an empty one leaves what plays
    if ((b[0]! & 0xf0) === 0xb0 && b[1] === 0) bank = b[2]!;
    // (its first channel's control chooses one too, the later of the two standing)
    const set = knobs.programOf?.(1);
    if (set !== control) [control, program] = [set, set ?? program];
    if ((b[0]! & 0xf0) === 0xc0 && bank === takes.bank && (slots.has(b[1]!) || b[1]! < factory.length)) {
      program = b[1]!;
      knobs.endPlay?.();
      building = typeof options.building === 'number' ? options.building : 0;
    }
    if (b[0] !== 0xf0 || b[1] !== 0x7d || b[2] !== 0x6d || b[3] !== 0x63 || b[4]! < PIECE.ABOUT_REQ || b[4]! > PIECE.PLAYING) return null;
    const cmd = b[4]!;
    const p = Array.from(b).slice(5, b.length - 1);
    const isSent = (slot: number) => !!own && slot > own.channel && slot <= own.channel + 16;
    const outside = (slot: number) =>
      isSent(slot) || playNumber(takes, slot) !== undefined ? 0 : slot < takes.first || (own && slot > own.own && slot < own.channel) ? 3 : slot > takes.last ? 2 : 0;
    switch (cmd) {
      case PIECE.ABOUT_REQ:
        return say(
          PIECE.ABOUT,
          ...[receiving ? 1 : 0, takes.bytecode, ...u32(dictionary), takes.profile, takes.voices, ...u14(takes.first), ...u14(takes.last)],
          ...[...u21(LARGEST), ...u32(free), ...u21(receiving?.next ?? 0)],
        );
      case PIECE.LIST_REQ: {
        const from = rd14(p, 0);
        const all = [...slots.entries()].filter(([s]) => s >= from && (from > takes.last || s <= takes.last)).sort((x, y) => x[0] - y[0]);
        const out: number[] = [];
        let n = 0;
        for (const [s, held] of all) {
          const one = [...u14(s), ...u21(held.code.length), ...u32(pieceHash(held.code)), ...text(held.name)];
          if (out.length + one.length > LIST_BYTES) break;
          out.push(...one);
          n++;
        }
        return say(PIECE.LIST, n === all.length ? 1 : 0, n, ...out);
      }
      case PIECE.BEGIN: {
        const slot = rd14(p, 0);
        if (receiving && receiving.slot !== slot) return nak(cmd, 5);
        const size = rd21(p, 2);
        const name = String.fromCharCode(...p.slice(10, -1));
        if (outside(slot)) return nak(cmd, outside(slot));
        if (!size || size > LARGEST) return nak(cmd, 6);
        if (!name) return nak(cmd, 2);
        receiving = { slot, size, hash: rd32(p, 5), name, code: [], next: 0 };
        return ack(cmd);
      }
      case PIECE.DATA: {
        if (!receiving) return nak(cmd, 5);
        // (a part lost on the way, every `dropPiece`-th: nothing is said)
        if (drop && ++parts % drop === 0) return [];
        if (rd21(p) !== receiving.next) return nak(cmd, 8, ...u21(receiving.next));
        receiving.code.push(...unpack7(p.slice(3)));
        receiving.next++;
        return say(PIECE.DATA_ACK, ...u21(receiving.next));
      }
      case PIECE.END: {
        if (!receiving) return nak(cmd, 5);
        const got = receiving;
        receiving = null;
        if (got.code.length !== got.size) return nak(cmd, 6);
        if (pieceHash(got.code) !== got.hash) return nak(cmd, 11);
        const why = playNumber(takes, got.slot) === undefined ? unplayable(got.code) : unplayablePlay(got.code);
        if (why) return nak(cmd, 15, ...text(why));
        slots.set(got.slot, { name: got.name, code: got.code });
        return ack(cmd);
      }
      case PIECE.ABORT:
        receiving = null;
        return ack(cmd);
      case PIECE.READ_REQ: {
        const slot = rd14(p, 0);
        const chunk = rd14(p, 2);
        const held = slots.get(slot);
        const chunks = Math.ceil((held?.code.length ?? 0) / PIECE_CHUNK);
        if (!held || chunk >= chunks) return nak(cmd, 2);
        return say(PIECE.READ, ...u14(slot), ...u14(chunk), ...u14(chunks), ...pack7(held.code.slice(chunk * PIECE_CHUNK, (chunk + 1) * PIECE_CHUNK)));
      }
      case PIECE.ERASE: {
        const slot = rd14(p, 0);
        if (outside(slot)) return nak(cmd, outside(slot));
        if (receiving) return nak(cmd, 5);
        slots.delete(slot);
        return ack(cmd);
      }
      case PIECE.PLAYING_REQ: {
        if (building > 0) {
          building--;
          return say(PIECE.PLAYING, 1, ...u14(program), 0, 0, 0, 0, 0);
        }
        // (a whole play chosen: its part on that channel, the first where none is)
        const whole = takes.wholes && knobs.play?.();
        const chosen = whole ? slots.get(takes.wholes!.slot + whole) : undefined;
        const play = chosen && readPlay(Uint8Array.from(chosen.code));
        if (whole && play && !('problem' in play)) {
          const part = play.parts.find((x) => x.channel === p[0]) ?? play.parts[0]!;
          const turned = knobsOf([...part.code]);
          return say(
            PIECE.PLAYING,
            ...[2, ...u14(takes.wholes!.slot + whole), part.channel === 10 ? 1 : 0, ...text(part.name), 0, turned.length],
            ...turned.flatMap((k, i) => [...u14(knobs.nrpn + i), ...u14(k.name in part.knobs ? Math.round(part.knobs[k.name]! * 16383) : k.value), ...text(k.name.slice(0, 12))]),
            ...[0, knobs.runs?.() ? 1 : 0, ...u21(knobs.runs?.() ? (ticks += 6) - 6 : 0)],
          );
        }
        // (another channel's own instrument, where it was given one: its knobs turned by their CCs)
        const other = p.length && p[0]! > 1 ? knobs.programOf?.(p[0]!) : undefined;
        const plays = other !== undefined && other < 128 ? other : program;
        const held = slots.get(plays);
        // (a built-in's own are not known here: a stand-in, one knob, or a kit's three drums)
        const builtInKit = !held && /kit$/.test(factory[plays] ?? '');
        const turned = held ? knobsOf(held.code) : builtInKit ? [] : [{ name: 'bright', value: 4096 }];
        return say(
          PIECE.PLAYING,
          ...[2, ...u14(plays), builtInKit || (held && /\bnote=\d+/.test(decodeCore(Uint8Array.from(held.code)))) ? 1 : 0],
          ...text(held?.name ?? factory[plays] ?? ''),
          0,
          turned.length,
          ...turned.flatMap((k, i) => {
            const nrpn = plays === program ? knobs.nrpn + i : BY_CC;
            return [...u14(nrpn), ...u14((nrpn === BY_CC ? undefined : knobs.valueOf(nrpn)) ?? k.value), ...text(k.name.slice(0, 12))];
          }),
          ...(builtInKit ? [3, 36, 38, 42] : [0]),
          ...(own ? [options.clock ? 1 : 0, ...u21(options.clock ? (ticks += 6) - 6 : 0)] : []),
        );
      }
      default:
        return nak(cmd, 1);
    }
  };
  return { receive, names: () => Object.fromEntries([...slots].map(([s, h]) => [s, h.name])) };
}
