/**
 * A microcell device's card as its model answers for it (decisions 112 and 218): yggi/microcell
 * `lib/microcell_core/src/microcell/files/files.h`, held to its own conversation
 * (`fixtures/microcell/files-transcript.txt`). What the firmware can read is judged from the format a file says it is and
 * its folder, not by reading the whole of it.
 */
import { rd14 } from './protocol';
import { FILE } from './files';
import type { ManifestFiles } from './manifest';
import { ascii, body, bytesHash, ours, text, TRANSFER_CHUNK } from './transfer';
import { frame, pack7, rd21, rd32, u21, u32, unpack7 } from './update';

const LIST_BYTES = 240;

/** The format of each folder's files, as a brain's own readers want them. */
const FORMATS: Readonly<Record<string, string>> = {
  '/sets': 'microcell-set',
  '/patterns': 'microcell-pattern',
  '/patches': 'microcell-patch',
  '/touch': 'microcell-touch',
};

export interface CardModel {
  /** An answer to one of its commands, or null for any other message. */
  readonly receive: (b: ArrayLike<number>) => number[][] | null;
}

export function cardModel(gives: ManifestFiles, options: Readonly<Record<string, unknown>>): CardModel {
  const files = new Map<string, number[]>(
    Object.entries((options.card ?? {}) as Record<string, string | number[]>).map(([path, s]) => [path, typeof s === 'string' ? ascii(s) : [...s]]),
  );
  const there = options.card !== null;
  const free = typeof options.free === 'number' ? options.free : 3_000_000_000;
  const drop = typeof options.dropPiece === 'number' ? options.dropPiece : 0;
  let receiving: { path: string; size: number; hash: number; bytes: number[]; next: number } | null = null;
  let next = 0;
  let opened: number[] | null = null;
  let parts = 0;
  const say = (cmd: number, ...p: number[]) => [Array.from(frame(cmd, p))];
  const nak = (cmd: number, reason: number, ...more: number[]) => say(FILE.NAK, cmd, reason, ...more);
  const fits = (path: string) =>
    path.length <= 96 &&
    gives.folders.some((f) => path.startsWith(`${f}/`)) &&
    path
      .slice(1)
      .split('/')
      .every((n) => /^[^\\:*?"<>|. ]/.test(n) && !/[\\:*?"<>|]/.test(n) && !/[. ]$/.test(n));
  /** Why its firmware would not read a file, or null. */
  const unreadable = (path: string, bytes: readonly number[]): string | null => {
    const folder = gives.folders.find((f) => path.startsWith(`${f}/`))!;
    // (a song's folder: what song_shelf.h keeps in one)
    const inSong = folder === '/songs' || folder === '/scenes' ? path.split('/').slice(3).join('/') : undefined;
    if (inSong !== undefined && !/^(song\.json|clips\/[^/]+\.json|(instruments|processors)\/[^/]+\.celb)$/.test(inSong))
      return "a song's folder keeps song.json, clips/<name>.json, instruments/<name>.celb and processors/<name>.celb";
    if (inSong?.endsWith('.celb')) return bytes.length ? null : 'no bytecode';
    if (!path.endsWith('.json')) return 'only <name>.json is kept in this folder';
    try {
      const v = JSON.parse(String.fromCharCode(...bytes)) as { format?: string; for?: string };
      if (inSong === 'song.json' ? v.format !== 'microcell-song' : inSong && v.format !== 'microcell-pattern' && v.format !== 'microcell-notes') return "not a song's file";
      if (FORMATS[folder] && v.format !== FORMATS[folder]) return `not a ${FORMATS[folder].replace('-', ' ')}`;
      const kind = path.split('/')[2];
      return folder === '/patches' && v.for !== kind ? `a patch for ${v.for} in another's folder` : null;
    } catch {
      return 'not JSON';
    }
  };
  const list = (folder: string, from: number): number[][] => {
    const inside = new Map<string, { folder: number; size: number }>();
    for (const [path, bytes] of files) {
      if (!path.startsWith(`${folder}/`)) continue;
      const [name = '', deeper] = path.slice(folder.length + 1).split('/');
      inside.set(name, deeper === undefined ? { folder: 0, size: bytes.length } : { folder: 1, size: 0 });
    }
    if (!there || (!inside.size && !gives.folders.includes(folder))) return nak(FILE.LIST_REQ, 16);
    const all = [...inside].filter(([n]) => !n.startsWith('.')).sort(([a], [b]) => (a < b ? -1 : 1));
    const out: number[] = [];
    let to = from;
    for (; to < all.length; to++) {
      const [name, e] = all[to]!;
      if (out.length + name.length + 7 > LIST_BYTES) break;
      out.push(e.folder, ...u32(e.size), ...ascii(name), 0);
    }
    return say(FILE.LIST, to >= all.length ? 1 : 0, 0, to - from, ...out);
  };

  return {
    receive(b) {
      const cmd = b[4]!;
      if (!ours(b) || cmd < FILE.ABOUT_REQ || cmd > FILE.ERASE) return null;
      const p = body(b);
      switch (cmd) {
        case FILE.ABOUT_REQ:
          return say(FILE.ABOUT, there ? 1 : 0, receiving ? 1 : 0, 0, ...u21(next), ...u21(gives.largest), ...u32(there ? free : 0));
        case FILE.LIST_REQ: {
          const [folder] = text(p, 2);
          return gives.folders.includes(folder) || fits(folder) ? list(folder, rd14(p, 0)) : nak(cmd, 2);
        }
        case FILE.OPEN: {
          const [path] = text(p, 0);
          if (!fits(path)) return nak(cmd, 2);
          opened = files.get(path) ?? null;
          return opened ? say(FILE.OPENED, ...u21(opened.length), ...u32(bytesHash(opened))) : nak(cmd, 16);
        }
        case FILE.PART_REQ: {
          const at = rd21(p) * TRANSFER_CHUNK;
          if (!opened) return nak(cmd, 5);
          return at >= opened.length ? nak(cmd, 2) : say(FILE.PART, ...u21(rd21(p)), ...pack7(opened.slice(at, at + TRANSFER_CHUNK)));
        }
        case FILE.BEGIN: {
          const [path] = text(p, 8);
          if (receiving && receiving.path !== path) return nak(cmd, 5);
          receiving = null;
          if (!fits(path)) return nak(cmd, 2);
          const size = rd21(p);
          if (!size || size > gives.largest) return nak(cmd, 6);
          if (!there) return nak(cmd, 9);
          receiving = { path, size, hash: rd32(p, 3), bytes: [], next: 0 };
          next = 0;
          return say(FILE.ACK, cmd);
        }
        case FILE.DATA: {
          if (!receiving) return nak(cmd, 5);
          if (drop && ++parts % drop === 0) return [];
          if (rd21(p) !== receiving.next) return nak(cmd, 8, ...u21(receiving.next));
          receiving.bytes.push(...unpack7(p.slice(3)));
          next = ++receiving.next;
          return say(FILE.DATA_ACK, ...u21(next));
        }
        case FILE.END: {
          const r = receiving;
          receiving = null;
          if (!r) return nak(cmd, 5);
          if (r.bytes.length !== r.size) return nak(cmd, 6);
          if (bytesHash(r.bytes) !== r.hash) return nak(cmd, 11);
          const why = unreadable(r.path, r.bytes);
          if (why) return nak(cmd, 15, ...ascii(why), 0);
          files.set(r.path, r.bytes);
          return say(FILE.ACK, cmd);
        }
        case FILE.ABORT:
          receiving = null;
          return say(FILE.ACK, cmd);
        case FILE.ERASE: {
          const [path] = text(p, 0);
          if (!fits(path)) return nak(cmd, gives.folders.includes(path) ? 3 : 2);
          files.delete(path);
          return say(FILE.ACK, cmd);
        }
        default:
          return nak(cmd, 1);
      }
    },
  };
}
