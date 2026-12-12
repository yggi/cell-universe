/**
 * The Circuit Tracks' samples read over USB (decision 047): the loaded pack's 64 sample slots listed by the file protocol
 * (`files.ts`), each with the device's CRC-32 of its file, and with `download` each WAV pulled as the card holds it, what
 * the library keeps unchanged left alone (`pullSlots`). A file session is opened for it, or one left open adopted, and
 * closed again: while it is open the device's transport stops and its panel is locked; a slot is never written.
 */
import { pullSlots, readWavInfo, slotName, slotPlacements, type Fact, type Held, type Link, type Listed, type Placement, type ReadOptions, type SampleStore } from '../sdk';
import { closeSession, crcText, fileCrc, FILE_TYPE, isStateReply, listFiles, listPacks, loadedPackOf, openSession, readFile, STATE_QUERY } from './files';

/** Its samples: 64 slots a pack, pulled over USB; sent as a pack file through Components until a write stands here. */
export const CIRCUIT_TRACKS_SAMPLES: SampleStore = {
  slots: { first: 1, last: 64, digits: 2 },
  pull: {
    via: 'link',
    how: "the loaded pack's samples over USB, by the file protocol Components speaks, as Circuit Hacks reads it (Ghillermo/CIRCUIT-HACKS-RC @ a8be982); a .circuittrackspack read into the library as well (decision 009)",
    standing: 'done',
  },
  send: { via: 'file', how: 'a pack composed here, every sample rendered at 48 kHz, sent with Novation Components (decision 009)', standing: 'done' },
};

/** A slot as this app names it, `01`–`64`, from the file's number on the device, 0–63. */
export const circuitSlot = (n: number): string => slotName(CIRCUIT_TRACKS_SAMPLES, n + 1);

/** A sample's name from its file's, `07_Kick.wav` → `Kick`. */
export const sampleName = (file: string): string => file.replace(/^\d+_/, '').replace(/\.wav$/i, '');

export interface SamplesRead {
  readonly facts: readonly Fact[];
  readonly held: readonly Held[];
  readonly placements: readonly Placement[];
  readonly problems: readonly string[];
}

interface Slot extends Listed {
  readonly n: number;
  readonly file: string;
}

/** The loaded pack's samples: listed, and pulled with `download`. */
export async function readCircuitSamples(link: Link, options: ReadOptions = {}): Promise<SamplesRead> {
  const none = (problem: string): SamplesRead => ({ facts: [], held: [], placements: [], problems: [problem] });
  if (!link.gather) return none('this connection cannot hear the file protocol');
  const state = await link.request(STATE_QUERY, isStateReply, 1000);
  if (!state) return none('no answer to the state query within a second, so the loaded pack is not known');
  const pack = loadedPackOf(state);
  options.onProgress?.({ phase: 'listing', done: 0, total: 1 });
  const opened = await openSession(link);
  if (!opened.ok) return none(opened.problem);
  const problems: string[] = [];
  const facts: Fact[] = [];
  if (opened.adopted) problems.push('a file session was already open (Components?): read within it, and left open as it was found');
  try {
    const packs = await listPacks(link);
    if (typeof packs === 'string') problems.push(packs);
    const name = typeof packs === 'string' ? undefined : packs.find((p) => p.pack === pack)?.name;
    facts.push({ label: 'Pack', value: name ? `${pack} ${name}` : String(pack) });
    const files = await listFiles(link, FILE_TYPE.sample, pack);
    options.onProgress?.({ phase: 'listing', done: 1, total: 1 });
    if (typeof files === 'string') {
      problems.push(files);
      return { facts, held: [], placements: [], problems };
    }
    facts.push({ label: 'Samples', value: String(files.length) });

    const only = options.only ? new Set(options.only) : null;
    const all = files.map((f) => ({ n: f.slot, slot: circuitSlot(f.slot), file: f.name, name: sampleName(f.name) }));
    if (only) for (const slot of only) if (!all.some((s) => s.slot === slot)) problems.push(`slot ${slot} holds nothing`);
    const toName = only ? all.filter((s) => only.has(s.slot)) : all;
    const named = new Map<string, Slot>();
    for (const [i, s] of toName.entries()) {
      if (options.signal?.aborted) break;
      const crc = await fileCrc(link, FILE_TYPE.sample, pack, s.n);
      if (typeof crc === 'string') problems.push(`slot ${s.slot}: its CRC: ${crc}`);
      named.set(s.slot, { ...s, ...(typeof crc === 'number' ? { crc: crcText(crc) } : {}) });
      options.onProgress?.({ phase: 'naming', done: i + 1, total: toName.length, current: `${s.slot} ${s.name}` });
    }

    const pulled = options.download
      ? await pullSlots([...named.values()], options, async (s) => {
          const bytes = await readFile(link, FILE_TYPE.sample, pack, s.n);
          if (bytes === null) return 'the device says it holds nothing';
          if (typeof bytes === 'string') return bytes;
          const wav = readWavInfo(bytes);
          if ('problem' in wav) return `${s.file}: ${wav.problem}`;
          return {
            slot: s.slot,
            name: s.name || `Sample ${s.slot}`,
            kind: 'recording',
            audio: { rate: wav.rate, channels: wav.channels, bits: wav.bits, frames: wav.frames },
            format: 'wav',
            ext: 'wav',
            bytes,
          } satisfies Held;
        })
      : { held: [], problems: [] };
    problems.push(...pulled.problems);
    if (options.signal?.aborted) problems.push(`stopped when asked: ${named.size} of ${toName.length} slots named, ${pulled.held.length} pulled`);
    const placements = slotPlacements(
      all.map((s) => named.get(s.slot) ?? { slot: s.slot, name: s.name }),
      options,
    );
    return { facts, held: pulled.held, placements, problems };
  } finally {
    // a session found open was someone's: it is left as it was found
    if (!opened.adopted) {
      const closed = await closeSession(link);
      if (closed) problems.push(closed);
    }
  }
}
