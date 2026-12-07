// A fake EP-133 holding sounds (decision 047): ep133-sysex's FakeDevice, its `/sounds` and its audio answered from
// `sounds`, for the driver's tests and for `tools/ep-133/e2e.mjs`, which loads it in the browser through Vite. LIST,
// METADATA GET, STAT and GET as the protocol lays them out (ep133-sysex docs/protocol/commands.md @ v0.2.0); the
// inquiry, GREET, FILE_INIT and PLAYBACK left to the fake's captured replies.
import { Cmd, FileOp, pack7, parseMessage } from '@yggi/ep133-sysex';
import { FakeDevice } from '@yggi/ep133-sysex/testing';

export interface Sound {
  readonly node: number;
  name: string;
  pcm: Uint8Array;
  crc?: number;
  /** What its metadata says: its channels (1 by default), its frames as OS 2.5's `sample.end`, its format (`s16`). */
  channels?: number;
  end?: number;
  format?: string;
  /** Answers STAT for another node, as a device in an unexpected state might. */
  badStat?: boolean;
}

/** The project it is on and what its pads play: by pad node (ep133-sysex's `padNode`), the slot. */
export interface Pads {
  readonly project: number;
  readonly pads: Readonly<Record<number, number>>;
}

/**
 * ep133-sysex's FakeDevice answering for `sounds` (its own answers every GET_DATA with the end of the file), and, given
 * `pads`, `/projects`' document naming the project it is on and each pad's naming the slot it plays (`sym`).
 */
export class SoundsDevice extends FakeDevice {
  #open: Sound | undefined;
  constructor(
    readonly sounds: Sound[],
    readonly pads?: Pads,
  ) {
    super();
  }
  override send(bytes: Uint8Array): void {
    const m = parseMessage(bytes);
    const p = m.kind === 'te' && m.cmd === Cmd.FILE ? m.payload : undefined;
    const answer = p && m.kind === 'te' ? this.#answer(p) : undefined;
    if (!answer || m.kind !== 'te') return super.send(bytes);
    this.sent.push(bytes);
    const reply = this.#reply(m.requestId, answer);
    queueMicrotask(() => this.#deliver(reply));
  }
  #answer(p: Uint8Array): number[] | undefined {
    const u16 = (i: number) => (p[i]! << 8) | p[i + 1]!;
    const be16 = (n: number) => [(n >> 8) & 0xff, n & 0xff];
    const be32 = (n: number) => [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
    const file = (s: Sound) => [...`${String(s.node).padStart(3, '0')}.pcm`].map((c) => c.charCodeAt(0));
    if (p[0] === FileOp.LIST) return [0, 0, ...(u16(1) === 0 ? this.sounds.flatMap((s) => [...be16(s.node), 0x1d, ...be32(s.pcm.length), ...file(s), 0]) : [])];
    if (p[0] === FileOp.STAT) {
      const s = this.sounds.find((x) => x.node === u16(1));
      if (!s) return undefined;
      return [...be16(s.badStat ? s.node + 1 : s.node), ...be16(1000), 0x1d, ...be32(s.pcm.length), ...file(s), 0];
    }
    if (p[0] === FileOp.METADATA && p[1] === 0x02 && this.pads && (u16(2) === 2000 || u16(2) >= 3000)) {
      const node = u16(2);
      const slot = this.pads.pads[node];
      const doc = `${node === 2000 ? `{"active":${3000 + (this.pads.project - 1) * 1000}}` : slot === undefined ? '{}' : `{"sym":${slot},"sound.playmode":"oneshot"}`}\0`;
      return [...be16(u16(4)), ...(u16(4) === 0 ? [...doc].map((c) => c.charCodeAt(0)) : [])];
    }
    if (p[0] === FileOp.METADATA && p[1] === 0x02) {
      const s = this.sounds.find((x) => x.node === u16(2));
      const doc = `{"channels":${s?.channels ?? 1},"samplerate":46875,"format":"${s?.format ?? 's16'}","name":${JSON.stringify(s?.name ?? '')}${s?.crc === undefined ? '' : `,"crc":${s.crc}`}${s?.end === undefined ? '' : `,"sample.start":0,"sample.end":${s.end}`}}\0`;
      return [...be16(u16(4)), ...(u16(4) === 0 ? [...doc].map((c) => c.charCodeAt(0)) : [])];
    }
    if (p[0] === FileOp.GET && p[1] === 0x00) {
      this.#open = this.sounds.find((x) => x.node === u16(2));
      const s = this.#open!;
      return [...be16(s.node), 0x1d, ...be32(s.pcm.length), ...file(s), 0];
    }
    if (p[0] === FileOp.GET && p[1] === 0x01) {
      const page = u16(2);
      return [...be16(page), ...this.#open!.pcm.subarray(page * 320, page * 320 + 320)];
    }
    return undefined;
  }
  #reply(requestId: number, raw: number[]): Uint8Array {
    const packed = pack7(Uint8Array.from(raw));
    return Uint8Array.from([0xf0, 0x00, 0x20, 0x76, 0x33, 0x40, 0x20 | ((requestId >> 7) & 0x1f), requestId & 0x7f, Cmd.FILE, 0, ...packed, 0xf7]);
  }
  #deliver(msg: Uint8Array) {
    // the fake's listeners, reached through its own onMessage
    for (const cb of this.#listeners) cb(msg);
  }
  #listeners = new Set<(b: Uint8Array) => void>();
  override onMessage(cb: (b: Uint8Array) => void) {
    this.#listeners.add(cb);
    const off = super.onMessage(cb);
    return () => {
      this.#listeners.delete(cb);
      return off();
    };
  }
}

/** A sound's PCM: s16 little-endian, a ramp, so every byte is known. */
export const ramp = (frames: number, step: number) => {
  const pcm = new Uint8Array(frames * 2);
  const view = new DataView(pcm.buffer);
  for (let i = 0; i < frames; i++) view.setInt16(i * 2, (i * step) % 30000, true);
  return pcm;
};
